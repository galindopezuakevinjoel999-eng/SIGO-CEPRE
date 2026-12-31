import { Card } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import type { ReportDocument } from '@/lib/types';

/** Filas que se muestran por tabla en pantalla; el PDF y el Excel traen todas. */
const MAX_ROWS = 200;

const cell = (value: string | number | null | undefined) => (value === null || value === undefined || value === '' ? '—' : typeof value === 'number' ? formatNumber(value) : value);

/** Cualquier reporte del backend: resumen, tablas y notas (la misma estructura que el PDF y el Excel). */
export function ReportView({ report, downloads }: { report: ReportDocument; downloads: { pdf?: string; xlsx?: string } }) {
  const summary = Object.entries(report.summary);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{report.title}</h2>
          <p className="text-xs text-slate-500">
            {Object.entries(report.filters)
              .map(([k, v]) => `${k}: ${v}`)
              .join(' · ')}
          </p>
        </div>
        <div className="flex gap-2">
          {downloads.pdf && (
            <a href={downloads.pdf} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Descargar PDF
            </a>
          )}
          {downloads.xlsx && (
            <a href={downloads.xlsx} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Descargar Excel
            </a>
          )}
        </div>
      </div>

      {summary.length > 0 && (
        <Card>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {summary.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums text-slate-900">{cell(value)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {report.tables.map((table) => {
        const columns = Object.entries(table.columns);
        return (
          <Card key={table.title} title={table.title} className="overflow-hidden">
            {table.rows.length === 0 ? (
              <p className="text-sm text-slate-500">Sin datos para los filtros seleccionados.</p>
            ) : (
              <>
                <div className="-mx-4 overflow-x-auto md:-mx-5">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        {columns.map(([key, label]) => (
                          <th key={key} className="whitespace-nowrap px-4 py-2 font-medium">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {table.rows.slice(0, MAX_ROWS).map((row, i) => (
                        <tr key={i}>
                          {columns.map(([key]) => (
                            <td key={key} className={`px-4 py-2 ${typeof row[key] === 'number' ? 'text-right tabular-nums' : ''}`}>
                              {cell(row[key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {table.rows.length > MAX_ROWS && (
                  <p className="mt-3 text-xs text-slate-500">
                    Se muestran {MAX_ROWS} de {table.rows.length} filas. Descarga el Excel para verlas todas.
                  </p>
                )}
              </>
            )}
          </Card>
        );
      })}

      {report.notes.length > 0 && (
        <ul className="list-inside list-disc space-y-1 text-xs text-slate-500">
          {report.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
