<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Examen del CEPRE UNAJMA (RF30). Cada ciclo tiene un primer examen
 * (exam_number 1) y un segundo examen (exam_number 2).
 *
 *  - 60 preguntas que puntúan. El segundo examen tiene además las preguntas 61
 *    y 62, de quechua, que solo sirven para desempatar el ingreso.
 *  - Puntaje = correctas × points_correct + incorrectas × points_wrong
 *    + en blanco × points_blank. Por defecto +5, −0.1 y +0.5 (configurables
 *    por examen). Los puntos son el valor que se SUMA (la penalización es negativa).
 *  - Se califica con la clave del grupo y tema que marcó cada estudiante
 *    (ExamAnswerKey).
 *
 * Solo se cargan claves, se importan resultados y se editan puntos mientras
 * está en borrador; publicado queda fijo y visible para los estudiantes.
 */
class Exam extends Model
{
    use HasFactory;

    /** Preguntas que puntúan. */
    public const SCORED_QUESTIONS = 60;

    /** Preguntas de quechua del segundo examen: solo desempate. */
    public const TIEBREAK_QUESTIONS = [61, 62];

    public const NUMBERS = [1 => 'Primer examen', 2 => 'Segundo examen'];

    public const THEMES = ['P', 'Q', 'R', 'S', 'T'];

    public const ANSWERS = ['A', 'B', 'C', 'D', 'E'];

    /** Tipos de exámenes antiguos (antes de exam_number). */
    public const TYPES = ['simulacro', 'parcial', 'final'];

    public const STATUS_DRAFT = 'draft';

    public const STATUS_PUBLISHED = 'published';

    protected $fillable = [
        'name', 'exam_number', 'type', 'date', 'semester_id', 'group', 'total_questions',
        'points_correct', 'points_wrong', 'points_blank', 'status',
        'results_imported_at', 'published_at', 'published_by',
    ];

    protected $casts = [
        'exam_number' => 'integer',
        'date' => 'date',
        'total_questions' => 'integer',
        'points_correct' => 'float',
        'points_wrong' => 'float',
        'points_blank' => 'float',
        'results_imported_at' => 'datetime',
        'published_at' => 'datetime',
    ];

    public function semester()
    {
        return $this->belongsTo(Semester::class);
    }

    public function results()
    {
        return $this->hasMany(ExamResult::class);
    }

    public function answerKeys()
    {
        return $this->hasMany(ExamAnswerKey::class);
    }

    public function publisher()
    {
        return $this->belongsTo(User::class, 'published_by');
    }

    public function isPublished(): bool
    {
        return $this->status === self::STATUS_PUBLISHED;
    }

    public function scopePublished($query)
    {
        return $query->where('status', self::STATUS_PUBLISHED);
    }

    /** Preguntas de desempate (quechua): solo en el segundo examen. */
    public function tiebreakQuestions(): array
    {
        return $this->exam_number === 2 ? self::TIEBREAK_QUESTIONS : [];
    }

    /** Total de preguntas de la hoja: 60, o 62 en el segundo examen. */
    public function questionCount(): int
    {
        return self::SCORED_QUESTIONS + count($this->tiebreakQuestions());
    }

    public function score(int $correct, int $wrong, int $blank): float
    {
        return round(
            $correct * $this->points_correct + $wrong * $this->points_wrong + $blank * $this->points_blank,
            3,
        );
    }

    /** "Primer examen — Ciclo Ordinario II 2026" */
    public static function defaultName(int $number, ?Semester $semester): string
    {
        return self::NUMBERS[$number].($semester ? " — {$semester->name}" : '');
    }
}
