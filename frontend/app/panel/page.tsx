import type { Metadata } from 'next';

import { apiFetch, requireUser } from '@/lib/api';
import type { AttendanceStanding, User } from '@/lib/types';
import { ROLE_LABELS } from '@/lib/types';

export const metadata: Metadata = { title: 'Inicio' };

const STATUS_STYLES: Record<AttendanceStanding['status'], { label: string; className: string }> = {
  activo: { label: 'Activo', className: 'bg-emerald-50 text-emerald-800' },
  en_riesgo: { label: 'En riesgo', className: 'bg-amber-50 text-amber-800' },
  inhabilitado: { label: 'Inhabilitado', className: 'bg-red-50 text-red-700' },
};

async function StudentSummary({ user }: { user: User }) {
  // Si falla (p. ej. no hay ciclo activo), el inicio se muestra igual sin la tarjeta.
  const standing = await apiFetch<AttendanceStanding>('/me/attendance').catch(() => null);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {!user.profile_completed && (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 md:col-span-2">
          <h2 className="font-medium text-amber-900">Completa tu perfil</h2>
          <p className="mt-1 text-sm text-amber-800">
            Necesitas tu DNI y teléfono para inscribirte y registrar pagos
            {user.profile_percentage !== undefined && ` (llevas ${user.profile_percentage} %)`}.
          </p>
        </section>
      )}

      {standing && standing.sessions === 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="font-medium text-slate-900">Asistencia del ciclo</h2>
          <p className="mt-1 text-sm text-slate-600">
            Aún no tienes sesiones en el ciclo. Cuando tu inscripción sea aprobada y se te asigne un aula, aquí verás tus
            faltas y con cuántas quedarías inhabilitado.
          </p>
        </section>
      )}

      {standing && standing.sessions > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-medium text-slate-900">Asistencia del ciclo</h2>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[standing.status].className}`}>
              {STATUS_STYLES[standing.status].label}
            </span>
          </div>
          <p className="mt-3 text-3xl font-semibold tabular-nums text-slate-900">
            {standing.absences}
            {standing.absence_limit !== null && <span className="text-base font-normal text-slate-500"> / {standing.absence_limit} faltas</span>}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {standing.absence_limit !== null
              ? `Con ${standing.absence_limit} faltas (${standing.max_percent} % de ${standing.planned_sessions} sesiones) quedarías inhabilitado para rendir el examen.`
              : `Faltas registradas: ${standing.absence_percent ?? 0} % de tus sesiones.`}
          </p>
        </section>
      )}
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
