'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { generalError, useApiAction } from '@/components/useApiAction';
import { Button, Field, FormFeedback, inputClass } from '@/components/ui';
import { api } from '@/lib/client-api';
import { limaDateTimeInput } from '@/lib/format';
import type { AdminNews, ContentStatus } from '@/lib/types';

import { DeleteContent } from './DeleteContent';

const FIELDS = ['title', 'slug', 'summary', 'content', 'tags', 'status', 'published_at', 'cover_image'];

/** Crear o editar una noticia. El contenido es texto plano: los saltos de línea se respetan. */
export function NewsForm({ news }: { news?: AdminNews }) {
  const router = useRouter();
  const { busy, error, message, run } = useApiAction();
  const coverRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    title: news?.title ?? '',
    slug: news?.slug ?? '',
    summary: news?.summary ?? '',
    content: news?.content ?? '',
    tags: (news?.tags ?? []).join(', '),
    status: (news?.status ?? 'draft') as ContentStatus,
    published_at: limaDateTimeInput(news?.published_at),
  });
  const [removeCover, setRemoveCover] = useState(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [key]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const cover = coverRef.current?.files?.[0];
    const tags = form.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const fields = {
      title: form.title.trim(),
      summary: form.summary.trim() || null,
      content: form.content,
      status: form.status,
      // Hora de Lima (UTC−5). Vacía: al publicar se usa el momento actual.
      published_at: form.published_at ? `${form.published_at}:00-05:00` : null,
      ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
    };

    const path = news ? `/admin/content/news/${news.id}` : '/admin/content/news';
    let call: () => Promise<AdminNews>;
    if (cover) {
      const data = new FormData();
      for (const [key, value] of Object.entries(fields)) data.set(key, value ?? '');
      tags.forEach((t) => data.append('tags[]', t));
      data.set('cover_image', cover);
      if (news) data.set('_method', 'PUT');
      call = () => api<AdminNews>(path, { method: 'POST', form: data });
    } else {
      const json = { ...fields, tags, ...(removeCover ? { remove_cover_image: true } : {}) };
      call = () => api<AdminNews>(path, { method: news ? 'PUT' : 'POST', json });
    }

    const saved = await run(call, { success: 'Noticia guardada.', refresh: Boolean(news) });
    if (saved && !news) router.push(`/panel/contenido/noticias/${saved.id}`);
    if (saved && news) {
      setRemoveCover(false);
      if (coverRef.current) coverRef.current.value = '';
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Título" htmlFor="news-title" error={error?.field('title')}>
        <input id="news-title" required maxLength={200} value={form.title} onChange={set('title')} className={inputClass} />
      </Field>
      <Field
        label="Dirección (slug)"
        htmlFor="news-slug"
        error={error?.field('slug')}
        hint={news ? 'Cambiarla rompe los enlaces que ya se compartieron.' : 'Opcional: se genera desde el título.'}
      >
        <input id="news-slug" maxLength={120} value={form.slug} onChange={set('slug')} placeholder="examen-de-admision" className={`${inputClass} font-mono`} />
      </Field>
      <Field label="Resumen (opcional)" htmlFor="news-summary" error={error?.field('summary')} hint="Se muestra en la lista de noticias.">
        <textarea id="news-summary" rows={2} maxLength={500} value={form.summary} onChange={set('summary')} className={inputClass} />
      </Field>
      <Field label="Contenido" htmlFor="news-content" error={error?.field('content')}>
        <textarea id="news-content" required rows={10} value={form.content} onChange={set('content')} className={inputClass} />
      </Field>
      <Field label="Etiquetas (opcional)" htmlFor="news-tags" error={error?.field('tags') ?? error?.field('tags.0')} hint="Separadas por comas, p. ej. admisión, ciclo 2026.">
        <input id="news-tags" value={form.tags} onChange={set('tags')} className={inputClass} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Estado" htmlFor="news-status" error={error?.field('status')}>
          <select id="news-status" value={form.status} onChange={set('status')} className={inputClass}>
            <option value="draft">Borrador (no se ve en el sitio)</option>
            <option value="published">Publicada</option>
          </select>
        </Field>
        <Field label="Fecha de publicación (opcional)" htmlFor="news-date" error={error?.field('published_at')} hint="Hora de Lima. Una fecha futura la programa; vacía: se publica al guardar.">
          <input id="news-date" type="datetime-local" value={form.published_at} onChange={set('published_at')} className={inputClass} />
        </Field>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Portada</legend>
        {news?.cover_image_url && !removeCover && (
          // eslint-disable-next-line @next/next/no-img-element -- imagen del backend, tamaño libre
          <img src={news.cover_image_url} alt="Portada actual" className="h-32 w-auto rounded-md border border-slate-200 object-cover" />
        )}
        <input
          id="news-cover"
          ref={coverRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp"
          aria-label="Imagen de portada"
          className={`${inputClass} file:mr-3 file:border-0 file:bg-transparent file:text-sm`}
        />
        <p className="text-xs text-slate-500">JPG, PNG o WEBP de hasta 2 MB.</p>
        {error?.field('cover_image') && <p className="text-sm text-red-700">{error.field('cover_image')}</p>}
        {news?.cover_image_url && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={removeCover} onChange={(e) => setRemoveCover(e.target.checked)} className="h-4 w-4 accent-teal-700" />
            Quitar la portada
          </label>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {news ? 'Guardar cambios' : 'Crear noticia'}
        </Button>
        <FormFeedback error={generalError(error, FIELDS)} message={message} />
        {news?.status === 'published' && (
          <a href={`/noticias/${news.slug}`} target="_blank" rel="noreferrer" className="text-sm text-teal-800 hover:underline">
            Ver en el sitio ↗
          </a>
        )}
      </div>
      {news && <DeleteContent path={`/admin/content/news/${news.id}`} back="/panel/contenido?seccion=noticias" label="noticia" />}
    </form>
  );
}
