<?php

namespace Tests\Feature\Reports;

use App\Models\Career;
use App\Models\Classroom;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsAnswerSheets;
use Tests\TestCase;

/**
 * Desempeño por curso: promedio de aciertos por curso, por estudiante, aula,
 * carrera y grupo, en el dashboard y en el reporte académico.
 * Clave de prueba: RM = preguntas 1–30, RV = 31–60.
 *
 *  Ana  (SIS, grupo A, aula 01): 45 correctas → RM 30, RV 15
 *  Luis (SIS, grupo A, aula 01): 15 correctas → RM 15, RV 0
 *  Rosa (PSI, grupo B, aula 02): 60 correctas → RM 30, RV 30
 */
class CoursePerformanceTest extends TestCase
{
    use BuildsAnswerSheets;
    use RefreshDatabase;

    private User $admin;

    private Exam $exam;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->admin()->create();
        $cycle = Semester::factory()->active()->create();
        $this->exam = Exam::factory()->for($cycle)->create(['name' => 'Primer examen']);
        $this->loadKey($this->exam, 'A', 'P');
        $this->loadKey($this->exam, 'B', 'P');

        $sis = Career::factory()->create(['code' => 'SIS', 'name' => 'Ingeniería de Sistemas', 'group' => 'A']);
        $psi = Career::factory()->create(['code' => 'PSI', 'name' => 'Psicología', 'group' => 'B']);
        $aula = fn ($n) => Classroom::factory()->create(['number' => $n]);
        [$aula01, $aula02] = [$aula('01'), $aula('02')];

        $students = [['71000001', 'Ana', $sis, $aula01, 45], ['71000002', 'Luis', $sis, $aula01, 15], ['71000003', 'Rosa', $psi, $aula02, 60]];
        $sheets = [];
        foreach ($students as [$dni, $name, $career, $classroom, $correct]) {
            $student = $this->enrolledStudent($cycle, $dni, $career);
            $student->update(['name' => $name]);
            Enrollment::where('student_id', $student->id)->update(['classroom_id' => $classroom->id]);
            $sheets[] = [$dni, $career->group, 'P', $this->answers($this->exam, $correct, 0)];
        }

        $this->importFile($this->admin, $this->exam, $this->datFile($sheets))->assertOk();
        $this->exam->update(['status' => Exam::STATUS_PUBLISHED]);
    }

    private function find(array $rows, array $where): array
    {
        return collect($rows)->first(fn ($r) => array_intersect_assoc($where, $r) === $where);
    }

    public function test_dashboard_promedio_de_aciertos_por_curso(): void
    {
        $exam = $this->actingAs($this->admin)->getJson('/api/admin/dashboard')->assertOk()->json('last_exam');

        $this->assertEquals(25, $this->find($exam['by_course'], ['course_code' => 'RM'])['avg_correct']);   // (30 + 15 + 30) / 3
        $this->assertEquals(15, $this->find($exam['by_course'], ['course_code' => 'RV'])['avg_correct']);   // (15 + 0 + 30) / 3
        $this->assertEquals(22.5, $this->find($exam['by_group_and_course'], ['dimension' => 'A', 'course_code' => 'RM'])['avg_correct']);
        $this->assertEquals(30, $this->find($exam['by_group_and_course'], ['dimension' => 'B', 'course_code' => 'RV'])['avg_correct']);
    }

    public function test_reporte_academico_por_curso_aula_carrera_grupo_y_estudiante(): void
    {
        $tables = collect($this->actingAs($this->admin)->getJson('/api/admin/reports/academico')->assertOk()->json('tables'))->keyBy('title');

        $byCareer = $tables['Primer examen: por carrera y curso']['rows'];
        $this->assertEquals(7.5, $this->find($byCareer, ['career' => 'Ingeniería de Sistemas', 'course_code' => 'RV'])['avg_correct']);

        $byClassroom = $tables['Primer examen: por aula y curso']['rows'];
        $this->assertEquals(22.5, $this->find($byClassroom, ['classroom' => '01', 'course_code' => 'RM'])['avg_correct']);

        $byGroup = $tables['Primer examen: por grupo y curso']['rows'];
        $this->assertEquals(30, $this->find($byGroup, ['group' => 'B', 'course_code' => 'RM'])['avg_correct']);

        $wide = $tables['Primer examen: aciertos por estudiante y curso'];
        $this->assertSame(['student' => 'Estudiante', 'dni' => 'DNI', 'RM' => 'Razonamiento Matemático', 'RV' => 'Razonamiento Verbal'], $wide['columns']);
        $this->assertSame(['student' => 'Luis', 'dni' => '71000002', 'RM' => 15, 'RV' => 0], $this->find($wide['rows'], ['dni' => '71000002']));
    }

    public function test_el_estudiante_ve_su_desempeno_por_curso(): void
    {
        $ana = User::where('dni', '71000001')->sole();

        $courses = $this->actingAs($ana)->getJson('/api/me/exam-results')->assertOk()->json('0.results.0.courses');

        $this->assertSame([
            ['course' => ['code' => 'RM', 'name' => 'Razonamiento Matemático'], 'correct' => 30, 'wrong' => 0, 'blank' => 0, 'score' => 150],
            ['course' => ['code' => 'RV', 'name' => 'Razonamiento Verbal'], 'correct' => 15, 'wrong' => 0, 'blank' => 15, 'score' => 82.5],
        ], $courses);
    }
}
