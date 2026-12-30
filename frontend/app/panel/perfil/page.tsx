import type { Metadata } from 'next';
import Link from 'next/link';

import { Alert, Card, PageHeader } from '@/components/ui';
import { requireUser } from '@/lib/api';

import { ProfileForm } from './ProfileForm';

export const metadata: Metadata = { title: 'Mi perfil' };

export default async function ProfilePage() {
  const user = await requireUser(['estudiante']);

  return (
    <div className="max-w-2xl space-y-4">
      <PageHeader title="Mi perfil" description="Tus datos personales para la inscripción y el carnet." />

      {user.profile_completed ? (
        <Alert tone="success" title="Perfil completo">
          Ya puedes <Link href="/panel/inscripcion" className="underline">inscribirte</Link> y registrar tus pagos.
        </Alert>
      ) : (
        <Alert tone="warning" title="Falta completar tu perfil">
          Registra tu DNI y tu celular para poder inscribirte y registrar pagos.
        </Alert>
      )}

      <Card>
        <ProfileForm user={user} />
      </Card>
    </div>
  );
}
