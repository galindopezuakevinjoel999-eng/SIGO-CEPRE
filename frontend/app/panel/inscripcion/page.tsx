import type { Metadata } from 'next';
import Link from 'next/link';

import { Alert, Badge, Card, ENROLLMENT_STATUS, PageHeader } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Enrollment, Portal } from '@/lib/types';

import { EnrollmentWizard } from './EnrollmentWizard';

export const metadata: Metadata = { title: 'Mi inscripción' };

function EnrollmentStatus({ enrollment, portal }: { enrollment: Enrollment; portal: Portal }) {
  const status = ENROLLMENT_STATUS[enrollment.status];
  const labels = new Map(portal.document_types.map((d) => [d.type, d.label]));

  return (
    <Card
      title={
        <span className="flex items-center justify-between gap-2">
          Inscripción {portal.semester?.name} <Badge tone={status.tone}>{status.label}</Badge>
        </span>
      }
    >
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">Carrera</dt>
          <dd className="font-medium text-slate-900">{enrollment.career ? `${enrollment.career.name} (grupo ${enrollment.career.group})` : '—'}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Enviada el</dt>
          <dd className="font-medium text-slate-900">{formatDate(enrollment.submitted_at)}</dd>
        </div>
        {enrollment.status === 'approved' && (
          <>
            <div>
              <dt className="text-slate-500">Código de matrícula</dt>
              <dd className="font-mono font-medium text-slate-900">{enrollment.enrollment_code ?? 'Por asignar'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Aula</dt>
              <dd className="font-medium text-slate-900">{enrollment.classroom?.number ?? 'Por asignar'}</dd>
            </div>
          </>
        )}
      </dl>

      {enrollment.status === 'pending' && (
        <div className="mt-4">
          <Alert tone="info">
            La administración está revisando tu inscripción. Se aprueba cuando tu pago esté validado:{' '}
            <Link href="/panel/pagos" className="underline">
              revisa tus pagos
            </Link>
            .
          </Alert>
        </div>
      )}
      {enrollment.status === 'rejected' && enrollment.rejection_reason && (
        <div className="mt-4">
          <Alert tone="danger" title="Motivo del rechazo">
            {enrollment.rejection_reason}
          </Alert>
        </div>
      )}
      {enrollment.certificate_status === 'pending' && enrollment.status !== 'rejected' && (
        <div className="mt-4">
          <Alert tone="warning">Certificado de estudios pendiente de regularizar: entrégalo en la oficina del CEPRE.</Alert>
        </div>
      )}

      <h3 className="mt-5 mb-2 text-sm font-medium text-slate-900">Documentos</h3>
      <ul className="divide-y divide-slate-100 text-sm">
        {enrollment.documents.map((doc) => (
          <li key={doc.id} className="flex items-center justify-between gap-3 py-2">
            <span className="text-slate-600">{labels.get(doc.type) ?? doc.type}</span>
            <a href={`/api/enrollments/${enrollment.id}/documents/${doc.id}`} className="truncate text-teal-800 underline">
              {doc.name}
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function EnrollmentPage() {
  const user = await requireUser(['estudiante']);
  const portal = await apiFetch<Portal>('/me/enrollment');
  const { semester, enrollment } = portal;

  const submitted = enrollment?.submitted_at && enrollment.status !== 'rejected';
  const canStartNew = semester?.enrollment_open && (!enrollment || enrollment.status === 'rejected');

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader
        title="Mi inscripción"
        description={semester ? `${semester.name}${semester.enrollment_period ? ` · inscripción ${semester.enrollment_period}` : ''}` : undefined}
      />

      {!semester && <Alert tone="warning">No hay un ciclo activo. La inscripción se abrirá cuando la administración active el próximo ciclo.</Alert>}

      {enrollment && (submitted || enrollment.status === 'rejected') && <EnrollmentStatus enrollment={enrollment} portal={portal} />}

      {/* Matrícula empezada y sin enviar: se continúa aunque el plazo haya cerrado. */}
      {enrollment && !enrollment.submitted_at && enrollment.status === 'pending' && <EnrollmentWizard user={user} portal={portal} />}

      {canStartNew && (
        <>
          {enrollment?.status === 'rejected' && <h2 className="pt-2 font-medium text-slate-900">Nueva inscripción</h2>}
          <EnrollmentWizard key="new" user={user} portal={{ ...portal, enrollment: null }} />
        </>
      )}

      {semester && !semester.enrollment_open && !enrollment && (
        <Alert tone="warning" title="La inscripción está cerrada">
          {semester.enrollment_period ? `El periodo de inscripción es ${semester.enrollment_period}.` : 'Aún no hay fechas de inscripción para este ciclo.'}
        </Alert>
      )}
    </div>
  );
}
