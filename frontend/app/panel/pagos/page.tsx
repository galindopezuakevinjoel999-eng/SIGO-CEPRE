import type { Metadata } from 'next';

import { param } from '@/components/Pagination';
import { requireUser } from '@/lib/api';

import { PaymentReview } from './PaymentReview';
import { StudentPayments } from './StudentPayments';

export async function generateMetadata(): Promise<Metadata> {
  const user = await requireUser(['estudiante', 'admin', 'coordinador']);
  return { title: user.role === 'estudiante' ? 'Mis pagos' : 'Pagos' };
}

/** El estudiante ve y registra sus pagos; administración y coordinación los validan. */
export default async function PaymentsPage({ searchParams }: PageProps<'/panel/pagos'>) {
  const user = await requireUser(['estudiante', 'admin', 'coordinador']);
  if (user.role === 'estudiante') return <StudentPayments user={user} />;

  const sp = await searchParams;
  // Sin filtro: los pendientes (lo que hay que atender). "todos" quita el filtro.
  const status = param(sp.status) ?? 'pending';

  return <PaymentReview status={status === 'todos' ? '' : status} q={param(sp.q)} page={Math.max(1, Number(param(sp.page)) || 1)} />;
}
