<?php

namespace App\Reports\Support;

use App\Models\Exam;
use App\Models\ExamResultCourse;
use Illuminate\Support\Collection;

/**
 * Desempeño por curso en un examen: promedio de correctas (aciertos),
 * incorrectas, en blanco y puntaje de cada curso, agrupado por estudiante,
 * aula, carrera o grupo. Solo las 60 preguntas que puntúan (el quechua de
 * desempate no tiene curso en el desglose).
 */
class CoursePerformance
{
    /**
     * Una fila por estudiante y curso.
     *
     * @param  ?Collection<int, int>  $studentIds  solo estos estudiantes (filtros del reporte)
     * @return Collection<int, array{student_id: int, group: ?string, career_id: ?int, course: array{id: int, code: string, name: string}, correct: int, wrong: int, blank: int, score: float}>
     */
    public function rows(Exam $exam, ?Collection $studentIds = null): Collection
    {
        return ExamResultCourse::query()
            ->join('exam_results', 'exam_results.id', '=', 'exam_result_courses.exam_result_id')
            ->join('courses', 'courses.id', '=', 'exam_result_courses.course_id')
            ->where('exam_results.exam_id', $exam->id)
            ->when($studentIds !== null, fn ($q) => $q->whereIn('exam_results.student_id', $studentIds))
            ->orderBy('courses.id')
            ->get([
                'exam_results.student_id', 'exam_results.group', 'exam_results.career_id',
                'courses.id as course_id', 'courses.code as course_code', 'courses.name as course_name',
                'exam_result_courses.correct', 'exam_result_courses.wrong', 'exam_result_courses.blank', 'exam_result_courses.score',
            ])
            ->map(fn ($r) => [
                'student_id' => (int) $r->student_id,
                'group' => $r->group,
                'career_id' => $r->career_id === null ? null : (int) $r->career_id,
                'course' => ['id' => (int) $r->course_id, 'code' => $r->course_code, 'name' => $r->course_name],
                'correct' => (int) $r->correct,
                'wrong' => (int) $r->wrong,
                'blank' => (int) $r->blank,
                'score' => (float) $r->score,
            ]);
    }

    /**
     * Promedios por (dimensión, curso).
     *
     * @param  callable(array): ?string  $dimension  p. ej. fn ($r) => $r['group']; null = sin agrupar
     * @return list<array{dimension: ?string, course: string, course_code: string, participants: int, avg_correct: float, avg_wrong: float, avg_blank: float, avg_score: float}>
     */
    public function aggregate(Collection $rows, ?callable $dimension = null): array
    {
        return $rows
            ->groupBy(fn ($r) => ($dimension ? (string) $dimension($r) : '').'|'.$r['course']['id'])
            ->map(function (Collection $group) use ($dimension) {
                $first = $group->first();

                return [
                    'dimension' => $dimension ? $dimension($first) : null,
                    'course' => $first['course']['name'],
                    'course_code' => $first['course']['code'],
                    'participants' => $group->count(),
                    'avg_correct' => round($group->avg('correct'), 2),
                    'avg_wrong' => round($group->avg('wrong'), 2),
                    'avg_blank' => round($group->avg('blank'), 2),
                    'avg_score' => round($group->avg('score'), 3),
                ];
            })
            ->sortBy(fn ($r) => [$r['dimension'] ?? '', $r['course_code']])
            ->values()
            ->all();
    }

    /**
     * Tabla ancha por estudiante: aciertos de cada curso en columnas.
     *
     * @return array{columns: array<string, string>, rows: array<int, array<string, int>>} student_id => [código de curso => correctas]
     */
    public function byStudent(Collection $rows): array
    {
        $courses = $rows->pluck('course')->unique('id')->sortBy('code')->values();

        return [
            'columns' => $courses->mapWithKeys(fn ($c) => [$c['code'] => $c['name']])->all(),
            'rows' => $rows->groupBy('student_id')
                ->map(fn (Collection $r) => $r->mapWithKeys(fn ($x) => [$x['course']['code'] => $x['correct']])->all())
                ->all(),
        ];
    }
}
