import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Card, PageHeader } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import type { Schedule } from '@/lib/types';

import { DeleteSchedule } from '../DeleteSchedule';
import { loadScheduleOptions } from '../options';
import { ScheduleForm } from '../ScheduleForm';

export const metadata: Metadata = { title: 'Editar clase' };

export default async function SchedulePage({ params }: PageProps<'/panel/horarios/[id]'>) {
  await requireUser(['admin']);
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  const [schedule, options] = await Promise.all([
    apiFetch<Schedule>(`/schedules/${id}`).catch((e) => {
      if (e instanceof ApiError && e.status === 404) notFound();
      throw e;
    }),
    loadScheduleOptions(),
  ]);

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <Link href="/panel/horarios" className="text-sm text-teal-800 hover:underline">
          ← Horarios
        </Link>
        <PageHeader title={schedule.course?.name ?? 'Clase'} description={schedule.semester?.name} />
      </div>
      <Card>
        <ScheduleForm options={options} schedule={schedule} />
      </Card>
      <Card title="Eliminar clase">
        <DeleteSchedule scheduleId={schedule.id} />
      </Card>
    </div>
  );
}
