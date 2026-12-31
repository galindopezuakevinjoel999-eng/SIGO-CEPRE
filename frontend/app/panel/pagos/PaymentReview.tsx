import Link from 'next/link';

import { FilePreview } from '@/components/FilePreview';
import { Pagination } from '@/components/Pagination';
import { PaymentReviewActions } from '@/components/PaymentReviewActions';
import { Badge, Card, PAYMENT_STATUS, PageHeader, Tabs, inputClass } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import type { Paginated, PaymentRow, SemesterInfo } from '@/lib/types';

const STATUS_TABS = [
  { value: 'pending', label: 'Por validar' },
  { value: 'validated', label: 'Validados' },
  { value: 'rejected', label: 'Rechazados' },
  { value: '', label: 'Todos' },
];

/** Bandeja de pagos del ciclo activo para administración y coordinación (RF21). */
export async function PaymentReview({ status, q, page }: { status: string; q?: string; page: number }) {
  const semester = await apiFetch<SemesterInfo>('/semesters/current').catch(() => null);
  const query = new URLSearchParams({ page: String(page) });
  if (status) query.set('status', status);
  if (q) query.set('q', q);
  if (semester) query.set('semester_id', String(semester.id));

  const payments = await apiFetch<Paginated<PaymentRow>>(`/payments?${query}`);
  const tabHref = (value: string) => `/panel/pagos?${new URLSearchParams({ status: value || 'todos', ...(q ? { q } : {}) })}`;

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Pagos"
        description={`${semester?.name ?? 'Todos los ciclos'} · Revisa que el N° de recibo y el monto coincidan con el comprobante antes de validar.`}
      />

      <Tabs items={STATUS_TABS.map((t) => ({ href: tabHref(t.value), label: t.label, active: t.value === status }))} />

      <form className="mb-4 flex gap-2" action="/panel/pagos">
        <input type="hidden" name="status" value={status || 'todos'} />
        <label htmlFor="q" className="sr-only">
          Buscar
        </label>
        <input id="q" name="q" defaultValue={q} placeholder="Nombre, DNI o N° de recibo" className={`${inputClass} mt-0 max-w-sm`} />
        <button type="submit" className="rounded-md border border-slate-300 bg-white px-4 text-sm text-slate-700 hover:bg-slate-50">
          Buscar
        </button>
      </form>

      {payments.data.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">{status === 'pending' ? 'No hay pagos por validar.' : 'No hay pagos con estos filtros.'}</p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {payments.data.map((p) => (
            <li key={p.id}>
              <Card>
                <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
                  <div className="min-w-0 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-900">{p.student?.name ?? 'Estudiante'}</span>
                      <Badge tone={PAYMENT_STATUS[p.status].tone}>{PAYMENT_STATUS[p.status].label}</Badge>
                    </div>
                    <p className="text-slate-500">
                      DNI {p.student?.dni ?? '—'}
                      {p.enrollment?.career && ` · ${p.enrollment.career.name}`}
                    </p>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                      <div>
                        <dt className="text-xs text-slate-500">Monto</dt>
                        <dd className="font-semibold tabular-nums text-slate-900">{formatMoney(p.amount)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Cuota</dt>
                        <dd>{p.installment_number ? `${p.installment_number} de ${p.total_installments}` : '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">N° de recibo</dt>
                        <dd className="font-mono">{p.receipt_number ?? '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Registrado</dt>
                        <dd>{formatDate(p.created_at)}</dd>
                      </div>
                    </dl>
                    {p.payment_method && <p className="mt-2 text-slate-600">Pagó en: {p.payment_method}</p>}
                    {p.status === 'rejected' && p.rejection_reason && <p className="mt-2 text-red-700">Motivo: {p.rejection_reason}</p>}
                    {p.status !== 'pending' && p.validator && (
                      <p className="mt-2 text-xs text-slate-500">
                        Revisado por {p.validator.name} el {formatDate(p.validated_at)}
                      </p>
                    )}
                    {p.enrollment && (
                      <p className="mt-2">
                        <Link href={`/panel/inscripciones/${p.enrollment.id}`} className="text-teal-800 underline">
                          Ver inscripción
                        </Link>
                      </p>
                    )}
                    {p.status === 'pending' && <PaymentReviewActions paymentId={p.id} />}
                  </div>
                  <FilePreview href={`/api/payments/${p.id}/receipt`} name={p.receipt_name ?? `Recibo ${p.receipt_number ?? p.id}`} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Pagination basePath="/panel/pagos" params={{ status: status || 'todos', q }} page={payments.current_page} lastPage={payments.last_page} />
    </div>
  );
}
