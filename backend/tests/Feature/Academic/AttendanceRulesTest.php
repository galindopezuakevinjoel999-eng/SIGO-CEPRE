<?php

namespace Tests\Feature\Academic;

use App\Models\Attendance;
use App\Models\Classroom;
use App\Models\Enrollment;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\SystemSetting;
use App\Models\User;
use App\Reports\Support\ReportFilters;
use App\Reports\Support\ReportQueries;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Reglas oficiales de asistencia:
 *  - Solo se toma asistencia en horarios de 2 horas o más (attendance_min_minutes).
 *  - % de faltas = faltas / sesiones programadas del ciclo (horarios del aula
 *    × días de clase entre el inicio y el fin de clases).
 *    20 % → en riesgo; 30 % → inhabilitado (no rinde el examen).
 *  - Sin fechas de clases ni matrícula con aula, se usan las sesiones registradas
 *    (las pruebas de la primera parte usan este caso).
 */
class AttendanceRulesTest extends TestCase
{
    use RefreshDatabase;

    private User $teacher;

    private User $student;

    private Semester $cycle;

    private Schedule $twoHours;

    protected function setUp(): void
    {
        parent::setUp();

        $this->teacher = User::factory()->teacher()->create();
        $this->student = User::factory()->student()->create(['student_status' => 'activo']);
        $this->cycle = Semester::factory()->active()->create();
        $this->twoHours = Schedule::factory()->for($this->cycle)->create(); // 08:00–10:00
    }

    private function record(Schedule $schedule, int $day, string $status)
    {
        return $this->actingAs($this->teacher)->postJson('/api/attendance', [
            'student_id' => $this->student->id,
            'schedule_id' => $schedule->id,
            'date' => sprintf('2026-09-%02d', $day),
            'status' => $status,
        ]);
    }

    /**
     * $sessions sesiones, con las $absences faltas al final. (Si la primera
     * sesión es una falta, 1 de 1 = 100 %: queda inhabilitado desde el inicio.)
     */
    private function sessions(int $absences, int $sessions): void
    {
        for ($day = 1; $day <= $sessions; $day++) {
            $this->record($this->twoHours, $day, $day > $sessions - $absences ? 'absent' : 'present')->assertCreated();
        }
    }

    private function studentStatus(): string
    {
        return $this->student->fresh()->student_status;
    }

    // ---------- Inhabilitación por porcentaje ----------

    public function test_con_30_por_ciento_de_faltas_queda_inhabilitado(): void
    {
        $this->sessions(absences: 3, sessions: 10);

        $this->assertSame('inhabilitado', $this->studentStatus());
        $this->assertSame(3, $this->student->fresh()->absence_count);
    }

    public function test_con_20_por_ciento_queda_en_riesgo(): void
    {
        $this->sessions(absences: 2, sessions: 10);

        $this->assertSame('en_riesgo', $this->studentStatus());
    }

    public function test_por_debajo_de_20_por_ciento_sigue_activo(): void
    {
        $this->sessions(absences: 1, sessions: 10);

        $this->assertSame('activo', $this->studentStatus());
    }

    public function test_las_tardanzas_no_son_faltas(): void
    {
        foreach (range(1, 10) as $day) {
            $this->record($this->twoHours, $day, 'late')->assertCreated();
        }

        $this->assertSame('activo', $this->studentStatus());
        $this->assertSame(0, $this->student->fresh()->absence_count);
    }

    public function test_los_porcentajes_son_configurables(): void
    {
        SystemSetting::setValue('absence_warning_percent', '40', 'decimal');
        SystemSetting::setValue('absence_max_percent', '50', 'decimal');

        $this->sessions(absences: 3, sessions: 10); // 30 %: con 40/50 sigue activo
        $this->assertSame('activo', $this->studentStatus());

        $this->record($this->twoHours, 11, 'absent')->assertCreated(); // 4/11 = 36,4 %
        $this->record($this->twoHours, 12, 'absent')->assertCreated(); // 5/12 = 41,7 % → en riesgo
        $this->assertSame('en_riesgo', $this->studentStatus());
    }

    public function test_al_eliminar_una_falta_se_recalcula(): void
    {
        $this->sessions(absences: 3, sessions: 10);
        $this->assertSame('inhabilitado', $this->studentStatus());

        $absence = Attendance::where('student_id', $this->student->id)->where('status', 'absent')->first();
        $this->actingAs($this->teacher)->deleteJson("/api/attendance/{$absence->id}")->assertOk();

        // 2 faltas de 9 sesiones = 22,2 %
        $this->assertSame('en_riesgo', $this->studentStatus());
    }

    public function test_el_cambio_de_estado_se_notifica_con_el_porcentaje(): void
    {
        $this->sessions(absences: 3, sessions: 10);

        $this->assertDatabaseHas('notifications_system', [
            'user_id' => $this->student->id,
            'type' => 'attendance_status',
            'message' => 'Tu estatus ha cambiado a inhabilitado: 3 faltas de 10 sesiones (30 %).',
        ]);
    }

    public function test_sin_programacion_se_usan_las_sesiones_registradas(): void
    {
        // Ciclo sin fechas de clases: 1 falta de 1 sesión registrada = 100 %.
        $this->record($this->twoHours, 1, 'absent')->assertCreated();
        $this->assertSame('inhabilitado', $this->studentStatus());

        foreach (range(2, 10) as $day) {
            $this->record($this->twoHours, $day, 'present')->assertCreated();
        }
        $this->assertSame('activo', $this->studentStatus()); // 1/10 = 10 %
    }

    // ---------- Sesiones programadas del ciclo ----------

    /**
     * Ciclo de 10 semanas (lunes 07/09 a viernes 13/11/2026) con dos bloques de
     * 2 horas en el aula del estudiante: lunes y miércoles + martes y jueves
     * = 4 sesiones por semana × 10 = 40 sesiones. Límite: 30 % = 12 faltas.
     * La tutoría de 1 hora del viernes no cuenta.
     *
     * @return array{0: Schedule, 1: Schedule}
     */
    private function tenWeekCycle(): array
    {
        $this->cycle->update(['classes_start' => '2026-09-07', 'classes_end' => '2026-11-13']);
        $classroom = Classroom::factory()->create();
        Enrollment::factory()->approved()->for($this->student, 'student')->create(['semester_id' => $this->cycle->id, 'classroom_id' => $classroom->id]);

        $schedule = fn (array $days, array $extra = []) => Schedule::factory()->for($this->cycle)->create(['classroom_id' => $classroom->id, 'days' => $days, ...$extra]);
        $schedule(['viernes'], ['start_time' => '10:00', 'end_time' => '11:00']);
        Schedule::factory()->for($this->cycle)->create(['days' => ['viernes']]); // otra aula: no cuenta

        return [$schedule(['lunes', 'miércoles']), $schedule(['martes', 'jueves'])];
    }

    /** $count faltas en días distintos del horario. */
    private function absences(Schedule $schedule, int $count): void
    {
        foreach (range(1, $count) as $day) {
            $this->record($schedule, $day, 'absent')->assertCreated();
        }
    }

    public function test_el_porcentaje_se_calcula_sobre_las_sesiones_programadas(): void
    {
        [$monWed] = $this->tenWeekCycle();

        $this->absences($monWed, 1);  // 1/40 = 2,5 %: una falta al inicio ya no inhabilita
        $this->assertSame('activo', $this->studentStatus());

    }

    public function test_en_riesgo_con_8_e_inhabilitado_con_12_faltas_de_40(): void
    {
        [$monWed, $tueThu] = $this->tenWeekCycle();

        $this->absences($monWed, 7);
        $this->assertSame('activo', $this->studentStatus());      // 7/40 = 17,5 %

        $this->absences($tueThu, 1);
        $this->assertSame('en_riesgo', $this->studentStatus());   // 8/40 = 20 %

        foreach (range(2, 4) as $day) {
            $this->record($tueThu, $day, 'absent')->assertCreated();
        }
        $this->assertSame('en_riesgo', $this->studentStatus());   // 11/40 = 27,5 %

        $this->record($tueThu, 5, 'absent')->assertCreated();
        $this->assertSame('inhabilitado', $this->studentStatus()); // 12/40 = 30 %

        $this->assertDatabaseHas('notifications_system', [
            'user_id' => $this->student->id,
            'message' => 'Tu estatus ha cambiado a inhabilitado: 12 faltas de 40 sesiones (30 %).',
        ]);
    }

    public function test_el_estudiante_ve_sus_faltas_y_el_limite(): void
    {
        [$monWed] = $this->tenWeekCycle();
        $this->absences($monWed, 3);

        $this->actingAs($this->student)->getJson('/api/me/attendance')
            ->assertOk()
            ->assertJson([
                'absences' => 3,
                'planned_sessions' => 40,
                'recorded_sessions' => 3,
                'sessions' => 40,
                'absence_limit' => 12,
                'absence_percent' => 7.5,
                'status' => 'activo',
                'max_percent' => 30,
            ]);

        $this->actingAs($this->teacher)->getJson('/api/me/attendance')->assertForbidden();
    }

    public function test_el_reporte_usa_las_sesiones_programadas(): void
    {
        [$monWed] = $this->tenWeekCycle();
        $this->absences($monWed, 2);

        $row = app(ReportQueries::class)->attendanceByStudent(new ReportFilters($this->cycle))->get($this->student->id);

        $this->assertSame(40, $row['planned']);
        $this->assertSame(5.0, $row['absence_percent']); // 2/40, no 2/2
        $this->assertSame('activo', $row['risk']);
    }

    // ---------- Horarios de 2 horas o más ----------

    public function test_un_horario_de_1_hora_no_toma_asistencia(): void
    {
        $oneHour = Schedule::factory()->oneHour()->for($this->cycle)->create();

        $this->record($oneHour, 1, 'absent')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['schedule_id' => 'En este horario no se toma asistencia: solo en horarios de 2 horas o más.']);

        $this->assertSame(0, Attendance::count());
    }

    public function test_asistencias_antiguas_en_horarios_cortos_no_cuentan_para_el_porcentaje(): void
    {
        // Registradas antes de esta regla (directo en la base): no cuentan.
        $oneHour = Schedule::factory()->oneHour()->for($this->cycle)->create();
        Attendance::factory()->absent()->count(5)->for($this->student, 'student')->for($oneHour)
            ->sequence(fn ($s) => ['date' => sprintf('2026-10-%02d', $s->index + 1)])->create();

        $this->sessions(absences: 1, sessions: 10); // solo cuenta este horario: 10 %

        $this->assertSame('activo', $this->studentStatus());
        $this->assertSame(1, $this->student->fresh()->absence_count);
    }

    public function test_la_duracion_minima_es_configurable(): void
    {
        SystemSetting::setValue('attendance_min_minutes', '60', 'integer');
        $oneHour = Schedule::factory()->oneHour()->for($this->cycle)->create();

        $this->record($oneHour, 1, 'present')->assertCreated();
    }

    public function test_un_horario_sin_horas_no_toma_asistencia(): void
    {
        $noTimes = Schedule::factory()->for($this->cycle)->create(['start_time' => null, 'end_time' => null]);

        $this->record($noTimes, 1, 'present')->assertUnprocessable()->assertJsonValidationErrors('schedule_id');
    }
}
