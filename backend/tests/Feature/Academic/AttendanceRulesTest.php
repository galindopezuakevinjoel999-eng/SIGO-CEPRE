<?php

namespace Tests\Feature\Academic;

use App\Models\Attendance;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\SystemSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Reglas oficiales de asistencia:
 *  - Solo se toma asistencia en horarios de 2 horas o más (attendance_min_minutes).
 *  - % de faltas = faltas / sesiones registradas del ciclo.
 *    20 % → en riesgo; 30 % → inhabilitado (no rinde el examen).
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

    public function test_una_falta_en_la_primera_sesion_inhabilita_desde_el_inicio(): void
    {
        // Consecuencia directa de calcular sobre las sesiones registradas:
        // 1 falta de 1 sesión = 100 %. Se recupera al registrarse más sesiones.
        $this->record($this->twoHours, 1, 'absent')->assertCreated();
        $this->assertSame('inhabilitado', $this->studentStatus());

        foreach (range(2, 10) as $day) {
            $this->record($this->twoHours, $day, 'present')->assertCreated();
        }
        $this->assertSame('activo', $this->studentStatus()); // 1/10 = 10 %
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
