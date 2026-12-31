import type { Metadata } from 'next';
import Link from 'next/link';

import { Alert, Badge, Card, EXAM_STATUS, PageHeader } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Exam, Paginated, SemesterInfo } from '@/lib/types';

import { CreateExamForm } from './CreateExamForm';

export const metadata: Metadata = { title: 'Exámenes' };

/**
 * Los dos exámenes del ciclo activo. Flujo: crear → cargar claves → importar
 * el .DAT → revisar ranking → publicar. Coordinación solo consulta.
 */
export default async function ExamsPage() {
  const user = await requireUser(['admin', 'coordinador']);
  const semester = await apiFetch<SemesterInfo>('/semesters/current').catch(() => null);

  if (!semester) {
    return (
      <div className="max-w-4xl">
        <PageHeader title="Exámenes" />
        <Alert tone="info">No hay un ciclo activo.</Alert>
      </div>
    );
  }

  const exams = await apiFetch<Paginated<Exam>>(`/exams?semester_id=${semester.id}`);
  const byNumber = (n: 1 | 2) => exams.data.find((e) => e.exam_number === n);

  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="Exámenes" description={`${semester.name} · Primer y segundo examen del ciclo.`}>
        <Link href="/panel/examenes/ingresantes" className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          Nota final e ingresantes
        </Link>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2">
        {([1, 2] as const).map((n) => {
          const exam = byNumber(n);
          const title = n === 1 ? 'Primer examen' : 'Segundo examen';

          if (!exam) {
            return (
              <Card key={n} title={title}>
                {user.role === 'admin' ? (
                  <CreateExamForm examNumber={n} />
                ) : (
                  <p className="text-sm text-slate-600">Aún no se creó.</p>
                )}
              </Card>
            );
          }

          return (
            <Link key={n} href={`/panel/examenes/${exam.id}`} className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-teal-700 md:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">{title}</p>
                  <h2 className="mt-1 font-medium text-slate-900">{exam.name}</h2>
                </div>
                <Badge tone={EXAM_STATUS[exam.status].tone}>{EXAM_STATUS[exam.status].label}</Badge>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Fecha</dt>
                  <dd>{formatDate(exam.date)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Preguntas</dt>
                  <dd>{exam.total_questions}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Resultados</dt>
                  <dd className="tabular-nums">{exam.results_count ?? 0}</dd>
                </div>
              </dl>
              {n === 2 && <p className="mt-3 text-xs text-slate-500">Las preguntas 61 y 62 (quechua) no suman puntaje: solo desempatan.</p>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
