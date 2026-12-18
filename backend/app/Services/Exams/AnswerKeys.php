<?php

namespace App\Services\Exams;

use App\Models\Career;
use App\Models\Course;
use App\Models\Exam;
use App\Models\ExamAnswerKey;
use Illuminate\Support\Facades\DB;

/**
 * Claves de un examen por grupo (A, B, C) y tema (P, Q, R, S, T).
 *
 * Cada clave tiene todas las preguntas del examen (60, o 62 en el segundo):
 * letra correcta A–E y curso. El curso es obligatorio en 1–60 y opcional en
 * las preguntas de quechua (61–62), que solo desempatan.
 */
class AnswerKeys
{
    /**
     * Valida y normaliza una clave completa.
     *
     * @param  list<array{question: mixed, answer: mixed, course: mixed}>  $rows
     * @return array{errors: list<string>, key: array<int, array{answer: string, course_id: ?int}>}
     */
    public function validate(Exam $exam, array $rows): array
    {
        $errors = [];
        $key = [];
        $total = $exam->questionCount();
        $tiebreak = $exam->tiebreakQuestions();
        $courses = Course::get(['id', 'code', 'name']);

        foreach ($rows as $position => $row) {
            $where = 'Fila '.($position + 1);
            $question = filter_var($row['question'] ?? null, FILTER_VALIDATE_INT);
            $answer = strtoupper(trim((string) ($row['answer'] ?? '')));
            $courseRef = trim((string) ($row['course'] ?? ''));

            if ($question === false || $question < 1 || $question > $total) {
                $errors[] = "{$where}: la pregunta debe ser un número de 1 a {$total}.";

                continue;
            }

            if (isset($key[$question])) {
                $errors[] = "La pregunta {$question} está repetida.";

                continue;
            }

            if (! in_array($answer, Exam::ANSWERS, true)) {
                $errors[] = "Pregunta {$question}: la clave debe ser A, B, C, D o E.";
            }

            $course = $courseRef === '' ? null : $courses->first(fn (Course $c) => strcasecmp($c->code, $courseRef) === 0 || (string) $c->id === $courseRef || strcasecmp($c->name, $courseRef) === 0);

            if ($courseRef !== '' && ! $course) {
                $errors[] = "Pregunta {$question}: el curso \"{$courseRef}\" no existe.";
            } elseif (! $course && ! in_array($question, $tiebreak, true)) {
                $errors[] = "Pregunta {$question}: indica el curso.";
            }

            $key[$question] = ['answer' => $answer, 'course_id' => $course?->id];
        }

        $missing = array_diff(range(1, $total), array_keys($key));
        if ($missing) {
            $errors[] = 'Faltan preguntas en la clave: '.$this->ranges($missing)." (el examen tiene {$total}).";
        }

        ksort($key);

        return ['errors' => $errors, 'key' => $key];
    }

    /** Reemplaza la clave del grupo y tema. */
    public function save(Exam $exam, string $group, string $theme, array $key): void
    {
        DB::transaction(function () use ($exam, $group, $theme, $key) {
            $exam->answerKeys()->where('group', $group)->where('theme', $theme)->delete();

            $now = now();
            ExamAnswerKey::insert(array_map(fn ($question, $k) => [
                'exam_id' => $exam->id, 'group' => $group, 'theme' => $theme, 'question' => $question,
                'answer' => $k['answer'], 'course_id' => $k['course_id'], 'created_at' => $now, 'updated_at' => $now,
            ], array_keys($key), $key));
        });
    }

    /**
     * Claves completas del examen, para calificar.
     *
     * @return array<string, array<int, array{answer: string, course_id: ?int}>> "A-P" => pregunta => clave
     */
    public function completeKeys(Exam $exam): array
    {
        return $exam->answerKeys()->get()
            ->groupBy(fn (ExamAnswerKey $k) => "{$k->group}-{$k->theme}")
            ->filter(fn ($keys) => $keys->count() === $exam->questionCount())
            ->map(fn ($keys) => $keys->mapWithKeys(fn (ExamAnswerKey $k) => [$k->question => ['answer' => $k->answer, 'course_id' => $k->course_id]])->all())
            ->all();
    }

    /** Resumen de qué claves están cargadas: grupo × tema. */
    public function summary(Exam $exam): array
    {
        $counts = $exam->answerKeys()->select('group as key_group', 'theme')->selectRaw('count(*) as total')
            ->groupBy('group', 'theme')->get()
            ->mapWithKeys(fn ($r) => ["{$r->key_group}-{$r->theme}" => (int) $r->total]);

        $summary = [];
        foreach (array_keys(Career::GROUPS) as $group) {
            foreach (Exam::THEMES as $theme) {
                $questions = $counts["{$group}-{$theme}"] ?? 0;
                $summary[] = ['group' => $group, 'theme' => $theme, 'questions' => $questions, 'complete' => $questions === $exam->questionCount()];
            }
        }

        return $summary;
    }

    /** CSV pregunta,clave,curso → filas para validate(). */
    public function parseCsv(string $path): array
    {
        $lines = array_values(array_filter(TextFile::lines($path), fn ($l) => trim($l) !== ''));

        if (! $lines) {
            throw new InvalidResultFile('El archivo de la clave está vacío.');
        }

        $delimiter = substr_count($lines[0], ';') > substr_count($lines[0], ',') ? ';' : ',';
        $header = array_map(fn ($h) => strtolower(trim($h)), str_getcsv(array_shift($lines), $delimiter, '"', ''));
        $columns = ['question' => array_search('pregunta', $header, true), 'answer' => array_search('clave', $header, true), 'course' => array_search('curso', $header, true)];

        if (in_array(false, $columns, true)) {
            throw new InvalidResultFile('El CSV de la clave debe tener las columnas: pregunta,clave,curso.');
        }

        return array_map(function (string $line) use ($delimiter, $columns) {
            $fields = str_getcsv($line, $delimiter, '"', '');

            return array_map(fn (int $i) => $fields[$i] ?? null, $columns);
        }, $lines);
    }

    /** [1, 2, 3, 7] → "1–3, 7" */
    private function ranges(array $numbers): string
    {
        sort($numbers);
        $ranges = [];
        $start = $prev = array_shift($numbers);

        foreach ([...$numbers, null] as $n) {
            if ($n === $prev + 1) {
                $prev = $n;

                continue;
            }
            $ranges[] = $start === $prev ? (string) $start : "{$start}–{$prev}";
            $start = $prev = $n;
        }

        return implode(', ', $ranges);
    }
}
