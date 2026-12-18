<?php

namespace App\Services\Exams;

use App\Models\Career;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamResult;
use App\Models\Semester;
use App\Models\SystemSetting;
use Illuminate\Support\Collection;

/**
 * Nota final del ciclo e ingreso por carrera (reglas oficiales del CEPRE UNAJMA).
 *
 * Nota final (final_score_policy):
 *  - promedio (por defecto): rindió ambos → promedio de los dos exámenes;
 *    solo rindió el segundo → la nota del segundo.
 *  - solo_segundo: la nota del segundo examen.
 *  - ponderado: final_score_weight_1 % del primero + final_score_weight_2 % del
 *    segundo; si solo rindió el segundo, la nota del segundo.
 *  En todas: sin segundo examen no hay nota final y no ingresa.
 *
 * Ingreso por carrera: se ordena por nota final y, si empatan, por aciertos en
 * las preguntas de quechua del segundo examen. Ingresan los mejores puestos
 * hasta cubrir las vacantes del ciclo, con nota final ≥ el mínimo (120). Si el
 * empate persiste en la última vacante, ingresan todos los empatados. Si nadie
 * llega al mínimo, no ingresa nadie en esa carrera.
 */
class FinalResults
{
    public const POLICIES = [
        'promedio' => 'Promedio de los dos exámenes (solo el segundo si no rindió el primero)',
        'solo_segundo' => 'Nota del segundo examen',
        'ponderado' => 'Promedio ponderado de los dos exámenes (solo el segundo si no rindió el primero)',
    ];

    public const DEFAULT_MIN_SCORE = 120;

    public const ADMITTED = 'INGRESÓ';

    public const NOT_ADMITTED = 'NO INGRESÓ';

    public function policy(): string
    {
        $policy = (string) SystemSetting::getValue('final_score_policy', 'promedio');

        return isset(self::POLICIES[$policy]) ? $policy : 'promedio';
    }

    /** Puntaje mínimo de ingreso: el del ciclo, o el general (120). */
    public function minScore(Semester $semester): float
    {
        return $semester->min_admission_score
            ?? (float) SystemSetting::getValue('admission_min_score', self::DEFAULT_MIN_SCORE);
    }

    public function finalScore(?float $first, ?float $second): ?float
    {
        if ($second === null) {
            return null; // sin segundo examen no ingresa
        }

        if ($first === null) {
            return $second;
        }

        return round(match ($this->policy()) {
            'solo_segundo' => $second,
            'ponderado' => ($first * $this->weight(1) + $second * $this->weight(2)) / ($this->weight(1) + $this->weight(2)),
            default => ($first + $second) / 2,
        }, 3);
    }

    /**
     * Notas finales y condición de cada estudiante matriculado en el ciclo.
     *
     * @return array{
     *   exams: array{1: ?Exam, 2: ?Exam}, min_score: float, policy: string,
     *   students: Collection<int, array>, careers: list<array{career: array, vacancies: int, admitted: int, tie_at_cutoff: bool}>
     * }
     */
    public function forSemester(Semester $semester, bool $publishedOnly = false): array
    {
        $exams = Exam::where('semester_id', $semester->id)
            ->whereIn('exam_number', [1, 2])
            ->when($publishedOnly, fn ($q) => $q->published())
            ->get()
            ->keyBy('exam_number');

        $results = fn (int $number) => $exams->has($number)
            ? ExamResult::where('exam_id', $exams[$number]->id)->get()->keyBy('student_id')
            : collect();
        [$first, $second] = [$results(1), $results(2)];

        $minScore = $this->minScore($semester);
        $vacancies = $semester->careers()->get()->mapWithKeys(fn (Career $c) => [$c->id => (int) $c->pivot->vacancies]);

        $students = Enrollment::with(['student:id,name,dni', 'career:id,code,name,group'])
            ->where('semester_id', $semester->id)
            ->where('status', 'approved')
            ->get()
            ->map(function (Enrollment $e) use ($first, $second) {
                $e1 = $first->get($e->student_id)?->score;
                $e2 = $second->get($e->student_id)?->score;

                return [
                    'student' => $e->student?->only(['id', 'name', 'dni']),
                    'enrollment_code' => $e->enrollment_code,
                    'career' => $e->career?->only(['id', 'code', 'name', 'group']),
                    'group' => $e->group ?? $e->career?->group,
                    'exam_1' => $e1,
                    'exam_2' => $e2,
                    'tiebreak_correct' => $second->get($e->student_id)?->tiebreak_correct,
                    'final_score' => $this->finalScore($e1, $e2),
                ];
            });

        $careers = [];
        $ranked = $students->groupBy(fn ($s) => $s['career']['id'] ?? 0)->flatMap(function (Collection $rows, $careerId) use ($vacancies, $minScore, &$careers) {
            $seats = $vacancies->get($careerId, 0);
            $rows = $this->rankInCareer($rows)->map(function (array $s) use ($seats, $minScore) {
                $admitted = $s['final_score'] !== null && $s['final_score'] >= $minScore && $s['rank_in_career'] <= $seats;

                return [...$s, 'admitted' => $admitted, 'condition' => $admitted ? self::ADMITTED : self::NOT_ADMITTED, 'reason' => $this->reason($s, $admitted, $minScore)];
            });

            if ($careerId) {
                $admittedCount = $rows->where('admitted', true)->count();
                $careers[] = ['career' => $rows->first()['career'], 'vacancies' => $seats, 'admitted' => $admittedCount, 'tie_at_cutoff' => $admittedCount > $seats];
            }

            return $rows;
        });

        usort($careers, fn ($a, $b) => [$a['career']['group'], $a['career']['name']] <=> [$b['career']['group'], $b['career']['name']]);

        return [
            'exams' => [1 => $exams->get(1), 2 => $exams->get(2)],
            'min_score' => $minScore,
            'policy' => $this->policy(),
            'students' => $ranked->sortBy(fn ($s) => [$s['career']['group'] ?? '', $s['career']['name'] ?? '', $s['rank_in_career'] ?? PHP_INT_MAX, $s['student']['name'] ?? ''])->values(),
            'careers' => $careers,
        ];
    }

    /**
     * Puesto en la carrera por nota final y, en empate, por aciertos en quechua.
     * Empates que persisten comparten puesto (1, 1, 3). Sin nota final, sin puesto.
     */
    private function rankInCareer(Collection $rows): Collection
    {
        // Mayor nota final primero; en empate, más aciertos en quechua.
        $withFinal = $rows->filter(fn ($s) => $s['final_score'] !== null)
            ->sort(fn ($a, $b) => [$b['final_score'], $b['tiebreak_correct'] ?? -1] <=> [$a['final_score'], $a['tiebreak_correct'] ?? -1])
            ->values();

        $previous = null;
        $rank = 0;
        $ranked = $withFinal->map(function (array $s, int $position) use (&$previous, &$rank) {
            $key = number_format($s['final_score'], 3, '.', '').'|'.($s['tiebreak_correct'] ?? -1);
            if ($key !== $previous) {
                $rank = $position + 1;
                $previous = $key;
            }

            return [...$s, 'rank_in_career' => $rank];
        });

        return $ranked->concat(
            $rows->filter(fn ($s) => $s['final_score'] === null)->map(fn ($s) => [...$s, 'rank_in_career' => null])
        );
    }

    private function reason(array $s, bool $admitted, float $minScore): ?string
    {
        return match (true) {
            $admitted => null,
            $s['exam_2'] === null => 'No rindió el segundo examen',
            $s['final_score'] < $minScore => 'Nota final menor a '.rtrim(rtrim(number_format($minScore, 3, '.', ''), '0'), '.'),
            default => 'Sin vacante',
        };
    }

    private function weight(int $exam): float
    {
        return (float) SystemSetting::getValue("final_score_weight_{$exam}", 50);
    }
}
