'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Alert, Button, Field, inputClass } from '@/components/ui';
import { api, ClientApiError } from '@/lib/client-api';
import type { User } from '@/lib/types';

export function ProfileForm({ user }: { user: User }) {
  const router = useRouter();
  const [error, setError] = useState<ClientApiError | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const dniLocked = Boolean(user.dni);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    setSaved(false);

    try {
      await api('/profile', {
        method: 'PUT',
        json: {
          name: form.get('name'),
          phone: form.get('phone') || null,
          ...(dniLocked ? {} : { dni: form.get('dni') || null }),
        },
      });
      setSaved(true);
      router.refresh(); // vuelve a leer el perfil (encabezado, avisos)
    } catch (e) {
      setError(e instanceof ClientApiError ? e : new ClientApiError(0, 'No se pudo guardar.'));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Apellidos y nombres" htmlFor="name" error={error?.field('name')}>
        <input id="name" name="name" defaultValue={user.name} required className={inputClass} autoComplete="name" />
      </Field>

      <Field label="Correo" htmlFor="email" hint="Es el de tu cuenta de Google; no se puede cambiar.">
        <input id="email" value={user.email} disabled className={inputClass} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="DNI"
          htmlFor="dni"
          error={error?.field('dni')}
          hint={dniLocked ? 'Registrado. Para corregirlo, comunícate con la administración.' : '8 dígitos. Una vez guardado no se puede cambiar.'}
        >
          <input
            id="dni"
            name="dni"
            defaultValue={user.dni ?? ''}
            disabled={dniLocked}
            inputMode="numeric"
            maxLength={8}
            pattern="\d{8}"
            className={inputClass}
          />
        </Field>

        <Field label="Celular" htmlFor="phone" error={error?.field('phone')} hint="9 dígitos, empieza con 9.">
          <input id="phone" name="phone" defaultValue={user.phone ?? ''} inputMode="tel" maxLength={9} className={inputClass} autoComplete="tel" />
        </Field>
      </div>

      {error && Object.keys(error.errors).length === 0 && <Alert tone="danger">{error.message}</Alert>}
      {saved && <Alert tone="success">Datos guardados.</Alert>}

      <Button type="submit" disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar'}
      </Button>
    </form>
  );
}
