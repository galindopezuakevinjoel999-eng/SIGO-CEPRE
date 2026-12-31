import type { Metadata } from 'next';
import Link from 'next/link';

import { AttendanceCard } from '@/components/AttendanceCard';
import { Alert, Badge, Card, ENROLLMENT_STATUS } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import type { AttendanceSessions, AttendanceStanding, Paginated, Portal, SemesterInfo, User } from '@/lib/types';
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

/** Pendientes del día para el personal. Si una consulta falla, esa tarjeta no se muestra. */
async function StaffSummary({ user }: { user: User }) {
  const reviews = user.role === 'admin' || user.role === 'coordinador';
  const semester = reviews ? await apiFetch<SemesterInfo>('/semesters/current').catch(() => null) : null;
  const cycle = semester ? `&semester_id=${semester.id}` : '';

  const [enrollments, payments, today] = await Promise.all([
    reviews ? apiFetch<Paginated<unknown>>(`/enrollments?status=pending&submitted=1${cycle}`).catch(() => null) : null,
    reviews ? apiFetch<Paginated<unknown>>(`/payments?status=pending${cycle}`).catch(() => null) : null,
    apiFetch<AttendanceSessions>('/attendance/sessions').catch(() => null),
  ]);
  const pendingClasses = today?.sessions.filter((s) => s.can_edit && !s.problem && s.recorded < s.students).length ?? 0;

  const tile = (href: string, label: string, value: number, hint: string) => (
    <Link href={href} className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-teal-700">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </Link>
  );

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {enrollments && tile('/panel/inscripciones', 'Inscripciones por revisar', enrollments.total, semester?.name ?? 'Todos los ciclos')}
      {payments && tile('/panel/pagos', 'Pagos por validar', payments.total, 'Del más antiguo al más reciente')}
      {today && user.role !== 'coordinador' && tile('/panel/asistencia', 'Clases de hoy sin lista', pendingClasses, `${today.sessions.length} clase${today.sessions.length === 1 ? '' : 's'} hoy`)}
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
        <StaffSummary user={user} />
      )}
    </div>
  );
}
