<?php

namespace App\Reports;

use App\Reports\Support\ReportDocument;
use App\Reports\Support\ReportFilters;
use App\Reports\Support\ReportTable;
use App\Services\Exams\FinalResults;

/**
 * Publicación oficial de resultados del ciclo (Excel y PDF): puesto, código,
 * apellidos y nombres, carrera, grupo, nota del examen 1 y 2, nota final y
 * condición (INGRESÓ / NO INGRESÓ). Ordenada por grupo, carrera y puesto.
 */
class PublicationReport
{
    public function __construct(private FinalResults $finalResults) {}

    public function build(ReportFilters $filters): ReportDocument
    {
        $data = $this->finalResults->forSemester($filters->semester);
        $students = $data['students']
            ->when($filters->career, fn ($s) => $s->where('career.id', $filters->career->id))
            ->when($filters->group, fn ($s) => $s->where('career.group', $filters->group));

        $exam = fn (int $n) => $data['exams'][$n]
            ? $data['exams'][$n]->name.($data['exams'][$n]->isPublished() ? '' : ' (borrador)')
            : 'no registrado';

        return new ReportDocument(
            title: 'Resultados oficiales',
            filters: [...$filters->describe(), 'Examen 1' => $exam(1), 'Examen 2' => $exam(2)],
            summary: [
                'Estudiantes' => $students->count(),
                'Ingresaron' => $students->where('admitted', true)->count(),
                'No ingresaron' => $students->where('admitted', false)->count(),
            ],
            tables: [
                new ReportTable('Resultados', [
                    'rank' => 'Puesto', 'code' => 'Código', 'student' => 'Apellidos y nombres', 'career' => 'Carrera',
                    'group' => 'Grupo', 'exam_1' => 'Nota examen 1', 'exam_2' => 'Nota examen 2', 'final' => 'Nota final',
                    'condition' => 'Condición',
                ], $students->map(fn ($s) => [
                    'rank' => $s['rank_in_career'],
                    'code' => $s['enrollment_code'],
                    'student' => $s['student']['name'],
                    'career' => $s['career']['name'] ?? null,
                    'group' => $s['group'],
                    'exam_1' => $s['exam_1'],
                    'exam_2' => $s['exam_2'],
                    'final' => $s['final_score'],
                    'condition' => $s['condition'],
                ])->values()->all()),
            ],
            notes: [
                'Puesto dentro de la carrera, por nota final y desempate con las preguntas de quechua del segundo examen.',
                'Nota final: '.FinalResults::POLICIES[$data['policy']].'. Nota mínima de ingreso: '.$data['min_score'].'.',
            ],
        );
    }
}
