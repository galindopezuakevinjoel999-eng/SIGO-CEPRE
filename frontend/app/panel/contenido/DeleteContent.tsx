'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useApiAction } from '@/components/useApiAction';
import { Button, FormFeedback } from '@/components/ui';
import { api } from '@/lib/client-api';

/** Eliminar una noticia, comunicado o pregunta (con confirmación). */
export function DeleteContent({ path, back, label }: { path: string; back?: string; label: string }) {
  const router = useRouter();
  const { busy, error, run } = useApiAction();
  const [confirming, setConfirming] = useState(false);

  async function remove() {
    const done = await run(() => api(path, { method: 'DELETE' }), { refresh: !back });
    if (done && back) router.push(back);
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
      {confirming ? (
        <>
          <span className="text-sm text-slate-700">Se elimina definitivamente: no se puede deshacer.</span>
          <Button type="button" variant="danger" disabled={busy} onClick={remove}>
            Sí, eliminar
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
            Cancelar
          </Button>
        </>
      ) : (
        <Button type="button" variant="secondary" onClick={() => setConfirming(true)}>
          Eliminar {label}
        </Button>
      )}
      <FormFeedback error={error?.message} />
    </div>
  );
}
