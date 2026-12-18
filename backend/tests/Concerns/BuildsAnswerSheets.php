<?php

namespace Tests\Concerns;

use App\Models\Career;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\Semester;
use App\Models\User;
use App\Services\Exams\AnswerKeys;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;

/**
 * Claves, hojas de respuestas y archivos del lector óptico para las pruebas.
 *
 * Clave de prueba: la pregunta q tiene como respuesta la letra (q − 1) mod 5
 * (1 = A, 2 = B, …, 6 = A); las preguntas 1–30 son de Razonamiento Matemático
 * (RM) y las 31–60 de Razonamiento Verbal (RV); 61–62 (quechua) sin curso.
 */
trait BuildsAnswerSheets
{
    protected function courses(): array
    {
        return [
            'RM' => Course::firstOrCreate(['code' => 'RM'], ['name' => 'Razonamiento Matemático']),
            'RV' => Course::firstOrCreate(['code' => 'RV'], ['name' => 'Razonamiento Verbal']),
        ];
    }

    protected function correctAnswer(int $question): string
    {
        return Exam::ANSWERS[($question - 1) % 5];
    }

    protected function wrongAnswer(int $question): string
    {
        return Exam::ANSWERS[$question % 5];
    }

    /** Clave completa para un grupo y tema. */
    protected function loadKey(Exam $exam, string $group = 'A', string $theme = 'P'): void
    {
        $courses = $this->courses();
        $key = [];

        for ($q = 1; $q <= $exam->questionCount(); $q++) {
            $key[$q] = [
                'answer' => $this->correctAnswer($q),
                'course_id' => $q > Exam::SCORED_QUESTIONS ? null : ($q <= 30 ? $courses['RM']->id : $courses['RV']->id),
            ];
        }

        app(AnswerKeys::class)->save($exam, $group, $theme, $key);
    }

    /**
     * Respuestas con $correct correctas, luego $wrong incorrectas y el resto en
     * blanco (sobre las 60 que puntúan). En el segundo examen, las primeras
     * $tiebreak preguntas de quechua (61–62) correctas.
     *
     * @return list<?string>
     */
    protected function answers(Exam $exam, int $correct, int $wrong, int $tiebreak = 0): array
    {
        $answers = [];

        for ($q = 1; $q <= Exam::SCORED_QUESTIONS; $q++) {
            $answers[] = match (true) {
                $q <= $correct => $this->correctAnswer($q),
                $q <= $correct + $wrong => $this->wrongAnswer($q),
                default => null,
            };
        }

        foreach ($exam->tiebreakQuestions() as $i => $q) {
            $answers[] = $i < $tiebreak ? $this->correctAnswer($q) : $this->wrongAnswer($q);
        }

        return $answers;
    }

    /** Estudiante con matrícula aprobada en el ciclo, en una carrera del grupo. */
    protected function enrolledStudent(Semester $cycle, string $dni, string|Career $career = 'A', ?string $code = null): User
    {
        $career = $career instanceof Career ? $career : Career::firstOrCreate(
            ['code' => "C{$career}"],
            ['name' => "Carrera del grupo {$career}", 'group' => $career],
        );

        $student = User::factory()->student()->create(['dni' => $dni, 'name' => "Estudiante {$dni}"]);
        Enrollment::factory()->approved()->for($student, 'student')->create([
            'career_id' => $career->id,
            'semester_id' => $cycle->id,
            'group' => $career->group,
            'enrollment_code' => $code,
        ]);

        return $student;
    }

    /** Línea .DAT con el esquema de ejemplo: DNI (1–8), grupo (9), tema (10), respuestas desde 12. */
    protected function datLine(string $identifier, string $group, string $theme, array $answers, string $blank = ' '): string
    {
        return str_pad($identifier, 8).$group.$theme.' '.implode('', array_map(fn ($a) => $a ?? $blank, $answers));
    }

    /** @param  list<array{0: string, 1: string, 2: string, 3: list<?string>}>  $sheets  [identificador, grupo, tema, respuestas] */
    protected function datFile(array $sheets, string $name = 'examen.dat'): UploadedFile
    {
        $lines = array_map(fn ($s) => $this->datLine(...$s), $sheets);

        return UploadedFile::fake()->createWithContent($name, implode("\r\n", $lines)."\r\n");
    }

    /** @param  list<array{0: string, 1: string, 2: string, 3: list<?string>}>  $sheets */
    protected function csvFile(Exam $exam, array $sheets, string $name = 'examen.csv'): UploadedFile
    {
        $header = implode(',', ['identificador', 'grupo', 'tema', ...array_map(fn ($i) => "r{$i}", range(1, $exam->questionCount()))]);
        $rows = array_map(fn ($s) => implode(',', [$s[0], $s[1], $s[2], ...array_map(fn ($a) => $a ?? '', $s[3])]), $sheets);

        return UploadedFile::fake()->createWithContent($name, $header."\n".implode("\n", $rows)."\n");
    }

    protected function importFile(User $admin, Exam $exam, UploadedFile $file): TestResponse
    {
        return $this->actingAs($admin)->postJson("/api/exams/{$exam->id}/import", ['file' => $file]);
    }
}
