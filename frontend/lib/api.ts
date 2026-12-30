import 'server-only';

import { cache } from 'react';
import { redirect } from 'next/navigation';

import { API_URL } from './config';
import { getToken } from './session';
import type { Role, User } from './types';

/** Error de la API con el mensaje y los errores de validación de Laravel. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

/**
 * Llama al backend desde el servidor (Server Components, Server Functions,
 * Route Handlers) con el token de la sesión. Devuelve el JSON o lanza ApiError.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && typeof init.body === 'string') headers.set('Content-Type', 'application/json');

  const res = await fetch(`${API_URL}/api${path}`, { ...init, headers, cache: 'no-store' });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(res.status, data.message ?? `Error ${res.status}`, data.errors);
  }

  return data as T;
}

/**
 * Usuario de la sesión, o null si no hay sesión o el token ya no es válido.
 * cache(): una sola consulta por request aunque la pidan el layout y la página.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  if (!(await getToken())) return null;

  try {
    return await apiFetch<User>('/profile');
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
});

/**
 * Exige sesión (y opcionalmente un rol). Sin sesión válida, borra la cookie y
 * va al login; con otro rol, vuelve al inicio del panel.
 */
export async function requireUser(roles?: Role[]): Promise<User> {
  const user = await getCurrentUser();

  if (!user) {
    // La cookie solo se puede borrar en un Route Handler: /auth/logout lo hace.
    redirect('/auth/logout?expired=1');
  }
  if (roles && !roles.includes(user.role)) {
    redirect('/panel');
  }

  return user;
}
