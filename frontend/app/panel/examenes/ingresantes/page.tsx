import type { Metadata } from 'next';
import Link from 'next/link';

import { param } from '@/components/Pagination';
import { Alert, Badge, Card, PageHeader, Tabs, inputClass } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import type { FinalResults, SemesterInfo } from '@/lib/types';

export const metadata: Metadata = { title: 'Nota final e ingresantes' };

/**
 * Nota final del ciclo y condición de ingreso por carrera, calculadas por el
 * backend con las reglas oficiales (FinalResults). Incluye exámenes en
 * borrador: es la vista previa antes de publicar.
 */
export default async function AdmittedPage({ searchParams }: PageProps<'/panel/examenes/ingresantes'>) {
  await requireUser(['admin', 'coordinador']);
  const sp = await searchParams;
  const careerId = Number(param(sp.carrera)) || null;
  const onlyAdmitted = param(sp.ver) === 'ingresantes';

  const semester = await apiFetch<SemesterInfo>('/semesters/current').catch(() => null);
  if (!semester) {
    return (
      <div className="max-w-5xl">
        <PageHeader title="Nota final e ingresantes" />
        <Alert tone="info">No hay un ciclo activo.</Alert>
      </div>
    );
  }

  const data = await apiFetch<FinalResults>(`/semesters/${semester.id}/final-results`);
  const students = data.students.filter((s) => (!careerId || s.career?.id === careerId) && (!onlyAdmitted || s.admitted));
  const drafts = (['1', '2'] as const).filter((n) => data.exams[n] && data.exams[n]!.status === 'draft');
  const missing = (['1', '2'] as const).filter((n) => !data.exams[n]);

  const href = (patch: { carrera?: number | null; ver?: string | null }) => {
    const qs = new URLSearchParams();
    const c = patch.carrera === undefined ? careerId : patch.carrera;
    const v = patch.ver === undefined ? (onlyAdmitted ? 'ingresantes' : null) : patch.ver;
    if (c) qs.set('carrera', String(c));
    if (v) qs.set('ver', v);
    const s = qs.toString();
    return `/panel/examenes/ingresantes${s ? `?${s}` : ''}`;
  };

  return (
    <div className="max-w-6xl space-y-4">
      <Link href="/panel/examenes" className="text-sm text-teal-800 hover:underline">
        ← Exámenes
      </Link>
      <PageHeader
        title="Nota final e ingresantes"
        description={`${data.semester.name} · ${data.policy.description}. Nota mínima de ingreso: ${formatNumber(data.min_score)}.`}
      />

      {missing.includes('2') ? (
        <Alert tone="warning">Aún no se creó el segundo examen: sin él nadie tiene nota final.</Alert>
      ) : (
        drafts.length > 0 && (
          <Alert tone="info">
            Vista previa: {drafts.map((n) => (n === '1' ? 'el primer examen' : 'el segundo examen')).join(' y ')} aún no {drafts.length > 1 ? 'están publicados' : 'está publicado'}. Los estudiantes ven su
            condición solo cuando se publica.
          </Alert>
        )
      )}

      <Card title="Por carrera" className="p-0 md:p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Carrera</th>
                <th className="px-4 py-2 text-right font-medium">Vacantes</th>
                <th className="px-4 py-2 text-right font-medium">Ingresan</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.careers.map((c) => (
                <tr key={c.career.id} className={c.career.id === careerId ? 'bg-teal-50' : undefined}>
                  <td className="px-4 py-2">
                    <Link href={href({ carrera: c.career.id })} className="text-teal-800 hover:underline">
                      {c.career.name}
                    </Link>
                    <span className="text-xs text-slate-500"> · grupo {c.career.group}</span>
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.vacancies}</td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">{c.admitted}</td>
                  <td className="px-4 py-2">{c.tie_at_cutoff && <Badge tone="info">Empate en la última vacante: ingresan todos</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            { href: href({ ver: null }), label: 'Todos', active: !onlyAdmitted },
            { href: href({ ver: 'ingresantes' }), label: 'Solo ingresantes', active: onlyAdmitted },
          ]}
        />
        <form action="/panel/examenes/ingresantes" className="mb-4 flex gap-2">
          {onlyAdmitted && <input type="hidden" name="ver" value="ingresantes" />}
          <label htmlFor="carrera" className="sr-only">
            Carrera
          </label>
          <select id="carrera" name="carrera" defaultValue={careerId ?? ''} className={`${inputClass} mt-0`}>
            <option value="">Todas las carreras</option>
            {data.careers.map((c) => (
              <option key={c.career.id} value={c.career.id}>
                {c.career.name}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-md border border-slate-300 bg-white px-4 text-sm text-slate-700 hover:bg-slate-50">
            Filtrar
          </button>
        </form>
      </div>

      <Card className="p-0 md:p-0">
        {students.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">No hay estudiantes con estos filtros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Puesto</th>
                  <th className="px-3 py-2 font-medium">Estudiante</th>
                  <th className="px-3 py-2 font-medium">Carrera</th>
                  <th className="px-3 py-2 text-right font-medium">Examen 1</th>
                  <th className="px-3 py-2 text-right font-medium">Examen 2</th>
                  <th className="px-3 py-2 text-right font-medium" title="Aciertos en quechua (desempate)">
                    Quechua
                  </th>
                  <th className="px-3 py-2 text-right font-medium">Nota final</th>
                  <th className="px-3 py-2 font-medium">Condición</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s, i) => (
                  <tr key={s.student?.id ?? i}>
                    <td className="px-3 py-2 font-semibold tabular-nums">{s.rank_in_career ?? '—'}</td>
                    <td className="px-3 py-2">
                      {s.student?.name ?? '—'}
                      <p className="font-mono text-xs text-slate-500">{s.enrollment_code ?? s.student?.dni}</p>
                    </td>
                    <td className="px-3 py-2">{s.career?.name ?? '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(s.exam_1)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(s.exam_2)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{s.tiebreak_correct ?? '—'}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatNumber(s.final_score)}</td>
                    <td className="px-3 py-2">
                      <Badge tone={s.admitted ? 'success' : 'neutral'}>{s.condition}</Badge>
                      {s.reason && <p className="mt-0.5 text-xs text-slate-500">{s.reason}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
