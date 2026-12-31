<?php

namespace Tests\Feature\Academic;

use App\Models\Attendance;
use App\Models\Career;
use App\Models\Classroom;
use App\Models\Enrollment;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Pasar lista por clase: /api/attendance/sessions y /api/attendance/sheet. */
class AttendanceSheetTest extends TestCase
{
    use RefreshDatabase;

    private const WEDNESDAY = '2026-09-09';

    private User $teacher;

    private Schedule $schedule;

    /** @var array<string, User> */
    private array $students = [];

    protected function setUp(): void
    {
        parent::setUp();

        // Miércoles 9 de septiembre de 2026, 3 p. m. en Lima.
        $this->travelTo(now()->setDate(2026, 9, 9)->setTime(20, 0));

        $cycle = Semester::factory()->active()->create(['classes_start' => '2026-09-07', 'classes_end' => '2026-11-13']);
        $career = Career::factory()->create();
        $room = Classroom::factory()->create();
        $this->teacher = User::factory()->teacher()->create();
        $this->schedule = Schedule::factory()->create([
            'semester_id' => $cycle->id, 'career_id' => $career->id, 'classroom_id' => $room->id,
            'teacher_id' => $this->teacher->id, 'days' => ['Lunes', 'Miércoles'],
        ]);

        $enroll = function (string $name, array $attributes) use ($cycle, $career) {
            $student = User::factory()->student()->create(['name' => $name, 'student_status' => 'activo']);
            Enrollment::factory()->approved()->create(['student_id' => $student->id, 'semester_id' => $cycle->id, 'career_id' => $career->id, ...$attributes]);

            return $this->students[$name] = $student;
        };

        $enroll('Carla Ruiz', ['classroom_id' => $room->id]);
        $enroll('Ana Quispe', ['classroom_id' => $room->id]);
        $enroll('Beto Sin Aula', ['classroom_id' => null]);               // misma carrera, sin aula: entra
        $enroll('Pendiente', ['classroom_id' => $room->id, 'status' => 'pending']);
        $enroll('Otra Aula', ['classroom_id' => Classroom::factory()->create()->id]);
    }

    private function sheet(?User $user = null, string $date = self::WEDNESDAY)
    {
        return $this->actingAs($user ?? $this->teacher)->getJson("/api/attendance/sheet?schedule_id={$this->schedule->id}&date={$date}");
    }

    private function save(array $statuses, ?User $user = null, string $date = self::WEDNESDAY)
    {
        $records = collect($statuses)->map(fn ($status, $name) => ['student_id' => $this->students[$name]->id, 'status' => $status])->values()->all();

        return $this->actingAs($user ?? $this->teacher)->putJson('/api/attendance/sheet', [
            'schedule_id' => $this->schedule->id, 'date' => $date, 'records' => $records,
        ]);
    }

    public function test_clases_del_dia_del_docente(): void
    {
        Schedule::factory()->create(['semester_id' => $this->schedule->semester_id, 'days' => ['miercoles']]); // de otro docente
        Schedule::factory()->oneHour()->create(['semester_id' => $this->schedule->semester_id, 'teacher_id' => $this->teacher->id, 'days' => ['miercoles']]);

        $this->actingAs($this->teacher)->getJson('/api/attendance/sessions?date='.self::WEDNESDAY)
            ->assertOk()
            ->assertJsonCount(1, 'sessions')
            ->assertJsonPath('sessions.0.id', $this->schedule->id)
            ->assertJsonPath('sessions.0.students', 3)
            ->assertJsonPath('sessions.0.recorded', 0)
            ->assertJsonPath('sessions.0.can_edit', true)
            ->assertJsonPath('sessions.0.problem', null);

        // Martes: el horario es lunes y miércoles.
        $this->actingAs($this->teacher)->getJson('/api/attendance/sessions?date=2026-09-08')->assertJsonCount(0, 'sessions');

        // Sin fecha: hoy (miércoles en Lima). Admin ve las dos de 2 horas.
        $this->actingAs(User::factory()->admin()->create())->getJson('/api/attendance/sessions')
            ->assertJsonPath('date', self::WEDNESDAY)
            ->assertJsonCount(2, 'sessions');
    }

    public function test_lista_con_los_estudiantes_de_la_clase_por_nombre(): void
    {
        $this->sheet()
            ->assertOk()
            ->assertJsonPath('can_edit', true)
            ->assertJsonPath('problem', null)
            ->assertJsonPath('students.*.name', ['Ana Quispe', 'Beto Sin Aula', 'Carla Ruiz'])
            ->assertJsonPath('students.0.attendance', null);
    }

    public function test_guarda_corrige_sin_duplicar_y_recalcula_faltas(): void
    {
        $this->save(['Ana Quispe' => 'present', 'Beto Sin Aula' => 'absent', 'Carla Ruiz' => 'late'])
            ->assertOk()
            ->assertJsonPath('saved', 3);

        $this->assertSame(1, $this->students['Beto Sin Aula']->fresh()->absence_count);

        // Corrección: Beto sí vino, Ana faltó.
        $this->save(['Ana Quispe' => 'absent', 'Beto Sin Aula' => 'present', 'Carla Ruiz' => 'late'])->assertOk();

        $this->assertSame(3, Attendance::count());
        $this->assertSame(0, $this->students['Beto Sin Aula']->fresh()->absence_count);
        $this->assertSame(1, $this->students['Ana Quispe']->fresh()->absence_count);
        $this->assertSame($this->teacher->id, Attendance::first()->recorded_by);
        $this->assertSame($this->schedule->course_id, Attendance::first()->course_id);

        $this->sheet()->assertJsonPath('students.0.attendance.status', 'absent');
        $this->actingAs($this->teacher)->getJson('/api/attendance/sessions?date='.self::WEDNESDAY)->assertJsonPath('sessions.0.recorded', 3);
    }

    public function test_fechas_no_validas(): void
    {
        $this->save(['Ana Quispe' => 'present'], date: '2026-09-08')->assertJsonValidationErrors(['date' => 'no tiene clase ese día']);
        $this->save(['Ana Quispe' => 'present'], date: '2026-09-14')->assertJsonValidationErrors(['date' => 'fecha futura']);
        $this->save(['Ana Quispe' => 'present'], date: '2026-08-31')->assertJsonValidationErrors(['date' => 'anterior al inicio de clases']);
        $this->sheet(date: '2026-09-14')->assertOk()->assertJsonPath('problem', 'No se puede registrar asistencia de una fecha futura.');
        $this->assertSame(0, Attendance::count());
    }

    public function test_solo_estudiantes_de_la_clase(): void
    {
        $this->save(['Ana Quispe' => 'present', 'Otra Aula' => 'absent'])->assertJsonValidationErrors('records');
        $this->save(['Pendiente' => 'absent'])->assertJsonValidationErrors('records');
        $this->assertSame(0, Attendance::count());
    }

    public function test_permisos(): void
    {
        $otherTeacher = User::factory()->teacher()->create();
        $coordinator = User::factory()->coordinator()->create();
        $admin = User::factory()->admin()->create();

        $this->sheet($otherTeacher)->assertForbidden();
        $this->save(['Ana Quispe' => 'present'], $otherTeacher)->assertForbidden();

        $this->sheet($coordinator)->assertOk()->assertJsonPath('can_edit', false);
        $this->save(['Ana Quispe' => 'present'], $coordinator)->assertForbidden();

        $this->sheet($this->students['Ana Quispe'])->assertForbidden();
        $this->actingAs($this->students['Ana Quispe'])->getJson('/api/attendance/sessions')->assertForbidden();

        $this->save(['Ana Quispe' => 'present'], $admin)->assertOk();
    }
}
