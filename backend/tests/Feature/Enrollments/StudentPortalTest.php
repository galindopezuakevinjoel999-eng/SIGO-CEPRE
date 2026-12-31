<?php

namespace Tests\Feature\Enrollments;

use App\Models\Career;
use App\Models\Enrollment;
use App\Models\Payment;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * GET /api/me/enrollment: ciclo, carreras con vacantes, documentos exigidos,
 * matrícula y cuotas del estudiante, para el panel del frontend.
 */
class StudentPortalTest extends TestCase
{
    use RefreshDatabase;

    private User $student;

    private Semester $cycle;

    protected function setUp(): void
    {
        parent::setUp();

        $this->student = User::factory()->student()->withCompletedProfile()->create();
        $this->cycle = Semester::factory()->active()->enrollmentOpen()->withCeprePaymentPlans()->create(['name' => 'Ordinario II 2026']);
    }

    private function portal()
    {
        return $this->actingAs($this->student)->getJson('/api/me/enrollment')->assertOk();
    }

    public function test_sin_matricula_muestra_el_ciclo_las_carreras_y_los_documentos(): void
    {
        $sis = Career::factory()->create(['code' => 'SIS', 'name' => 'Ingeniería de Sistemas', 'group' => 'A']);
        $this->cycle->careers()->attach($sis, ['vacancies' => 12]);
        Career::factory()->create(['code' => 'XXX']); // sin vacantes en el ciclo: no se lista

        $this->portal()
            ->assertJsonPath('semester.name', 'Ordinario II 2026')
            ->assertJsonPath('semester.enrollment_open', true)
            ->assertJsonPath('careers', [['id' => $sis->id, 'code' => 'SIS', 'name' => 'Ingeniería de Sistemas', 'group' => 'A', 'vacancies' => 12]])
            ->assertJsonPath('document_types.0.type', 'recibo_pago')
            ->assertJsonPath('document_types.3.required', false)
            ->assertJsonPath('enrollment', null)
            ->assertJsonPath('payments', null);
    }

    public function test_sin_vacantes_configuradas_lista_las_carreras_activas(): void
    {
        Career::factory()->create(['code' => 'SIS']);
        Career::factory()->create(['code' => 'OLD', 'status' => 'inactive']);

        $this->portal()->assertJsonCount(1, 'careers')->assertJsonPath('careers.0.vacancies', null);
    }

    public function test_matricula_con_documentos_sin_ruta_en_disco(): void
    {
        Enrollment::factory()->for($this->student, 'student')->create([
            'semester_id' => $this->cycle->id,
            'current_step' => 3,
            'documents' => [['id' => 'abc', 'type' => 'dni', 'name' => 'dni.pdf', 'path' => 'enrollments/1/x.pdf']],
        ]);

        $enrollment = $this->portal()->json('enrollment');

        $this->assertSame('pending', $enrollment['status']);
        $this->assertSame(3, $enrollment['current_step']);
        $this->assertSame([['id' => 'abc', 'type' => 'dni', 'name' => 'dni.pdf', 'mime' => null]], $enrollment['documents']);
    }

    public function test_antes_del_primer_pago_muestra_las_modalidades(): void
    {
        Enrollment::factory()->for($this->student, 'student')->create(['semester_id' => $this->cycle->id]);

        $payments = $this->portal()->json('payments');

        $this->assertSame(['unico', 'fraccionado'], array_column($payments['plans'], 'key'));
        $this->assertEquals([500, 150], $payments['plans'][1]['installments']);
        $this->assertNull($payments['modality']);
        $this->assertNull($payments['next_installment']);
    }

    public function test_fraccionado_con_la_primera_cuota_validada(): void
    {
        $enrollment = Enrollment::factory()->for($this->student, 'student')->create([
            'semester_id' => $this->cycle->id,
            'payment_modality' => 'fraccionado',
        ]);
        Payment::factory()->validated()->for($enrollment)->create([
            'student_id' => $this->student->id, 'amount' => 500, 'installment_number' => 1, 'total_installments' => 2, 'receipt_number' => 'R-001',
        ]);

        $payments = $this->portal()->json('payments');

        $this->assertEquals(650, $payments['total']);
        $this->assertEquals(500, $payments['validated']);
        $this->assertEquals(150, $payments['outstanding']);
        $this->assertEquals(['number' => 2, 'amount' => 150, 'total_installments' => 2], $payments['next_installment']);
        $this->assertSame('R-001', $payments['items'][0]['receipt_number']);
        $this->assertArrayNotHasKey('receipt_path', $payments['items'][0]);
    }

    public function test_sin_ciclo_activo(): void
    {
        $this->cycle->update(['is_active' => false]);

        $this->portal()->assertJsonPath('semester', null)->assertJsonPath('careers', [])->assertJsonPath('enrollment', null);
    }

    public function test_solo_para_estudiantes(): void
    {
        $this->getJson('/api/me/enrollment')->assertUnauthorized();
        $this->actingAs(User::factory()->admin()->create())->getJson('/api/me/enrollment')->assertForbidden();
    }

    public function test_perfil_valida_dni_y_celular(): void
    {
        $student = User::factory()->student()->create(['dni' => null, 'phone' => null]);

        $this->actingAs($student)->putJson('/api/profile', ['name' => 'Ana', 'dni' => '1234', 'phone' => '12345'])
            ->assertJsonValidationErrors([
                'dni' => 'El DNI debe tener 8 dígitos.',
                'phone' => 'El celular debe tener 9 dígitos y empezar con 9.',
            ]);

        $this->actingAs($student)->putJson('/api/profile', ['name' => 'Ana', 'dni' => '71234567', 'phone' => '987654321'])
            ->assertOk()
            ->assertJsonPath('data.profile_completed', true);
    }
}
