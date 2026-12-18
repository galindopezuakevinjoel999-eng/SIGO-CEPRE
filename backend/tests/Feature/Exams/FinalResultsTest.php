<?php

namespace Tests\Feature\Exams;

use App\Models\Career;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamResult;
use App\Models\Semester;
use App\Models\SystemSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use OpenSpout\Reader\XLSX\Reader;
use Tests\TestCase;

/**
 * Nota final del ciclo e ingreso por carrera (reglas oficiales):
 *  - Ambos exámenes → promedio; solo el segundo → el segundo; sin segundo → no ingresa.
 *  - Ingresan los mejores hasta cubrir las vacantes con nota final ≥ 120.
 *  - Desempate: aciertos de quechua del segundo examen; si persiste, ingresan todos.
 */
class FinalResultsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Semester $cycle;

    private Exam $first;

    private Exam $second;

    private Career $sis;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->admin()->create();
        $this->cycle = Semester::factory()->active()->create(['min_admission_score' => 120]);
        $this->first = Exam::factory()->published()->for($this->cycle)->create();
        $this->second = Exam::factory()->second()->published()->for($this->cycle)->create();
        $this->sis = $this->career('SIS', 'Ingeniería de Sistemas', 'A', vacancies: 2);
    }

    private function career(string $code, string $name, string $group, int $vacancies): Career
    {
        $career = Career::factory()->create(['code' => $code, 'name' => $name, 'group' => $group]);
        $this->cycle->careers()->attach($career->id, ['vacancies' => $vacancies]);

        return $career;
    }

    /** Estudiante con sus notas: null = no rindió ese examen. */
    private function student(string $name, ?float $first, ?float $second, ?int $tiebreak = 0, ?Career $career = null): User
    {
        $career ??= $this->sis;
        $student = User::factory()->student()->create(['name' => $name]);
        Enrollment::factory()->approved()->for($student, 'student')->create([
            'career_id' => $career->id, 'semester_id' => $this->cycle->id, 'group' => $career->group,
            'enrollment_code' => 'COD-'.$student->id,
        ]);

        if ($first !== null) {
            ExamResult::factory()->for($this->first)->create(['student_id' => $student->id, 'score' => $first, 'tiebreak_correct' => null]);
        }
        if ($second !== null) {
            ExamResult::factory()->for($this->second)->create(['student_id' => $student->id, 'score' => $second, 'tiebreak_correct' => $tiebreak]);
        }

        return $student;
    }

    private function results(): array
    {
        return $this->actingAs($this->admin)->getJson("/api/semesters/{$this->cycle->id}/final-results")->assertOk()->json();
    }

    /** @return array<string, array> nombre => fila */
    private function byName(): array
    {
        return collect($this->results()['students'])->keyBy('student.name')->all();
    }

    // ---------- Nota final ----------

    public function test_rindio_ambos_examenes_promedio_180_y_170_es_175(): void
    {
        $this->student('Ana', 180, 170);

        $ana = $this->byName()['Ana'];
        $this->assertSame([180, 170, 175], [$ana['exam_1'], $ana['exam_2'], $ana['final_score']]);
    }

    public function test_solo_rindio_el_segundo_examen(): void
    {
        $this->student('Luis', null, 190);

        $luis = $this->byName()['Luis'];
        $this->assertNull($luis['exam_1']);
        $this->assertEquals(190, $luis['final_score']);
        $this->assertSame('INGRESÓ', $luis['condition']);
    }

    public function test_sin_segundo_examen_no_ingresa(): void
    {
        $this->student('Rosa', 280, null);

        $rosa = $this->byName()['Rosa'];
        $this->assertNull($rosa['final_score']);
        $this->assertNull($rosa['rank_in_career']);
        $this->assertSame(['NO INGRESÓ', 'No rindió el segundo examen'], [$rosa['condition'], $rosa['reason']]);
    }

    public function test_politica_solo_segundo(): void
    {
        SystemSetting::setValue('final_score_policy', 'solo_segundo');
        $this->student('Ana', 280, 150);

        $this->assertEquals(150, $this->byName()['Ana']['final_score']);
        $this->assertSame('solo_segundo', $this->results()['policy']['key']);
    }

    public function test_politica_ponderada(): void
    {
        SystemSetting::setValue('final_score_policy', 'ponderado');
        SystemSetting::setValue('final_score_weight_1', '40', 'decimal');
        SystemSetting::setValue('final_score_weight_2', '60', 'decimal');
        $this->student('Ana', 100, 200);

        $this->assertEquals(160, $this->byName()['Ana']['final_score']); // 0.4 × 100 + 0.6 × 200
    }

    // ---------- Ingreso por carrera ----------

    public function test_ingresan_los_mejores_hasta_cubrir_las_vacantes(): void
    {
        $this->student('Primera', 250, 250);
        $this->student('Segunda', 200, 200);
        $this->student('Tercera', 180, 180); // 3.ª: Sistemas tiene 2 vacantes

        $rows = $this->byName();
        $this->assertSame(['INGRESÓ', 'INGRESÓ', 'NO INGRESÓ'], [$rows['Primera']['condition'], $rows['Segunda']['condition'], $rows['Tercera']['condition']]);
        $this->assertSame([1, 2, 3], [$rows['Primera']['rank_in_career'], $rows['Segunda']['rank_in_career'], $rows['Tercera']['rank_in_career']]);
        $this->assertSame('Sin vacante', $rows['Tercera']['reason']);
    }

    public function test_120_justo_ingresa_119_9_no(): void
    {
        $this->student('Justo', 120, 120);
        $this->student('Casi', 119.9, 119.9);

        $rows = $this->byName();
        $this->assertSame('INGRESÓ', $rows['Justo']['condition']);
        $this->assertSame(['NO INGRESÓ', 'Nota final menor a 120'], [$rows['Casi']['condition'], $rows['Casi']['reason']]);
    }

    public function test_si_nadie_llega_a_120_no_ingresa_nadie(): void
    {
        $this->student('Ana', 100, 110);
        $this->student('Luis', 90, 100);

        $data = $this->results();
        $this->assertSame([], collect($data['students'])->where('admitted', true)->all());
        $this->assertSame(0, $data['careers'][0]['admitted']);
        $this->assertSame(2, $data['careers'][0]['vacancies']);
    }

    public function test_empate_resuelto_con_las_preguntas_de_quechua(): void
    {
        $this->sis->semesters()->updateExistingPivot($this->cycle->id, ['vacancies' => 1]);
        $this->student('Dos aciertos', 200, 200, tiebreak: 2);
        $this->student('Un acierto', 200, 200, tiebreak: 1);

        $rows = $this->byName();
        $this->assertSame([1, 'INGRESÓ'], [$rows['Dos aciertos']['rank_in_career'], $rows['Dos aciertos']['condition']]);
        $this->assertSame([2, 'NO INGRESÓ'], [$rows['Un acierto']['rank_in_career'], $rows['Un acierto']['condition']]);
        $this->assertFalse($this->results()['careers'][0]['tie_at_cutoff']);
    }

    public function test_empate_que_persiste_ingresan_todos(): void
    {
        $this->sis->semesters()->updateExistingPivot($this->cycle->id, ['vacancies' => 1]);
        $this->student('Ana', 200, 200, tiebreak: 1);
        $this->student('Luis', 200, 200, tiebreak: 1);
        $this->student('Rosa', 150, 150, tiebreak: 2);

        $rows = $this->byName();
        $this->assertSame(['INGRESÓ', 'INGRESÓ', 'NO INGRESÓ'], [$rows['Ana']['condition'], $rows['Luis']['condition'], $rows['Rosa']['condition']]);
        $this->assertSame([1, 1, 3], [$rows['Ana']['rank_in_career'], $rows['Luis']['rank_in_career'], $rows['Rosa']['rank_in_career']]);

        $career = $this->results()['careers'][0];
        $this->assertSame([1, 2, true], [$career['vacancies'], $career['admitted'], $career['tie_at_cutoff']]);
    }

    public function test_cada_carrera_con_sus_vacantes(): void
    {
        $psi = $this->career('PSI', 'Psicología', 'B', vacancies: 1);
        $this->student('Sistemas', 150, 150);
        $this->student('Psicología 1', 260, 260, career: $psi);
        $this->student('Psicología 2', 250, 250, career: $psi);

        $rows = $this->byName();
        $this->assertSame('INGRESÓ', $rows['Sistemas']['condition'], 'Compite solo con su carrera');
        $this->assertSame(['INGRESÓ', 'NO INGRESÓ'], [$rows['Psicología 1']['condition'], $rows['Psicología 2']['condition']]);
    }

    public function test_el_minimo_puede_cambiar_por_ciclo(): void
    {
        $this->cycle->update(['min_admission_score' => 160]);
        $this->student('Ana', 150, 150);

        $this->assertSame('Nota final menor a 160', $this->byName()['Ana']['reason']);
    }

    // ---------- Publicación y permisos ----------

    public function test_reporte_de_publicacion_oficial(): void
    {
        $this->student('Ana Quispe', 180, 170);
        $this->student('Luis Ccoica', null, 130);
        $this->student('Rosa Palomino', 200, null);

        $report = $this->actingAs($this->admin)->getJson('/api/admin/reports/publicacion')->assertOk()->json();
        $table = $report['tables'][0];

        $this->assertSame(['Puesto', 'Código', 'Apellidos y nombres', 'Carrera', 'Grupo', 'Nota examen 1', 'Nota examen 2', 'Nota final', 'Condición'], array_values($table['columns']));
        $this->assertSame(['Ana Quispe', 'Luis Ccoica', 'Rosa Palomino'], array_column($table['rows'], 'student'));
        $this->assertEquals([1, 180, 170, 175, 'INGRESÓ'], array_values(array_intersect_key($table['rows'][0], array_flip(['rank', 'exam_1', 'exam_2', 'final', 'condition']))));
        $this->assertSame('NO INGRESÓ', $table['rows'][2]['condition']);
        $this->assertSame(['Estudiantes' => 3, 'Ingresaron' => 2, 'No ingresaron' => 1], $report['summary']);
    }

    public function test_publicacion_en_excel_y_pdf(): void
    {
        $this->student('Ana Quispe', 180, 170);

        $xlsx = $this->actingAs($this->admin)->get('/api/admin/reports/publicacion?format=xlsx')->assertOk();
        $reader = new Reader;
        $reader->open($xlsx->baseResponse->getFile()->getPathname());
        $rows = [];
        foreach ($reader->getSheetIterator() as $sheet) {
            if ($sheet->getName() === '1. Resultados') {
                foreach ($sheet->getRowIterator() as $row) {
                    $rows[] = $row->toArray();
                }
            }
        }
        $reader->close();

        $this->assertSame(['Puesto', 'Código', 'Apellidos y nombres', 'Carrera', 'Grupo', 'Nota examen 1', 'Nota examen 2', 'Nota final', 'Condición'], $rows[0]);
        $this->assertSame('INGRESÓ', $rows[1][8]);

        $pdf = $this->actingAs($this->admin)->get('/api/admin/reports/publicacion?format=pdf')->assertOk();
        $this->assertStringStartsWith('%PDF', $pdf->getContent());
    }

    public function test_reporte_de_ingresantes(): void
    {
        $this->student('Ana', 200, 200);
        $this->student('Luis', 100, 100);

        $report = $this->actingAs($this->admin)->getJson('/api/admin/reports/ingresantes')->assertOk()->json();

        $this->assertSame(['Vacantes' => 2, 'Ingresantes' => 1, 'Nota mínima' => 120], $report['summary']);
        $this->assertSame(['Ana'], array_column(collect($report['tables'])->firstWhere('title', 'Ingresantes')['rows'], 'student'));
    }

    public function test_solo_administracion_y_coordinacion(): void
    {
        $this->actingAs(User::factory()->coordinator()->create())->getJson("/api/semesters/{$this->cycle->id}/final-results")->assertOk();
        $this->actingAs(User::factory()->student()->create())->getJson("/api/semesters/{$this->cycle->id}/final-results")->assertForbidden();
    }

    public function test_el_estudiante_ve_su_nota_final_solo_con_el_segundo_examen_publicado(): void
    {
        $ana = $this->student('Ana', 180, 170);

        $this->actingAs($ana)->getJson('/api/me/exam-results')->assertOk()
            ->assertJsonPath('0.final.final_score', 175)
            ->assertJsonPath('0.final.condition', 'INGRESÓ');

        $this->second->update(['status' => Exam::STATUS_DRAFT]);
        $this->actingAs($ana)->getJson('/api/me/exam-results')->assertJsonPath('0.final', null);
    }
}
