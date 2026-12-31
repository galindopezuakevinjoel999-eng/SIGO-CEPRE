'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { generalError, useApiAction } from '@/components/useApiAction';
import { Button, Field, FormFeedback, inputClass } from '@/components/ui';
import { api } from '@/lib/client-api';
import { limaDateInput, limaEndOfDay, limaStartOfDay } from '@/lib/format';
import type { AdminAnnouncement, Announcement, CareerOption, ContentStatus } from '@/lib/types';

import { DeleteContent } from './DeleteContent';

const FIELDS = ['title', 'content', 'type', 'priority', 'audience', 'valid_from', 'valid_until', 'attachments', 'status'];
const GROUPS = ['A', 'B', 'C'];
type Scope = Announcement['audience']['scope'];

/**
 * Crear o editar un aviso o comunicado: a quién va (todos, grupos o carreras),
 * desde y hasta cuándo se muestra y adjuntos (PDF o imágenes; subir nuevos
 * reemplaza los anteriores).
 */
export function AnnouncementForm({ announcement, careers }: { announcement?: AdminAnnouncement; careers: CareerOption[] }) {
  const router = useRouter();
  const { busy, error, message, run } = useApiAction();
  const filesRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    title: announcement?.title ?? '',
    content: announcement?.content ?? '',
    type: announcement?.type ?? 'aviso',
    priority: announcement?.priority ?? 'media',
    status: (announcement?.status ?? 'draft') as ContentStatus,
    valid_from: limaDateInput(announcement?.valid_from),
    valid_until: limaDateInput(announcement?.valid_until),
  });
  const [scope, setScope] = useState<Scope>(announcement?.audience?.scope ?? 'todos');
  const [groups, setGroups] = useState<string[]>(announcement?.audience?.groups ?? []);
  const [codes, setCodes] = useState<string[]>(announcement?.audience?.career_codes ?? []);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [key]: e.target.value });
  const toggle = (list: string[], value: string, on: boolean) => (on ? [...list, value] : list.filter((v) => v !== value));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const files = Array.from(filesRef.current?.files ?? []);
    const audience = { scope, groups: scope === 'grupo' ? groups : [], career_codes: scope === 'carrera' ? codes : [] };
    const fields = {
      title: form.title.trim(),
      content: form.content,
      type: form.type,
      priority: form.priority,
      status: form.status,
      // Vigencia por días completos de Lima: desde las 00:00 hasta las 23:59.
      valid_from: limaStartOfDay(form.valid_from),
      valid_until: limaEndOfDay(form.valid_until),
    };

    const path = announcement ? `/admin/content/announcements/${announcement.id}` : '/admin/content/announcements';
    let call: () => Promise<AdminAnnouncement>;
    if (files.length > 0) {
      const data = new FormData();
      for (const [key, value] of Object.entries(fields)) data.set(key, value ?? '');
      data.set('audience[scope]', audience.scope);
      audience.groups.forEach((g) => data.append('audience[groups][]', g));
      audience.career_codes.forEach((c) => data.append('audience[career_codes][]', c));
      files.forEach((f) => data.append('attachments[]', f));
      if (announcement) data.set('_method', 'PUT');
      call = () => api<AdminAnnouncement>(path, { method: 'POST', form: data });
    } else {
      call = () => api<AdminAnnouncement>(path, { method: announcement ? 'PUT' : 'POST', json: { ...fields, audience } });
    }

    const saved = await run(call, { success: 'Guardado.', refresh: Boolean(announcement) });
    if (saved && !announcement) router.push(`/panel/contenido/comunicados/${saved.id}`);
    if (saved && filesRef.current) filesRef.current.value = '';
  }

  const audienceError = error ? Object.entries(error.errors).find(([k]) => k.startsWith('audience'))?.[1][0] : undefined;
  const attachmentError = error ? Object.entries(error.errors).find(([k]) => k.startsWith('attachments'))?.[1][0] : undefined;

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Título" htmlFor="ann-title" error={error?.field('title')}>
        <input id="ann-title" required maxLength={200} value={form.title} onChange={set('title')} className={inputClass} />
      </Field>
      <Field label="Texto" htmlFor="ann-content" error={error?.field('content')}>
        <textarea id="ann-content" required rows={6} value={form.content} onChange={set('content')} className={inputClass} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Tipo" htmlFor="ann-type" error={error?.field('type')}>
          <select id="ann-type" value={form.type} onChange={set('type')} className={inputClass}>
            <option value="aviso">Aviso</option>
            <option value="comunicado">Comunicado</option>
          </select>
        </Field>
        <Field label="Prioridad" htmlFor="ann-priority" error={error?.field('priority')}>
          <select id="ann-priority" value={form.priority} onChange={set('priority')} className={inputClass}>
            <option value="alta">Alta</option>
            <option value="media">Media</option>
            <option value="baja">Baja</option>
          </select>
        </Field>
        <Field label="Estado" htmlFor="ann-status" error={error?.field('status')}>
          <select id="ann-status" value={form.status} onChange={set('status')} className={inputClass}>
            <option value="draft">Borrador</option>
            <option value="published">Publicado</option>
          </select>
        </Field>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Dirigido a</legend>
        <div className="mt-2 flex flex-wrap gap-4">
          {(
            [
              ['todos', 'Todos'],
              ['grupo', 'Grupos'],
              ['carrera', 'Carreras'],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-1.5 text-sm text-slate-700">
              <input type="radio" name="ann-scope" checked={scope === value} onChange={() => setScope(value)} className="h-4 w-4 accent-teal-700" />
              {label}
            </label>
          ))}
        </div>
        {scope === 'grupo' && (
          <div className="mt-3 flex flex-wrap gap-4">
            {GROUPS.map((g) => (
              <label key={g} className="flex items-center gap-1.5 text-sm text-slate-700">
                <input type="checkbox" checked={groups.includes(g)} onChange={(e) => setGroups(toggle(groups, g, e.target.checked))} className="h-4 w-4 accent-teal-700" />
                Grupo {g}
              </label>
            ))}
          </div>
        )}
        {scope === 'carrera' && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {careers.map((c) => (
              <label key={c.code} className="flex items-center gap-1.5 text-sm text-slate-700">
                <input type="checkbox" checked={codes.includes(c.code)} onChange={(e) => setCodes(toggle(codes, c.code, e.target.checked))} className="h-4 w-4 accent-teal-700" />
                {c.name}
              </label>
            ))}
          </div>
        )}
        {audienceError && <p className="mt-1 text-sm text-red-700">{audienceError}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Se muestra desde (opcional)" htmlFor="ann-from" error={error?.field('valid_from')} hint="Vacío: desde que se publica.">
          <input id="ann-from" type="date" value={form.valid_from} onChange={set('valid_from')} className={inputClass} />
        </Field>
        <Field label="Se muestra hasta (opcional)" htmlFor="ann-until" error={error?.field('valid_until')} hint="Incluye ese día completo. Vacío: sin vencimiento.">
          <input id="ann-until" type="date" value={form.valid_until} onChange={set('valid_until')} className={inputClass} />
        </Field>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Adjuntos</legend>
        {(announcement?.attachments ?? []).length > 0 && (
          <ul className="text-sm">
            {announcement?.attachments?.map((a) => (
              <li key={a.url}>
                <a href={a.url} target="_blank" rel="noreferrer" className="text-teal-800 underline">
                  {a.name}
                </a>
              </li>
            ))}
          </ul>
        )}
        <input
          ref={filesRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png"
          aria-label="Adjuntos"
          className={`${inputClass} file:mr-3 file:border-0 file:bg-transparent file:text-sm`}
        />
        <p className="text-xs text-slate-500">
          Hasta 5 archivos PDF, JPG o PNG de 5 MB cada uno.{(announcement?.attachments ?? []).length > 0 ? ' Subir archivos nuevos reemplaza los actuales.' : ''}
        </p>
        {attachmentError && <p className="text-sm text-red-700">{attachmentError}</p>}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {announcement ? 'Guardar cambios' : 'Crear'}
        </Button>
        <FormFeedback error={generalError(error, FIELDS)} message={message} />
      </div>
      {announcement && <DeleteContent path={`/admin/content/announcements/${announcement.id}`} back="/panel/contenido?seccion=comunicados" label="comunicado" />}
    </form>
  );
}
