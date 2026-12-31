import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Card, PageHeader } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import type { AdminNews } from '@/lib/types';

import { NewsForm } from '../../NewsForm';

export const metadata: Metadata = { title: 'Noticia' };

/** /panel/contenido/noticias/nueva crea; /panel/contenido/noticias/{id} edita. */
export default async function NewsPage({ params }: PageProps<'/panel/contenido/noticias/[id]'>) {
  await requireUser(['admin']);
  const { id } = await params;
  const isNew = id === 'nueva';
  if (!isNew && !/^[a-f0-9]{24}$/i.test(id)) notFound();

  const news = isNew
    ? undefined
    : await apiFetch<AdminNews>(`/admin/content/news/${id}`).catch((e) => {
        if (e instanceof ApiError && e.status === 404) notFound();
        throw e;
      });

  return (
    <div className="max-w-3xl">
      <Link href="/panel/contenido?seccion=noticias" className="text-sm text-teal-800 hover:underline">
        ← Noticias
      </Link>
      <PageHeader title={news ? news.title : 'Nueva noticia'} />
      <Card>
        <NewsForm news={news} />
      </Card>
    </div>
  );
}
