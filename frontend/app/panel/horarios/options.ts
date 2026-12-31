import 'server-only';

import { apiFetch } from '@/lib/api';
import type { CareerOption, Classroom, Course, Paginated, User } from '@/lib/types';

export interface ScheduleOptions {
  courses: Course[];
  careers: CareerOption[];
  classrooms: Classroom[];
  teachers: User[];
}

/** Opciones de los selectores del formulario de horarios. Los cursos no dependen del ciclo: se listan todos. */
export async function loadScheduleOptions(): Promise<ScheduleOptions> {
  const [courses, careers, classrooms, teachers] = await Promise.all([
    apiFetch<Paginated<Course>>('/courses?per_page=100'),
    apiFetch<CareerOption[]>('/careers'),
    apiFetch<Classroom[]>('/classrooms'),
    apiFetch<Paginated<User>>('/users?role=docente&status=active&per_page=100'),
  ]);

  return { courses: courses.data, careers, classrooms, teachers: teachers.data };
}
