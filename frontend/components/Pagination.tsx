import Link from 'next/link';

/**
 * Anterior / siguiente conservando los filtros de la URL.
 * params: los filtros actuales (sin "page").
 */
export function Pagination({ basePath, params, page, lastPage }: { basePath: string; params: Record<string, string | undefined>; page: number; lastPage: number }) {
  if (lastPage <= 1) return null;

  const href = (p: number) => {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) qs.set(key, value);
    if (p > 1) qs.set('page', String(p));
    const s = qs.toString();
    return s ? `${basePath}?${s}` : basePath;
  };

  return (
    <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Páginas">
      {page > 1 ? (
        <Link href={href(page - 1)} className="text-teal-800 underline">
          ← Anterior
        </Link>
      ) : (
        <span />
      )}
      <span className="text-slate-500">
        Página {page} de {lastPage}
      </span>
      {page < lastPage ? (
        <Link href={href(page + 1)} className="text-teal-800 underline">
          Siguiente →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Valor de texto de un searchParam (ignora arreglos y vacíos). */
export function param(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}
