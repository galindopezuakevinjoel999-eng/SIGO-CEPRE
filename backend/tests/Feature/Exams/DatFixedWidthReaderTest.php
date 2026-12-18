<?php

namespace Tests\Feature\Exams;

use App\Models\Exam;
use App\Models\ExamResult;
use App\Models\Semester;
use App\Models\User;
use App\Services\Exams\AnswerSheetRow;
use App\Services\Exams\DatFixedWidthReader;
use App\Services\Exams\InvalidResultFile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\Concerns\BuildsAnswerSheets;
use Tests\TestCase;

/**
 * Lector del .DAT del lector óptico (ancho fijo, esquema en config/optical_reader.php).
 * Fixture: tests/Fixtures/optical/examen-ficticio.dat, en ANSI (Windows-1252) con CRLF:
 *   línea 1  71234561 A P  34 correctas, 5 incorrectas, 21 en blanco con "*"
 *   línea 2  (vacía)
 *   línea 3  71234562 A Q  60 en blanco con espacios
 *   línea 4  (solo espacios)
 *   línea 5  71234563 B R  una "Ñ" en la pregunta 5
 *   línea 6  71234564 C S  línea corta: solo 3 respuestas
 */
class DatFixedWidthReaderTest extends TestCase
{
    use BuildsAnswerSheets;
    use RefreshDatabase;

    private const FIXTURE = __DIR__.'/../../Fixtures/optical/examen-ficticio.dat';

    /** @return list<AnswerSheetRow> */
    private function read(string $path = self::FIXTURE, ?array $schema = null): array
    {
        return iterator_to_array((new DatFixedWidthReader($schema))->rows($path), false);
    }

    public function test_lee_una_hoja_por_linea_y_omite_las_vacias(): void
    {
        $rows = $this->read();

        $this->assertSame([1, 3, 5, 6], array_column(array_map(fn ($r) => (array) $r, $rows), 'line'));
        $this->assertSame(['71234561', '71234562', '71234563', '71234564'], array_map(fn ($r) => $r->identifier, $rows));
        $this->assertSame(['AP', 'AQ', 'BR', 'CS'], array_map(fn ($r) => $r->group.$r->theme, $rows));
    }

    public function test_espacio_y_asterisco_son_respuestas_en_blanco(): void
    {
        [$first, $second] = $this->read();

        $this->assertSame(['A', 'B', 'C', 'D', 'E'], array_slice($first->answers, 0, 5));
        $this->assertSame([null, null], array_slice($first->answers, 39, 2), '"*" = en blanco');
        $this->assertSame([], array_filter($second->answers), 'Solo espacios: todo en blanco');
    }

    public function test_convierte_el_ansi_windows_1252_a_utf8(): void
    {
        $third = $this->read()[2];

        $this->assertSame('Ñ', $third->answers[4]);
    }

    public function test_una_linea_corta_deja_en_blanco_las_preguntas_que_faltan(): void
    {
        $fourth = $this->read()[3];

        $this->assertSame(['A', 'B', 'C'], $fourth->answers);
    }

    public function test_tambien_lee_utf8_y_saltos_lf(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'dat');
        file_put_contents($path, "\xEF\xBB\xBF71234561AP ABCÑ\n");

        $row = $this->read($path)[0];
        @unlink($path);

        $this->assertSame('71234561', $row->identifier);
        $this->assertSame(['A', 'B', 'C', 'Ñ'], $row->answers);
    }

    public function test_el_esquema_se_ajusta_por_configuracion(): void
    {
        // Otro lector: código de 10 caracteres, tema antes que el grupo, respuestas desde la 15.
        $path = tempnam(sys_get_temp_dir(), 'dat');
        // Columnas: 1–10 código, 11 tema, 12 grupo, 13–14 separador, 15+ respuestas.
        file_put_contents($path, "ASIS000001QA  AB*D\r\n");

        $row = $this->read($path, [
            'identifier' => ['start' => 1, 'length' => 10],
            'group' => ['start' => 12, 'length' => 1],
            'theme' => ['start' => 11, 'length' => 1],
            'answers_start' => 15,
            'blank_characters' => [' ', '*'],
        ])[0];
        @unlink($path);

        $this->assertSame(['ASIS000001', 'A', 'Q'], [$row->identifier, $row->group, $row->theme]);
        $this->assertSame(['A', 'B', null, 'D'], $row->answers);
    }

    public function test_un_archivo_sin_hojas_es_invalido(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'dat');
        file_put_contents($path, "\r\n   \r\n");

        $this->expectException(InvalidResultFile::class);
        try {
            $this->read($path);
        } finally {
            @unlink($path);
        }
    }

    public function test_importa_el_dat_ficticio_de_punta_a_punta(): void
    {
        $admin = User::factory()->admin()->create();
        $cycle = Semester::factory()->active()->create();
        $exam = Exam::factory()->for($cycle)->create();
        foreach (['AP', 'AQ', 'BR', 'CS'] as $set) {
            $this->loadKey($exam, $set[0], $set[1]);
        }
        $this->enrolledStudent($cycle, '71234561', 'A');
        $this->enrolledStudent($cycle, '71234562', 'A');
        $this->enrolledStudent($cycle, '71234563', 'B');
        $this->enrolledStudent($cycle, '71234564', 'C');

        $file = new UploadedFile(self::FIXTURE, 'examen-ficticio.dat', null, null, true);

        $report = $this->importFile($admin, $exam, $file)->assertOk()->json('report');

        $this->assertSame(4, $report['total_rows']);
        $this->assertSame(3, $report['imported']);
        $this->assertSame([5], array_column($report['errors'], 'line'));
        $this->assertSame('Respuesta inválida en la pregunta 5: "Ñ" (solo A, B, C, D, E o en blanco).', $report['errors'][0]['errors'][0]);

        $scores = ExamResult::with('student')->get()->mapWithKeys(fn ($r) => [$r->student->dni => $r->score])->all();
        $this->assertSame(180.0, $scores['71234561']); // 34 × 5 − 5 × 0.1 + 21 × 0.5
        $this->assertSame(30.0, $scores['71234562']);  // 60 en blanco × 0.5
        $this->assertSame(43.5, $scores['71234564']);  // A, B, C correctas (15) + 57 en blanco (28.5)
    }
}
