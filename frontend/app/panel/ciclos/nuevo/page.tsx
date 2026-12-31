import type { Metadata } from 'next';
import Link from 'next/link';

import { Card, PageHeader } from '@/components/ui';
import { requireUser } from '@/lib/api';

import { SemesterForm } from '../SemesterForm';

export const metadata: Metadata = { title: 'Nuevo ciclo' };

export default async function NewCyclePage() {
  await requireUser(['admin']);

  return (
    <div className="max-w-3xl">
      <Link href="/panel/ciclos" className="text-sm text-teal-800 hover:underline">
        ← Ciclos
      </Link>
      <PageHeader title="Nuevo ciclo" description="El código y el nombre se generan con el tipo y el año (p. ej. 262 · Ciclo Ordinario II 2026). Las vacantes se configuran después de crearlo." />
      <Card>
        <SemesterForm />
      </Card>
    </div>
  );
}
