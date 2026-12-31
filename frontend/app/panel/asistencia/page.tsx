import type { Metadata } from 'next';

import { param } from '@/components/Pagination';
import { requireUser } from '@/lib/api';
import { isoDateOrNull } from '@/lib/format';

import { StaffSessions } from './StaffSessions';
import { StudentAttendance } from './StudentAttendance';

export async function generateMetadata(): Promise<Metadata> {
  const user = await requireUser();
  return { title: user.role === 'estudiante' ? 'Mi asistencia' : 'Asistencia' };
}

/** El estudiante ve sus faltas; docentes, coordinación y administración pasan lista. */
export default async function AttendancePage({ searchParams }: PageProps<'/panel/asistencia'>) {
  const user = await requireUser();
  const sp = await searchParams;

  if (user.role === 'estudiante') {
    return <StudentAttendance page={Math.max(1, Number(param(sp.page)) || 1)} />;
  }

  return <StaffSessions user={user} date={isoDateOrNull(param(sp.fecha))} />;
}
