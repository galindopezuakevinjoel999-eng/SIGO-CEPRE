'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { generalError, useApiAction } from '@/components/useApiAction';
import { Button, Field, FormFeedback, inputClass, ROLE_LABEL } from '@/components/ui';
import { api } from '@/lib/client-api';
import type { Role, UserRow } from '@/lib/types';

const FIELDS = ['name', 'email', 'role', 'password', 'dni', 'phone'];
const ROLES: Role[] = ['docente', 'coordinador', 'admin', 'estudiante'];

/** Crear una cuenta del personal o editar los datos de cualquier usuario. */
export function UserForm({ user, isMe = false }: { user?: UserRow; isMe?: boolean }) {
  const router = useRouter();
  const { busy, error, message, run } = useApiAction();
  const [form, setForm] = useState({
    name: user?.name ?? '',
    email: user?.email ?? '',
    role: (user?.role ?? 'docente') as Role,
    dni: user?.dni ?? '',
    phone: user?.phone ?? '',
    password: '',
  });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body: Record<string, string | null> = {
      name: form.name.trim(),
      email: form.email.trim(),
      role: form.role,
      phone: form.phone.trim() || null,
    };
    // El DNI no se cambia una vez registrado (lo usa el lector óptico y el carnet).
    if (!user?.dni) body.dni = form.dni.trim() || null;
    if (form.password) body.password = form.password;

    if (user) {
      const saved = await run(() => api(`/users/${user.id}`, { method: 'PUT', json: body }), { success: 'Cambios guardados.' });
      if (saved) setForm((f) => ({ ...f, password: '' }));
    } else {
      const created = await run(() => api<UserRow>('/users', { method: 'POST', json: body }), { refresh: false });
      if (created) router.push(`/panel/usuarios/${created.id}`);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre completo" htmlFor="u-name" error={error?.field('name')}>
          <input id="u-name" required minLength={2} value={form.name} onChange={set('name')} className={inputClass} />
        </Field>
        <Field label="Correo" htmlFor="u-email" error={error?.field('email')}>
          <input id="u-email" type="email" required value={form.email} onChange={set('email')} className={inputClass} />
        </Field>
        <Field label="Rol" htmlFor="u-role" error={error?.field('role')} hint={isMe ? 'No puedes cambiar tu propio rol.' : undefined}>
          <select id="u-role" value={form.role} onChange={set('role')} disabled={isMe} className={inputClass}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="DNI" htmlFor="u-dni" error={error?.field('dni')} hint={user?.dni ? 'El DNI no se modifica una vez registrado.' : 'Opcional.'}>
          <input id="u-dni" inputMode="numeric" maxLength={8} value={form.dni} onChange={set('dni')} disabled={Boolean(user?.dni)} className={inputClass} />
        </Field>
        <Field label="Teléfono" htmlFor="u-phone" error={error?.field('phone')} hint="Opcional.">
          <input id="u-phone" type="tel" value={form.phone} onChange={set('phone')} className={inputClass} />
        </Field>
        <Field
          label={user ? 'Nueva contraseña' : 'Contraseña'}
          htmlFor="u-password"
          error={error?.field('password')}
          hint={user ? 'Déjala vacía para no cambiarla. Mínimo 8 caracteres.' : 'Mínimo 8 caracteres.'}
        >
          <input id="u-password" type="password" autoComplete="new-password" required={!user} minLength={8} value={form.password} onChange={set('password')} className={inputClass} />
        </Field>
      </div>
      {form.role === 'estudiante' && !user && (
        <p className="text-sm text-amber-800">Los estudiantes normalmente se registran solos al ingresar con Google. Crea la cuenta aquí solo si no pueden hacerlo.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {user ? 'Guardar cambios' : 'Crear usuario'}
        </Button>
        <FormFeedback error={generalError(error, FIELDS)} message={message} />
      </div>
    </form>
  );
}

/** Desactivar (no puede entrar y se cierran sus sesiones) o reactivar una cuenta. */
export function UserStatus({ user }: { user: UserRow }) {
  const { busy, error, run } = useApiAction();
  const active = user.status === 'active';

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        {active
          ? 'La persona ya no podrá ingresar y se cerrarán sus sesiones abiertas. Su historial (inscripciones, pagos, asistencia, notas) se conserva.'
          : 'La persona podrá volver a ingresar.'}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant={active ? 'danger' : 'primary'}
          disabled={busy}
          onClick={() => run(() => api(`/users/${user.id}`, { method: 'PUT', json: { status: active ? 'inactive' : 'active' } }))}
        >
          {active ? 'Desactivar cuenta' : 'Reactivar cuenta'}
        </Button>
        <FormFeedback error={error?.message} />
      </div>
    </div>
  );
}
