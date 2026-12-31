import type { Metadata } from 'next';
import Link from 'next/link';

import { CycleDates, EnrollmentBadge } from '@/components/site/CycleInfo';
import { EmptyState, PageIntro } from '@/components/site/content';
import { Card } from '@/components/ui';
import { publicFetch } from '@/lib/public-api';
import type { CycleInfo } from '@/lib/types';

export const metadata: Metadata = { title: 'Carreras y vacantes' };

export default async function CareersPage() {
  const { cycle, career_groups: groups } = await publicFetch<CycleInfo>('/cycle');
  const hasVacancies = groups.some((g) => g.careers.some((c) => c.vacancies !== null));

  return (
    <>
      <PageIntro title="Carreras y vacantes">
        <p>
          Las carreras se organizan en tres grupos. En cada carrera ingresan los postulantes con mejor nota final hasta cubrir las vacantes, siempre que
          alcancen la nota mínima.{' '}
          <Link href="/preguntas-frecuentes#examen" className="text-teal-800 underline">
            ¿Cómo se define quién ingresa?
          </Link>
        </p>
      </PageIntro>

      <div className="grid gap-6 py-8 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-6">
          {groups.length === 0 && <EmptyState>Aún no hay carreras publicadas.</EmptyState>}
          {groups.map((group) => (
            <section key={group.group}>
              <h2 className="mb-3 text-lg font-semibold text-slate-900">
                Grupo {group.group} · {group.label}
              </h2>
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {group.careers.map((career) => (
                  <div key={career.code} className="flex items-start justify-between gap-4 px-4 py-3">
                    <div>
                      <p className="font-medium text-slate-900">{career.name}</p>
                      {career.description && <p className="mt-0.5 text-sm text-slate-600">{career.description}</p>}
                    </div>
                    {hasVacancies && (
                      <p className="shrink-0 text-right text-sm">
                        <span className="block text-lg font-semibold tabular-nums text-slate-900">{career.vacancies ?? '—'}</span>
                        <span className="text-xs text-slate-500">{career.vacancies === 1 ? 'vacante' : 'vacantes'}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-4">
          {cycle ? (
            <Card title={cycle.name}>
              <div className="mb-4">
                <EnrollmentBadge cycle={cycle} />
              </div>
              <CycleDates cycle={cycle} />
              {!hasVacancies && <p className="mt-4 text-xs text-slate-500">Las vacantes del ciclo se publicarán pronto.</p>}
            </Card>
          ) : (
            <Card>
              <p className="text-sm text-slate-600">Por ahora no hay un ciclo en curso. Las fechas y vacantes se publican al abrir cada ciclo.</p>
            </Card>
          )}
          {cycle?.enrollment_open && (
            <Link href="/login" className="block rounded-md bg-teal-700 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-teal-800">
              Inscríbete
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
