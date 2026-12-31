'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button, inputClass } from '@/components/ui';
import { api, ClientApiError } from '@/lib/client-api';

/**
 * Validar o rechazar un pago pendiente (PUT /payments/{id}/validate).
 * El backend impide validar más de lo que falta pagar; ese error se muestra aquí.
 */
export function PaymentReviewActions({ paymentId }: { paymentId: number }) {
  const router = useRouter();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function review(status: 'validated' | 'rejected') {
    setBusy(true);
    setError(null);
    try {
      await api(`/payments/${paymentId}/validate`, { method: 'PUT', json: { status, rejection_reason: status === 'rejected' ? reason : null } });
      router.refresh();
    } catch (e) {
      setError(e instanceof ClientApiError ? (e.field('rejection_reason') ?? e.field('status') ?? e.message) : 'No se pudo guardar.');
      setBusy(false);
    }
  }

  if (rejecting) {
    return (
      <form
        className="mt-2 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          review('rejected');
        }}
      >
        <label htmlFor={`reason-${paymentId}`} className="block text-sm font-medium text-slate-700">
          Motivo del rechazo (lo verá el estudiante)
        </label>
        <input
          id={`reason-${paymentId}`}
          className={inputClass}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          required
          placeholder="Ej.: el N° de recibo no coincide con la imagen"
          autoFocus
        />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || reason.trim() === ''} className="bg-red-700 hover:bg-red-800">
            Rechazar pago
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setRejecting(false)}>
            Cancelar
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => review('validated')}>
          Validar
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => setRejecting(true)}>
          Rechazar…
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
