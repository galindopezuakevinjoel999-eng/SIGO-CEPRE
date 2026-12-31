<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Schedule;
use App\Http\Requests\ScheduleRequest;
use Illuminate\Http\Request;

class ScheduleController extends Controller
{
    private const RELATIONS = ['course:id,code,name', 'teacher:id,name', 'career:id,code,name,group', 'classroom:id,number,name', 'semester:id,code,name'];

    public function index(Request $request)
    {
        $query = Schedule::with(self::RELATIONS);

        // El docente solo ve sus propias clases.
        if ($request->user()->isDocente()) {
            $query->where('teacher_id', $request->user()->id);
        }

        foreach (['career_id', 'classroom_id', 'semester_id', 'teacher_id', 'course_id'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, $request->integer($filter));
            }
        }

        return response()->json($query->orderBy('start_time')->paginate(20));
    }

    public function store(ScheduleRequest $request)
    {
        $schedule = Schedule::create($request->scheduleData());

        return response()->json($schedule->load(self::RELATIONS), 201);
    }

    public function show(Schedule $schedule)
    {
        return response()->json($schedule->load(self::RELATIONS));
    }

    public function update(ScheduleRequest $request, Schedule $schedule)
    {
        $schedule->update($request->scheduleData());

        return response()->json($schedule->load(self::RELATIONS));
    }

    public function destroy(Request $request, Schedule $schedule)
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        // Las faltas registradas cuentan para el estado del estudiante: no se pierden.
        if ($schedule->attendances()->exists()) {
            return response()->json(['message' => 'Esta clase ya tiene asistencia registrada: no se puede eliminar. Puedes cambiar su docente, aula u horario.'], 422);
        }

        $schedule->delete();

        return response()->json(['success' => true]);
    }
}
