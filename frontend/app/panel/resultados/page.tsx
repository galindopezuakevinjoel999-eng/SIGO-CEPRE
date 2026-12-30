import type { Metadata } from 'next';

import { Alert, Badge, Card, PageHeader, Stat } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatDate, formatNumber } from '@/lib/format';
import type { ExamHistory } from '@/lib/types';

export const metadata: Metadata = { title: 'Mis resultados' };

type Result = ExamHistory['results'][number];

function ExamCard({ result }: { result: Result }) {
  return (
    <Card
      title={
        <span className="flex flex-wrap items-center justify-between gap-2">
          {result.exam.name}
          <span className="text-sm font-normal text-slate-500">{formatDate(result.exam.date)}</span>
        </span>
      }
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Puntaje" value={formatNumber(result.score)} />
        <Stat label="Puesto general" value={result.rank ?? '—'} hint={`de ${result.participants}`} />
        <Stat
          label={`Puesto en grupo ${result.group ?? ''}`}
          value={result.rank_in_group ?? '—'}
          hint={result.group_participants ? `de ${result.group_participants}` : undefined}
        />
        <Stat label="Puesto en tu carrera" value={result.rank_in_career ?? '—'} />
      </div>

      {result.correct !== null && (
        <p className="mt-4 text-sm text-slate-600">
          {result.correct} correctas · {result.wrong} incorrectas · {result.blank} en blanco
        </p>
      )}

      {result.courses.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <caption className="sr-only">Desempeño por curso</caption>
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Curso</th>
                <th className="py-2 px-2 text-right font-medium">Correctas</th>
                <th className="py-2 px-2 text-right font-medium">Incorrectas</th>
                <th className="py-2 px-2 text-right font-medium">En blanco</th>
                <th className="py-2 pl-2 text-right font-medium">Puntaje</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {result.courses.map((c, i) => (
                <tr key={c.course?.code ?? i}>
                  <td className="py-2 pr-3 text-slate-900">{c.course?.name ?? '—'}</td>
                  <td className="py-2 px-2 text-right">{c.correct}</td>
                  <td className="py-2 px-2 text-right">{c.wrong}</td>
                  <td className="py-2 px-2 text-right">{c.blank}</td>
                  <td className="py-2 pl-2 text-right font-medium text-slate-900">{formatNumber(c.score)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default async function ResultsPage() {
  await requireUser(['estudiante']);
  const history = await apiFetch<ExamHistory[]>('/me/exam-results');

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Mis resultados" description="Resultados publicados de tus exámenes, por ciclo." />

      {history.length === 0 && <Alert tone="info">Aún no hay resultados publicados.</Alert>}

      {history.map((cycle) => (
        <section key={cycle.semester?.id ?? 0} className="space-y-4">
          <h2 className="font-semibold text-slate-900">{cycle.semester?.name ?? 'Sin ciclo'}</h2>

          {cycle.final && (
            <Card
              title={
                <span className="flex items-center justify-between gap-2">
                  Nota final del ciclo
                  <Badge tone={cycle.final.condition === 'INGRESÓ' ? 'success' : 'neutral'}>{cycle.final.condition}</Badge>
                </span>
              }
            >
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Stat label="Primer examen" value={formatNumber(cycle.final.exam_1)} />
                <Stat label="Segundo examen" value={formatNumber(cycle.final.exam_2)} />
                <Stat label="Nota final" value={formatNumber(cycle.final.final_score)} />
                <Stat label="Puesto en tu carrera" value={cycle.final.rank_in_career ?? '—'} />
              </div>
              {cycle.final.reason && <p className="mt-3 text-sm text-slate-600">{cycle.final.reason}</p>}
            </Card>
          )}

          {cycle.results.map((result) => (
            <ExamCard key={result.exam.id} result={result} />
          ))}
        </section>
      ))}
    </div>
  );
}
