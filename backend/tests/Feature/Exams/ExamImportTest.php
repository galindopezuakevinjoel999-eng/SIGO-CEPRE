<?php

namespace Tests\Feature\Exams;

use App\Models\Attendance;
use App\Models\AuditLog;
use App\Models\Exam;
use App\Models\ExamResult;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\Concerns\BuildsAnswerSheets;
use Tests\TestCase;

/**
 * Importación de hojas de respuestas (RF31, RF32): se califican con la clave
 * de su grupo y tema, en total y por curso. Puntos: +5 / −0.1 / +0.5.
 */
class ExamImportTest extends TestCase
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
        $this->loadKey($this->exam, 'A', 'P');
    }

    private function import(array $sheets, ?Exam $exam = null)
    {
        return $this->importFile($this->admin, $exam ?? $this->exam, $this->datFile($sheets));
    }

    // ---------- Calificación ----------

    public function test_califica_con_la_clave_en_total_y_por_curso(): void
    {
        $ana = $this->enrolledStudent($this->cycle, '71234561');

        // 34 correctas (1–34), 5 incorrectas (35–39), 21 en blanco: 170 − 0.5 + 10.5 = 180
        $this->import([['71234561', 'A', 'P', $this->answers($this->exam, correct: 34, wrong: 5)]])
            ->assertOk()
            ->assertJsonPath('message', 'Se importaron 1 resultados.')
            ->assertJsonPath('report.errors', []);

        $result = ExamResult::with('courses.course')->where('student_id', $ana->id)->sole();
        $this->assertSame([34, 5, 21, 180.0], [$result->correct, $result->wrong, $result->blank, $result->score]);
        $this->assertSame('P', $result->theme);
        $this->assertNull($result->tiebreak_correct, 'El primer examen no tiene preguntas de desempate');

        // RM = preguntas 1–30 (todas correctas); RV = 31–60 (4 correctas, 5 incorrectas, 21 en blanco).
        $byCourse = $result->courses->mapWithKeys(fn ($c) => [$c->course->code => [$c->correct, $c->wrong, $c->blank, $c->score]])->all();
        $this->assertSame([30, 0, 0, 150.0], $byCourse['RM']);
        $this->assertSame([4, 5, 21, 30.0], $byCourse['RV']); // 20 − 0.5 + 10.5
    }

    public function test_el_segundo_examen_cuenta_aparte_las_preguntas_de_quechua(): void
    {
        $second = Exam::factory()->second()->for($this->cycle)->create();
        $this->loadKey($second, 'A', 'P');
        $this->enrolledStudent($this->cycle, '71234561');

        $this->import([['71234561', 'A', 'P', $this->answers($second, correct: 60, wrong: 0, tiebreak: 1)]], $second)->assertOk();

        $result = ExamResult::where('exam_id', $second->id)->sole();
        $this->assertSame(300.0, $result->score, 'Las preguntas 61–62 no suman puntaje');
        $this->assertSame(60, $result->correct);
        $this->assertSame(1, $result->tiebreak_correct);
    }

    public function test_cada_hoja_se_califica_con_la_clave_de_su_tema(): void
    {
        // Tema Q: la clave es la misma letra desplazada (la "incorrecta" del tema P).
        $key = [];
        foreach (range(1, 60) as $q) {
            $key[$q] = ['answer' => $this->wrongAnswer($q), 'course_id' => $this->courses()['RM']->id];
        }
        app(\App\Services\Exams\AnswerKeys::class)->save($this->exam, 'A', 'Q', $key);
        $this->enrolledStudent($this->cycle, '71234561');
        $this->enrolledStudent($this->cycle, '71234562');

        $sameAnswers = $this->answers($this->exam, correct: 60, wrong: 0); // correctas para el tema P
        $this->import([['71234561', 'A', 'P', $sameAnswers], ['71234562', 'A', 'Q', $sameAnswers]])->assertOk();

        $scores = ExamResult::with('student')->get()->mapWithKeys(fn ($r) => [$r->student->dni => $r->correct])->all();
        $this->assertSame(['71234561' => 60, '71234562' => 0], $scores);
    }

    public function test_tambien_acepta_el_csv_como_formato_alternativo(): void
    {
        $this->enrolledStudent($this->cycle, '71234561');

        $this->importFile($this->admin, $this->exam, $this->csvFile($this->exam, [['71234561', 'A', 'P', $this->answers($this->exam, 34, 5)]]))
            ->assertOk()
            ->assertJsonPath('report.imported', 1);

        $this->assertSame(180.0, ExamResult::sole()->score);
    }

    // ---------- Filas rechazadas ----------

    public function test_informa_los_identificadores_no_encontrados(): void
    {
        $this->enrolledStudent($this->cycle, '71234561');

        $this->import([
            ['71234561', 'A', 'P', $this->answers($this->exam, 30, 0)],
            ['70000000', 'A', 'P', $this->answers($this->exam, 30, 0)],
        ])->assertOk()->assertJsonPath('report.not_found', [['line' => 2, 'identifier' => '70000000']]);
    }

    public function test_rechaza_respuestas_invalidas_grupos_y_temas_sin_clave(): void
    {
        $this->enrolledStudent($this->cycle, '71234561');
        $invalid = $this->answers($this->exam, 30, 0);
        $invalid[6] = 'X';

        $report = $this->import([
            ['71234561', 'A', 'P', $this->answers($this->exam, 30, 0)], // 1: válida
            ['71234562', 'A', 'P', $invalid],                          // 2: letra inválida
            ['71234563', 'D', 'P', $this->answers($this->exam, 30, 0)], // 3: grupo inválido
            ['71234564', 'A', 'Z', $this->answers($this->exam, 30, 0)], // 4: tema inválido
            ['71234565', 'B', 'P', $this->answers($this->exam, 30, 0)], // 5: grupo B sin clave
            ['71234561', 'A', 'P', $this->answers($this->exam, 20, 0)], // 6: repetido
        ])->assertOk()->json('report');

        $errors = array_column($report['errors'], 'errors', 'line');
        $this->assertSame(['Respuesta inválida en la pregunta 7: "X" (solo A, B, C, D, E o en blanco).'], $errors[2]);
        $this->assertSame(['Grupo inválido: "D" (A, B o C).'], $errors[3]);
        $this->assertSame(['Tema inválido: "Z" (P, Q, R, S o T).'], $errors[4]);
        $this->assertSame(['No hay clave completa para el grupo B, tema P.'], $errors[5]);
        $this->assertSame(['Identificador repetido en el archivo (ya aparece en la línea 1).'], $errors[6]);
        $this->assertSame(1, $report['imported']);
    }

    public function test_respuestas_de_mas_son_un_error(): void
    {
        $this->enrolledStudent($this->cycle, '71234561');

        $this->import([['71234561', 'A', 'P', [...$this->answers($this->exam, 30, 0), 'A']]])
            ->assertUnprocessable()
            ->assertJsonPath('report.errors.0.errors.0', 'Hay respuestas después de la pregunta 60, la última del examen.');
    }

    public function test_el_grupo_marcado_debe_ser_el_del_estudiante(): void
    {
        $this->loadKey($this->exam, 'B', 'P');
        $this->enrolledStudent($this->cycle, '71234561', 'A');

        $this->import([['71234561', 'B', 'P', $this->answers($this->exam, 30, 0)]])
            ->assertUnprocessable()
            ->assertJsonPath('report.errors.0.errors.0', 'El estudiante es del grupo A, pero marcó el grupo B.');
    }

    public function test_rechaza_al_inhabilitado_por_30_por_ciento_de_faltas(): void
    {
        $student = $this->enrolledStudent($this->cycle, '71234561');
        $schedule = Schedule::factory()->for($this->cycle)->create();
        foreach (range(1, 10) as $day) {
            Attendance::factory()->for($student, 'student')->for($schedule)->create([
                'date' => sprintf('2026-09-%02d', $day),
                'status' => $day <= 3 ? 'absent' : 'present',
            ]);
        }

        $this->import([['71234561', 'A', 'P', $this->answers($this->exam, 30, 0)]])
            ->assertUnprocessable()
            ->assertJsonPath('report.errors.0.errors.0', 'Estudiante inhabilitado por inasistencia (30 % de faltas): no puede rendir el examen.');

        $this->assertSame(0, ExamResult::count());
    }

    public function test_sin_matricula_aprobada_en_el_ciclo_es_un_error(): void
    {
        User::factory()->student()->create(['dni' => '71234561']);

        $this->import([['71234561', 'A', 'P', $this->answers($this->exam, 30, 0)]])
            ->assertUnprocessable()
            ->assertJsonPath('report.errors.0.errors.0', 'El estudiante no tiene matrícula aprobada en el ciclo del examen.');
    }

    public function test_puede_identificar_por_codigo_de_matricula(): void
    {
        config(['optical_reader.identifier' => 'enrollment_code', 'optical_reader.dat.identifier' => ['start' => 1, 'length' => 8]]);
        $student = $this->enrolledStudent($this->cycle, '71234561', 'A', 'ASIS0001');

        $this->import([['ASIS0001', 'A', 'P', $this->answers($this->exam, 30, 0)]])->assertOk();

        $this->assertSame($student->id, ExamResult::sole()->student_id);
    }

    // ---------- Archivo, reimportación, permisos y auditoría ----------

    public function test_un_csv_sin_las_columnas_esperadas_es_rechazado(): void
    {
        $this->importFile($this->admin, $this->exam, UploadedFile::fake()->createWithContent('r.csv', "dni,correctas\n71234561,40\n"))
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Faltan columnas en el encabezado: grupo, tema, r1..rN. Usa la plantilla: identificador,grupo,tema,r1,…');
    }

    public function test_otros_formatos_son_rechazados(): void
    {
        $this->importFile($this->admin, $this->exam, $this->fakePdf('resultados.pdf'))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file');
    }

    public function test_reimportar_reemplaza_y_si_nada_es_valido_conserva_lo_anterior(): void
    {
        $this->enrolledStudent($this->cycle, '71234561');
        $this->import([['71234561', 'A', 'P', $this->answers($this->exam, 30, 0)]])->assertOk();
        $this->import([['71234561', 'A', 'P', $this->answers($this->exam, 40, 0)]])->assertOk();
        $this->assertSame(40, ExamResult::sole()->correct);

        $this->import([['70000000', 'A', 'P', $this->answers($this->exam, 50, 0)]])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'No se importó ningún resultado. Revisa el informe; los resultados anteriores se conservan.');
        $this->assertSame(40, ExamResult::sole()->correct);
    }

    public function test_no_se_importa_en_un_examen_publicado(): void
    {
        $this->exam->update(['status' => Exam::STATUS_PUBLISHED]);

        $this->import([['71234561', 'A', 'P', $this->answers($this->exam, 30, 0)]])
            ->assertForbidden()
            ->assertJsonPath('message', 'El examen ya está publicado: sus resultados no se pueden modificar.');
    }

    public function test_solo_el_admin_importa_y_descarga_la_plantilla(): void
    {
        $coordinator = User::factory()->coordinator()->create();

        $this->importFile($coordinator, $this->exam, $this->datFile([['71234561', 'A', 'P', $this->answers($this->exam, 30, 0)]]))->assertForbidden();
        $this->actingAs($coordinator)->getJson("/api/exams/{$this->exam->id}/import-template")->assertForbidden();

        $csv = $this->actingAs($this->admin)->get("/api/exams/{$this->exam->id}/import-template")->assertOk()
            ->assertDownload('plantilla-respuestas-examen-1.csv')->getContent();
        $this->assertStringStartsWith('identificador,grupo,tema,r1,r2,', $csv);
        $this->assertStringEndsWith(",r60\n", $csv);
    }

    public function test_la_importacion_queda_en_audit_logs(): void
    {
        $this->enrolledStudent($this->cycle, '71234561');

        $this->importFile($this->admin, $this->exam, $this->datFile([
            ['71234561', 'A', 'P', $this->answers($this->exam, 30, 0)],
            ['70000000', 'A', 'P', $this->answers($this->exam, 30, 0)],
        ], 'examen-1.dat'))->assertOk();

        $log = AuditLog::sole();
        $this->assertSame(AuditLogger::EXAM_RESULTS_IMPORTED, $log->action);
        $this->assertSame(['file' => 'examen-1.dat', 'total_rows' => 2, 'imported' => 1, 'not_found' => 1, 'errors' => 0], array_intersect_key($log->metadata, array_flip(['file', 'total_rows', 'imported', 'not_found', 'errors'])));
    }
}
