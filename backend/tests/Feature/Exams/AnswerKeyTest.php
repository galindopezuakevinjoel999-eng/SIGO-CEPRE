<?php

namespace Tests\Feature\Exams;

use App\Models\Exam;
use App\Models\ExamAnswerKey;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\Concerns\BuildsAnswerSheets;
use Tests\TestCase;

/** Claves por examen, grupo y tema: letra correcta y curso de cada pregunta. */
class AnswerKeyTest extends TestCase
{
    use BuildsAnswerSheets;
    use RefreshDatabase;

    private User $admin;

    private Exam $exam;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->admin()->create();
        $this->exam = Exam::factory()->for(Semester::factory()->active())->create();
        $this->courses();
    }

    /** Clave de $questions preguntas; $override: pregunta => cambios, o null para quitarla. */
    private function rows(int $questions, array $override = []): array
    {
        $rows = [];
        foreach (range(1, $questions) as $q) {
            $rows[$q] = ['question' => $q, 'answer' => $this->correctAnswer($q), 'course' => $q > 60 ? null : ($q <= 30 ? 'RM' : 'RV')];
        }

        foreach ($override as $q => $changes) {
            if ($changes === null) {
                unset($rows[$q]);
            } else {
                $rows[$q] = [...$rows[$q], ...$changes];
            }
        }

        return array_values($rows);
    }

    private function save(array $rows, string $group = 'A', string $theme = 'P', ?Exam $exam = null)
    {
        return $this->actingAs($this->admin)->putJson('/api/exams/'.($exam ?? $this->exam)->id."/answer-keys/{$group}/{$theme}", ['answers' => $rows]);
    }

    public function test_guarda_la_clave_completa_por_formulario(): void
    {
        $this->save($this->rows(60))
            ->assertOk()
            ->assertJsonPath('message', 'Clave del grupo A, tema P guardada (60 preguntas).');

        $key = ExamAnswerKey::with('course')->where('group', 'A')->where('theme', 'P')->orderBy('question')->get();
        $this->assertCount(60, $key);
        $this->assertSame(['A', 'RM'], [$key[0]->answer, $key[0]->course->code]);
        $this->assertSame(['E', 'RV'], [$key[59]->answer, $key[59]->course->code]);
    }

    public function test_carga_la_clave_por_csv(): void
    {
        $csv = "pregunta;clave;curso\n".implode("\n", array_map(fn ($q) => "{$q};".strtolower($this->correctAnswer($q)).';'.($q <= 30 ? 'rm' : 'RV'), range(1, 60)))."\n";

        $this->actingAs($this->admin)->putJson("/api/exams/{$this->exam->id}/answer-keys/b/q", [
            'file' => UploadedFile::fake()->createWithContent('clave.csv', $csv),
        ])->assertOk();

        $this->assertSame(60, ExamAnswerKey::where('group', 'B')->where('theme', 'Q')->count());
    }

    public function test_el_csv_debe_tener_las_columnas(): void
    {
        $this->actingAs($this->admin)->putJson("/api/exams/{$this->exam->id}/answer-keys/A/P", [
            'file' => UploadedFile::fake()->createWithContent('clave.csv', "numero,respuesta\n1,A\n"),
        ])->assertUnprocessable()->assertJsonPath('message', 'El CSV de la clave debe tener las columnas: pregunta,clave,curso.');
    }

    public function test_deben_estar_las_60_preguntas(): void
    {
        $this->save($this->rows(60, [7 => null, 8 => null, 9 => null, 50 => null]))
            ->assertUnprocessable()
            ->assertJsonPath('errors.answers', ['Faltan preguntas en la clave: 7–9, 50 (el examen tiene 60).']);
    }

    public function test_el_segundo_examen_exige_62_y_las_de_quechua_no_necesitan_curso(): void
    {
        $second = Exam::factory()->second()->for($this->exam->semester)->create();

        $this->save($this->rows(60), exam: $second)
            ->assertUnprocessable()
            ->assertJsonPath('errors.answers', ['Faltan preguntas en la clave: 61–62 (el examen tiene 62).']);

        $this->save($this->rows(62), exam: $second)->assertOk();
        $this->assertNull(ExamAnswerKey::where('exam_id', $second->id)->where('question', 61)->value('course_id'));
    }

    public function test_valida_letra_curso_y_preguntas(): void
    {
        $errors = $this->save([
            ...$this->rows(60, [3 => ['answer' => 'F'], 4 => ['course' => 'XYZ'], 5 => ['course' => null]]),
            ['question' => 3, 'answer' => 'A', 'course' => 'RM'],
            ['question' => 61, 'answer' => 'A', 'course' => null],
        ])->assertUnprocessable()->json('errors.answers');

        $this->assertSame([
            'Pregunta 3: la clave debe ser A, B, C, D o E.',
            'Pregunta 4: el curso "XYZ" no existe.',
            'Pregunta 5: indica el curso.',
            'La pregunta 3 está repetida.',
            'Fila 62: la pregunta debe ser un número de 1 a 60.',
        ], $errors);
        $this->assertSame(0, ExamAnswerKey::count());
    }

    public function test_guardar_de_nuevo_reemplaza_la_clave(): void
    {
        $this->save($this->rows(60))->assertOk();
        $this->save($this->rows(60, [1 => ['answer' => 'E']]))->assertOk();

        $this->assertSame(60, ExamAnswerKey::count());
        $this->assertSame('E', ExamAnswerKey::where('question', 1)->value('answer'));
    }

    public function test_resumen_de_claves_cargadas(): void
    {
        $this->save($this->rows(60), 'A', 'P')->assertOk();

        $summary = collect($this->actingAs($this->admin)->getJson("/api/exams/{$this->exam->id}/answer-keys")->assertOk()->json('keys'));

        $this->assertCount(15, $summary); // 3 grupos × 5 temas
        $this->assertSame(['questions' => 60, 'complete' => true], array_intersect_key($summary->firstWhere(fn ($k) => $k['group'] === 'A' && $k['theme'] === 'P'), ['questions' => 0, 'complete' => 0]));
        $this->assertFalse($summary->firstWhere(fn ($k) => $k['group'] === 'B' && $k['theme'] === 'P')['complete']);

        $this->actingAs($this->admin)->getJson("/api/exams/{$this->exam->id}/answer-keys?group=A&theme=P")->assertOk()->assertJsonCount(60);
    }

    public function test_grupo_o_tema_inexistente(): void
    {
        $this->save($this->rows(60), 'D', 'P')->assertNotFound();
        $this->save($this->rows(60), 'A', 'X')->assertNotFound();
    }

    public function test_solo_el_admin_y_solo_en_borrador(): void
    {
        $this->actingAs(User::factory()->coordinator()->create())
            ->putJson("/api/exams/{$this->exam->id}/answer-keys/A/P", ['answers' => $this->rows(60)])
            ->assertForbidden();

        $this->exam->update(['status' => Exam::STATUS_PUBLISHED]);
        $this->save($this->rows(60))->assertForbidden();
    }

    public function test_plantilla_de_la_clave(): void
    {
        $csv = $this->actingAs($this->admin)->get("/api/exams/{$this->exam->id}/answer-keys/template")->assertOk()->getContent();

        $this->assertStringStartsWith("pregunta,clave,curso\n1,,\n2,,\n", $csv);
        $this->assertStringEndsWith("60,,\n", $csv);
    }
}
