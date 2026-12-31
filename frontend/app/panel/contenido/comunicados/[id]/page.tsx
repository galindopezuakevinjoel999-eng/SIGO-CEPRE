import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Card, PageHeader } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import type { AdminAnnouncement, CareerOption } from '@/lib/types';

import { AnnouncementForm } from '../../AnnouncementForm';

export const metadata: Metadata = { title: 'Aviso o comunicado' };

/** /panel/contenido/comunicados/nuevo crea; /panel/contenido/comunicados/{id} edita. */
export default async function AnnouncementPage({ params }: PageProps<'/panel/contenido/comunicados/[id]'>) {
  await requireUser(['admin']);
  const { id } = await params;
  const isNew = id === 'nuevo';
  if (!isNew && !/^[a-f0-9]{24}$/i.test(id)) notFound();

  const [announcement, careers] = await Promise.all([
    isNew
      ? undefined
      : apiFetch<AdminAnnouncement>(`/admin/content/announcements/${id}`).catch((e) => {
          if (e instanceof ApiError && e.status === 404) notFound();
          throw e;
        }),
    apiFetch<CareerOption[]>('/careers'),
  ]);

  return (
    <div className="max-w-3xl">
      <Link href="/panel/contenido?seccion=comunicados" className="text-sm text-teal-800 hover:underline">
        ← Comunicados
      </Link>
      <PageHeader title={announcement ? announcement.title : 'Nuevo aviso o comunicado'} />
      <Card>
        <AnnouncementForm announcement={announcement} careers={careers} />
      </Card>
    </div>
  );
}
