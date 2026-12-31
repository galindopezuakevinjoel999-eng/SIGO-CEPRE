import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

import { PlainText } from '@/components/site/content';
import { formatLongDate } from '@/lib/format';
import { publicFetch } from '@/lib/public-api';
import type { NewsDetail } from '@/lib/types';

// La misma URL con las mismas opciones: Next hace una sola consulta para la metadata y la página.
const getNews = (slug: string) => publicFetch<NewsDetail>(`/news/${encodeURIComponent(slug)}`);

export async function generateMetadata({ params }: PageProps<'/noticias/[slug]'>): Promise<Metadata> {
  const news = await getNews((await params).slug);
  return { title: news.title, description: news.summary ?? undefined };
}

export default async function NewsDetailPage({ params }: PageProps<'/noticias/[slug]'>) {
  const news = await getNews((await params).slug);

  return (
    <article className="mx-auto max-w-3xl py-10">
      <Link href="/noticias" className="text-sm text-teal-800 hover:underline">
        ← Noticias
      </Link>
      <h1 className="mt-4 text-2xl font-semibold text-slate-900 md:text-3xl">{news.title}</h1>
      <p className="mt-2 text-sm text-slate-500">
        <time dateTime={news.published_at}>{formatLongDate(news.published_at)}</time>
        {news.author_name && ` · ${news.author_name}`}
      </p>
      {news.summary && <p className="mt-4 text-lg text-slate-700">{news.summary}</p>}
      {news.cover_image_url && (
        <div className="relative mt-6 aspect-[16/9] overflow-hidden rounded-lg bg-slate-100">
          <Image src={news.cover_image_url} alt="" fill unoptimized className="object-cover" />
        </div>
      )}
      <PlainText text={news.content} className="mt-6 leading-relaxed text-slate-800" />
      {news.tags.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          {news.tags.map((tag) => (
            <Link key={tag} href={`/noticias?etiqueta=${encodeURIComponent(tag)}`} className="text-sm text-teal-800 hover:underline">
              #{tag}
            </Link>
          ))}
        </div>
      )}
    </article>
  );
}
