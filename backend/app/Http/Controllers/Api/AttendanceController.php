<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\User;
use App\Services\AttendanceRules;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class AttendanceController extends Controller
{
    public function index(Request $request)
    {
        $query = Attendance::with(['course:id,code,name', 'schedule:id,start_time,end_time'])
            ->orderByDesc('date')
            ->orderByDesc('id');

        if ($request->user()->isEstudiante()) {
            $query->where('student_id', $request->user()->id);
        }

        return response()->json($query->paginate(20));
    }

    /**
     * Situación de asistencia del estudiante en el ciclo activo: faltas,
     * sesiones programadas, faltas con las que queda inhabilitado y estado.
     */
    public function mine(Request $request, AttendanceRules $rules)
    {
        abort_unless($request->user()->isEstudiante(), 403, 'Solo para estudiantes.');

        return response()->json([
            ...$rules->standing($request->user(), Semester::current()),
            'warning_percent' => $rules->warningPercent(),
            'max_percent' => $rules->maxPercent(),
        ]);
    }

    public function store(Request $request)
    {
        if (! $request->user()->isAdmin() && ! $request->user()->isDocente()) {
            return response()->json(['message' => 'Solo docentes y administradores pueden registrar asistencias'], 403);
        }

        $data = $request->validate([
            'student_id' => ['required', 'exists:users,id'],
            'course_id' => ['nullable', 'exists:courses,id'],
            // Obligatorio: el horario define el semestre de la falta, y solo
            // cuentan las del semestre activo (User::refreshAttendanceStatus()).
            // Solo horarios de 2 horas o más (attendance_min_minutes) toman asistencia.
            'schedule_id' => ['bail', 'required', 'exists:schedules,id', $this->takesAttendanceRule()],
            // Un registro por estudiante, horario y día (índice único en la tabla).
            // whereDate compara solo el día, en MySQL y en SQLite.
            'date' => ['bail', 'required', 'date', function (string $attribute, mixed $value, Closure $fail) use ($request) {
                $exists = Attendance::where('student_id', $request->input('student_id'))
                    ->where('schedule_id', $request->input('schedule_id'))
                    ->whereDate('date', Carbon::parse($value)->toDateString())
                    ->exists();

                if ($exists) {
                    $fail('Ya se registró la asistencia de este estudiante en este horario y fecha.');
                }
            }],
            'status' => ['required', 'in:present,absent,late'],
            'remarks' => ['nullable', 'string'],
        ]);

        // Si se indica el horario, el curso se toma de él.
        if (empty($data['course_id'])) {
            $data['course_id'] = Schedule::find($data['schedule_id'])?->course_id;
        }
        $data['recorded_by'] = $request->user()->id;

        $attendance = Attendance::create($data);
        $this->syncStudentAttendanceStatus($attendance->student);

        return response()->json($attendance, 201);
    }

    public function show(Request $request, Attendance $attendance)
    {
        if (! $request->user()->isAdmin() && $attendance->student_id !== $request->user()->id) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        return response()->json($attendance);
    }

    public function update(Request $request, Attendance $attendance)
    {
        if (! $request->user()->isAdmin() && ! $request->user()->isDocente()) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $data = $request->validate([
            'student_id' => ['nullable', 'exists:users,id'],
            'course_id' => ['nullable', 'exists:courses,id'],
            'schedule_id' => ['bail', 'sometimes', 'exists:schedules,id', $this->takesAttendanceRule()], // se puede cambiar, no vaciar
            'date' => ['nullable', 'date'],
            'status' => ['nullable', 'in:present,absent,late'],
            'remarks' => ['nullable', 'string'],
        ]);

        $attendance->update($data);
        $this->syncStudentAttendanceStatus($attendance->student);

        return response()->json($attendance);
    }

    public function destroy(Request $request, Attendance $attendance)
    {
        if (! $request->user()->isAdmin() && ! $request->user()->isDocente()) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $attendance->delete();

        $this->syncStudentAttendanceStatus($attendance->student);

        return response()->json(['success' => true]);
    }

    /** El horario debe durar al menos attendance_min_minutes (2 horas). */
    private function takesAttendanceRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) {
            $rules = app(AttendanceRules::class);

            if (! $rules->takesAttendance(Schedule::find($value))) {
                $fail('En este horario no se toma asistencia: solo en horarios de '.($rules->minMinutes() / 60).' horas o más.');
            }
        };
    }

    /**
     * Recalcula el estado del estudiante con el % de faltas del ciclo
     * (AttendanceRules); la regla vive en User::refreshAttendanceStatus().
     */
    private function syncStudentAttendanceStatus(User $student): void
    {
        $student->refreshAttendanceStatus();
    }
}
