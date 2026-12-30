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

/** Respuesta de GET /api/me/enrollment. */
export interface Portal {
  semester: {
    id: number;
    code: string;
    name: string;
    enrollment_open: boolean;
    enrollment_period: string | null;
    classes_start: string | null;
    classes_end: string | null;
  } | null;
  careers: { id: number; code: string; name: string; group: string; vacancies: number | null }[];
  document_types: { type: string; label: string; extensions: string[]; required: boolean }[];
  enrollment: Enrollment | null;
  payments: PaymentSummary | null;
}

export type EnrollmentStatus = 'pending' | 'approved' | 'rejected';

export interface Enrollment {
  id: number;
  status: EnrollmentStatus;
  current_step: number | null;
  enrollment_code: string | null;
  group: string | null;
  rejection_reason: string | null;
  certificate_status: 'pending' | 'uploaded' | 'delivered' | null;
  payment_modality: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  career: { id: number; code: string; name: string; group: string } | null;
  classroom: { id: number; number: string } | null;
  documents: { id: string; type: string; name: string }[];
}

export type PaymentStatus = 'pending' | 'validated' | 'rejected';

export interface PaymentSummary {
  plans: { key: string; label: string; installments: number[]; total: number }[];
  modality: string | null;
  total: number | null;
  validated: number;
  outstanding: number | null;
  next_installment: { number: number; amount: number; total_installments: number } | null;
  items: {
    id: number;
    amount: number;
    status: PaymentStatus;
    payment_method: string | null;
    receipt_number: string | null;
    receipt_name: string | null;
    installment_number: number | null;
    total_installments: number | null;
    rejection_reason: string | null;
    created_at: string | null;
  }[];
}

/** Un registro de GET /api/attendance. */
export interface AttendanceRecord {
  id: number;
  date: string;
  status: 'present' | 'late' | 'absent';
  remarks: string | null;
  course: { id: number; code: string; name: string } | null;
  schedule: { id: number; start_time: string | null; end_time: string | null } | null;
}

export interface Paginated<T> {
  data: T[];
  current_page: number;
  last_page: number;
  total: number;
}

/** Un ciclo de GET /api/me/exam-results. */
export interface ExamHistory {
  semester: { id: number; code: string; name: string } | null;
  average_score: number;
  final: {
    exam_1: number | null;
    exam_2: number | null;
    final_score: number | null;
    rank_in_career: number | null;
    condition: string;
    reason: string | null;
  } | null;
  results: {
    exam: { id: number; name: string; exam_number: number | null; date: string | null; total_questions: number };
    correct: number | null;
    wrong: number | null;
    blank: number | null;
    score: number;
    rank: number | null;
    participants: number;
    group: string | null;
    rank_in_group: number | null;
    group_participants: number | null;
    rank_in_career: number | null;
    courses: { course: { code: string; name: string } | null; correct: number; wrong: number; blank: number; score: number }[];
  }[];
}
