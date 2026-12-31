import type { ReactNode } from 'react';

/**
 * Gráficos simples del dashboard, en HTML (sin librería):
 *  - BarList: barras horizontales de un solo tono (magnitud), de mayor a
 *    menor, con el nombre y la cifra escritos en cada fila (no dependen del
 *    color) y el detalle en el tooltip del navegador.
 *  - Meter: una proporción frente a su total.
 */

export function BarList({
  rows,
  format = (v) => String(v),
  emptyText = 'Sin datos.',
}: {
  rows: { label: ReactNode; value: number; detail?: string; key: string }[];
  format?: (value: number) => string;
  emptyText?: string;
}) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (rows.length === 0 || max === 0) return <p className="text-sm text-slate-500">{emptyText}</p>;

  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key} title={r.detail} className="grid grid-cols-[minmax(0,12rem)_1fr_auto] items-center gap-3 text-sm max-sm:grid-cols-[1fr_auto]">
          <span className="truncate text-slate-700">{r.label}</span>
          <span className="h-3 rounded-r bg-slate-100 max-sm:col-span-2 max-sm:row-start-2" aria-hidden>
            {/* Un tono: la longitud es el dato. Extremo redondeado, base recta. */}
            <span className="block h-3 rounded-r bg-teal-700" style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value > 0 ? 4 : 0 }} />
          </span>
          <span className="text-right font-medium tabular-nums text-slate-900 max-sm:row-start-1 max-sm:col-start-2">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Proporción (0–100 %) frente a su total. */
export function Meter({ percent, label }: { percent: number | null; label: string }) {
  const value = Math.max(0, Math.min(100, percent ?? 0));

  return (
    <div className="h-3 rounded bg-slate-100" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined}>
      <div className="h-3 rounded-l bg-teal-700" style={{ width: `${value}%`, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} />
    </div>
  );
}
