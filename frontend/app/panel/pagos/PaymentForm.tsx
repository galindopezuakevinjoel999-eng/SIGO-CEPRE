'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { Alert, Button, Field, inputClass } from '@/components/ui';
import { api, ClientApiError } from '@/lib/client-api';
import { formatMoney } from '@/lib/format';
import type { PaymentSummary } from '@/lib/types';

const METHODS = ['Caja de la UNAJMA', 'Banco de la Nación', 'Transferencia o depósito'];

/**
 * Registrar la siguiente cuota (StorePaymentRequest). El primer pago elige la
 * modalidad, que queda fija; el monto siempre es el de la cuota que sigue.
 */
export function PaymentForm({ enrollmentId, summary }: { enrollmentId: number; summary: PaymentSummary }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [modality, setModality] = useState(summary.modality ?? '');
  const [error, setError] = useState<ClientApiError | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  const choosing = !summary.modality;
  const plan = summary.plans.find((p) => p.key === modality);
  const amount = choosing ? plan?.installments[0] : summary.next_installment?.amount;
  const installmentLabel = choosing
    ? plan && `Cuota 1 de ${plan.installments.length}`
    : summary.next_installment && `Cuota ${summary.next_installment.number} de ${summary.next_installment.total_installments}`;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (amount === undefined) return;
    const form = new FormData(event.currentTarget);
    form.set('enrollment_id', String(enrollmentId));
    form.set('amount', String(amount));
    if (choosing) form.set('modality', modality);
    if ((form.get('receipt') as File | null)?.size === 0) form.delete('receipt');

    setPending(true);
    setError(null);
    setDone(false);
    try {
      await api('/payments', { method: 'POST', form });
      formRef.current?.reset();
      setDone(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof ClientApiError ? e : new ClientApiError(0, 'No se pudo registrar el pago.'));
    } finally {
      setPending(false);
    }
  }

  const generalError = error && (error.field('enrollment_id') ?? error.field('amount') ?? (Object.keys(error.errors).length === 0 ? error.message : null));

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4" noValidate>
      {choosing && (
        <fieldset>
          <legend className="text-sm font-medium text-slate-700">Modalidad de pago</legend>
          <p className="text-xs text-slate-500">Se elige con el primer pago y ya no se puede cambiar.</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {summary.plans.map((p) => (
              <label
                key={p.key}
                className={`cursor-pointer rounded-md border p-3 text-sm ${modality === p.key ? 'border-teal-700 bg-teal-50' : 'border-slate-300 bg-white'}`}
              >
                <input type="radio" name="modality-choice" value={p.key} checked={modality === p.key} onChange={() => setModality(p.key)} className="sr-only" />
                <span className="block font-medium text-slate-900">
                  {p.label} · {formatMoney(p.total)}
                </span>
                <span className="text-slate-600">{p.installments.map((a) => formatMoney(a)).join(' + ')}</span>
              </label>
            ))}
          </div>
          {error?.field('modality') && <p className="mt-1 text-sm text-red-700">{error.field('modality')}</p>}
        </fieldset>
      )}

      {amount !== undefined && (
        <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">
          {installmentLabel}: <span className="font-semibold text-slate-900">{formatMoney(amount)}</span>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="N° de recibo de caja" htmlFor="receipt_number" error={error?.field('receipt_number')} hint="Tal como figura en tu recibo de la UNAJMA.">
          <input id="receipt_number" name="receipt_number" required className={`${inputClass} uppercase`} autoComplete="off" />
        </Field>
        <Field label="Dónde pagaste" htmlFor="payment_method" error={error?.field('payment_method')}>
          <select id="payment_method" name="payment_method" className={inputClass} defaultValue="">
            <option value="">Selecciona…</option>
            {METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Comprobante (foto o PDF del recibo)" htmlFor="receipt" error={error?.field('receipt')} hint="PDF, JPG o PNG · máx. 5 MB">
        <input
          id="receipt"
          name="receipt"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          required
          className="mt-1 block w-full text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-slate-200"
        />
      </Field>

      {generalError && <Alert tone="danger">{generalError}</Alert>}
      {done && <Alert tone="success">Pago registrado. La administración lo validará con tu comprobante.</Alert>}

      <Button type="submit" disabled={pending || amount === undefined}>
        {pending ? 'Registrando…' : 'Registrar pago'}
      </Button>
    </form>
  );
}
