import type { AttendanceStanding } from '@/lib/types';

import { Badge, Card, type Tone } from './ui';

const STATUS: Record<AttendanceStanding['status'], { label: string; tone: Tone }> = {
  activo: { label: 'Activo', tone: 'success' },
  en_riesgo: { label: 'En riesgo', tone: 'warning' },
  inhabilitado: { label: 'Inhabilitado', tone: 'danger' },
};

/** Faltas del ciclo frente al límite (30 % de las sesiones programadas). */
export function AttendanceCard({ standing }: { standing: AttendanceStanding }) {
  if (standing.sessions === 0) {
    return (
      <Card title="Asistencia del ciclo">
        <p className="text-sm text-slate-600">
          Aún no tienes sesiones en el ciclo. Cuando tu inscripción sea aprobada y se te asigne un aula, aquí verás tus faltas y con cuántas quedarías
          inhabilitado.
        </p>
      </Card>
    );
  }

  const limit = standing.absence_limit;
  const used = limit ? Math.min(100, (standing.absences / limit) * 100) : 0;

  return (
    <Card
      title={
        <span className="flex items-center justify-between">
          Asistencia del ciclo <Badge tone={STATUS[standing.status].tone}>{STATUS[standing.status].label}</Badge>
        </span>
      }
    >
      <p className="text-3xl font-semibold tabular-nums text-slate-900">
        {standing.absences}
        {limit !== null && <span className="text-base font-normal text-slate-500"> / {limit} faltas</span>}
      </p>
      {limit !== null && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
          <div
            className={`h-full ${standing.status === 'activo' ? 'bg-emerald-600' : standing.status === 'en_riesgo' ? 'bg-amber-500' : 'bg-red-600'}`}
            style={{ width: `${used}%` }}
          />
        </div>
      )}
      <p className="mt-3 text-sm text-slate-600">
        {limit !== null
          ? `Llevas ${standing.absence_percent ?? 0} % de faltas. Con ${limit} faltas (${standing.max_percent} % de ${standing.planned_sessions} sesiones del ciclo) quedarías inhabilitado para rendir el examen.`
          : `Llevas ${standing.absence_percent ?? 0} % de faltas en tus sesiones registradas.`}
      </p>
    </Card>
  );
}
