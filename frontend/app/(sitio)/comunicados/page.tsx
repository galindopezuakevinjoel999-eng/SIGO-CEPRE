import type { Metadata } from 'next';
import Link from 'next/link';

import { AnnouncementItem, EmptyState, PageIntro } from '@/components/site/content';
import { publicFetch } from '@/lib/public-api';
import type { Announcement } from '@/lib/types';

export const metadata: Metadata = { title: 'Comunicados' };

const FILTERS = [
  { value: undefined, label: 'Todos' },
  { value: 'comunicado', label: 'Comunicados' },
  { value: 'aviso', label: 'Avisos' },
] as const;

export default async function AnnouncementsPage({ searchParams }: PageProps<'/comunicados'>) {
  const { tipo } = await searchParams;
  const type = tipo === 'aviso' || tipo === 'comunicado' ? tipo : undefined;
  const announcements = await publicFetch<Announcement[]>('/announcements', { type });

  return (
    <>
      <PageIntro title="Comunicados y avisos">
        <p>Solo se muestran los vigentes. Los más importantes aparecen primero.</p>
      </PageIntro>

      <div className="py-8">
        <nav aria-label="Filtrar por tipo" className="mb-5 flex gap-2">
          {FILTERS.map((filter) => {
            const active = filter.value === type;
            return (
              <Link
                key={filter.label}
                href={filter.value ? `/comunicados?tipo=${filter.value}` : '/comunicados'}
                aria-current={active ? 'page' : undefined}
                className={`rounded-full border px-3 py-1 text-sm ${active ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}
              >
                {filter.label}
              </Link>
            );
          })}
        </nav>

        {announcements.length === 0 ? (
          <EmptyState>No hay {type === 'aviso' ? 'avisos' : 'comunicados'} vigentes.</EmptyState>
        ) : (
          <div className="space-y-3">
            {announcements.map((a) => (
              <AnnouncementItem key={a.id} announcement={a} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
