import type { Metadata } from 'next';
import Link from 'next/link';

import { AttendanceCard } from '@/components/AttendanceCard';
import { Alert, Badge, Card, ENROLLMENT_STATUS } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import type { AttendanceStanding, Portal, User } from '@/lib/types';
import { ROLE_LABELS } from '@/lib/types';

export const metadata: Metadata = { title: 'Inicio' };

async function StudentSummary({ user }: { user: User }) {
  // Si algo falla (p. ej. no hay ciclo activo), el inicio se muestra igual sin esa tarjeta.
  const [standing, portal] = await Promise.all([
    apiFetch<AttendanceStanding>('/me/attendance').catch(() => null),
    apiFetch<Portal>('/me/enrollment').catch(() => null),
  ]);
  const enrollment = portal?.enrollment;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {!user.profile_completed && (
        <div className="md:col-span-2">
          <Alert tone="warning" title="Completa tu perfil">
            Necesitas tu DNI y celular para inscribirte y registrar pagos
            {user.profile_percentage !== undefined && ` (llevas ${user.profile_percentage} %)`}.{' '}
            <Link href="/panel/perfil" className="underline">
              Completar perfil
            </Link>
          </Alert>
        </div>
      )}

      {portal?.semester && (
        <Card
          title={
            <span className="flex items-center justify-between gap-2">
              Inscripción {portal.semester.name}
              {enrollment?.submitted_at && <Badge tone={ENROLLMENT_STATUS[enrollment.status].tone}>{ENROLLMENT_STATUS[enrollment.status].label}</Badge>}
            </span>
          }
        >
          {!enrollment ? (
            <p className="text-sm text-slate-600">
              {portal.semester.enrollment_open ? 'La inscripción está abierta.' : 'La inscripción está cerrada.'}{' '}
              {portal.semester.enrollment_open && (
                <Link href="/panel/inscripcion" className="text-teal-800 underline">
                  Inscribirme
                </Link>
              )}
            </p>
          ) : !enrollment.submitted_at ? (
            <p className="text-sm text-slate-600">
              Tu inscripción está a medias.{' '}
              <Link href="/panel/inscripcion" className="text-teal-800 underline">
                Continuar
              </Link>
            </p>
          ) : (
            <div className="space-y-1 text-sm text-slate-600">
              <p>{enrollment.career?.name}</p>
              {enrollment.enrollment_code && <p>Código: <span className="font-mono text-slate-900">{enrollment.enrollment_code}</span></p>}
              {portal.payments?.outstanding ? (
                <p>
                  Saldo por pagar: {formatMoney(portal.payments.outstanding)}.{' '}
                  <Link href="/panel/pagos" className="text-teal-800 underline">
                    Ver pagos
                  </Link>
                </p>
              ) : null}
            </div>
          )}
        </Card>
      )}

      {standing && <AttendanceCard standing={standing} />}
    </div>
  );
}

export default async function PanelHome() {
  const user = await requireUser();

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Hola, {user.name.split(' ')[0]}</h1>
        <p className="text-sm text-slate-600">{ROLE_LABELS[user.role]} · CEPRE UNAJMA</p>
      </div>

      {user.role === 'estudiante' ? (
        <StudentSummary user={user} />
      ) : (
        <p className="text-sm text-slate-600">Las secciones del menú se irán habilitando en los próximos pasos.</p>
      )}
    </div>
  );
}
