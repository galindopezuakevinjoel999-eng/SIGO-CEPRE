'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useApiAction } from '@/components/useApiAction';
import { Button, FormFeedback } from '@/components/ui';
import { api } from '@/lib/client-api';

/** Eliminar una clase. La API lo impide si ya tiene asistencia registrada. */
export function DeleteSchedule({ scheduleId }: { scheduleId: number }) {
  const router = useRouter();
  const { busy, error, run } = useApiAction();
  const [confirming, setConfirming] = useState(false);

  async function remove() {
    const done = await run(() => api(`/schedules/${scheduleId}`, { method: 'DELETE' }), { refresh: false });
    if (done) router.push('/panel/horarios');
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-600">Solo se puede eliminar una clase en la que aún no se pasó lista.</p>
      <div className="flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <Button type="button" disabled={busy} variant="danger" onClick={remove}>
              Sí, eliminar
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
          </>
        ) : (
          <Button type="button" variant="secondary" onClick={() => setConfirming(true)}>
            Eliminar clase
          </Button>
        )}
        <FormFeedback error={error?.message} />
      </div>
    </div>
  );
}
