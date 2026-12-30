import { NextResponse, type NextRequest } from 'next/server';

/**
 * Comprobación optimista de la sesión (solo mira si existe la cookie, sin
 * consultar al backend). La validación real la hace requireUser() en el
 * layout del panel, que pregunta a Laravel si el token sigue vigente.
 */
const SESSION_COOKIE = 'sigo_session'; // igual que lib/session.ts

export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has(SESSION_COOKIE);
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith('/panel') && !hasSession) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname + search);
    return NextResponse.redirect(login);
  }

  if (pathname === '/login' && hasSession) {
    return NextResponse.redirect(new URL('/panel', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/panel/:path*', '/login'],
};
