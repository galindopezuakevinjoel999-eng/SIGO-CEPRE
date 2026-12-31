import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Badge, type Tone } from '@/components/ui';
import { formatLongDate } from '@/lib/format';
import type { Announcement, NewsSummary } from '@/lib/types';

/** Piezas del sitio público. */

export function SiteSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="py-10">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border-b border-slate-200 pb-6 pt-10">
      <h1 className="text-2xl font-semibold text-slate-900 md:text-3xl">{title}</h1>
      {children && <div className="mt-2 max-w-2xl text-slate-600">{children}</div>}
    </div>
  );
}

/** Texto escrito por el administrador: se muestra tal cual, respetando saltos de línea. */
export function PlainText({ text, className = '' }: { text: string; className?: string }) {
  return <div className={`whitespace-pre-line ${className}`}>{text}</div>;
}

export function NewsCard({ news }: { news: NewsSummary }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
      {news.cover_image_url && (
        <div className="relative aspect-[16/9] bg-slate-100">
          {/* Imagen del disco público de Laravel: se sirve tal cual, sin el optimizador de Next. */}
          <Image src={news.cover_image_url} alt="" fill unoptimized className="object-cover" />
        </div>
      )}
      <div className="flex flex-1 flex-col p-4">
        <time dateTime={news.published_at} className="text-xs text-slate-500">
          {formatLongDate(news.published_at)}
        </time>
        <h3 className="mt-1 font-medium text-slate-900">
          <Link href={`/noticias/${news.slug}`} className="hover:text-teal-800 hover:underline">
            {news.title}
          </Link>
        </h3>
        {news.summary && <p className="mt-2 line-clamp-3 text-sm text-slate-600">{news.summary}</p>}
        {news.tags.length > 0 && (
          <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
            {news.tags.map((tag) => (
              <Link key={tag} href={`/noticias?etiqueta=${encodeURIComponent(tag)}`} className="text-xs text-teal-800 hover:underline">
                #{tag}
              </Link>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

const PRIORITY: Record<Announcement['priority'], { label: string; tone: Tone; border: string }> = {
  alta: { label: 'Importante', tone: 'danger', border: 'border-l-red-600' },
  media: { label: 'Aviso', tone: 'warning', border: 'border-l-amber-500' },
  baja: { label: 'Informativo', tone: 'neutral', border: 'border-l-slate-300' },
};

/** "Para todos", "Grupo A", "Carreras SIS, ENF". */
function audienceLabel(audience: Announcement['audience']): string {
  if (audience.scope === 'grupo') return `Grupo ${audience.groups.join(', ')}`;
  if (audience.scope === 'carrera') return `${audience.career_codes.length > 1 ? 'Carreras' : 'Carrera'} ${audience.career_codes.join(', ')}`;
  return 'Para todos';
}

export function AnnouncementItem({ announcement: a }: { announcement: Announcement }) {
  const priority = PRIORITY[a.priority];

  return (
    <article className={`rounded-lg border border-l-4 border-slate-200 bg-white p-4 ${priority.border}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={priority.tone}>{priority.label}</Badge>
        <Badge>{a.type === 'comunicado' ? 'Comunicado' : 'Aviso'}</Badge>
        <span className="text-xs text-slate-500">{audienceLabel(a.audience)}</span>
      </div>
      <h3 className="mt-2 font-medium text-slate-900">{a.title}</h3>
      <PlainText text={a.content} className="mt-1 text-sm text-slate-700" />
      {(a.valid_from || a.valid_until) && (
        <p className="mt-2 text-xs text-slate-500">
          {a.valid_from && `Publicado el ${formatLongDate(a.valid_from)}`}
          {a.valid_from && a.valid_until && ' · '}
          {a.valid_until && `Vigente hasta el ${formatLongDate(a.valid_until)}`}
        </p>
      )}
      {a.attachments.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {a.attachments.map((file) => (
            <li key={file.url}>
              <a href={file.url} target="_blank" rel="noopener noreferrer" className="text-teal-800 underline">
                {file.name}
              </a>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">{children}</p>;
}
