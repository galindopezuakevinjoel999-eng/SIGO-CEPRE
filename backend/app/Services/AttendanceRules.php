<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\SystemSetting;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Reglas de asistencia del CEPRE UNAJMA.
 *
 *  - Solo se toma asistencia en horarios de attendance_min_minutes o más
 *    (120 = 2 horas). Los más cortos no generan asistencia ni cuentan.
 *  - Porcentaje de faltas = faltas / sesiones con asistencia registrada del
 *    estudiante en el ciclo (solo horarios que toman asistencia).
 *      ≥ absence_warning_percent (20 %) → en riesgo
 *      ≥ absence_max_percent     (30 %) → inhabilitado: no puede rendir el examen.
 *  - Cada ciclo empieza de cero: solo cuentan los horarios de ese ciclo.
 */
class AttendanceRules
{
    public const STATUS_ACTIVE = 'activo';

    public const STATUS_AT_RISK = 'en_riesgo';

    public const STATUS_DISABLED = 'inhabilitado';

    public const DEFAULT_MIN_MINUTES = 120;

    public const DEFAULT_WARNING_PERCENT = 20;

    public const DEFAULT_MAX_PERCENT = 30;

    public function minMinutes(): int
    {
        return (int) SystemSetting::getValue('attendance_min_minutes', self::DEFAULT_MIN_MINUTES);
    }

    public function warningPercent(): float
    {
        return (float) SystemSetting::getValue('absence_warning_percent', self::DEFAULT_WARNING_PERCENT);
    }

    public function maxPercent(): float
    {
        return (float) SystemSetting::getValue('absence_max_percent', self::DEFAULT_MAX_PERCENT);
    }

    /** Duración del horario en minutos, o null si no tiene horas. */
    public function durationMinutes(Schedule $schedule): ?int
    {
        if (! $schedule->start_time || ! $schedule->end_time) {
            return null;
        }

        return (int) round((strtotime((string) $schedule->end_time) - strtotime((string) $schedule->start_time)) / 60);
    }

    public function takesAttendance(Schedule $schedule): bool
    {
        $minutes = $this->durationMinutes($schedule);

        return $minutes !== null && $minutes >= $this->minMinutes();
    }

    /** Horarios del ciclo que toman asistencia. @return Collection<int, int> */
    public function attendanceScheduleIds(Semester $semester): Collection
    {
        return Schedule::where('semester_id', $semester->id)
            ->get(['id', 'start_time', 'end_time'])
            ->filter(fn (Schedule $s) => $this->takesAttendance($s))
            ->pluck('id')
            ->values();
    }

    /** Estado según el porcentaje de faltas. Sin sesiones registradas, activo. */
    public function statusFor(?float $absencePercent): string
    {
        return match (true) {
            $absencePercent === null => self::STATUS_ACTIVE,
            $absencePercent >= $this->maxPercent() => self::STATUS_DISABLED,
            $absencePercent >= $this->warningPercent() => self::STATUS_AT_RISK,
            default => self::STATUS_ACTIVE,
        };
    }

    public static function percent(int $absences, int $sessions): ?float
    {
        return $sessions > 0 ? round($absences / $sessions * 100, 1) : null;
    }

    /**
     * Situación de un estudiante en un ciclo.
     *
     * @return array{sessions: int, absences: int, absence_percent: ?float, status: string}
     */
    public function standing(User $student, ?Semester $semester): array
    {
        if (! $semester) {
            return ['sessions' => 0, 'absences' => 0, 'absence_percent' => null, 'status' => self::STATUS_ACTIVE];
        }

        $records = Attendance::where('student_id', $student->id)
            ->whereIn('schedule_id', $this->attendanceScheduleIds($semester))
            ->selectRaw("count(*) as sessions, sum(case when status = 'absent' then 1 else 0 end) as absences")
            ->first();

        $sessions = (int) $records->sessions;
        $absences = (int) $records->absences;
        $percent = self::percent($absences, $sessions);

        return [
            'sessions' => $sessions,
            'absences' => $absences,
            'absence_percent' => $percent,
            'status' => $this->statusFor($percent),
        ];
    }
}
