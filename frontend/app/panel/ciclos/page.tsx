import type { Metadata } from 'next';
import Link from 'next/link';

import { Badge, Card, PageHeader } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import { dateOnly, formatDate } from '@/lib/format';
import type { Semester } from '@/lib/types';

export const metadata: Metadata = { title: 'Ciclos y vacantes' };

const range = (from: string | null, to: string | null) => (from ? `${formatDate(dateOnly(from))} – ${formatDate(dateOnly(to))}` : 'Sin definir');

/** Ciclos del CEPRE: fechas, modalidades de pago, puntaje mínimo y vacantes por carrera. */
export default async function CyclesPage() {
  await requireUser(['admin']);
  const semesters = await apiFetch<Semester[]>('/semesters');

  return (
    <div className="max-w-5xl">
      <PageHeader title="Ciclos y vacantes" description="Solo un ciclo está activo: en él se inscriben los estudiantes, se pasa lista y se rinden los exámenes.">
        <Link href="/panel/ciclos/nuevo" className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
          Nuevo ciclo
        </Link>
      </PageHeader>

      <Card className="p-0 md:p-0">
        {semesters.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">Aún no hay ciclos. Crea el primero.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Ciclo</th>
                  <th className="px-4 py-3 font-medium">Inscripción</th>
                  <th className="px-4 py-3 font-medium">Clases</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {semesters.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/panel/ciclos/${s.id}`} className="font-medium text-teal-800 hover:underline">
                        {s.name}
                      </Link>
                      <p className="font-mono text-xs text-slate-500">{s.code}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{range(s.enrollment_start, s.enrollment_end)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{range(s.classes_start, s.classes_end)}</td>
                    <td className="px-4 py-3">{s.is_active ? <Badge tone="success">Activo</Badge> : <Badge>Inactivo</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
