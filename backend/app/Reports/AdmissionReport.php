<?php

namespace App\Reports;

use App\Reports\Support\ReportDocument;
use App\Reports\Support\ReportFilters;
use App\Reports\Support\ReportTable;
use App\Services\Exams\FinalResults;

/**
 * Ingresantes del ciclo: por carrera, según vacantes, nota final ≥ mínimo (120)
 * y desempate por aciertos en quechua del segundo examen.
 */
class AdmissionReport
{
    public function __construct(private FinalResults $finalResults) {}

    public function build(ReportFilters $filters): ReportDocument
    {
        $data = $this->finalResults->forSemester($filters->semester);
        $careers = collect($data['careers'])
            ->when($filters->career, fn ($c) => $c->where('career.id', $filters->career->id))
            ->when($filters->group, fn ($c) => $c->where('career.group', $filters->group))
            ->values();
        $admitted = $data['students']->where('admitted', true)
            ->when($filters->career, fn ($s) => $s->where('career.id', $filters->career->id))
            ->when($filters->group, fn ($s) => $s->where('career.group', $filters->group));

        $notes = [
            'Nota final: '.FinalResults::POLICIES[$data['policy']].'. Sin segundo examen no ingresa.',
            'Ingresan los mejores de cada carrera hasta cubrir sus vacantes, con nota final mayor o igual a '.$this->number($data['min_score']).'. Desempate: aciertos en las preguntas de quechua del segundo examen.',
        ];
        if ($careers->contains('tie_at_cutoff', true)) {
            $notes[] = 'En al menos una carrera el empate persistió en la última vacante: ingresaron todos los empatados.';
        }

        return new ReportDocument(
            title: 'Ingresantes',
            filters: $filters->describe(),
            summary: [
                'Vacantes' => $careers->sum('vacancies'),
                'Ingresantes' => $careers->sum('admitted'),
                'Nota mínima' => $data['min_score'],
            ],
            tables: [
                new ReportTable('Vacantes e ingresantes por carrera', [
                    'career' => 'Carrera', 'group' => 'Grupo', 'vacancies' => 'Vacantes', 'admitted' => 'Ingresantes', 'tie' => 'Empate en la última vacante',
                ], $careers->map(fn ($c) => [
                    'career' => $c['career']['name'], 'group' => $c['career']['group'],
                    'vacancies' => $c['vacancies'], 'admitted' => $c['admitted'], 'tie' => $c['tie_at_cutoff'] ? 'Sí' : 'No',
                ])->all()),
                new ReportTable('Ingresantes', [
                    'career' => 'Carrera', 'rank' => 'Puesto', 'code' => 'Código', 'student' => 'Apellidos y nombres',
                    'dni' => 'DNI', 'final' => 'Nota final', 'tiebreak' => 'Aciertos quechua',
                ], $admitted->map(fn ($s) => [
                    'career' => $s['career']['name'], 'rank' => $s['rank_in_career'], 'code' => $s['enrollment_code'],
                    'student' => $s['student']['name'], 'dni' => $s['student']['dni'], 'final' => $s['final_score'], 'tiebreak' => $s['tiebreak_correct'],
                ])->values()->all()),
            ],
            notes: $notes,
        );
    }

    private function number(float $value): string
    {
        return rtrim(rtrim(number_format($value, 3, '.', ''), '0'), '.');
    }
}
