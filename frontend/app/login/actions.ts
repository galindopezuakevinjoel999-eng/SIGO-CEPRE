'use server';

import { redirect } from 'next/navigation';

import { API_URL } from '@/lib/config';
import { setSession } from '@/lib/session';

export interface LoginState {
  error?: string;
  email?: string;
}

/** Solo acepta rutas del panel, para no redirigir a otro sitio con ?next=. */
function safeNext(next: FormDataEntryValue | null): string {
  return typeof next === 'string' && next.startsWith('/panel') && !next.startsWith('//') ? next : '/panel';
}

/** Ingreso del personal (administrador, coordinador, docente) con correo y contraseña. */
export async function loginWithPassword(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) {
    return { error: 'Ingresa tu correo y tu contraseña.', email };
  }

  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password }),
    cache: 'no-store',
  }).catch(() => null);

  if (!res) {
    return { error: 'No se pudo conectar con el servidor del sistema. Inténtalo en unos minutos.', email };
  }

  const data = await res.json().catch(() => ({}));

  if (res.status === 429) {
    return { error: 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.', email };
  }
  if (!res.ok || !data.token) {
    const message = res.status === 422 ? 'Revisa el correo y la contraseña.' : (data.message ?? 'No se pudo iniciar sesión.');
    return { error: message, email };
  }

  await setSession(data.token);
  redirect(safeNext(formData.get('next')));
}
