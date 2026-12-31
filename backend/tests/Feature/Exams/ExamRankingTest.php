<?php

namespace Tests\Feature\Exams;

use App\Models\Career;
use App\Models\Exam;
use App\Models\ExamResult;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsAnswerSheets;
use Tests\TestCase;

/**
 * Ranking de un examen: general, por grupo y por carrera, con empates (1, 1, 3).
 * Puntos oficiales: +5 correcta, −0.1 incorrecta, +0.5 en blanco.
 */
class ExamRankingTest extends TestCase
{
    use BuildsAnswerSheets;
    use RefreshDatabase;

    private User $admin;

    private Semester $cycle;

    private Exam $exam;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->admin()->create();
        $this->cycle = Semester::factory()->active()->create();
        $this->exam = Exam::factory()->for($this->cycle)->create();
        foreach (['A', 'B'] as $group) {
            $this->loadKey($this->exam, $group, 'P');
        }
    }

    /** @param  array<string, array{0: string|Career, 1: int, 2: int}>  $rows  dni => [grupo o carrera, correctas, incorrectas] */
    private function importRows(array $rows): void
    {
        $sheets = [];
        foreach ($rows as $dni => [$career, $correct, $wrong]) {
            $student = $this->enrolledStudent($this->cycle, (string) $dni, $career);
            $group = $career instanceof Career ? $career->group : $career;
            $sheets[] = [(string) $dni, $group, 'P', $this->answers($this->exam, $correct, $wrong)];
        }

        $this->importFile($this->admin, $this->exam, $this->datFile($sheets))->assertOk();
    }

    /** @return array<string, array{0: float, 1: int, 2: int}> dni => [puntaje, puesto, puesto en grupo] */
    private function ranking(): array
    {
        return ExamResult::with('student')->get()
            ->mapWithKeys(fn (ExamResult $r) => [$r->student->dni => [$r->score, $r->rank, $r->rank_in_group]])
            ->sortKeys()
            ->all();
    }

    public function test_ranking_general_y_por_grupo_con_empates(): void
    {
        $this->importRows([
            '70000001' => ['A', 50, 10],  // 250 − 1 = 249
            '70000002' => ['B', 50, 10],  // 249  empata con el anterior
            '70000003' => ['A', 40, 0],   // 200 + 10 = 210
            '70000004' => ['A', 40, 0],   // 210  empate en el grupo A
            '70000005' => ['B', 30, 30],  // 150 − 3 = 147
            '70000006' => ['A', 0, 60],   // −6
        ]);

        $this->assertSame([
            '70000001' => [249.0, 1, 1],
            '70000002' => [249.0, 1, 1],
            '70000003' => [210.0, 3, 2],   // dos empatados en 1.º → el siguiente es 3.º
            '70000004' => [210.0, 3, 2],
            '70000005' => [147.0, 5, 2],
            '70000006' => [-6.0, 6, 4],    // en el grupo A: 1, 2, 2 → el siguiente es 4.º
        ], $this->ranking());
    }

    public function test_ranking_por_carrera(): void
    {
        $sis = Career::factory()->create(['code' => 'SIS', 'group' => 'A']);
        $civ = Career::factory()->create(['code' => 'CIV', 'group' => 'A']);

        $this->importRows([
            '70000001' => [$sis, 40, 0],
            '70000002' => [$civ, 50, 0],
            '70000003' => [$sis, 30, 0],
        ]);

        $ranks = ExamResult::with('student')->get()->mapWithKeys(fn ($r) => [$r->student->dni => [$r->rank, $r->rank_in_career]])->all();
        $this->assertSame([2, 1], $ranks['70000001']); // 2.º general, 1.º en Sistemas
        $this->assertSame([1, 1], $ranks['70000002']);
        $this->assertSame([3, 2], $ranks['70000003']);

        // Filtro por carrera, con la carrera en cada fila.
        $this->actingAs($this->admin)
            ->getJson("/api/exams/{$this->exam->id}/results?career_id={$sis->id}")
            ->assertJsonPath('data.*.student.dni', ['70000001', '70000003'])
            ->assertJsonPath('data.0.career.code', 'SIS');
    }

    public function test_cambiar_los_puntos_recalcula_puntajes_por_curso_y_ranking(): void
    {
        $this->importRows([
            '70000001' => ['A', 30, 30],  // +5/−0.1: 147   | +1/−1: 0
            '70000002' => ['A', 20, 0],   // +5/+0.5: 120   | +1/0 en blanco: 20
        ]);
        $this->assertSame([1, 2], array_column($this->ranking(), 1));

        $this->actingAs($this->admin)
            ->putJson("/api/exams/{$this->exam->id}", ['points_correct' => 1, 'points_wrong' => -1, 'points_blank' => 0])
            ->assertOk();

        $this->assertSame([
            '70000001' => [0.0, 2, 2],
            '70000002' => [20.0, 1, 1],
        ], $this->ranking());

        // Por curso: 70000001 tiene RM (1–30) correctas y RV (31–60) incorrectas.
        $courses = ExamResult::whereHas('student', fn ($q) => $q->where('dni', '70000001'))->sole()->courses()->with('course')->get()
            ->mapWithKeys(fn ($c) => [$c->course->code => $c->score])->all();
        $this->assertSame(['RM' => 30.0, 'RV' => -30.0], $courses);
    }

    public function test_el_ranking_se_consulta_y_filtra_por_grupo(): void
    {
        $this->importRows([
            '70000001' => ['A', 50, 0],
            '70000002' => ['B', 40, 0],
            '70000003' => ['A', 30, 0],
        ]);

        $this->actingAs(User::factory()->coordinator()->create())
            ->getJson("/api/exams/{$this->exam->id}/results")
            ->assertOk()
            ->assertJsonPath('data.0.student.dni', '70000001')
            ->assertJsonCount(3, 'data');

        $this->actingAs($this->admin)
            ->getJson("/api/exams/{$this->exam->id}/results?group=a")
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.1.rank_in_group', 2);

        $this->actingAs(User::factory()->student()->create())
            ->getJson("/api/exams/{$this->exam->id}/results")
            ->assertForbidden();
    }
}
