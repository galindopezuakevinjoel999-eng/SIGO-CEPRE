import type { Metadata } from 'next';
import Link from 'next/link';

import { Pagination, param } from '@/components/Pagination';
import { Badge, Card, CONTENT_STATUS, PageHeader, Tabs } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { AdminAnnouncement, AdminFaq, AdminHomeBlock, AdminNews, Paginated } from '@/lib/types';

import { FaqEditor } from './FaqEditor';
import { HomeBlocksEditor } from './HomeBlocksEditor';

export const metadata: Metadata = { title: 'Contenido público' };

const SECTIONS = [
  { value: 'noticias', label: 'Noticias' },
  { value: 'comunicados', label: 'Comunicados' },
  { value: 'preguntas', label: 'Preguntas frecuentes' },
  { value: 'inicio', label: 'Página de inicio' },
] as const;
type Section = (typeof SECTIONS)[number]['value'];

/** Lo que ve el público en el sitio (MongoDB). Los cambios se ven en el sitio al guardar. */
export default async function ContentPage({ searchParams }: PageProps<'/panel/contenido'>) {
  await requireUser(['admin']);
  const sp = await searchParams;
  const section: Section = SECTIONS.find((s) => s.value === param(sp.seccion))?.value ?? 'noticias';
  const page = Math.max(1, Number(param(sp.page)) || 1);

  return (
    <div className="max-w-5xl">
      <PageHeader title="Contenido público" description="Noticias, comunicados, preguntas frecuentes y portada del sitio. Fechas, montos y vacantes salen del ciclo activo.">
        <Link href="/" target="_blank" className="text-sm text-teal-800 hover:underline">
          Ver el sitio ↗
        </Link>
      </PageHeader>
      <Tabs items={SECTIONS.map((s) => ({ href: `/panel/contenido?seccion=${s.value}`, label: s.label, active: s.value === section }))} />

      {section === 'noticias' && <NewsList page={page} />}
      {section === 'comunicados' && <AnnouncementList page={page} />}
      {section === 'preguntas' && <FaqEditor faqs={await apiFetch<AdminFaq[]>('/admin/content/faqs')} />}
      {section === 'inicio' && <HomeBlocksEditor blocks={await apiFetch<AdminHomeBlock[]>('/admin/content/home-blocks')} />}
    </div>
  );
}

function NewLink({ href, label }: { href: string; label: string }) {
  return (
    <div className="mb-4">
      <Link href={href} className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
        {label}
      </Link>
    </div>
  );
}

async function NewsList({ page }: { page: number }) {
  const news = await apiFetch<Paginated<AdminNews>>(`/admin/content/news?page=${page}`);

  return (
    <>
      <NewLink href="/panel/contenido/noticias/nueva" label="Nueva noticia" />
      <Card className="p-0 md:p-0">
        {news.data.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">Aún no hay noticias.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {news.data.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/panel/contenido/noticias/${n.id}`} className="font-medium text-teal-800 hover:underline">
                    {n.title}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {n.published_at ? `Publicación: ${formatDate(n.published_at)}` : 'Sin fecha de publicación'} · /noticias/{n.slug}
                  </p>
                </div>
                <Badge tone={CONTENT_STATUS[n.status].tone}>{CONTENT_STATUS[n.status].label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Pagination basePath="/panel/contenido" params={{ seccion: 'noticias' }} page={news.current_page} lastPage={news.last_page} />
    </>
  );
}

const TYPE_LABEL = { aviso: 'Aviso', comunicado: 'Comunicado' } as const;

async function AnnouncementList({ page }: { page: number }) {
  const items = await apiFetch<Paginated<AdminAnnouncement>>(`/admin/content/announcements?page=${page}`);

  return (
    <>
      <NewLink href="/panel/contenido/comunicados/nuevo" label="Nuevo aviso o comunicado" />
      <Card className="p-0 md:p-0">
        {items.data.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">Aún no hay avisos ni comunicados.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/panel/contenido/comunicados/${a.id}`} className="font-medium text-teal-800 hover:underline">
                    {a.title}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {TYPE_LABEL[a.type]} · Prioridad {a.priority}
                    {a.valid_until ? ` · Vigente hasta ${formatDate(a.valid_until)}` : ' · Sin vencimiento'}
                  </p>
                </div>
                <Badge tone={CONTENT_STATUS[a.status].tone}>{CONTENT_STATUS[a.status].label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Pagination basePath="/panel/contenido" params={{ seccion: 'comunicados' }} page={items.current_page} lastPage={items.last_page} />
    </>
  );
}
