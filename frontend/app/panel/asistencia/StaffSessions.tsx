import Link from 'next/link';

import { Alert, Badge, Card, PageHeader, inputClass } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { formatDate, formatTime, formatWeekday, shiftDate, todayInLima } from '@/lib/format';
import type { AttendanceSessions, User } from '@/lib/types';

/** Clases del día para pasar lista. Docente: las suyas; admin y coordinación: todas. */
export async function StaffSessions({ user, date }: { user: User; date: string | null }) {
  const day = date ?? todayInLima();
  const data = await apiFetch<AttendanceSessions>(`/attendance/sessions?date=${day}`);
  const isTeacher = user.role === 'docente';

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Asistencia"
        description={
          user.role === 'coordinador'
            ? 'Consulta la asistencia registrada en cada clase.'
            : 'Elige la clase y marca a cada estudiante. Solo se toma asistencia en clases de 2 horas o más.'
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Link href={`/panel/asistencia?fecha=${shiftDate(day, -1)}`} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
          ← Día anterior
        </Link>
        <form action="/panel/asistencia" className="flex items-end gap-2">
          <div>
            <label htmlFor="fecha" className="block text-xs text-slate-500">
              Fecha
            </label>
            <input id="fecha" type="date" name="fecha" defaultValue={day} max={todayInLima()} className={`${inputClass} mt-0`} />
          </div>
          <button type="submit" className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            Ver
          </button>
        </form>
        {day < todayInLima() && (
          <Link href={`/panel/asistencia?fecha=${shiftDate(day, 1)}`} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            Día siguiente →
          </Link>
        )}
      </div>

      <h2 className="mb-3 font-medium capitalize text-slate-900">{formatWeekday(data.date)}</h2>

      {!data.semester ? (
        <Alert tone="info">No hay un ciclo activo.</Alert>
      ) : data.sessions.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">
            {isTeacher ? 'No tienes clases que tomen asistencia este día.' : 'No hay clases que tomen asistencia este día.'}
            {data.semester.classes_start && ` Las clases del ${data.semester.name} van del ${formatDate(data.semester.classes_start)} al ${formatDate(data.semester.classes_end)}.`}
          </p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {data.sessions.map((s) => {
            const complete = s.students > 0 && s.recorded >= s.students;
            return (
              <li key={s.id}>
                <Link href={`/panel/asistencia/clase/${s.id}?fecha=${data.date}`} className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-teal-700">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900">{s.course?.name ?? 'Clase'}</p>
                      <p className="text-sm text-slate-600">
                        {formatTime(s.start_time)}–{formatTime(s.end_time)}
                        {s.classroom && ` · Aula ${s.classroom.number}`}
                        {s.career && ` · ${s.career.name}`}
                        {!isTeacher && s.teacher && ` · ${s.teacher.name}`}
                      </p>
                    </div>
                    {s.problem ? (
                      <Badge>No disponible</Badge>
                    ) : complete ? (
                      <Badge tone="success">Registrada</Badge>
                    ) : s.recorded > 0 ? (
                      <Badge tone="warning">
                        {s.recorded} de {s.students}
                      </Badge>
                    ) : (
                      <Badge tone="warning">Pendiente</Badge>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-slate-500">{s.problem ?? `${s.students} estudiante${s.students === 1 ? '' : 's'}`}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
