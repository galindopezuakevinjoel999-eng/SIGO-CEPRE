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
  rejected_at?: string | null;
  career: { id: number; code: string; name: string; group: string } | null;
  classroom: { id: number; number: string } | null;
  documents: { id: string; type: string; name: string; mime?: string | null }[];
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
    validated_at?: string | null;
  }[];
}

export type PaymentItem = PaymentSummary['items'][number];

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

// ---------- Sitio público (GET /api/public/*) ----------

export interface PublicCycle {
  code: string;
  name: string;
  enrollment_open: boolean;
  enrollment_start: string | null;
  enrollment_end: string | null;
  classes_start: string | null;
  classes_end: string | null;
  plans: { key: string; label: string; installments: number[]; total: number }[];
}

export interface CareerGroup {
  group: string;
  label: string;
  careers: { code: string; name: string; description: string | null; vacancies: number | null }[];
}

export interface CycleInfo {
  cycle: PublicCycle | null;
  career_groups: CareerGroup[];
}

export interface NewsSummary {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  cover_image_url: string | null;
  tags: string[];
  published_at: string;
}

export interface NewsDetail extends NewsSummary {
  content: string;
  author_name: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  type: 'aviso' | 'comunicado';
  priority: 'alta' | 'media' | 'baja';
  audience: { scope: 'todos' | 'grupo' | 'carrera'; groups: string[]; career_codes: string[] };
  valid_from: string | null;
  valid_until: string | null;
  attachments: { name: string; url: string }[];
}

export interface Faq {
  question: string;
  answer: string;
  category: 'matricula' | 'pagos' | 'examen' | 'horarios' | 'general';
}

export interface HomeBlock {
  id: string;
  type: 'banner' | 'fechas' | 'carreras' | 'cta';
  order: number;
  data: {
    title?: string;
    subtitle?: string;
    text?: string;
    cta?: { label: string; href: string };
  };
}

export interface PublicHome extends CycleInfo {
  contact: {
    office: string | null;
    office_hours: string | null;
    phones: string[];
    email: string | null;
    payment_place: string | null;
  };
  blocks: HomeBlock[];
  latest_news: NewsSummary[];
  announcements: Announcement[];
}

// ---------- Revisión (admin y coordinación) ----------

/** Una fila de GET /api/enrollments. */
export interface EnrollmentRow {
  id: number;
  status: EnrollmentStatus;
  enrollment_code: string | null;
  group: string | null;
  certificate_status: Enrollment['certificate_status'];
  payment_modality: string | null;
  current_step: number | null;
  validated_payments_count: number;
  pending_payments_count: number;
  submitted_at: string | null;
  created_at: string | null;
  student: { id: number; name: string; email: string; dni: string | null } | null;
  career: { id: number; code: string; name: string; group: string } | null;
  classroom: { id: number; number: string } | null;
  semester: { id: number; code: string; name: string } | null;
}

/** GET /api/enrollments/{id}. */
export interface EnrollmentDetail extends Enrollment {
  certificate_delivered_at: string | null;
  student: { id: number; name: string; email: string; dni: string | null; phone: string | null; student_status: User['student_status'] } | null;
  semester: { id: number; code: string; name: string } | null;
  payments: PaymentSummary;
  can_approve: boolean;
}

/** Una fila de GET /api/payments. */
export interface PaymentRow extends PaymentItem {
  student: { id: number; name: string; email: string; dni: string | null } | null;
  enrollment: { id: number; enrollment_code: string | null; payment_modality: string | null; career: { id: number; code: string; name: string } | null } | null;
  validator: { id: number; name: string } | null;
}

export interface Classroom {
  id: number;
  number: string;
  name: string | null;
  capacity: number | null;
}

export interface CareerOption {
  id: number;
  code: string;
  name: string;
  group: string;
}

export interface SemesterInfo {
  id: number;
  code: string;
  name: string;
}

// ---------- Pasar lista ----------

export interface ScheduleInfo {
  id: number;
  days: string[];
  start_time: string | null;
  end_time: string | null;
  course: { id: number; code: string; name: string } | null;
  classroom: { id: number; number: string } | null;
  career: { id: number; code: string; name: string } | null;
  teacher: { id: number; name: string } | null;
}

/** GET /api/attendance/sessions. */
export interface AttendanceSessions {
  date: string;
  semester: (SemesterInfo & { classes_start: string | null; classes_end: string | null }) | null;
  sessions: (ScheduleInfo & { students: number; recorded: number; can_edit: boolean; problem: string | null })[];
}

export type AttendanceStatus = 'present' | 'late' | 'absent';

/** GET /api/attendance/sheet. */
export interface AttendanceSheet {
  date: string;
  schedule: ScheduleInfo;
  can_edit: boolean;
  problem: string | null;
  students: {
    student_id: number;
    name: string;
    dni: string | null;
    enrollment_code: string | null;
    student_status: User['student_status'];
    absences: number;
    attendance: { id: number; status: AttendanceStatus; remarks: string | null } | null;
  }[];
}

// ---------- Exámenes (admin y coordinación) ----------

export interface Exam {
  id: number;
  name: string;
  exam_number: 1 | 2;
  date: string;
  total_questions: number;
  points_correct: number;
  points_wrong: number;
  points_blank: number;
  status: 'draft' | 'published';
  results_imported_at: string | null;
  published_at: string | null;
  results_count?: number;
  semester: SemesterInfo | null;
}

/** GET /api/exams/{id}/answer-keys. */
export interface AnswerKeySummary {
  questions: number;
  tiebreak_questions: number[];
  keys: { group: string; theme: string; questions: number; complete: boolean }[];
}

/** Informe de POST /api/exams/{id}/import. */
export interface ImportReport {
  total_rows: number;
  imported: number;
  not_found: { line: number; identifier: string }[];
  errors: { line: number; identifier: string; errors: string[] }[];
}

/** Una fila de GET /api/exams/{id}/results. */
export interface ExamResultRow {
  id: number;
  theme: string;
  group: string | null;
  correct: number;
  wrong: number;
  blank: number;
  score: number;
  tiebreak_correct: number | null;
  rank: number | null;
  rank_in_group: number | null;
  rank_in_career: number | null;
  student: { id: number; name: string; dni: string | null } | null;
  career: { id: number; code: string; name: string; group: string } | null;
}

/** GET /api/semesters/{id}/final-results. */
export interface FinalResults {
  semester: SemesterInfo;
  policy: { key: string; description: string };
  min_score: number;
  exams: Record<'1' | '2', { id: number; name: string; exam_number: number; status: Exam['status'] } | null>;
  careers: { career: CareerOption; vacancies: number; admitted: number; tie_at_cutoff: boolean }[];
  students: {
    student: { id: number; name: string; dni: string | null } | null;
    enrollment_code: string | null;
    career: CareerOption | null;
    group: string | null;
    exam_1: number | null;
    exam_2: number | null;
    tiebreak_correct: number | null;
    final_score: number | null;
    rank_in_career: number | null;
    admitted: boolean;
    condition: string;
    reason: string | null;
  }[];
}

// ---------- Dashboard y reportes (admin y coordinación) ----------

export interface ReportFiltersInfo {
  semester: SemesterInfo;
  career: { id: number; code: string; name: string } | null;
  group: string | null;
  classroom: { id: number; number: string; name: string | null } | null;
}

interface CourseAverage {
  dimension: string | null;
  course: string;
  course_code: string;
  participants: number;
  avg_correct: number;
  avg_wrong: number;
  avg_blank: number;
  avg_score: number;
}

/** GET /api/admin/dashboard. */
export interface Dashboard {
  filters: ReportFiltersInfo;
  enrollments: { total: number; pending: number; approved: number; rejected: number };
  payments: {
    validated: { count: number; amount: number };
    pending: { count: number; amount: number };
    rejected: { count: number; amount: number };
    income: number;
    payment_plans: unknown;
    debtors: { count: number; total_debt: number } | null;
  };
  last_exam: {
    exam: { id: number; name: string; exam_number: number; date: string };
    participants: number;
    average_score: number | null;
    max_score: number | null;
    min_score: number | null;
    by_course: CourseAverage[];
    by_group_and_course: CourseAverage[];
  } | null;
  attendance: {
    records: number;
    attended: number;
    absent: number;
    rate: number | null;
    students_at_risk: number;
    students_disabled: number;
    thresholds: { at_risk_from_percent: number; disabled_from_percent: number };
  };
  enrollments_by_career: { career: CareerOption | null; total: number; approved: number }[];
  enrollments_by_group: { group: string; label: string; total: number; approved: number }[];
}

/** GET /api/admin/reports/{type} (y research-indicators?format=document). */
export interface ReportDocument {
  title: string;
  institution: string;
  generated_at: string;
  filters: Record<string, string>;
  summary: Record<string, string | number | null>;
  tables: { title: string; columns: Record<string, string>; rows: Record<string, string | number | null>[] }[];
  notes: string[];
}

// ---------- Ciclos, horarios, usuarios y materiales (administración) ----------

export type SemesterType = 'intensivo' | 'ordinario_i' | 'ordinario_ii';

/** Una modalidad de pago: cuotas que pueden ser desiguales. */
export interface PaymentPlan {
  label: string;
  installments: number[];
}

/** GET /api/semesters (cada fila). */
export interface Semester extends SemesterInfo {
  type: SemesterType;
  year: number;
  cycle: number;
  enrollment_start: string | null;
  enrollment_end: string | null;
  classes_start: string | null;
  classes_end: string | null;
  min_admission_score: number | null;
  payment_plans: Record<string, PaymentPlan> | null;
  is_active: boolean;
}

/** GET /api/semesters/{id}: con las vacantes de cada carrera activa. */
export interface SemesterDetail extends Semester {
  careers: (CareerOption & { vacancies: number | null })[];
}

export interface Course {
  id: number;
  code: string;
  name: string;
  career_id: number | null;
  semester_id: number | null;
}

/** Un horario de GET /api/schedules. */
export interface Schedule extends ScheduleInfo {
  semester_id: number | null;
  course_id: number | null;
  teacher_id: number | null;
  career_id: number | null;
  classroom_id: number | null;
  career: (CareerOption & { group: string }) | null;
  classroom: { id: number; number: string; name: string | null } | null;
  semester: SemesterInfo | null;
}

/** Un usuario de GET /api/users. */
export interface UserRow extends User {
  created_at: string | null;
}

export interface Material {
  id: number;
  title: string;
  description: string | null;
  file_name: string;
  file_size: number | null;
  type: string | null;
  status: 'draft' | 'published';
  course_id: number | null;
  uploaded_by: number | null;
  created_at: string;
  course: { id: number; code: string; name: string } | null;
  uploader: { id: number; name: string } | null;
}

// ---------- Contenido público (panel) ----------

export type ContentStatus = 'draft' | 'published';

export interface AdminNews {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  content: string;
  tags: string[] | null;
  status: ContentStatus;
  published_at: string | null;
  cover_image_url: string | null;
  created_at: string | null;
}

export interface AdminAnnouncement extends Omit<Announcement, 'attachments'> {
  status: ContentStatus;
  attachments: { name: string; url: string }[] | null;
  created_at: string | null;
}

export interface AdminFaq extends Faq {
  id: string;
  keywords: string[] | null;
  order: number | null;
  active: boolean;
}

export interface AdminHomeBlock extends HomeBlock {
  active: boolean;
}
