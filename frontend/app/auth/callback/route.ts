import { NextResponse, type NextRequest } from 'next/server';

import { API_URL } from '@/lib/config';
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from '@/lib/session';

/**
 * Vuelta de Google. El backend redirige aquí con un código de un solo uso
 * (?code=) o con un error (?error=). El servidor de Next.js canjea el código
 * por el token de Sanctum y lo guarda en la cookie httpOnly: el token nunca
 * pasa por el navegador ni por JavaScript de la página.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const error = request.nextUrl.searchParams.get('error');
  const toLogin = (reason: string) => NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(reason)}`, request.url));

  if (error || !code) {
    return toLogin(error ?? 'google_failed');
  }

  const res = await fetch(`${API_URL}/api/auth/google/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ code }),
    cache: 'no-store',
  }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};

  if (!res?.ok || !data.token) {
    return toLogin(res?.status === 403 ? 'account_inactive' : 'google_failed');
  }

  const response = NextResponse.redirect(new URL('/panel', request.url));
  response.cookies.set(SESSION_COOKIE, data.token, SESSION_COOKIE_OPTIONS);

  return response;
}
