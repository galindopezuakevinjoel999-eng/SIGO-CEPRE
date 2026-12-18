<?php

namespace Database\Factories;

use App\Models\Exam;
use App\Models\Semester;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Exam>
 *
 * Examen con las reglas oficiales: primer examen de 60 preguntas,
 * +5 correcta, −0.1 incorrecta, +0.5 en blanco.
 */
class ExamFactory extends Factory
{
    public function definition(): array
    {
        return [
            'name' => 'Primer examen',
            'exam_number' => 1,
            'type' => null,
            'date' => now()->toDateString(),
            'semester_id' => Semester::factory()->active(),
            'group' => null,
            'total_questions' => Exam::SCORED_QUESTIONS,
            'points_correct' => 5,
            'points_wrong' => -0.1,
            'points_blank' => 0.5,
            'status' => Exam::STATUS_DRAFT,
        ];
    }

    /** Segundo examen: 62 preguntas (61 y 62 de quechua, solo desempate). */
    public function second(): static
    {
        return $this->state([
            'name' => 'Segundo examen',
            'exam_number' => 2,
            'total_questions' => Exam::SCORED_QUESTIONS + count(Exam::TIEBREAK_QUESTIONS),
        ]);
    }

    /** Examen antiguo, sin número (anterior a las reglas oficiales). */
    public function legacy(): static
    {
        return $this->state(['exam_number' => null, 'type' => 'simulacro']);
    }

    public function published(): static
    {
        return $this->state(['status' => Exam::STATUS_PUBLISHED, 'published_at' => now()]);
    }
}
