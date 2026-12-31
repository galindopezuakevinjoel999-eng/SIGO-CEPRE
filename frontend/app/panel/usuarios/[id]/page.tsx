import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Badge, Card, PageHeader, ROLE_LABEL } from '@/components/ui';
import { ApiError, apiFetch, requireUser } from '@/lib/api';
import type { UserRow } from '@/lib/types';

import { UserForm, UserStatus } from '../UserForm';

export const metadata: Metadata = { title: 'Usuario' };

export default async function UserPage({ params }: PageProps<'/panel/usuarios/[id]'>) {
  const me = await requireUser(['admin']);
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  const user = await apiFetch<UserRow>(`/users/${id}`).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  const isMe = user.id === me.id;

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <Link href="/panel/usuarios" className="text-sm text-teal-800 hover:underline">
          ← Usuarios
        </Link>
        <PageHeader title={user.name} description={`${ROLE_LABEL[user.role] ?? user.role} · ${user.email}`}>
          {user.status === 'active' ? <Badge tone="success">Activo</Badge> : <Badge tone="danger">Inactivo</Badge>}
        </PageHeader>
      </div>
      <Card title="Datos">
        <UserForm user={user} isMe={isMe} />
      </Card>
      {!isMe && (
        <Card title={user.status === 'active' ? 'Desactivar cuenta' : 'Reactivar cuenta'}>
          <UserStatus user={user} />
        </Card>
      )}
    </div>
  );
}
