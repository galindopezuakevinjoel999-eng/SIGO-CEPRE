'use client';

import { useState } from 'react';

import { generalError, useApiAction } from '@/components/useApiAction';
import { Badge, Button, Card, Field, FormFeedback, inputClass } from '@/components/ui';
import { api } from '@/lib/client-api';
import type { AdminFaq, Faq } from '@/lib/types';

import { DeleteContent } from './DeleteContent';

const CATEGORIES: { value: Faq['category']; label: string }[] = [
  { value: 'matricula', label: 'Inscripción y matrícula' },
  { value: 'pagos', label: 'Pagos' },
  { value: 'examen', label: 'Exámenes' },
  { value: 'horarios', label: 'Horarios y clases' },
  { value: 'general', label: 'General' },
];
const FIELDS = ['question', 'answer', 'category', 'keywords', 'order', 'active'];

/** Preguntas frecuentes por categoría: editar en el lugar, agregar y eliminar. */
export function FaqEditor({ faqs }: { faqs: AdminFaq[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <details className="rounded-lg border border-slate-200 bg-white p-4 md:p-5">
        <summary className="cursor-pointer font-medium text-slate-900">Nueva pregunta</summary>
        <div className="mt-4">
          <FaqForm />
        </div>
      </details>

      {CATEGORIES.map((category) => {
        const items = faqs.filter((f) => f.category === category.value);
        if (items.length === 0) return null;
        return (
          <Card key={category.value} title={category.label} className="p-0 md:p-0 [&>h2]:px-4 [&>h2]:pt-4">
            <ul className="divide-y divide-slate-100">
              {items.map((faq) => (
                <li key={faq.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <button type="button" onClick={() => setOpenId(openId === faq.id ? null : faq.id)} className="text-left text-sm font-medium text-teal-800 hover:underline" aria-expanded={openId === faq.id}>
                      {faq.question}
                    </button>
                    {!faq.active && <Badge>Oculta</Badge>}
                  </div>
                  {openId === faq.id && (
                    <div className="mt-4">
                      <FaqForm faq={faq} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
      {faqs.length === 0 && <p className="text-sm text-slate-600">Aún no hay preguntas frecuentes.</p>}
    </div>
  );
}

function FaqForm({ faq }: { faq?: AdminFaq }) {
  const { busy, error, message, run } = useApiAction();
  const blank = { question: '', answer: '', category: 'general' as Faq['category'], keywords: '', order: '', active: true };
  const [form, setForm] = useState(
    faq
      ? { question: faq.question, answer: faq.answer, category: faq.category, keywords: (faq.keywords ?? []).join(', '), order: faq.order != null ? String(faq.order) : '', active: faq.active }
      : blank,
  );
  const id = (field: string) => `faq-${faq?.id ?? 'new'}-${field}`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      question: form.question.trim(),
      answer: form.answer,
      category: form.category,
      keywords: form.keywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      active: form.active,
      ...(form.order.trim() !== '' ? { order: Number(form.order) } : {}),
    };
    const saved = await run(() => api(faq ? `/admin/content/faqs/${faq.id}` : '/admin/content/faqs', { method: faq ? 'PUT' : 'POST', json: body }), {
      success: faq ? 'Pregunta guardada.' : 'Pregunta agregada.',
    });
    if (saved && !faq) setForm(blank);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Pregunta" htmlFor={id('q')} error={error?.field('question')}>
        <input id={id('q')} required maxLength={300} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Respuesta" htmlFor={id('a')} error={error?.field('answer')}>
        <textarea id={id('a')} required rows={4} value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} className={inputClass} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Categoría" htmlFor={id('c')} error={error?.field('category')}>
          <select id={id('c')} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Faq['category'] })} className={inputClass}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Orden (opcional)" htmlFor={id('o')} error={error?.field('order')} hint="Menor número, más arriba.">
          <input id={id('o')} type="number" min={0} value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} className={inputClass} />
        </Field>
        <Field label="Palabras clave (opcional)" htmlFor={id('k')} error={error?.field('keywords')} hint="Separadas por comas: ayudan al buscador.">
          <input id={id('k')} value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} className={inputClass} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="h-4 w-4 accent-teal-700" />
        Mostrar en el sitio
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {faq ? 'Guardar' : 'Agregar pregunta'}
        </Button>
        <FormFeedback error={generalError(error, FIELDS)} message={message} />
      </div>
      {faq && <DeleteContent path={`/admin/content/faqs/${faq.id}`} label="pregunta" />}
    </form>
  );
}
