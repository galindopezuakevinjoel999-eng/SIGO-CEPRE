import type { Metadata } from 'next';
import Link from 'next/link';

import { Pagination, param } from '@/components/Pagination';
import { Badge, CERTIFICATE_STATUS, Card, ENROLLMENT_STATUS, PageHeader, Tabs, inputClass } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { CareerOption, EnrollmentRow, Paginated, SemesterInfo } from '@/lib/types';

export const metadata: Metadata = { title: 'Inscripciones' };

const STATUS_TABS = [
  { value: 'pending', label: 'Por revisar' },
  { value: 'approved', label: 'Aprobadas' },
  { value: 'rejected', label: 'Rechazadas' },
  { value: '', label: 'Todas' },
];

/**
 * Bandeja de inscripciones del ciclo activo (RF16). Solo las enviadas por el
 * estudiante: las que aún están a medias no se revisan.
 */
export default async function EnrollmentsPage({ searchParams }: PageProps<'/panel/inscripciones'>) {
  await requireUser(['admin', 'coordinador']);
  const sp = await searchParams;
  const rawStatus = param(sp.status) ?? 'pending';
  const status = rawStatus === 'todas' ? '' : rawStatus;
  const q = param(sp.q);
  const careerId = param(sp.carrera);
  const page = Math.max(1, Number(param(sp.page)) || 1);

  const [semester, careers] = await Promise.all([
    apiFetch<SemesterInfo>('/semesters/current').catch(() => null),
    apiFetch<CareerOption[]>('/careers'),
  ]);

  const query = new URLSearchParams({ page: String(page), submitted: '1' });
  if (semester) query.set('semester_id', String(semester.id));
  if (status) query.set('status', status);
  if (q) query.set('q', q);
  if (careerId) query.set('career_id', careerId);
  const enrollments = await apiFetch<Paginated<EnrollmentRow>>(`/enrollments?${query}`);

  const filters = { status: status || 'todas', q, carrera: careerId };
  const tabHref = (value: string) => {
    const qs = new URLSearchParams({ status: value || 'todas' });
    if (q) qs.set('q', q);
    if (careerId) qs.set('carrera', careerId);
    return `/panel/inscripciones?${qs}`;
  };

  return (
    <div className="max-w-5xl">
      <PageHeader title="Inscripciones" description={semester?.name ?? 'No hay un ciclo activo: se muestran todas.'} />

      <Tabs items={STATUS_TABS.map((t) => ({ href: tabHref(t.value), label: t.label, active: t.value === status }))} />

      <form className="mb-4 flex flex-wrap gap-2" action="/panel/inscripciones">
        <input type="hidden" name="status" value={status || 'todas'} />
        <label htmlFor="q" className="sr-only">
          Buscar
        </label>
        <input id="q" name="q" defaultValue={q} placeholder="Nombre, DNI, correo o código" className={`${inputClass} mt-0 max-w-xs`} />
        <label htmlFor="carrera" className="sr-only">
          Carrera
        </label>
        <select id="carrera" name="carrera" defaultValue={careerId ?? ''} className={`${inputClass} mt-0 max-w-xs`}>
          <option value="">Todas las carreras</option>
          {careers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-md border border-slate-300 bg-white px-4 text-sm text-slate-700 hover:bg-slate-50">
          Filtrar
        </button>
      </form>

      <Card className="p-0 md:p-0">
        {enrollments.data.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">{status === 'pending' ? 'No hay inscripciones por revisar.' : 'No hay inscripciones con estos filtros.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Estudiante</th>
                  <th className="px-4 py-3 font-medium">Carrera</th>
                  <th className="px-4 py-3 font-medium">Enviada</th>
                  <th className="px-4 py-3 font-medium">Pagos</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enrollments.data.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/panel/inscripciones/${e.id}`} className="font-medium text-teal-800 hover:underline">
                        {e.student?.name ?? `Inscripción ${e.id}`}
                      </Link>
                      <p className="text-xs text-slate-500">DNI {e.student?.dni ?? '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      {e.career?.name ?? '—'}
                      {e.enrollment_code && <p className="font-mono text-xs text-slate-500">{e.enrollment_code}</p>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(e.submitted_at)}</td>
                    <td className="px-4 py-3">
                      {e.validated_payments_count > 0 ? (
                        <Badge tone="success">{e.validated_payments_count} validado{e.validated_payments_count > 1 ? 's' : ''}</Badge>
                      ) : (
                        <Badge>Sin validar</Badge>
                      )}
                      {e.pending_payments_count > 0 && (
                        <p className="mt-1 text-xs text-amber-800">
                          {e.pending_payments_count} por validar
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={ENROLLMENT_STATUS[e.status].tone}>{ENROLLMENT_STATUS[e.status].label}</Badge>
                      {e.certificate_status === 'pending' && (
                        <p className="mt-1 text-xs text-slate-500">{CERTIFICATE_STATUS.pending.label}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Pagination basePath="/panel/inscripciones" params={filters} page={enrollments.current_page} lastPage={enrollments.last_page} />
    </div>
  );
}
