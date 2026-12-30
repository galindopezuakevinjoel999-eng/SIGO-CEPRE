import 'server-only';

import { cookies } from 'next/headers';

/**
 * Sesión del usuario: el token de Sanctum vive en una cookie httpOnly del
 * frontend. El navegador la envía sola, pero ningún script de la página puede
 * leerla (protege el token ante un XSS). Las llamadas a Laravel las hace el
 * servidor de Next.js (lib/api.ts y app/api/[...path]/route.ts), que agrega el
 * token como "Authorization: Bearer".
 */
export const SESSION_COOKIE = 'sigo_session';

/** Igual que SANCTUM_EXPIRATION del backend (1440 minutos = 24 horas). */
const MAX_AGE_SECONDS = 24 * 60 * 60;

export async function getToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  // lax: se envía al volver de Google (navegación de primer nivel), pero no en
  // peticiones POST/PUT/DELETE iniciadas desde otros sitios (protege de CSRF).
  sameSite: 'lax',
  path: '/',
  maxAge: MAX_AGE_SECONDS,
} as const;

/** Solo en Server Functions (no se puede escribir cookies al renderizar). */
export async function setSession(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, SESSION_COOKIE_OPTIONS);
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
