import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Alert, Badge, Card, PageHeader } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import type { Semester, SemesterDetail } from '@/lib/types';

import { ActivateCycle, VacanciesForm } from '../CycleTools';
import { SemesterForm } from '../SemesterForm';

export const metadata: Metadata = { title: 'Ciclo' };

export default async function CyclePage({ params }: PageProps<'/panel/ciclos/[id]'>) {
  await requireUser(['admin']);
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  const [semester, all] = await Promise.all([
    apiFetch<SemesterDetail>(`/semesters/${id}`).catch((e) => {
      if (e instanceof ApiError && e.status === 404) notFound();
      throw e;
    }),
    apiFetch<Semester[]>('/semesters'),
  ]);
  const active = all.find((s) => s.is_active && s.id !== semester.id) ?? null;

  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <Link href="/panel/ciclos" className="text-sm text-teal-800 hover:underline">
          ← Ciclos
        </Link>
        <PageHeader title={semester.name} description={`Código ${semester.code}`}>
          {semester.is_active ? <Badge tone="success">Ciclo activo</Badge> : <Badge>Inactivo</Badge>}
        </PageHeader>
      </div>

      {!semester.is_active && (
        <Alert tone="info" title="Este ciclo no está activo">
          <ActivateCycle semesterId={semester.id} name={semester.name} currentName={active?.name ?? null} />
        </Alert>
      )}

      <Card title="Datos del ciclo">
        <SemesterForm semester={semester} />
      </Card>

      <Card title="Vacantes por carrera">
        <p className="mb-3 text-sm text-slate-600">Con las vacantes se decide quién ingresa por carrera al final del ciclo. Deja vacío lo que aún no se define.</p>
        {semester.careers.length === 0 ? (
          <p className="text-sm text-slate-600">No hay carreras activas.</p>
        ) : (
          <VacanciesForm semesterId={semester.id} careers={semester.careers} />
        )}
      </Card>
    </div>
  );
}
