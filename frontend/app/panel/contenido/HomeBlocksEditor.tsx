'use client';

import { useState } from 'react';

import { useApiAction } from '@/components/useApiAction';
import { Button, Card, Field, FormFeedback, inputClass } from '@/components/ui';
import { api } from '@/lib/client-api';
import type { AdminHomeBlock, HomeBlock } from '@/lib/types';

type BlockType = HomeBlock['type'];

const BLOCKS: { type: BlockType; title: string; description: string; editable: boolean }[] = [
  { type: 'banner', title: 'Portada', description: 'Lo primero que se ve: título, subtítulo, texto y botón.', editable: true },
  { type: 'fechas', title: 'Fechas y costo del ciclo', description: 'Sale del ciclo activo (Ciclos y vacantes). Aquí solo se muestra u oculta.', editable: false },
  { type: 'carreras', title: 'Carreras', description: 'Sale de las carreras activas. Aquí solo se muestra u oculta.', editable: false },
  { type: 'cta', title: 'Llamado final', description: 'Recuadro al final de la página con un botón.', editable: true },
];

/** Bloques de la página de inicio. Las fechas, montos y vacantes no se escriben aquí: salen del ciclo activo. */
export function HomeBlocksEditor({ blocks }: { blocks: AdminHomeBlock[] }) {
  return (
    <div className="space-y-4">
      {BLOCKS.map((meta) => (
        <BlockForm key={meta.type} meta={meta} block={blocks.find((b) => b.type === meta.type)} />
      ))}
    </div>
  );
}

function BlockForm({ meta, block }: { meta: (typeof BLOCKS)[number]; block?: AdminHomeBlock }) {
  const { busy, error, message, run } = useApiAction();
  const [active, setActive] = useState(block?.active ?? false);
  const [data, setData] = useState({
    title: block?.data.title ?? '',
    subtitle: block?.data.subtitle ?? '',
    text: block?.data.text ?? '',
    cta_label: block?.data.cta?.label ?? '',
    cta_href: block?.data.cta?.href ?? '',
  });
  const id = (field: string) => `block-${meta.type}-${field}`;
  const set = (key: keyof typeof data) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setData({ ...data, [key]: e.target.value });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const order = BLOCKS.findIndex((b) => b.type === meta.type) + 1;
    const content = meta.editable
      ? {
          // Se conservan las demás claves del bloque (las usa el seeder).
          ...(block?.data ?? {}),
          title: data.title.trim(),
          ...(meta.type === 'banner' ? { subtitle: data.subtitle.trim() } : {}),
          text: data.text.trim(),
          cta: data.cta_label.trim() && data.cta_href.trim() ? { label: data.cta_label.trim(), href: data.cta_href.trim() } : null,
        }
      : null;

    const body = block
      ? { active, ...(content ? { data: content } : {}) }
      : { type: meta.type, order, active, data: content ?? { title: meta.title } };

    run(() => api(block ? `/admin/content/home-blocks/${block.id}` : '/admin/content/home-blocks', { method: block ? 'PUT' : 'POST', json: body }), {
      success: 'Guardado. El sitio ya muestra el cambio.',
    });
  }

  return (
    <Card title={meta.title}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-600">{meta.description}</p>
        {meta.editable && (
          <>
            <Field label="Título" htmlFor={id('title')}>
              <input id={id('title')} value={data.title} maxLength={150} onChange={set('title')} className={inputClass} />
            </Field>
            {meta.type === 'banner' && (
              <Field label="Subtítulo" htmlFor={id('subtitle')}>
                <input id={id('subtitle')} value={data.subtitle} maxLength={200} onChange={set('subtitle')} className={inputClass} />
              </Field>
            )}
            <Field label="Texto" htmlFor={id('text')}>
              <textarea id={id('text')} rows={2} value={data.text} onChange={set('text')} className={inputClass} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Texto del botón" htmlFor={id('cta-label')}>
                <input id={id('cta-label')} value={data.cta_label} maxLength={60} onChange={set('cta_label')} className={inputClass} />
              </Field>
              <Field label="Enlace del botón" htmlFor={id('cta-href')} hint="Una página del sitio, p. ej. /login o /preguntas-frecuentes.">
                <input id={id('cta-href')} value={data.cta_href} maxLength={200} onChange={set('cta_href')} className={`${inputClass} font-mono`} />
              </Field>
            </div>
          </>
        )}
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-teal-700" />
          Mostrar en la página de inicio
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>
            Guardar
          </Button>
          <FormFeedback error={error ? (Object.values(error.errors)[0]?.[0] ?? error.message) : null} message={message} />
        </div>
      </form>
    </Card>
  );
}
