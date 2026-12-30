import type { Metadata } from 'next';
import Link from 'next/link';

import { Alert, Badge, Card, PAYMENT_STATUS, PageHeader, Stat } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import type { Portal } from '@/lib/types';

import { PaymentForm } from './PaymentForm';

export const metadata: Metadata = { title: 'Mis pagos' };

export default async function PaymentsPage() {
  const user = await requireUser(['estudiante']);
  const portal = await apiFetch<Portal>('/me/enrollment');
  const { enrollment, payments } = portal;

  if (!enrollment || !payments || enrollment.status === 'rejected') {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Mis pagos" />
        <Alert tone="info">
          Primero inicia tu{' '}
          <Link href="/panel/inscripcion" className="underline">
            inscripción
          </Link>{' '}
          al ciclo; los pagos se registran sobre ella.
        </Alert>
      </div>
    );
  }

  const plan = payments.plans.find((p) => p.key === payments.modality);
  const allRegistered = payments.modality !== null && payments.next_installment === null;

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="Mis pagos" description={portal.semester?.name} />

      <Card>
        <div className="grid gap-4 sm:grid-cols-4">
          <Stat label="Modalidad" value={plan?.label ?? 'Por elegir'} />
          <Stat label="Total" value={formatMoney(payments.total)} />
          <Stat label="Validado" value={formatMoney(payments.validated)} />
          <Stat label="Saldo" value={formatMoney(payments.outstanding)} />
        </div>
      </Card>

      {payments.plans.length === 0 ? (
        <Alert tone="warning">Los montos de pago de este ciclo aún no están configurados. Comunícate con la administración.</Alert>
      ) : allRegistered ? (
        payments.outstanding === 0 ? (
          <Alert tone="success" title="Pagos completos">
            Todas tus cuotas están validadas.
          </Alert>
        ) : (
          <Alert tone="info">Ya registraste todas tus cuotas. Falta que la administración las valide.</Alert>
        )
      ) : !user.profile_completed ? (
        <Alert tone="warning">
          Completa tu{' '}
          <Link href="/panel/perfil" className="underline">
            perfil
          </Link>{' '}
          (DNI y celular) para registrar pagos.
        </Alert>
      ) : (
        <Card title="Registrar pago">
          <PaymentForm enrollmentId={enrollment.id} summary={payments} />
        </Card>
      )}

      <Card title="Historial">
        {payments.items.length === 0 ? (
          <p className="text-sm text-slate-600">Aún no registraste pagos.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {payments.items.map((p) => (
              <li key={p.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-900">
                    {p.installment_number ? `Cuota ${p.installment_number} de ${p.total_installments}` : 'Pago'} · {formatMoney(p.amount)}
                  </span>
                  <Badge tone={PAYMENT_STATUS[p.status].tone}>{PAYMENT_STATUS[p.status].label}</Badge>
                </div>
                <p className="mt-1 text-slate-600">
                  Recibo {p.receipt_number ?? '—'} · {formatDate(p.created_at)}
                  {p.payment_method && ` · ${p.payment_method}`} ·{' '}
                  <a href={`/api/payments/${p.id}/receipt`} className="text-teal-800 underline">
                    ver comprobante
                  </a>
                </p>
                {p.status === 'rejected' && p.rejection_reason && (
                  <p className="mt-1 text-red-700">
                    Motivo: {p.rejection_reason}. Registra de nuevo esta cuota con un comprobante válido.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
