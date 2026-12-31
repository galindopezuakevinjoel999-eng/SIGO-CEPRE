import type { Metadata } from 'next';
import Link from 'next/link';

import { EmptyState, NewsCard, PageIntro } from '@/components/site/content';
import { publicFetch } from '@/lib/public-api';
import type { NewsSummary, Paginated } from '@/lib/types';

export const metadata: Metadata = { title: 'Noticias' };

export default async function NewsPage({ searchParams }: PageProps<'/noticias'>) {
  const { pagina, etiqueta } = await searchParams;
  const tag = typeof etiqueta === 'string' ? etiqueta : undefined;
  const page = Math.max(1, Number(pagina) || 1);
  const news = await publicFetch<Paginated<NewsSummary>>('/news', { page, tag });

  const href = (p: number) => `/noticias?${new URLSearchParams({ ...(tag ? { etiqueta: tag } : {}), pagina: String(p) })}`;

  return (
    <>
      <PageIntro title="Noticias">
        {tag ? (
          <p>
            Noticias con la etiqueta <strong>#{tag}</strong>.{' '}
            <Link href="/noticias" className="text-teal-800 underline">
              Ver todas
            </Link>
          </p>
        ) : (
          <p>Novedades del Centro Preuniversitario de la UNAJMA.</p>
        )}
      </PageIntro>

      <div className="py-8">
        {news.data.length === 0 ? (
          <EmptyState>{tag ? 'No hay noticias con esta etiqueta.' : 'Aún no hay noticias publicadas.'}</EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {news.data.map((item) => (
              <NewsCard key={item.id} news={item} />
            ))}
          </div>
        )}

        {news.last_page > 1 && (
          <nav aria-label="Páginas" className="mt-8 flex items-center justify-between text-sm">
            {news.current_page > 1 ? (
              <Link href={href(news.current_page - 1)} className="text-teal-800 hover:underline">
                ← Más recientes
              </Link>
            ) : (
              <span />
            )}
            <span className="text-slate-500">
              Página {news.current_page} de {news.last_page}
            </span>
            {news.current_page < news.last_page ? (
              <Link href={href(news.current_page + 1)} className="text-teal-800 hover:underline">
                Anteriores →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </>
  );
}
