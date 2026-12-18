<?php

namespace App\Services\Exams;

use App\Models\Career;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamResult;
use App\Models\ExamResultCourse;
use App\Models\User;
use App\Services\AttendanceRules;
use App\Services\AuditLogger;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Importa las hojas de respuestas del lector óptico (RF31, RF32).
 *
 * Por cada hoja:
 *  1. Identificador, grupo (A/B/C) y tema (P–T) válidos, y clave completa para
 *     ese grupo y tema.
 *  2. Calificación con ExamGrader: total y por curso; quechua solo desempate.
 *     Respuestas distintas de A–E o en blanco → error.
 *  3. Estudiante por DNI o código de matrícula (config optical_reader.identifier),
 *     con matrícula aprobada en el ciclo del examen y del mismo grupo que marcó.
 *  4. No inhabilitado por inasistencia (AttendanceRules): no puede rendir el examen.
 * Luego genera el ranking (ExamRanking) y deja constancia en audit_logs.
 *
 * Reimportar reemplaza todos los resultados del examen. Si ninguna hoja es
 * válida no se toca nada: los resultados anteriores se conservan.
 *
 * El formato del archivo lo resuelve el ResultReader (DAT o CSV); esta clase
 * solo trabaja con hojas normalizadas.
 */
class ExamResultImporter
{
    public function __construct(
        private ExamRanking $ranking,
        private AuditLogger $audit,
        private AnswerKeys $answerKeys,
        private ExamGrader $grader,
        private AttendanceRules $attendance,
    ) {}

    /** @throws InvalidResultFile */
    public function import(Exam $exam, ResultReader $reader, string $path, User $actor, ?string $fileName = null): ImportReport
    {
        $report = new ImportReport;
        $rows = collect($reader->rows($path));
        $report->totalRows = $rows->count();

        $keys = $this->answerKeys->completeKeys($exam);
        $students = $this->studentsByIdentifier($exam, $rows->pluck('identifier')->filter()->unique()->values());
        $placements = $this->placementsInSemester($exam, $students);

        $valid = [];
        $firstLine = [];

        foreach ($rows as $row) {
            /** @var AnswerSheetRow $row */
            $errors = $this->checkSheet($row, $keys);
            $graded = null;

            if (! $errors) {
                $graded = $this->grader->grade($exam, $keys["{$row->group}-{$row->theme}"], $row->answers);
                $errors = $graded['errors'];
            }

            if (! $errors && isset($firstLine[$row->identifier])) {
                $errors[] = "Identificador repetido en el archivo (ya aparece en la línea {$firstLine[$row->identifier]}).";
            }

            if ($errors) {
                $report->addError($row, $errors);

                continue;
            }

            $firstLine[$row->identifier] = $row->line;
            $student = $students->get($row->identifier);

            if (! $student) {
                $report->addNotFound($row);

                continue;
            }

            if ($studentErrors = $this->checkStudent($exam, $student, $row, $placements[$student->id] ?? null)) {
                $report->addError($row, $studentErrors);

                continue;
            }

            $valid[] = ['student' => $student, 'row' => $row, 'graded' => $graded, 'placement' => $placements[$student->id]];
        }

        $report->imported = count($valid);

        if ($valid) {
            $this->replaceResults($exam, $valid, $report, $actor, $fileName);
        }

        return $report;
    }

    /** @return list<string> */
    private function checkSheet(AnswerSheetRow $row, array $keys): array
    {
        $errors = [];

        if ($row->identifier === '') {
            $errors[] = 'Falta el identificador del estudiante.';
        }
        if (! isset(Career::GROUPS[$row->group])) {
            $errors[] = "Grupo inválido: \"{$row->group}\" (A, B o C).";
        }
        if (! in_array($row->theme, Exam::THEMES, true)) {
            $errors[] = "Tema inválido: \"{$row->theme}\" (P, Q, R, S o T).";
        }
        if (! $errors && ! isset($keys["{$row->group}-{$row->theme}"])) {
            $errors[] = "No hay clave completa para el grupo {$row->group}, tema {$row->theme}.";
        }

        return $errors;
    }

    /** @return list<string> */
    private function checkStudent(Exam $exam, User $student, AnswerSheetRow $row, ?array $placement): array
    {
        if (! $placement) {
            return ['El estudiante no tiene matrícula aprobada en el ciclo del examen.'];
        }

        if ($placement['group'] !== $row->group) {
            return ["El estudiante es del grupo {$placement['group']}, pero marcó el grupo {$row->group}."];
        }

        $standing = $this->attendance->standing($student, $exam->semester);
        if ($standing['status'] === AttendanceRules::STATUS_DISABLED) {
            return ["Estudiante inhabilitado por inasistencia ({$standing['absence_percent']} % de faltas): no puede rendir el examen."];
        }

        return [];
    }

    /**
     * Estudiantes por identificador: DNI, o código de matrícula del ciclo del examen.
     *
     * @return Collection<string, User>
     */
    private function studentsByIdentifier(Exam $exam, Collection $identifiers): Collection
    {
        if (config('optical_reader.identifier') === 'enrollment_code') {
            return Enrollment::with('student')
                ->where('semester_id', $exam->semester_id)
                ->whereIn('enrollment_code', $identifiers)
                ->get()
                ->filter(fn (Enrollment $e) => $e->student)
                ->mapWithKeys(fn (Enrollment $e) => [$e->enrollment_code => $e->student]);
        }

        return User::where('role', User::ROLE_ESTUDIANTE)->whereIn('dni', $identifiers)->get()->keyBy('dni');
    }

    /**
     * Carrera y grupo de cada estudiante: los de su matrícula aprobada en el ciclo del examen.
     *
     * @return array<int, array{group: string, career_id: ?int}>
     */
    private function placementsInSemester(Exam $exam, Collection $students): array
    {
        if (! $exam->semester_id || $students->isEmpty()) {
            return [];
        }

        return Enrollment::with('career:id,group')
            ->where('semester_id', $exam->semester_id)
            ->where('status', 'approved')
            ->whereIn('student_id', $students->pluck('id'))
            ->get()
            ->mapWithKeys(fn (Enrollment $e) => [$e->student_id => ['group' => $e->group ?? $e->career?->group, 'career_id' => $e->career_id]])
            ->filter(fn ($p) => $p['group'])
            ->all();
    }

    private function replaceResults(Exam $exam, array $valid, ImportReport $report, User $actor, ?string $fileName): void
    {
        DB::transaction(function () use ($exam, $valid, $report, $actor, $fileName) {
            $replaced = $exam->results()->count();
            $exam->results()->delete(); // los resultados por curso se borran en cascada

            $now = now();
            foreach ($valid as ['student' => $student, 'row' => $row, 'graded' => $graded, 'placement' => $placement]) {
                $result = ExamResult::create([
                    'exam_id' => $exam->id,
                    'student_id' => $student->id,
                    'theme' => $row->theme,
                    'answers' => $row->answersString(),
                    'correct' => $graded['correct'],
                    'wrong' => $graded['wrong'],
                    'blank' => $graded['blank'],
                    'score' => $graded['score'],
                    'tiebreak_correct' => $graded['tiebreak_correct'],
                    'group' => $placement['group'],
                    'career_id' => $placement['career_id'],
                ]);

                ExamResultCourse::insert(array_map(fn ($courseId, $c) => [
                    'exam_result_id' => $result->id, 'course_id' => $courseId,
                    'correct' => $c['correct'], 'wrong' => $c['wrong'], 'blank' => $c['blank'], 'score' => $c['score'],
                    'created_at' => $now, 'updated_at' => $now,
                ], array_keys($graded['courses']), $graded['courses']));
            }

            $this->ranking->recalculate($exam);
            $exam->forceFill(['results_imported_at' => $now])->save();

            $this->audit->record($actor, null, AuditLogger::EXAM_RESULTS_IMPORTED, null, [
                'exam_id' => $exam->id,
                'exam_name' => $exam->name,
                'file' => $fileName,
                'total_rows' => $report->totalRows,
                'imported' => $report->imported,
                'not_found' => count($report->notFound),
                'errors' => count($report->errors),
                'replaced_results' => $replaced,
            ]);
        });
    }
}
