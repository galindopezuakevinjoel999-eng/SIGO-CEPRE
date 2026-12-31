'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ClientApiError } from '@/lib/client-api';

/**
 * Estado común de un formulario que llama a la API: ocupado, error y mensaje.
 * run() ejecuta la llamada; si sale bien muestra el mensaje y refresca la
 * página del servidor (router.refresh) para que las listas se actualicen.
 */
export function useApiAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClientApiError | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run<T>(call: () => Promise<T>, { success, refresh = true }: { success?: string; refresh?: boolean } = {}): Promise<T | undefined> {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await call();
      if (success) setMessage(success);
      if (refresh) router.refresh();
      return result;
    } catch (err) {
      setError(err instanceof ClientApiError ? err : new ClientApiError(0, 'No se pudo completar la acción. Intenta de nuevo.'));
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, message, run, setError, setMessage };
}

/** Mensaje general del error si no corresponde a ninguno de los campos que el formulario ya muestra. */
export function generalError(error: ClientApiError | null, fields: string[]): string | null {
  if (!error) return null;
  const covered = (key: string) => fields.some((f) => key === f || key.startsWith(`${f}.`));
  const keys = Object.keys(error.errors);
  const shown = keys.some(covered);
  const others = keys.filter((k) => !covered(k));
  if (others.length > 0) return error.errors[others[0]][0];
  return shown ? null : error.message;
}
