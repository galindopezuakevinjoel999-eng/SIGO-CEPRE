<?php

namespace App\Services\Exams;

use App\Models\Exam;

/**
 * Califica una hoja de respuestas con la clave de su grupo y tema.
 *
 *  - Preguntas 1–60: correctas, incorrectas y en blanco, en total y por curso,
 *    con los puntos del examen (por defecto +5 / −0.1 / +0.5).
 *  - Preguntas 61–62 del segundo examen (quechua): solo se cuentan los aciertos
 *    (tiebreak_correct) para desempatar el ingreso; no suman puntaje.
 */
class ExamGrader
{
    /**
     * @param  array<int, array{answer: string, course_id: ?int}>  $key  pregunta => clave
     * @param  list<?string>  $answers  índice 0 = pregunta 1; null = en blanco
     * @return array{errors: list<string>, correct?: int, wrong?: int, blank?: int, score?: float, tiebreak_correct?: ?int, courses?: array<int, array{correct: int, wrong: int, blank: int, score: float}>}
     */
    public function grade(Exam $exam, array $key, array $answers): array
    {
        $questions = $exam->questionCount();
        $errors = [];

        foreach ($answers as $index => $answer) {
            $question = $index + 1;

            if ($question > $questions) {
                if ($answer !== null) {
                    $errors[] = "Hay respuestas después de la pregunta {$questions}, la última del examen.";
                    break;
                }

                continue;
            }

            if ($answer !== null && ! in_array($answer, Exam::ANSWERS, true)) {
                $errors[] = "Respuesta inválida en la pregunta {$question}: \"{$answer}\" (solo A, B, C, D, E o en blanco).";
            }
        }

        if ($errors) {
            return ['errors' => $errors];
        }

        $totals = ['correct' => 0, 'wrong' => 0, 'blank' => 0];
        $courses = [];
        $tiebreak = $exam->tiebreakQuestions() ? 0 : null;

        for ($question = 1; $question <= $questions; $question++) {
            $answer = $answers[$question - 1] ?? null;
            $outcome = match (true) {
                $answer === null => 'blank',
                $answer === $key[$question]['answer'] => 'correct',
                default => 'wrong',
            };

            if (in_array($question, $exam->tiebreakQuestions(), true)) {
                $tiebreak += $outcome === 'correct' ? 1 : 0;

                continue;
            }

            $totals[$outcome]++;

            if ($courseId = $key[$question]['course_id']) {
                $courses[$courseId] ??= ['correct' => 0, 'wrong' => 0, 'blank' => 0];
                $courses[$courseId][$outcome]++;
            }
        }

        return [
            'errors' => [],
            ...$totals,
            'score' => $exam->score($totals['correct'], $totals['wrong'], $totals['blank']),
            'tiebreak_correct' => $tiebreak,
            'courses' => array_map(
                fn (array $c) => [...$c, 'score' => $exam->score($c['correct'], $c['wrong'], $c['blank'])],
                $courses,
            ),
        ];
    }
}
