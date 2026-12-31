/**
 * Llamadas a la API desde componentes de cliente. Van a /api/... del propio
 * frontend (app/api/[...path]/route.ts), que agrega el token de la cookie.
 */

export class ClientApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors: Record<string, string[]> = {},
    /** Cuerpo completo de la respuesta (p. ej. el informe de una importación fallida). */
    public readonly data: Record<string, unknown> = {},
  ) {
    super(message);
  }

  /** Primer error de validación de un campo, para mostrarlo bajo el input. */
  field(name: string): string | undefined {
    return this.errors[name]?.[0];
  }
}

type Options = Omit<RequestInit, 'body'> & {
  /** Se envía como JSON. */
  json?: unknown;
  /** Se envía como multipart (archivos). */
  form?: FormData;
};

export async function api<T>(path: string, { json, form, headers, ...init }: Options = {}): Promise<T> {
  const finalHeaders = new Headers(headers);
  finalHeaders.set('Accept', 'application/json');
  let body: BodyInit | undefined;

  if (json !== undefined) {
    finalHeaders.set('Content-Type', 'application/json');
    body = JSON.stringify(json);
  } else if (form) {
    body = form; // el navegador pone el Content-Type con el boundary
  }

  const res = await fetch(`/api${path}`, { ...init, headers: finalHeaders, body });

  if (res.status === 401) {
    // Sesión vencida: /auth/logout borra la cookie y lleva al login. Es un
    // Route Handler (no una página): requiere navegación completa, no router.push.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/auth/logout?expired=1';
    throw new ClientApiError(401, 'Tu sesión expiró.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ClientApiError(res.status, data.message ?? `Error ${res.status}`, data.errors, data);
  }

  return data as T;
}
