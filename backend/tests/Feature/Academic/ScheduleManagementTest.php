<?php

namespace Tests\Feature\Academic;

use App\Models\Attendance;
use App\Models\Career;
use App\Models\Classroom;
use App\Models\Course;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Horarios de clase: los arma administración; el docente ve los suyos. */
class ScheduleManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $teacher;

    private Semester $cycle;

    private Course $course;

    private Classroom $room;

    private Career $career;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->admin()->create();
        $this->teacher = User::factory()->teacher()->create();
        $this->cycle = Semester::factory()->active()->create();
        $this->course = Course::create(['code' => 'ALG', 'name' => 'Álgebra', 'semester_id' => $this->cycle->id]);
        $this->room = Classroom::factory()->create(['number' => '101']);
        $this->career = Career::factory()->create();
    }

    private function payload(array $overrides = []): array
    {
        return [
            'course_id' => $this->course->id,
            'teacher_id' => $this->teacher->id,
            'classroom_id' => $this->room->id,
            'career_id' => $this->career->id,
            'days' => ['Miércoles', 'lunes'],
            'start_time' => '08:00',
            'end_time' => '10:00',
            ...$overrides,
        ];
    }

    public function test_el_admin_crea_un_horario_en_el_ciclo_activo(): void
    {
        $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload())
            ->assertCreated()
            ->assertJsonPath('semester_id', $this->cycle->id)
            ->assertJsonPath('days', ['lunes', 'miercoles']) // normalizados y en orden de la semana
            ->assertJsonPath('course.name', 'Álgebra')
            ->assertJsonPath('teacher.name', $this->teacher->name);
    }

    public function test_campos_obligatorios_y_valores_invalidos(): void
    {
        $this->actingAs($this->admin)->postJson('/api/schedules', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['course_id', 'teacher_id', 'days', 'start_time', 'end_time']);

        $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload([
            'teacher_id' => User::factory()->student()->create()->id,
            'days' => ['lunes', 'domingo'],
        ]))->assertUnprocessable()->assertJsonValidationErrors(['teacher_id' => 'Elige un docente.', 'days.1']);

        $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload(['start_time' => '10:00', 'end_time' => '09:00']))
            ->assertUnprocessable()->assertJsonValidationErrors(['end_time' => 'La hora de fin debe ser posterior a la de inicio.']);

        $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload(['classroom_id' => null, 'career_id' => null]))
            ->assertUnprocessable()->assertJsonValidationErrors('classroom_id');
    }

    public function test_no_cruza_docente_ni_aula_a_la_misma_hora(): void
    {
        $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload())->assertCreated();

        // Mismo docente, otra aula, se cruza el lunes de 9 a 10.
        $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload([
            'classroom_id' => Classroom::factory()->create()->id, 'days' => ['lunes'], 'start_time' => '09:00', 'end_time' => '11:00',
        ]))->assertUnprocessable()->assertJsonValidationErrors(['teacher_id' => 'El docente ya tiene Álgebra los lunes de 08:00 a 10:00.']);

        // Otro docente, misma aula.
        $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload([
            'teacher_id' => User::factory()->teacher()->create()->id, 'days' => ['miercoles'],
        ]))->assertUnprocessable()->assertJsonValidationErrors(['classroom_id' => 'El aula 101 ya está ocupada por Álgebra los miercoles de 08:00 a 10:00.']);

        // Termina justo cuando empieza la otra, u otro día: no hay cruce.
        $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload(['start_time' => '10:00', 'end_time' => '12:00']))->assertCreated();
        $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload(['days' => ['martes']]))->assertCreated();
    }

    public function test_editar_no_choca_consigo_mismo(): void
    {
        $id = $this->actingAs($this->admin)->postJson('/api/schedules', $this->payload())->json('id');

        $this->actingAs($this->admin)->putJson("/api/schedules/{$id}", ['end_time' => '10:30'])
            ->assertOk()
            ->assertJsonPath('end_time', '10:30:00')
            ->assertJsonPath('days', ['lunes', 'miercoles']);
    }

    public function test_no_se_elimina_una_clase_con_asistencia(): void
    {
        $schedule = Schedule::factory()->create(['semester_id' => $this->cycle->id]);
        $free = Schedule::factory()->create(['semester_id' => $this->cycle->id]);
        Attendance::factory()->create(['schedule_id' => $schedule->id]);

        $this->actingAs($this->admin)->deleteJson("/api/schedules/{$schedule->id}")->assertUnprocessable();
        $this->actingAs($this->admin)->deleteJson("/api/schedules/{$free->id}")->assertOk();
        $this->assertModelExists($schedule);
        $this->assertModelMissing($free);
    }

    public function test_solo_el_admin_gestiona_y_el_docente_ve_los_suyos(): void
    {
        $mine = Schedule::factory()->create(['teacher_id' => $this->teacher->id, 'semester_id' => $this->cycle->id]);
        Schedule::factory()->create(['semester_id' => $this->cycle->id]);

        $this->actingAs($this->teacher)->postJson('/api/schedules', $this->payload())->assertForbidden();
        $this->actingAs(User::factory()->coordinator()->create())->putJson("/api/schedules/{$mine->id}", ['end_time' => '11:00'])->assertForbidden();

        $this->actingAs($this->teacher)->getJson('/api/schedules')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $mine->id);
    }
}
