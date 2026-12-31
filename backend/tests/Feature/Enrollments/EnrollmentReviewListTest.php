<?php

namespace Tests\Feature\Enrollments;

use App\Models\Career;
use App\Models\Enrollment;
use App\Models\Payment;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Bandejas de revisión: filtros de /api/enrollments y /api/payments, y detalle sin rutas en disco. */
class EnrollmentReviewListTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Semester $cycle;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->admin()->create();
        $this->cycle = Semester::factory()->active()->withCeprePaymentPlans()->create();
    }

    private function enrollment(string $name, array $attributes = []): Enrollment
    {
        $student = User::factory()->student()->withCompletedProfile()->create(['name' => $name]);

        return Enrollment::factory()->create(['student_id' => $student->id, 'semester_id' => $this->cycle->id, ...$attributes]);
    }

    public function test_filtra_por_ciclo_estado_enviadas_y_busqueda(): void
    {
        $older = $this->enrollment('Ana Quispe', ['submitted_at' => now()->subDays(2)]);
        $newer = $this->enrollment('Beto Rojas', ['submitted_at' => now()->subDay()]);
        $this->enrollment('Borrador', ['submitted_at' => null]);
        $this->enrollment('Aprobada', ['status' => 'approved', 'submitted_at' => now()]);
        $this->enrollment('Otro ciclo', ['semester_id' => Semester::factory()->create()->id, 'submitted_at' => now()]);

        $list = fn (string $query) => $this->actingAs($this->admin)->getJson("/api/enrollments?semester_id={$this->cycle->id}&{$query}")->assertOk();

        // Pendientes enviadas, de la más antigua a la más reciente (orden de atención).
        $list('status=pending&submitted=1')
            ->assertJsonPath('data.*.id', [$older->id, $newer->id])
            ->assertJsonPath('data.0.student.name', 'Ana Quispe')
            ->assertJsonPath('data.0.validated_payments_count', 0)
            ->assertJsonMissingPath('data.0.documents');

        $list('status=pending')->assertJsonCount(3, 'data');
        $list('q=rojas')->assertJsonPath('data.*.id', [$newer->id]);
        $list('q='.$older->student->dni)->assertJsonPath('data.*.id', [$older->id]);
        $list('career_id='.$older->career_id)->assertJsonPath('data.*.id', [$older->id]);
        $this->actingAs($this->admin)->getJson('/api/enrollments?status=otro')->assertJsonValidationErrors('status');
    }

    public function test_detalle_para_revisar_sin_rutas_en_disco(): void
    {
        $enrollment = $this->enrollment('Ana Quispe', [
            'documents' => [['id' => 'd1', 'type' => 'dni', 'name' => 'dni.pdf', 'path' => 'enrollments/1/dni.pdf', 'mime' => 'application/pdf']],
            'payment_modality' => 'unico',
        ]);
        Payment::factory()->create(['student_id' => $enrollment->student_id, 'enrollment_id' => $enrollment->id, 'amount' => 600, 'receipt_path' => 'payments/1/r.pdf']);

        $response = $this->actingAs(User::factory()->coordinator()->create())->getJson("/api/enrollments/{$enrollment->id}")
            ->assertOk()
            ->assertJsonPath('student.name', 'Ana Quispe')
            ->assertJsonPath('documents.0.mime', 'application/pdf')
            ->assertJsonPath('payments.total', 600)
            ->assertJsonPath('payments.items.0.status', 'pending')
            ->assertJsonPath('can_approve', false);

        $this->assertStringNotContainsString('enrollments/1/dni.pdf', $response->getContent());
        $this->assertStringNotContainsString('payments/1/r.pdf', $response->getContent());
    }

    public function test_pagos_filtra_por_estado_ciclo_y_busqueda(): void
    {
        $a = $this->enrollment('Ana Quispe');
        $b = $this->enrollment('Beto Rojas');
        $first = Payment::factory()->create(['student_id' => $a->student_id, 'enrollment_id' => $a->id, 'receipt_number' => 'B001-1', 'created_at' => now()->subDays(2)]);
        $second = Payment::factory()->create(['student_id' => $b->student_id, 'enrollment_id' => $b->id, 'receipt_number' => 'B001-2', 'created_at' => now()->subDay()]);
        Payment::factory()->validated()->create(['student_id' => $a->student_id, 'enrollment_id' => $a->id]);
        Payment::factory()->create(['receipt_path' => 'payments/x/secreto.pdf']); // otro ciclo

        $list = fn (string $query) => $this->actingAs($this->admin)->getJson("/api/payments?semester_id={$this->cycle->id}&{$query}")->assertOk();

        $list('status=pending')
            ->assertJsonPath('data.*.id', [$first->id, $second->id])
            ->assertJsonPath('data.0.student.name', 'Ana Quispe')
            ->assertJsonPath('data.0.enrollment.id', $a->id);
        $list('q=b001-2')->assertJsonPath('data.*.id', [$second->id]);
        $list('q=quispe')->assertJsonCount(2, 'data');

        $all = $this->actingAs($this->admin)->getJson('/api/payments')->assertJsonCount(4, 'data');
        $this->assertStringNotContainsString('secreto.pdf', $all->getContent());
    }
}
