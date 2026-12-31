import type { Metadata } from 'next';
import Link from 'next/link';

import { Card, PageHeader } from '@/components/ui';
import { requireUser } from '@/lib/api';

import { UserForm } from '../UserForm';

export const metadata: Metadata = { title: 'Nuevo usuario' };

export default async function NewUserPage() {
  await requireUser(['admin']);

  return (
    <div className="max-w-2xl">
      <Link href="/panel/usuarios" className="text-sm text-teal-800 hover:underline">
        ← Usuarios
      </Link>
      <PageHeader title="Nuevo usuario" description="Para docentes, coordinación y administración: entran con su correo y la contraseña que definas aquí. Compártela por un medio seguro." />
      <Card>
        <UserForm />
      </Card>
    </div>
  );
}
