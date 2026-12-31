import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { param } from '@/components/Pagination';
import { Alert } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import { formatTime, formatWeekday, isoDateOrNull, todayInLima } from '@/lib/format';
import type { AttendanceSheet } from '@/lib/types';

import { AttendanceSheetForm } from './AttendanceSheetForm';

export const metadata: Metadata = { title: 'Pasar lista' };

export default async function AttendanceSheetPage({ params, searchParams }: PageProps<'/panel/asistencia/clase/[id]'>) {
  await requireUser(['admin', 'coordinador', 'docente']);
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^\d+$/.test(id)) notFound();
  const date = isoDateOrNull(param(sp.fecha)) ?? todayInLima();

  let sheet: AttendanceSheet;
  try {
    sheet = await apiFetch<AttendanceSheet>(`/attendance/sheet?schedule_id=${id}&date=${date}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) {
      return <Alert tone="danger">No tienes acceso a esta clase.</Alert>;
    }
    if (e instanceof ApiError && e.status === 422) notFound(); // horario inexistente
    throw e;
  }
  const { schedule } = sheet;

  return (
    <div className="max-w-4xl space-y-4">
      <Link href={`/panel/asistencia?fecha=${sheet.date}`} className="text-sm text-teal-800 hover:underline">
        ← Clases del día
      </Link>
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{schedule.course?.name ?? 'Clase'}</h1>
        <p className="text-sm text-slate-600">
          <span className="capitalize">{formatWeekday(sheet.date)}</span> · {formatTime(schedule.start_time)}–{formatTime(schedule.end_time)}
          {schedule.classroom && ` · Aula ${schedule.classroom.number}`}
          {schedule.career && ` · ${schedule.career.name}`}
          {schedule.teacher && ` · ${schedule.teacher.name}`}
        </p>
      </div>

      {sheet.problem ? (
        <Alert tone="warning">{sheet.problem}</Alert>
      ) : (
        !sheet.can_edit && <Alert tone="info">Solo lectura: la asistencia la registra el docente de la clase o la administración.</Alert>
      )}

      {/* key: al cambiar de fecha o tras guardar se reinicia el formulario con lo registrado. */}
      <AttendanceSheetForm key={`${sheet.date}-${sheet.students.map((s) => s.attendance?.status ?? '').join('')}`} sheet={sheet} scheduleId={schedule.id} />
    </div>
  );
}
