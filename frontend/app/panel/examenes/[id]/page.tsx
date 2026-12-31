import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Pagination, param } from '@/components/Pagination';
import { Alert, Badge, Card, EXAM_STATUS, Tabs } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import { formatDate, formatNumber } from '@/lib/format';
import type { AnswerKeySummary, Exam, ExamResultRow, Paginated } from '@/lib/types';

import { AnswerKeysPanel, ExamLifecycle, ExamSettingsForm, ImportResultsForm } from './ExamTools';

export const metadata: Metadata = { title: 'Examen' };

export default async function ExamPage({ params, searchParams }: PageProps<'/panel/examenes/[id]'>) {
  const user = await requireUser(['admin', 'coordinador']);
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^\d+$/.test(id)) notFound();

  const group = param(sp.grupo)?.toUpperCase();
  const page = Math.max(1, Number(param(sp.page)) || 1);
  const resultsQuery = new URLSearchParams({ page: String(page) });
  if (group) resultsQuery.set('group', group);

  const [exam, keys, results] = await Promise.all([
    apiFetch<Exam>(`/exams/${id}`).catch((e) => {
      if (e instanceof ApiError && e.status === 404) notFound();
      throw e;
    }),
    apiFetch<AnswerKeySummary>(`/exams/${id}/answer-keys`),
    apiFetch<Paginated<ExamResultRow>>(`/exams/${id}/results?${resultsQuery}`),
  ]);

  const editable = user.role === 'admin' && exam.status === 'draft';
  const hasResults = (exam.results_count ?? 0) > 0;
  const isSecond = exam.exam_number === 2;
  const base = `/panel/examenes/${exam.id}`;

  return (
    <div className="max-w-6xl space-y-4">
      <Link href="/panel/examenes" className="text-sm text-teal-800 hover:underline">
        ← Exámenes
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{exam.name}</h1>
          <p className="text-sm text-slate-600">
            {exam.semester?.name} · {formatDate(exam.date)} · {exam.total_questions} preguntas · correcta {formatNumber(exam.points_correct)}, incorrecta{' '}
            {formatNumber(exam.points_wrong)}, en blanco {formatNumber(exam.points_blank)}
          </p>
        </div>
        <Badge tone={EXAM_STATUS[exam.status].tone}>{EXAM_STATUS[exam.status].label}</Badge>
      </div>

      {exam.status === 'published' && (
        <Alert tone="success">
          Publicado el {formatDate(exam.published_at)}: los estudiantes ya ven sus resultados. El examen ya no se puede modificar.
        </Alert>
      )}
      {user.role === 'coordinador' && exam.status === 'draft' && <Alert tone="info">Solo lectura: administración carga las claves, importa y publica.</Alert>}

      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0 space-y-4">
          <Card title="1. Claves de respuestas">
            <AnswerKeysPanel exam={exam} summary={keys} editable={editable} />
          </Card>

          {editable && (
            <Card title="2. Importar hojas de respuestas">
              <ImportResultsForm exam={exam} hasResults={hasResults} />
              {exam.results_imported_at && <p className="mt-3 text-xs text-slate-500">Última importación: {formatDate(exam.results_imported_at)}.</p>}
            </Card>
          )}

          <Card title={editable ? '3. Ranking' : 'Ranking'}>
            <Tabs
              items={['', 'A', 'B', 'C'].map((g) => ({
                href: g ? `${base}?grupo=${g}` : base,
                label: g ? `Grupo ${g}` : 'General',
                active: (group ?? '') === g,
              }))}
            />
            {results.data.length === 0 ? (
              <p className="text-sm text-slate-600">{hasResults ? 'No hay resultados en este grupo.' : 'Aún no se importaron resultados.'}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-2 py-2 font-medium">{group ? 'Puesto grupo' : 'Puesto'}</th>
                      <th className="px-2 py-2 font-medium">Estudiante</th>
                      <th className="px-2 py-2 font-medium">Carrera</th>
                      <th className="px-2 py-2 font-medium">Tema</th>
                      <th className="px-2 py-2 text-right font-medium" title="Correctas / incorrectas / en blanco">
                        C / I / B
                      </th>
                      {isSecond && (
                        <th className="px-2 py-2 text-right font-medium" title="Aciertos en quechua (desempate)">
                          Quechua
                        </th>
                      )}
                      <th className="px-2 py-2 text-right font-medium">Puntaje</th>
                      <th className="px-2 py-2 text-right font-medium">Puesto carrera</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {results.data.map((r) => (
                      <tr key={r.id}>
                        <td className="px-2 py-2 font-semibold tabular-nums">{(group ? r.rank_in_group : r.rank) ?? '—'}</td>
                        <td className="px-2 py-2">
                          {r.student?.name ?? '—'}
                          <p className="font-mono text-xs text-slate-500">{r.student?.dni}</p>
                        </td>
                        <td className="px-2 py-2">
                          {r.career?.name ?? '—'}
                          {r.group && <span className="text-xs text-slate-500"> · {r.group}</span>}
                        </td>
                        <td className="px-2 py-2">{r.theme}</td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {r.correct} / {r.wrong} / {r.blank}
                        </td>
                        {isSecond && <td className="px-2 py-2 text-right tabular-nums">{r.tiebreak_correct ?? '—'}</td>}
                        <td className="px-2 py-2 text-right font-semibold tabular-nums">{formatNumber(r.score)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{r.rank_in_career ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination basePath={base} params={{ grupo: group }} page={results.current_page} lastPage={results.last_page} />
          </Card>
        </div>

        {editable && (
          <aside className="space-y-4">
            <Card title="Publicación">
              <ExamLifecycle exam={exam} canPublish={hasResults} />
            </Card>
            <Card title="Datos del examen">
              <ExamSettingsForm exam={exam} />
            </Card>
          </aside>
        )}
      </div>
    </div>
  );
}
