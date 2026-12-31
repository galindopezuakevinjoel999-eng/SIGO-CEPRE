import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { FilePreview } from '@/components/FilePreview';
import { PaymentReviewActions } from '@/components/PaymentReviewActions';
import { Alert, Badge, CERTIFICATE_STATUS, Card, ENROLLMENT_STATUS, PAYMENT_STATUS, STUDENT_STATUS, Stat } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import type { Classroom, EnrollmentDetail } from '@/lib/types';

import { CertificateDelivered, EnrollmentDecision } from './EnrollmentDecision';

export const metadata: Metadata = { title: 'Revisar inscripción' };

const DOCUMENT_LABELS: Record<string, string> = {
  recibo_pago: 'Recibo de pago',
  foto_postulante: 'Foto del postulante',
  dni: 'DNI',
  certificado_estudios: 'Certificado de estudios',
};

export default async function EnrollmentReviewPage({ params }: PageProps<'/panel/inscripciones/[id]'>) {
  await requireUser(['admin', 'coordinador']);
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  const [enrollment, classrooms] = await Promise.all([
    apiFetch<EnrollmentDetail>(`/enrollments/${id}`).catch((e) => {
      if (e instanceof ApiError && e.status === 404) notFound();
      throw e;
    }),
    apiFetch<Classroom[]>('/classrooms'),
  ]);
  const { student, payments } = enrollment;
  const plan = payments.plans.find((p) => p.key === payments.modality);

  return (
    <div className="max-w-5xl space-y-4">
      <Link href="/panel/inscripciones" className="text-sm text-teal-800 hover:underline">
        ← Inscripciones
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{student?.name ?? `Inscripción ${enrollment.id}`}</h1>
          <p className="text-sm text-slate-600">
            {enrollment.semester?.name} · {enrollment.career?.name ?? 'Sin carrera'}
            {enrollment.career && ` (grupo ${enrollment.career.group})`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={ENROLLMENT_STATUS[enrollment.status].tone}>{ENROLLMENT_STATUS[enrollment.status].label}</Badge>
          {enrollment.certificate_status && (
            <Badge tone={CERTIFICATE_STATUS[enrollment.certificate_status].tone}>{CERTIFICATE_STATUS[enrollment.certificate_status].label}</Badge>
          )}
        </div>
      </div>

      {!enrollment.submitted_at && <Alert tone="info">El estudiante aún no envió esta inscripción (va en el paso {enrollment.current_step}).</Alert>}

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <Card title="Estudiante">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">DNI</dt>
                <dd className="font-mono">{student?.dni ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Celular</dt>
                <dd>{student?.phone ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Correo</dt>
                <dd className="break-all">{student?.email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Enviada</dt>
                <dd>{formatDate(enrollment.submitted_at)}</dd>
              </div>
              {enrollment.status === 'approved' && (
                <>
                  <div>
                    <dt className="text-xs text-slate-500">Código de matrícula</dt>
                    <dd className="font-mono">{enrollment.enrollment_code ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Aula</dt>
                    <dd>{enrollment.classroom ? `Aula ${enrollment.classroom.number}` : '—'}</dd>
                  </div>
                  {student?.student_status && (
                    <div>
                      <dt className="text-xs text-slate-500">Asistencia</dt>
                      <dd>
                        <Badge tone={STUDENT_STATUS[student.student_status]?.tone}>{STUDENT_STATUS[student.student_status]?.label ?? student.student_status}</Badge>
                      </dd>
                    </div>
                  )}
                </>
              )}
            </dl>
          </Card>

          <Card title="Documentos">
            {enrollment.documents.length === 0 ? (
              <p className="text-sm text-slate-600">No subió documentos.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {enrollment.documents.map((d) => (
                  <div key={d.id}>
                    <p className="mb-1 text-xs font-medium text-slate-700">{DOCUMENT_LABELS[d.type] ?? d.type}</p>
                    <FilePreview href={`/api/enrollments/${enrollment.id}/documents/${d.id}`} name={d.name} mime={d.mime} />
                  </div>
                ))}
              </div>
            )}
            {enrollment.certificate_status === 'pending' && (
              <p className="mt-3 text-sm text-amber-800">No subió el certificado de estudios: queda pendiente de regularizar.</p>
            )}
          </Card>

          <Card title="Pagos">
            <div className="mb-4 grid gap-4 sm:grid-cols-4">
              <Stat label="Modalidad" value={plan?.label ?? 'Por elegir'} />
              <Stat label="Total" value={formatMoney(payments.total)} />
              <Stat label="Validado" value={formatMoney(payments.validated)} />
              <Stat label="Saldo" value={formatMoney(payments.outstanding)} />
            </div>
            {payments.items.length === 0 ? (
              <p className="text-sm text-slate-600">Aún no registró pagos.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {payments.items.map((p) => (
                  <li key={p.id} className="grid gap-3 py-3 text-sm sm:grid-cols-[1fr_8rem]">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-slate-900">
                          {p.installment_number ? `Cuota ${p.installment_number} de ${p.total_installments}` : 'Pago'} · {formatMoney(p.amount)}
                        </span>
                        <Badge tone={PAYMENT_STATUS[p.status].tone}>{PAYMENT_STATUS[p.status].label}</Badge>
                      </div>
                      <p className="mt-1 text-slate-600">
                        Recibo <span className="font-mono">{p.receipt_number ?? '—'}</span> · {formatDate(p.created_at)}
                        {p.payment_method && ` · ${p.payment_method}`}
                      </p>
                      {p.status === 'rejected' && p.rejection_reason && <p className="mt-1 text-red-700">Motivo: {p.rejection_reason}</p>}
                      {p.status === 'pending' && <PaymentReviewActions paymentId={p.id} />}
                    </div>
                    <FilePreview href={`/api/payments/${p.id}/receipt`} name={p.receipt_name ?? `Recibo ${p.receipt_number ?? p.id}`} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <aside className="space-y-4">
          <Card title="Decisión">
            {enrollment.status === 'approved' ? (
              <p className="text-sm text-slate-600">
                Aprobada el {formatDate(enrollment.approved_at)}
                {enrollment.enrollment_code && (
                  <>
                    {' '}
                    con el código <span className="font-mono text-slate-900">{enrollment.enrollment_code}</span>
                  </>
                )}
                .
              </p>
            ) : enrollment.status === 'rejected' ? (
              <p className="mb-3 text-sm text-slate-600">
                Rechazada el {formatDate(enrollment.rejected_at)}. Motivo: {enrollment.rejection_reason}
              </p>
            ) : null}
            {enrollment.submitted_at && (
              <EnrollmentDecision
                enrollmentId={enrollment.id}
                status={enrollment.status}
                canApprove={enrollment.can_approve}
                classroomId={enrollment.classroom?.id ?? null}
                classrooms={classrooms}
              />
            )}
          </Card>

          {enrollment.certificate_status !== 'delivered' && enrollment.status !== 'rejected' && (
            <Card title="Certificado de estudios">
              <p className="mb-3 text-sm text-slate-600">
                {enrollment.certificate_status === 'uploaded' ? 'Lo subió en la inscripción.' : 'Aún no lo entregó.'} Márcalo cuando lo entregue en físico.
              </p>
              <CertificateDelivered enrollmentId={enrollment.id} />
            </Card>
          )}
          {enrollment.certificate_status === 'delivered' && (
            <p className="text-sm text-slate-600">Certificado entregado el {formatDate(enrollment.certificate_delivered_at)}.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
