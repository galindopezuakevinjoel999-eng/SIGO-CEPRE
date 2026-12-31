<?php

namespace Tests\Feature\Users;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Gestión de usuarios desde el panel de administración. */
class UserManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->admin()->create(['name' => 'Admin']);
    }

    public function test_lista_con_filtros_por_rol_estado_y_busqueda(): void
    {
        User::factory()->teacher()->create(['name' => 'Ana Docente', 'email' => 'ana@cepre.test']);
        User::factory()->teacher()->create(['name' => 'Beto Docente', 'status' => 'inactive']);
        User::factory()->student()->create(['name' => 'Carla', 'dni' => '71234567']);

        $names = fn (string $query) => collect($this->actingAs($this->admin)->getJson("/api/users?{$query}")->assertOk()->json('data'))->pluck('name')->all();

        $this->assertSame(['Ana Docente', 'Beto Docente'], $names('role=docente'));
        $this->assertSame(['Ana Docente'], $names('role=docente&status=active'));
        $this->assertSame(['Ana Docente'], $names('q=ana@cepre'));
        $this->assertSame(['Carla'], $names('q=7123'));
        $this->assertCount(4, $this->actingAs($this->admin)->getJson('/api/users?per_page=500')->json('data'));
        $this->assertSame(100, $this->actingAs($this->admin)->getJson('/api/users?per_page=500')->json('per_page'));
    }

    public function test_desactivar_cierra_las_sesiones_de_la_cuenta(): void
    {
        $teacher = User::factory()->teacher()->create();
        $teacher->createToken('panel');

        $this->actingAs($this->admin)->putJson("/api/users/{$teacher->id}", ['status' => 'inactive'])
            ->assertOk()
            ->assertJsonPath('status', 'inactive');

        $this->assertSame(0, $teacher->tokens()->count());
    }

    public function test_el_admin_no_se_quita_el_acceso_a_si_mismo(): void
    {
        $this->actingAs($this->admin)->putJson("/api/users/{$this->admin->id}", ['status' => 'inactive'])
            ->assertUnprocessable()->assertJsonValidationErrors('status');

        $this->actingAs($this->admin)->putJson("/api/users/{$this->admin->id}", ['role' => 'docente'])
            ->assertUnprocessable()->assertJsonValidationErrors('role');

        $this->actingAs($this->admin)->putJson("/api/users/{$this->admin->id}", ['role' => 'admin', 'name' => 'Admin General'])
            ->assertOk()->assertJsonPath('name', 'Admin General');
    }

    public function test_los_demas_no_cambian_su_rol_ni_su_estado(): void
    {
        $teacher = User::factory()->teacher()->create();

        $this->actingAs($teacher)->putJson("/api/users/{$teacher->id}", ['role' => 'admin', 'status' => 'inactive'])->assertOk();

        $this->assertSame(['docente', 'active'], [$teacher->fresh()->role, $teacher->fresh()->status]);
        $this->actingAs($teacher)->getJson('/api/users')->assertForbidden();
    }
}
