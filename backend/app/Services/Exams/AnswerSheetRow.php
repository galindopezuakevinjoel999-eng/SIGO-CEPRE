<?php

namespace App\Services\Exams;

/**
 * Una hoja de respuestas tal como la leyó el lector, sin validar.
 *
 * $answers: una posición por pregunta (índice 0 = pregunta 1). null = en
 * blanco; cualquier otro texto es lo que marcó el estudiante (ExamGrader
 * valida que sea A–E).
 */
final class AnswerSheetRow
{
    /** @param  list<?string>  $answers */
    public function __construct(
        public readonly int $line,
        public readonly string $identifier,
        public readonly string $group,
        public readonly string $theme,
        public readonly array $answers,
    ) {}

    /** Respuestas como texto para guardar: "AB C*E…" (espacio = en blanco). */
    public function answersString(): string
    {
        return implode('', array_map(fn ($a) => $a === null ? ' ' : mb_substr($a, 0, 1), $this->answers));
    }
}
