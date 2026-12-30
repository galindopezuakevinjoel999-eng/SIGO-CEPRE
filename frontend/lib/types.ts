export type Role = 'admin' | 'coordinador' | 'docente' | 'estudiante';

/** Respuesta de GET /api/profile (solo los campos que usa el frontend). */
export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  status: string;
  dni: string | null;
  phone: string | null;
  photo_url: string | null;
  profile_completed: boolean;
  profile_percentage?: number;
  student_status?: 'activo' | 'en_riesgo' | 'inhabilitado' | null;
}

/** Respuesta de GET /api/me/attendance. */
export interface AttendanceStanding {
  sessions: number;
  planned_sessions: number;
  recorded_sessions: number;
  absences: number;
  absence_limit: number | null;
  absence_percent: number | null;
  status: 'activo' | 'en_riesgo' | 'inhabilitado';
  warning_percent: number;
  max_percent: number;
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrador',
  coordinador: 'Coordinador',
  docente: 'Docente',
  estudiante: 'Estudiante',
};
