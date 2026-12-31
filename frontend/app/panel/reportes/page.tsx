import type { Metadata } from 'next';

import { param } from '@/components/Pagination';
import { Alert, PageHeader, Tabs, inputClass } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import type { CareerOption, Classroom, Dashboard, Exam, Paginated, ReportDocument, SemesterInfo } from '@/lib/types';

import { DashboardView } from './DashboardView';
import { ReportView } from './ReportView';

export const metadata: Metadata = { title: 'Reportes' };

const REPORTS = [
  { key: 'resumen', label: 'Resumen' },
  { key: 'matricula', label: 'Matrícula' },
  { key: 'pagos', label: 'Pagos' },
  { key: 'academico', label: 'Académico' },
  { key: 'asistencia', label: 'Asistencia' },
  { key: 'ingresantes', label: 'Ingresantes' },
  { key: 'publicacion', label: 'Publicación' },
  { key: 'indicadores', label: 'Indicadores de la tesis', adminOnly: true },
] as const;

const GROUPS = { A: 'Ingenierías', B: 'Salud', C: 'Ciencias de la empresa' };

/**
 * Dashboard y reportes (RF38–RF41) con filtros de ciclo, carrera, grupo y
 * aula. Cada reporte se ve en pantalla y se descarga en PDF o Excel; los
 * indicadores de la investigación son solo para administración.
 */
export default async function ReportsPage({ searchParams }: PageProps<'/panel/reportes'>) {
  const user = await requireUser(['admin', 'coordinador']);
  const sp = await searchParams;
  const available = REPORTS.filter((r) => !('adminOnly' in r) || user.role === 'admin');
  const report = available.find((r) => r.key === param(sp.reporte))?.key ?? 'resumen';

  const [semesters, careers, classrooms, current] = await Promise.all([
    apiFetch<(SemesterInfo & { is_active: boolean })[]>('/semesters'),
    apiFetch<CareerOption[]>('/careers'),
    apiFetch<Classroom[]>('/classrooms'),
    apiFetch<SemesterInfo>('/semesters/current').catch(() => null),
  ]);

  const semesterId = param(sp.ciclo) ?? (current ? String(current.id) : semesters[0] ? String(semesters[0].id) : undefined);
  const filters = {
    semester_id: semesterId,
    career_id: param(sp.carrera),
    group: param(sp.grupo)?.toUpperCase(),
    classroom_id: param(sp.aula),
  };
  // Estado de la URL de la página (nombres en español) y de la API.
  const pageParams = { ciclo: semesterId, carrera: filters.career_id, grupo: filters.group, aula: filters.classroom_id };
  const apiQuery = new URLSearchParams(Object.entries(filters).filter((e): e is [string, string] => Boolean(e[1])));

  const exams =
    report === 'academico' && semesterId ? (await apiFetch<Paginated<Exam>>(`/exams?semester_id=${semesterId}`).catch(() => null))?.data.filter((e) => e.status === 'published') ?? [] : [];
  const examId = param(sp.examen);
  if (report === 'academico' && examId) apiQuery.set('exam_id', examId);

  const tabHref = (key: string) => {
    const qs = new URLSearchParams(Object.entries({ ...pageParams, reporte: key === 'resumen' ? undefined : key }).filter((e): e is [string, string] => Boolean(e[1])));
    return `/panel/reportes${qs.size ? `?${qs}` : ''}`;
  };

  // Primero los datos (un 422 de filtros se muestra como aviso); después la vista.
  type Loaded = { kind: 'dashboard'; data: Dashboard } | { kind: 'document'; data: ReportDocument; base: string } | { kind: 'error'; message: string } | { kind: 'none' };
  let loaded: Loaded = { kind: 'none' };
  if (semesterId) {
    try {
      if (report === 'resumen') {
        loaded = { kind: 'dashboard', data: await apiFetch<Dashboard>(`/admin/dashboard?${apiQuery}`) };
      } else {
        const path = report === 'indicadores' ? '/admin/research-indicators' : `/admin/reports/${report}`;
        const query = report === 'indicadores' ? `${apiQuery}&format=document` : String(apiQuery);
        loaded = { kind: 'document', data: await apiFetch<ReportDocument>(`${path}?${query}`), base: `/api${path}?${apiQuery}` };
      }
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 422) throw e;
      loaded = { kind: 'error', message: Object.values(e.errors).flat()[0] ?? e.message };
    }
  }

  const content =
    loaded.kind === 'dashboard' ? (
      <DashboardView data={loaded.data} />
    ) : loaded.kind === 'document' ? (
      <ReportView report={loaded.data} downloads={{ pdf: `${loaded.base}&format=pdf`, xlsx: `${loaded.base}&format=xlsx` }} />
    ) : loaded.kind === 'error' ? (
      <Alert tone="danger">{loaded.message}</Alert>
    ) : (
      <Alert tone="info">Aún no hay ciclos registrados.</Alert>
    );

  return (
    <div className="max-w-6xl">
      <PageHeader title="Reportes" description="Indicadores del ciclo y reportes para descargar en PDF o Excel." />

      {/* Filtros en una sola fila, antes de los datos. */}
      <form action="/panel/reportes" className="mb-4 flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3">
        {report !== 'resumen' && <input type="hidden" name="reporte" value={report} />}
        <Select name="ciclo" label="Ciclo" value={semesterId} options={semesters.map((s) => [String(s.id), s.name])} />
        <Select name="carrera" label="Carrera" value={filters.career_id} options={careers.map((c) => [String(c.id), c.name])} empty="Todas" />
        <Select name="grupo" label="Grupo" value={filters.group} options={Object.entries(GROUPS).map(([g, l]) => [g, `${g} · ${l}`])} empty="Todos" />
        <Select name="aula" label="Aula" value={filters.classroom_id} options={classrooms.map((c) => [String(c.id), `Aula ${c.number}`])} empty="Todas" />
        {report === 'academico' && (
          <Select name="examen" label="Examen" value={examId} options={exams.map((e) => [String(e.id), e.name])} empty="Todos los publicados" />
        )}
        <button type="submit" className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
          Aplicar
        </button>
      </form>

      <Tabs items={available.map((r) => ({ href: tabHref(r.key), label: r.label, active: r.key === report }))} />

      {content}
    </div>
  );
}

function Select({ name, label, value, options, empty }: { name: string; label: string; value?: string; options: [string, string][]; empty?: string }) {
  return (
    <div>
      <label htmlFor={`f-${name}`} className="block text-xs text-slate-500">
        {label}
      </label>
      <select id={`f-${name}`} name={name} defaultValue={value ?? ''} className={`${inputClass} mt-0 max-w-[14rem]`}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}
