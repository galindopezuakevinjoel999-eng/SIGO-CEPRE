'use client';

import { useRef, useState } from 'react';

import { generalError, useApiAction } from '@/components/useApiAction';
import { Button, Field, FormFeedback, inputClass } from '@/components/ui';
import { api } from '@/lib/client-api';
import type { Course, Material } from '@/lib/types';

const FIELDS = ['title', 'course_id', 'description', 'file', 'status'];
const ACCEPT = '.pdf,.docx,.pptx';

/**
 * Subir un material o editar uno (título, curso, descripción y, si se elige,
 * un archivo nuevo que reemplaza al anterior). Con archivo va como multipart
 * (al editar: POST con _method=PUT); sin archivo, como JSON.
 */
export function MaterialForm({ courses, canPublish, material, onDone }: { courses: Course[]; canPublish: boolean; material?: Material; onDone?: () => void }) {
  const { busy, error, message, run } = useApiAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    title: material?.title ?? '',
    course_id: material?.course_id ? String(material.course_id) : '',
    description: material?.description ?? '',
    status: material?.status ?? 'draft',
  });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [key]: e.target.value });
  const id = (field: string) => `mat-${material?.id ?? 'new'}-${field}`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    const fields: Record<string, string> = {
      title: form.title.trim(),
      course_id: form.course_id,
      description: form.description.trim(),
      ...(canPublish ? { status: form.status } : {}),
    };

    const path = material ? `/materials/${material.id}` : '/materials';
    let call: () => Promise<unknown>;
    if (file) {
      const data = new FormData();
      for (const [key, value] of Object.entries(fields)) data.set(key, value);
      data.set('file', file);
      if (material) data.set('_method', 'PUT');
      call = () => api(path, { method: 'POST', form: data });
    } else {
      const json = { ...fields, course_id: fields.course_id ? Number(fields.course_id) : null, description: fields.description || null };
      call = () => api(path, { method: 'PUT', json });
    }

    const done = await run(call, { success: material ? 'Cambios guardados.' : 'Material subido.' });
    if (done) {
      if (!material) {
        setForm({ title: '', course_id: form.course_id, description: '', status: 'draft' });
        if (fileRef.current) fileRef.current.value = '';
      }
      onDone?.();
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Título" htmlFor={id('title')} error={error?.field('title')}>
          <input id={id('title')} required maxLength={255} value={form.title} onChange={set('title')} className={inputClass} />
        </Field>
        <Field label="Curso" htmlFor={id('course')} error={error?.field('course_id')}>
          <select id={id('course')} value={form.course_id} onChange={set('course_id')} className={inputClass}>
            <option value="">Sin curso</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Descripción (opcional)" htmlFor={id('description')} error={error?.field('description')}>
        <textarea id={id('description')} rows={2} value={form.description} onChange={set('description')} className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={material ? 'Reemplazar archivo (opcional)' : 'Archivo'}
          htmlFor={id('file')}
          error={error?.field('file')}
          hint="PDF, DOCX o PPTX de hasta 20 MB."
        >
          <input id={id('file')} ref={fileRef} type="file" accept={ACCEPT} required={!material} className={`${inputClass} file:mr-3 file:border-0 file:bg-transparent file:text-sm`} />
        </Field>
        {canPublish && (
          <Field label="Estado" htmlFor={id('status')} error={error?.field('status')}>
            <select id={id('status')} value={form.status} onChange={set('status')} className={inputClass}>
              <option value="draft">Borrador (no lo ven los estudiantes)</option>
              <option value="published">Publicado</option>
            </select>
          </Field>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {material ? 'Guardar cambios' : 'Subir material'}
        </Button>
        <FormFeedback error={generalError(error, FIELDS)} message={message} />
      </div>
    </form>
  );
}

/** Acciones sobre un material: editar (autor o admin), publicar y eliminar (admin). */
export function MaterialActions({ material, courses, isAdmin }: { material: Material; courses: Course[]; isAdmin: boolean }) {
  const { busy, error, run } = useApiAction();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const published = material.status === 'published';

  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" onClick={() => setEditing(!editing)}>
          {editing ? 'Cerrar edición' : 'Editar'}
        </Button>
        {isAdmin && (
          <Button
            type="button"
            variant={published ? 'secondary' : 'primary'}
            disabled={busy}
            onClick={() => run(() => api(`/materials/${material.id}`, { method: 'PUT', json: { status: published ? 'draft' : 'published' } }))}
          >
            {published ? 'Volver a borrador' : 'Publicar'}
          </Button>
        )}
        {isAdmin &&
          (confirmDelete ? (
            <>
              <Button type="button" variant="danger" disabled={busy} onClick={() => run(() => api(`/materials/${material.id}`, { method: 'DELETE' }))}>
                Sí, eliminar
              </Button>
              <Button type="button" variant="secondary" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </Button>
            </>
          ) : (
            <Button type="button" variant="secondary" onClick={() => setConfirmDelete(true)}>
              Eliminar
            </Button>
          ))}
        <FormFeedback error={error?.message} />
      </div>
      {editing && (
        <div className="mt-4">
          <MaterialForm courses={courses} canPublish={isAdmin} material={material} onDone={() => setEditing(false)} />
        </div>
      )}
    </div>
  );
}
