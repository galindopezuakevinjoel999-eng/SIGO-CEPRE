import type { Metadata } from 'next';
import Link from 'next/link';

import { Pagination, param } from '@/components/Pagination';
import { Alert, Card, PageHeader, inputClass } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatDays, formatTime, WEEK_DAYS } from '@/lib/format';
import type { CareerOption, Classroom, Paginated, Schedule, SemesterInfo, User } from '@/lib/types';

import { loadScheduleOptions } from './options';
import { ScheduleForm } from './ScheduleForm';

export const metadata: Metadata = { title: 'Horarios' };

const time = (s: Schedule) => `${formatTime(s.start_time)}–${formatTime(s.end_time)}`;

/** Administración arma los horarios del ciclo activo; el docente ve los suyos. */
export default async function SchedulesPage({ searchParams }: PageProps<'/panel/horarios'>) {
  const user = await requireUser(['admin', 'docente']);
  const semester = await apiFetch<SemesterInfo>('/semesters/current').catch(() => null);

  if (!semester) {
    return (
      <div className="max-w-4xl">
        <PageHeader title={user.role === 'docente' ? 'Mis horarios' : 'Horarios'} />
        <Alert tone="info">No hay un ciclo activo.</Alert>
      </div>
    );
  }

  if (user.role === 'docente') return <TeacherSchedule semester={semester} />;

  const sp = await searchParams;
  const filters = { carrera: param(sp.carrera), aula: param(sp.aula), docente: param(sp.docente) };
  const page = Math.max(1, Number(param(sp.page)) || 1);
  const query = new URLSearchParams({ semester_id: String(semester.id), page: String(page) });
  if (filters.carrera) query.set('career_id', filters.carrera);
  if (filters.aula) query.set('classroom_id', filters.aula);
  if (filters.docente) query.set('teacher_id', filters.docente);

  const [schedules, options] = await Promise.all([apiFetch<Paginated<Schedule>>(`/schedules?${query}`), loadScheduleOptions()]);

  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title="Horarios" description={`${semester.name} · De cada clase sale la lista que llama el docente: los matriculados de su aula (o de su carrera si no tiene aula).`} />

      <details className="rounded-lg border border-slate-200 bg-white p-4 md:p-5" open={schedules.total === 0}>
        <summary className="cursor-pointer font-medium text-slate-900">Nueva clase</summary>
        <div className="mt-4">
          <ScheduleForm options={options} />
        </div>
      </details>

      <Filters careers={options.careers} classrooms={options.classrooms} teachers={options.teachers} values={filters} />

      <Card className="p-0 md:p-0">
        {schedules.data.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">No hay clases con estos filtros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Curso</th>
                  <th className="px-4 py-3 font-medium">Días y hora</th>
                  <th className="px-4 py-3 font-medium">Docente</th>
                  <th className="px-4 py-3 font-medium">Aula / carrera</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.data.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/panel/horarios/${s.id}`} className="font-medium text-teal-800 hover:underline">
                        {s.course?.name ?? 'Sin curso'}
                      </Link>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDays(s.days)} · <span className="tabular-nums">{time(s)}</span>
                    </td>
                    <td className="px-4 py-3">{s.teacher?.name ?? '—'}</td>
                    <td className="px-4 py-3">
                      {s.classroom ? `Aula ${s.classroom.number}` : 'Sin aula'}
                      {s.career && <p className="text-xs text-slate-500">{s.career.name}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Pagination basePath="/panel/horarios" params={filters} page={schedules.current_page} lastPage={schedules.last_page} />
    </div>
  );
}

function Filters({
  careers,
  classrooms,
  teachers,
  values,
}: {
  careers: CareerOption[];
  classrooms: Classroom[];
  teachers: User[];
  values: Record<string, string | undefined>;
}) {
  const select = (name: string, label: string, all: string, items: { id: number; label: string }[]) => (
    <>
      <label htmlFor={`f-${name}`} className="sr-only">
        {label}
      </label>
      <select id={`f-${name}`} name={name} defaultValue={values[name] ?? ''} className={`${inputClass} mt-0 max-w-[14rem]`}>
        <option value="">{all}</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.label}
          </option>
        ))}
      </select>
    </>
  );

  return (
    <form action="/panel/horarios" className="flex flex-wrap gap-2">
      {select('carrera', 'Carrera', 'Todas las carreras', careers.map((c) => ({ id: c.id, label: c.name })))}
      {select('aula', 'Aula', 'Todas las aulas', classrooms.map((c) => ({ id: c.id, label: `Aula ${c.number}` })))}
      {select('docente', 'Docente', 'Todos los docentes', teachers.map((t) => ({ id: t.id, label: t.name })))}
      <button type="submit" className="rounded-md border border-slate-300 bg-white px-4 text-sm text-slate-700 hover:bg-slate-50">
        Filtrar
      </button>
    </form>
  );
}

/** "Mis horarios": la semana del docente, día por día. */
async function TeacherSchedule({ semester }: { semester: SemesterInfo }) {
  // Un docente tiene pocas clases; se leen todas las páginas por si pasa de 20.
  const first = await apiFetch<Paginated<Schedule>>(`/schedules?semester_id=${semester.id}`);
  const rest = await Promise.all(
    Array.from({ length: first.last_page - 1 }, (_, i) => apiFetch<Paginated<Schedule>>(`/schedules?semester_id=${semester.id}&page=${i + 2}`)),
  );
  const schedules = [first, ...rest].flatMap((p) => p.data);
  const days = WEEK_DAYS.map((d) => ({ ...d, classes: schedules.filter((s) => s.days?.includes(d.value)) })).filter((d) => d.classes.length > 0 || d.value !== 'sabado');

  return (
    <div className="max-w-5xl">
      <PageHeader title="Mis horarios" description={`${semester.name} · Para cambiar un horario, comunícate con administración.`}>
        <Link href="/panel/asistencia" className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
          Pasar lista
        </Link>
      </PageHeader>

      {schedules.length === 0 ? (
        <Alert tone="info">Aún no tienes clases asignadas en este ciclo.</Alert>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {days.map((day) => (
            <Card key={day.value} title={day.label}>
              {day.classes.length === 0 ? (
                <p className="text-sm text-slate-500">Sin clases.</p>
              ) : (
                <ul className="space-y-3">
                  {day.classes.map((s) => (
                    <li key={s.id}>
                      <p className="text-sm font-medium tabular-nums text-slate-900">{time(s)}</p>
                      <p className="text-sm text-slate-700">{s.course?.name ?? 'Clase'}</p>
                      <p className="text-xs text-slate-500">
                        {s.classroom ? `Aula ${s.classroom.number}` : 'Sin aula'}
                        {s.career ? ` · ${s.career.name}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
