<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\Enrollment;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\SystemSetting;
use App\Models\User;
use Carbon\CarbonPeriod;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Reglas de asistencia del CEPRE UNAJMA.
 *
 *  - Solo se toma asistencia en horarios de attendance_min_minutes o más
 *    (120 = 2 horas). Los más cortos no generan asistencia ni cuentan.
 *  - Porcentaje de faltas = faltas / sesiones programadas del ciclo. Las
 *    sesiones programadas son, por cada horario del aula del estudiante que
 *    toma asistencia, los días de clase (sus días de la semana) entre
 *    classes_start y classes_end. Ej.: 9 bloques por semana × 10 semanas = 90
 *    sesiones → inhabilitado con 27 faltas.
 *      ≥ absence_warning_percent (20 %) → en riesgo
 *      ≥ absence_max_percent     (30 %) → inhabilitado: no puede rendir el examen.
 *  - Si el ciclo no tiene fechas de clases o el estudiante no tiene horarios,
 *    se usan las sesiones registradas. Si se registran más sesiones que las
 *    programadas (recuperaciones), se usan las registradas.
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

    /** Día ISO (1 = lunes) → nombre usado en schedules.days. */
    private const DAY_NAMES = [1 => 'lunes', 2 => 'martes', 3 => 'miercoles', 4 => 'jueves', 5 => 'viernes', 6 => 'sabado', 7 => 'domingo'];

    /** @var array<string, int> sesiones programadas por ciclo y aula/carrera */
    private array $plannedCache = [];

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
     * Sesiones programadas para la matrícula: cada horario del ciclo que toma
     * asistencia en su aula (o, sin aula, en su carrera) por cada día de clase.
     * 0 si el ciclo no tiene fechas de clases.
     */
    public function plannedSessions(Enrollment $enrollment): int
    {
        $semester = $enrollment->semester;
        if (! $semester?->classes_start || ! $semester->classes_end || $semester->classes_end->lt($semester->classes_start)) {
            return 0;
        }

        [$column, $value] = $enrollment->classroom_id ? ['classroom_id', $enrollment->classroom_id] : ['career_id', $enrollment->career_id];
        if (! $value) {
            return 0;
        }

        return $this->plannedCache["{$semester->id}:{$column}:{$value}"] ??= $this->countPlanned($semester, $column, $value);
    }

    /** Días de clase del horario normalizados ("Miércoles" → "miercoles"). @return list<string> */
    public static function scheduleDays(Schedule $schedule): array
    {
        return collect($schedule->days ?? [])
            ->map(fn ($day) => Str::lower(Str::ascii((string) $day)))
            ->unique()
            ->values()
            ->all();
    }

    /** ¿El horario tiene clase ese día de la semana? */
    public static function meetsOn(Schedule $schedule, \DateTimeInterface $date): bool
    {
        return in_array(self::DAY_NAMES[(int) $date->format('N')], self::scheduleDays($schedule), true);
    }

    private function countPlanned(Semester $semester, string $column, int $value): int
    {
        $weekdays = collect(CarbonPeriod::create($semester->classes_start, $semester->classes_end))
            ->countBy(fn ($date) => self::DAY_NAMES[$date->dayOfWeekIso]);

        return Schedule::where('semester_id', $semester->id)->where($column, $value)->get()
            ->filter(fn (Schedule $s) => $this->takesAttendance($s))
            ->sum(fn (Schedule $s) => collect(self::scheduleDays($s))->sum(fn ($day) => $weekdays[$day] ?? 0));
    }

    /**
     * Sesiones programadas de cada estudiante con matrícula aprobada en el ciclo.
     *
     * @return Collection<int, int> student_id => sesiones
     */
    public function plannedSessionsByStudent(Semester $semester): Collection
    {
        return Enrollment::with('semester')
            ->where('semester_id', $semester->id)
            ->where('status', 'approved')
            ->get()
            ->mapWithKeys(fn (Enrollment $e) => [$e->student_id => $this->plannedSessions($e)]);
    }

    /**
     * Base del porcentaje: las sesiones programadas, o las registradas si no
     * hay programación o se registraron más.
     */
    public static function sessionBase(int $planned, int $recorded): int
    {
        return max($planned, $recorded);
    }

    /** Faltas con las que se llega al límite (inhabilitado). Null sin sesiones programadas. */
    public function absenceLimit(int $planned): ?int
    {
        return $planned > 0 ? (int) ceil($planned * $this->maxPercent() / 100) : null;
    }

    /**
     * Situación de un estudiante en un ciclo.
     *
     * @return array{sessions: int, planned_sessions: int, recorded_sessions: int, absences: int, absence_limit: ?int, absence_percent: ?float, status: string}
     */
    public function standing(User $student, ?Semester $semester): array
    {
        if (! $semester) {
            return ['sessions' => 0, 'planned_sessions' => 0, 'recorded_sessions' => 0, 'absences' => 0, 'absence_limit' => null, 'absence_percent' => null, 'status' => self::STATUS_ACTIVE];
        }

        $records = Attendance::where('student_id', $student->id)
            ->whereIn('schedule_id', $this->attendanceScheduleIds($semester))
            ->selectRaw("count(*) as sessions, sum(case when status = 'absent' then 1 else 0 end) as absences")
            ->first();

        $enrollment = Enrollment::where('student_id', $student->id)
            ->where('semester_id', $semester->id)
            ->where('status', 'approved')
            ->first()
            ?->setRelation('semester', $semester);

        $recorded = (int) $records->sessions;
        $planned = $enrollment ? $this->plannedSessions($enrollment) : 0;
        $sessions = self::sessionBase($planned, $recorded);
        $absences = (int) $records->absences;
        $percent = self::percent($absences, $sessions);

        return [
            'sessions' => $sessions,
            'planned_sessions' => $planned,
            'recorded_sessions' => $recorded,
            'absences' => $absences,
            'absence_limit' => $this->absenceLimit($planned),
            'absence_percent' => $percent,
            'status' => $this->statusFor($percent),
        ];
    }
}
