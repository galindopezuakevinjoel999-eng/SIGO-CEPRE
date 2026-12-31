import type { Metadata } from 'next';

import { Pagination, param } from '@/components/Pagination';
import { Alert, Badge, Card, CONTENT_STATUS, PageHeader, Tabs } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import { formatDate, formatFileSize } from '@/lib/format';
import type { Course, Material, Paginated, User } from '@/lib/types';

import { MaterialActions, MaterialForm } from './MaterialForm';

export const metadata: Metadata = { title: 'Materiales' };

const STATUS_TABS = [
  { value: 'draft', label: 'Por publicar' },
  { value: 'published', label: 'Publicados' },
  { value: '', label: 'Todos' },
];

/**
 * Materiales de estudio (RF27–RF29). El docente sube los suyos (quedan en
 * borrador), administración los publica y los estudiantes matriculados en el
 * ciclo activo descargan los publicados. Coordinación consulta.
 */
export default async function MaterialsPage({ searchParams }: PageProps<'/panel/materiales'>) {
  const user = await requireUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(param(sp.page)) || 1);
  const isAdmin = user.role === 'admin';
  const isTeacher = user.role === 'docente';
  const rawStatus = param(sp.estado) ?? (isAdmin ? 'draft' : '');
  const status = isAdmin && STATUS_TABS.some((t) => t.value === rawStatus) && rawStatus !== 'todos' ? rawStatus : '';

  const query = new URLSearchParams({ page: String(page) });
  if (isTeacher) query.set('mine', '1');
  if (isAdmin && status) query.set('status', status);

  let materials: Paginated<Material> | null = null;
  let denied: string | null = null;
  try {
    materials = await apiFetch<Paginated<Material>>(`/materials?${query}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) denied = e.message;
    else throw e;
  }

  const canUpload = isAdmin || isTeacher;
  const courses = canUpload ? (await apiFetch<Paginated<Course>>('/courses?per_page=100')).data : [];
  const title = isTeacher ? 'Mis materiales' : 'Materiales';
  const description = isTeacher
    ? 'Sube separatas y presentaciones de tus cursos. Administración las revisa y las publica para los estudiantes.'
    : isAdmin
      ? 'Revisa lo que suben los docentes y publícalo: los estudiantes matriculados en el ciclo activo lo verán y podrán descargarlo.'
      : 'Separatas y presentaciones de los cursos del ciclo.';

  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title={title} description={description} />

      {canUpload && (
        <details className="rounded-lg border border-slate-200 bg-white p-4 md:p-5" open={isTeacher && materials?.total === 0}>
          <summary className="cursor-pointer font-medium text-slate-900">Subir material</summary>
          <div className="mt-4">
            <MaterialForm courses={courses} canPublish={isAdmin} />
          </div>
        </details>
      )}

      {isAdmin && (
        <Tabs items={STATUS_TABS.map((t) => ({ href: `/panel/materiales?estado=${t.value || 'todos'}`, label: t.label, active: t.value === status }))} />
      )}

      {denied ? (
        <Alert tone="info">{denied}</Alert>
      ) : (
        materials && (
          <>
            <MaterialList materials={materials.data} user={user} courses={courses} emptyText={emptyText(user.role, status)} />
            <Pagination basePath="/panel/materiales" params={{ estado: isAdmin ? status || 'todos' : undefined }} page={materials.current_page} lastPage={materials.last_page} />
          </>
        )
      )}
    </div>
  );
}

function emptyText(role: User['role'], status: string): string {
  if (role === 'docente') return 'Aún no subiste materiales.';
  if (role === 'admin' && status === 'draft') return 'No hay materiales por publicar.';
  return 'Aún no hay materiales publicados.';
}

function MaterialList({ materials, user, courses, emptyText }: { materials: Material[]; user: User; courses: Course[]; emptyText: string }) {
  if (materials.length === 0) {
    return (
      <Card>
        <p className="text-sm text-slate-600">{emptyText}</p>
      </Card>
    );
  }

  const isStudent = user.role === 'estudiante';

  return (
    <ul className="space-y-3">
      {materials.map((m) => {
        const canEdit = user.role === 'admin' || (user.role === 'docente' && m.uploaded_by === user.id);
        return (
          <li key={m.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">{m.title}</p>
                <p className="text-sm text-slate-600">
                  {m.course?.name ?? 'Sin curso'}
                  {!isStudent && m.uploader ? ` · ${m.uploader.name}` : ''} · {formatDate(m.created_at)}
                </p>
                {m.description && <p className="mt-1 text-sm whitespace-pre-line text-slate-700">{m.description}</p>}
                <p className="mt-1 text-xs text-slate-500">
                  {m.file_name} · {(m.type ?? '').toUpperCase()} · {formatFileSize(m.file_size)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!isStudent && <Badge tone={CONTENT_STATUS[m.status].tone}>{CONTENT_STATUS[m.status].label}</Badge>}
                <a href={`/api/materials/${m.id}/download`} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                  Descargar
                </a>
              </div>
            </div>
            {canEdit && <MaterialActions material={m} courses={courses} isAdmin={user.role === 'admin'} />}
          </li>
        );
      })}
    </ul>
  );
}
