import type { Metadata } from 'next';
import Link from 'next/link';

import { AttendanceCard } from '@/components/AttendanceCard';
import { Badge, Card, PageHeader, type Tone } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/format';
import type { AttendanceRecord, AttendanceStanding, Paginated } from '@/lib/types';

export const metadata: Metadata = { title: 'Mi asistencia' };

const STATUS: Record<AttendanceRecord['status'], { label: string; tone: Tone }> = {
  present: { label: 'Asistió', tone: 'success' },
  late: { label: 'Tardanza', tone: 'info' },
  absent: { label: 'Falta', tone: 'danger' },
};

export default async function AttendancePage({ searchParams }: PageProps<'/panel/asistencia'>) {
  await requireUser(['estudiante']);
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);

  const [standing, records] = await Promise.all([
    apiFetch<AttendanceStanding>('/me/attendance'),
    apiFetch<Paginated<AttendanceRecord>>(`/attendance?page=${page}`),
  ]);

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="Mi asistencia" description="Solo se toma asistencia en clases de 2 horas o más. Las tardanzas no cuentan como faltas." />

      <AttendanceCard standing={standing} />

      <Card title="Registro">
        {records.data.length === 0 ? (
          <p className="text-sm text-slate-600">Aún no hay asistencias registradas.</p>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 text-sm">
              {records.data.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <p className="font-medium text-slate-900">{r.course?.name ?? 'Clase'}</p>
                    <p className="text-slate-500">
                      {formatDate(r.date)}
                      {r.schedule?.start_time && ` · ${formatTime(r.schedule.start_time)}–${formatTime(r.schedule.end_time)}`}
                      {r.remarks && ` · ${r.remarks}`}
                    </p>
                  </div>
                  <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                </li>
              ))}
            </ul>
            {records.last_page > 1 && (
              <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Páginas">
                {page > 1 ? (
                  <Link href={`/panel/asistencia?page=${page - 1}`} className="text-teal-800 underline">
                    Más recientes
                  </Link>
                ) : (
                  <span />
                )}
                <span className="text-slate-500">
                  Página {records.current_page} de {records.last_page}
                </span>
                {page < records.last_page ? (
                  <Link href={`/panel/asistencia?page=${page + 1}`} className="text-teal-800 underline">
                    Anteriores
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
