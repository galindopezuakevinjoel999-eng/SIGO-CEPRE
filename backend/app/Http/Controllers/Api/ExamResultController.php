<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Exam;
use App\Models\ExamResult;
use App\Models\Semester;
use App\Services\Exams\FinalResults;
use Illuminate\Http\Request;

/** Resultados del propio estudiante (RF33, RF34). */
class ExamResultController extends Controller
{
    /**
     * Historial de notas por semestre: solo exámenes publicados.
     * ?semester_id= filtra un semestre.
     */
    public function mine(Request $request, FinalResults $finalResults)
    {
        $request->validate(['semester_id' => ['sometimes', 'integer', 'exists:semesters,id']]);

        $results = ExamResult::query()
            ->where('student_id', $request->user()->id)
            ->whereHas('exam', fn ($q) => $q->published()
                ->when($request->filled('semester_id'), fn ($e) => $e->where('semester_id', $request->integer('semester_id'))))
            ->with(['exam.semester:id,code,name,year,cycle', 'courses.course:id,code,name'])
            ->get();

        // Participantes por examen y grupo, para mostrar "puesto 3 de 120".
        $examIds = $results->pluck('exam_id')->unique();
        $participants = ExamResult::whereIn('exam_id', $examIds)->selectRaw('exam_id, count(*) as total')->groupBy('exam_id')->pluck('total', 'exam_id');
        $inGroup = ExamResult::whereIn('exam_id', $examIds)->whereNotNull('group')
            ->select('exam_id', 'group')->selectRaw('count(*) as total')->groupBy('exam_id', 'group')->get()
            ->mapWithKeys(fn ($row) => ["{$row->exam_id}-{$row->group}" => (int) $row->total]);

        $history = $results
            ->sortByDesc(fn (ExamResult $r) => [$r->exam->semester?->year, $r->exam->semester?->cycle, $r->exam->date?->timestamp])
            ->groupBy(fn (ExamResult $r) => $r->exam->semester_id ?? 0)
            ->map(fn ($semesterResults) => [
                'semester' => $semesterResults->first()->exam->semester?->only(['id', 'code', 'name']),
                'average_score' => round($semesterResults->avg('score'), 3),
                'final' => $this->finalFor($request->user()->id, $semesterResults->first()->exam->semester, $finalResults),
                'results' => $semesterResults->sortByDesc(fn ($r) => $r->exam->date?->timestamp)->values()->map(fn (ExamResult $r) => [
                    'exam' => $r->exam->only(['id', 'name', 'exam_number', 'date', 'total_questions']),
                    'correct' => $r->correct,
                    'wrong' => $r->wrong,
                    'blank' => $r->blank,
                    'score' => $r->score,
                    'rank' => $r->rank,
                    'participants' => (int) ($participants[$r->exam_id] ?? 0),
                    'group' => $r->group,
                    'rank_in_group' => $r->rank_in_group,
                    'group_participants' => $r->group ? ($inGroup["{$r->exam_id}-{$r->group}"] ?? 0) : null,
                    'rank_in_career' => $r->rank_in_career,
                    'courses' => $r->courses->map(fn ($c) => [
                        'course' => $c->course?->only(['code', 'name']),
                        'correct' => $c->correct, 'wrong' => $c->wrong, 'blank' => $c->blank, 'score' => $c->score,
                    ])->values(),
                ]),
            ])
            ->values();

        return response()->json($history);
    }

    /**
     * Nota final y condición del ciclo, solo cuando el segundo examen está
     * publicado (antes no hay nota final oficial).
     */
    private function finalFor(int $studentId, ?Semester $semester, FinalResults $finalResults): ?array
    {
        if (! $semester) {
            return null;
        }

        // El ciclo llega con columnas parciales: se recarga completo (puntaje mínimo, vacantes).
        $data = $finalResults->forSemester(Semester::findOrFail($semester->id), publishedOnly: true);

        if (! $data['exams'][2]) {
            return null;
        }

        $mine = $data['students']->firstWhere('student.id', $studentId);

        return $mine ? [
            'exam_1' => $mine['exam_1'],
            'exam_2' => $mine['exam_2'],
            'final_score' => $mine['final_score'],
            'rank_in_career' => $mine['rank_in_career'],
            'condition' => $mine['condition'],
            'reason' => $mine['reason'],
        ] : null;
    }
}
