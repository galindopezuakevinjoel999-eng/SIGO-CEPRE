import 'server-only';

import { notFound } from 'next/navigation';
import { connection } from 'next/server';

import { API_URL } from './config';

/** Segundos que se reutiliza una respuesta del sitio público antes de pedirla de nuevo. */
export const PUBLIC_REVALIDATE = 60;

/**
 * Contenido del sitio público (sin sesión). La página se genera al recibir la
 * visita (connection()), así `next build` no depende de que el backend esté
 * encendido; la respuesta se guarda 60 s en la caché de datos de Next, de modo
 * que las visitas no consumen el límite de 60 consultas/min que el backend
 * aplica por IP (todas llegan desde la IP del servidor de Next).
 *
 * Un 404 muestra la página "no encontrado"; cualquier otro error lo captura
 * el error.tsx del sitio.
 */
export async function publicFetch<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T> {
  await connection();

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const qs = params.size ? `?${params}` : '';

  const res = await fetch(`${API_URL}/api/public${path}${qs}`, {
    headers: { Accept: 'application/json' },
    next: { revalidate: PUBLIC_REVALIDATE, tags: ['public'] },
  });

  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`El backend respondió ${res.status} en /public${path}`);

  return (await res.json()) as T;
}
