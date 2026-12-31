<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\Enrollment;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Lista de asistencia de una clase: un horario en una fecha (RF26, RF27).
 *
 * Los estudiantes de un horario son los de matrícula aprobada en su ciclo
 * con la misma aula; si la matrícula no tiene aula, los de la misma carrera.
 * Es la misma relación con la que AttendanceRules cuenta las sesiones
 * programadas, así cada falta registrada aquí cae en la base correcta.
 */
class AttendanceSheet
{
    public function __construct(private AttendanceRules $rules) {}

    /** Admin: todas. Docente: solo las clases de sus horarios. */
    public function canEdit(User $user, Schedule $schedule): bool
    {
        return $user->isAdmin() || ($user->isDocente() && (int) $schedule->teacher_id === (int) $user->id);
    }

    /** Además de quienes editan, coordinación consulta todas. */
    public function canView(User $user, Schedule $schedule): bool
    {
        return $this->canEdit($user, $schedule) || $user->isCoordinador();
    }

    /**
     * Clases del ciclo activo en esa fecha que toman asistencia y que el
     * usuario puede ver, ordenadas por hora.
     *
     * @return Collection<int, Schedule>
     */
    public function sessionsOn(User $user, Semester $semester, Carbon $date): Collection
    {
        return Schedule::with(['course:id,code,name', 'classroom:id,number', 'career:id,code,name', 'teacher:id,name'])
            ->where('semester_id', $semester->id)
            ->when($user->isDocente(), fn ($q) => $q->where('teacher_id', $user->id))
            ->orderBy('start_time')
            ->get()
            ->filter(fn (Schedule $s) => $this->rules->takesAttendance($s) && AttendanceRules::meetsOn($s, $date) && $this->canView($user, $s))
            ->values();
    }

    /** Estudiantes del horario (matrícula aprobada), por nombre. @return Collection<int, Enrollment> */
    public function roster(Schedule $schedule): Collection
    {
        return Enrollment::with('student:id,name,dni,student_status,absence_count')
            ->where('semester_id', $schedule->semester_id)
            ->where('status', 'approved')
            ->where(function ($q) use ($schedule) {
                $q->when($schedule->classroom_id, fn ($c) => $c->where('classroom_id', $schedule->classroom_id), fn ($c) => $c->whereRaw('1 = 0'))
                    ->orWhere(fn ($c) => $c->whereNull('classroom_id')->where('career_id', $schedule->career_id));
            })
            ->get()
            ->sortBy(fn (Enrollment $e) => mb_strtolower($e->student?->name ?? ''))
            ->values();
    }

    /** Registros ya guardados de esa clase. @return Collection<int, Attendance> student_id => registro */
    public function records(Schedule $schedule, Carbon $date): Collection
    {
        return Attendance::where('schedule_id', $schedule->id)
            ->whereDate('date', $date->toDateString())
            ->get()
            ->keyBy('student_id');
    }

    /**
     * Por qué no se puede tomar asistencia de ese horario en esa fecha, o null
     * si se puede. Solo clases del ciclo activo, de 2 horas o más, en uno de
     * sus días, dentro del periodo de clases y no en el futuro.
     */
    public function problemWith(Schedule $schedule, Carbon $date): ?string
    {
        $semester = $schedule->semester;
        $day = $date->toDateString();
        $today = now(config('app.display_timezone'))->toDateString();

        return match (true) {
            ! $semester?->is_active => 'Solo se toma asistencia en clases del ciclo activo.',
            ! $this->rules->takesAttendance($schedule) => 'En este horario no se toma asistencia: solo en horarios de '.($this->rules->minMinutes() / 60).' horas o más.',
            ! AttendanceRules::meetsOn($schedule, $date) => 'Este horario no tiene clase ese día.',
            $day > $today => 'No se puede registrar asistencia de una fecha futura.',
            $semester->classes_start && $day < $semester->classes_start->toDateString() => 'La fecha es anterior al inicio de clases.',
            $semester->classes_end && $day > $semester->classes_end->toDateString() => 'La fecha es posterior al fin de clases.',
            default => null,
        };
    }

    /**
     * Guarda la lista completa en una transacción (crea o corrige cada
     * registro) y recalcula el estado de los estudiantes afectados.
     *
     * @param  list<array{student_id: int, status: string, remarks?: ?string}>  $entries
     * @return int registros guardados
     */
    public function save(User $recorder, Schedule $schedule, Carbon $date, array $entries): int
    {
        $students = DB::transaction(function () use ($recorder, $schedule, $date, $entries) {
            $existing = $this->records($schedule, $date);
            $changed = [];

            foreach ($entries as $entry) {
                $record = $existing->get($entry['student_id']) ?? new Attendance([
                    'student_id' => $entry['student_id'],
                    'schedule_id' => $schedule->id,
                    'date' => $date->toDateString(),
                ]);

                $record->fill([
                    'course_id' => $schedule->course_id,
                    'status' => $entry['status'],
                    'remarks' => $entry['remarks'] ?? null,
                    'recorded_by' => $recorder->id,
                ]);

                if (! $record->exists || $record->isDirty('status')) {
                    $changed[] = $entry['student_id'];
                }
                $record->save();
            }

            return $changed;
        });

        // Fuera de la transacción: notifica si el estado del estudiante cambia.
        User::whereIn('id', $students)->get()->each->refreshAttendanceStatus();

        return count($entries);
    }
}
