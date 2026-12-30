import type { NextRequest } from 'next/server';

import { API_URL } from '@/lib/config';
import { SESSION_COOKIE } from '@/lib/session';

/**
 * Puente hacia la API de Laravel para los componentes de cliente:
 * /api/exams?x=1 → {API_URL}/api/exams?x=1, con el token de la cookie httpOnly
 * como "Authorization: Bearer". Laravel sigue aplicando sus policies; aquí solo
 * se agrega el token. Pasa JSON, formularios con archivos y descargas (PDF, Excel).
 */
async function forward(request: NextRequest, ctx: RouteContext<'/api/[...path]'>): Promise<Response> {
  const { path } = await ctx.params;
  const url = `${API_URL}/api/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`;

  const headers = new Headers({ Accept: request.headers.get('accept') ?? 'application/json' });
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const upstream = await fetch(url, {
    method: request.method,
    headers,
    body: hasBody ? await request.arrayBuffer() : undefined,
    cache: 'no-store',
    redirect: 'manual',
  }).catch(() => null);

  if (!upstream) {
    return Response.json({ message: 'No se pudo conectar con el servidor del sistema.' }, { status: 502 });
  }

  const responseHeaders = new Headers();
  for (const name of ['content-type', 'content-disposition', 'content-length', 'retry-after']) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
