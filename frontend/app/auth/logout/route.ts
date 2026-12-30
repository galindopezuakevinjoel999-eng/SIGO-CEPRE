import { NextResponse, type NextRequest } from 'next/server';

import { API_URL } from '@/lib/config';
import { SESSION_COOKIE } from '@/lib/session';

/** Cerrar sesión (formulario POST): revoca el token en Laravel y borra la cookie. */
export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;

  if (token) {
    // Si el backend no responde, igual se cierra la sesión en el navegador.
    await fetch(`${API_URL}/api/auth/logout`, {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }).catch(() => null);
  }

  // 303: el navegador sigue la redirección con GET.
  const response = NextResponse.redirect(new URL('/login', request.url), 303);
  response.cookies.delete(SESSION_COOKIE);

  return response;
}

/**
 * Sesión vencida o token revocado (lo usa requireUser): solo borra la cookie,
 * porque el token ya no sirve, y vuelve al login con el aviso.
 */
export function GET(request: NextRequest) {
  const response = NextResponse.redirect(new URL('/login?error=session_expired', request.url));
  response.cookies.delete(SESSION_COOKIE);

  return response;
}
