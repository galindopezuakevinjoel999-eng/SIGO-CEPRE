'use client';

import { useEffect } from 'react';

/** El backend no respondió (o falló) al armar una página del sitio. */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-xl font-semibold text-slate-900">No pudimos cargar esta página</h1>
      <p className="mt-2 text-slate-600">Inténtalo de nuevo en unos minutos.</p>
      <button type="button" onClick={() => retry()} className="mt-6 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
        Reintentar
      </button>
    </div>
  );
}
