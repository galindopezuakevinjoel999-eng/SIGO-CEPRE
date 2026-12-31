<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Schedule;
use App\Models\Semester;
use App\Services\AttendanceRules;
use App\Services\AttendanceSheet;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Pasar lista por clase: el docente elige una de sus clases del día, marca a
 * todos sus estudiantes y guarda de una vez. Admin puede hacerlo en cualquier
 * clase; coordinación solo consulta.
 */
class AttendanceSheetController extends Controller
{
    public function __construct(private AttendanceSheet $sheet, private AttendanceRules $rules) {}

    /** GET /attendance/sessions?date=YYYY-MM-DD — clases de ese día (por defecto hoy). */
    public function sessions(Request $request)
    {
        $this->ensureStaff($request);
        $request->validate(['date' => ['sometimes', 'date_format:Y-m-d']]);

        $date = $this->date($request->input('date'));
        $semester = Semester::current();

        if (! $semester) {
            return response()->json(['date' => $date->toDateString(), 'semester' => null, 'sessions' => []]);
        }

        $sessions = $this->sheet->sessionsOn($request->user(), $semester, $date);
        $recorded = Attendance::whereIn('schedule_id', $sessions->pluck('id'))
            ->whereDate('date', $date->toDateString())
            ->selectRaw('schedule_id, count(*) as total')
            ->groupBy('schedule_id')
            ->pluck('total', 'schedule_id');

        return response()->json([
            'date' => $date->toDateString(),
            'semester' => $semester->only(['id', 'code', 'name', 'classes_start', 'classes_end']),
            'sessions' => $sessions->map(fn (Schedule $s) => [
                ...$this->scheduleData($s),
                'students' => $this->sheet->roster($s)->count(),
                'recorded' => (int) ($recorded[$s->id] ?? 0),
                'can_edit' => $this->sheet->canEdit($request->user(), $s),
                'problem' => $this->sheet->problemWith($s, $date),
            ])->values(),
        ]);
    }

    /** GET /attendance/sheet?schedule_id=&date= — estudiantes de la clase con lo ya registrado. */
    public function show(Request $request)
    {
        $this->ensureStaff($request);
        $data = $request->validate([
            'schedule_id' => ['required', 'integer', 'exists:schedules,id'],
            'date' => ['required', 'date_format:Y-m-d'],
        ]);

        $schedule = Schedule::with(['course:id,code,name', 'classroom:id,number', 'career:id,code,name', 'teacher:id,name', 'semester'])->findOrFail($data['schedule_id']);
        abort_unless($this->sheet->canView($request->user(), $schedule), 403, 'No tienes acceso a esta clase.');

        $date = $this->date($data['date']);
        $records = $this->sheet->records($schedule, $date);

        return response()->json([
            'date' => $date->toDateString(),
            'schedule' => $this->scheduleData($schedule),
            'can_edit' => $this->sheet->canEdit($request->user(), $schedule),
            'problem' => $this->sheet->problemWith($schedule, $date),
            'students' => $this->sheet->roster($schedule)->map(function ($enrollment) use ($records) {
                $record = $records->get($enrollment->student_id);

                return [
                    'student_id' => $enrollment->student_id,
                    'name' => $enrollment->student?->name,
                    'dni' => $enrollment->student?->dni,
                    'enrollment_code' => $enrollment->enrollment_code,
                    'student_status' => $enrollment->student?->student_status,
                    'absences' => (int) ($enrollment->student?->absence_count ?? 0),
                    'attendance' => $record ? ['id' => $record->id, 'status' => $record->status, 'remarks' => $record->remarks] : null,
                ];
            })->values(),
        ]);
    }

    /** PUT /attendance/sheet — guarda la lista de la clase (crea o corrige). */
    public function update(Request $request)
    {
        $this->ensureStaff($request);
        $data = $request->validate([
            'schedule_id' => ['required', 'integer', 'exists:schedules,id'],
            'date' => ['required', 'date_format:Y-m-d'],
            'records' => ['required', 'array', 'min:1'],
            'records.*.student_id' => ['required', 'integer', 'distinct'],
            'records.*.status' => ['required', Rule::in(['present', 'late', 'absent'])],
            'records.*.remarks' => ['nullable', 'string', 'max:255'],
        ], [
            'records.required' => 'Marca la asistencia de al menos un estudiante.',
        ]);

        $schedule = Schedule::with('semester')->findOrFail($data['schedule_id']);
        abort_unless($this->sheet->canEdit($request->user(), $schedule), 403, 'Solo el docente de la clase o administración pueden registrar su asistencia.');

        $date = $this->date($data['date']);
        if ($problem = $this->sheet->problemWith($schedule, $date)) {
            throw ValidationException::withMessages(['date' => $problem]);
        }

        $roster = $this->sheet->roster($schedule)->pluck('student_id')->all();
        $outsiders = array_diff(array_column($data['records'], 'student_id'), $roster);
        if ($outsiders !== []) {
            throw ValidationException::withMessages(['records' => 'Hay estudiantes que no pertenecen a esta clase.']);
        }

        $saved = $this->sheet->save($request->user(), $schedule, $date, $data['records']);

        $noun = $saved === 1 ? 'estudiante' : 'estudiantes';

        return response()->json(['saved' => $saved, 'message' => "Asistencia guardada: {$saved} {$noun}."]);
    }

    private function ensureStaff(Request $request): void
    {
        abort_unless($request->user()->isStaff(), 403, 'Solo para docentes, coordinación y administración.');
    }

    /** La fecha en la hora de Lima (hoy si no se indica). */
    private function date(?string $value): Carbon
    {
        $zone = config('app.display_timezone');

        return $value ? Carbon::createFromFormat('Y-m-d', $value, $zone)->startOfDay() : now($zone)->startOfDay();
    }

    private function scheduleData(Schedule $s): array
    {
        return [
            'id' => $s->id,
            'days' => AttendanceRules::scheduleDays($s),
            'start_time' => $s->start_time,
            'end_time' => $s->end_time,
            'course' => $s->course?->only(['id', 'code', 'name']),
            'classroom' => $s->classroom?->only(['id', 'number']),
            'career' => $s->career?->only(['id', 'code', 'name']),
            'teacher' => $s->teacher?->only(['id', 'name']),
        ];
    }
}
