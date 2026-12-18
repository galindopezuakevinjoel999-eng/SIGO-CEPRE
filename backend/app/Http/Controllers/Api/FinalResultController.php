<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Semester;
use App\Services\Exams\FinalResults;
use Illuminate\Support\Facades\Gate;

/** Notas finales del ciclo y condición de ingreso por carrera (administración y coordinación). */
class FinalResultController extends Controller
{
    public function show(Semester $semester, FinalResults $finalResults)
    {
        Gate::authorize('view-reports');

        $data = $finalResults->forSemester($semester);

        return response()->json([
            'semester' => $semester->only(['id', 'code', 'name']),
            'policy' => ['key' => $data['policy'], 'description' => FinalResults::POLICIES[$data['policy']]],
            'min_score' => $data['min_score'],
            'exams' => array_map(fn ($e) => $e?->only(['id', 'name', 'exam_number', 'status']), $data['exams']),
            'careers' => $data['careers'],
            'students' => $data['students'],
        ]);
    }
}
