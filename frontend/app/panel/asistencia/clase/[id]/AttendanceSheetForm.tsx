'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { Alert, Badge, Button, STUDENT_STATUS, inputClass } from '@/components/ui';
import { api, ClientApiError } from '@/lib/client-api';
import type { AttendanceSheet, AttendanceStatus } from '@/lib/types';

const OPTIONS: { value: AttendanceStatus; label: string; short: string; active: string }[] = [
  { value: 'present', label: 'Asistió', short: 'A', active: 'border-emerald-600 bg-emerald-600 text-white' },
  { value: 'late', label: 'Tardanza', short: 'T', active: 'border-sky-600 bg-sky-600 text-white' },
  { value: 'absent', label: 'Falta', short: 'F', active: 'border-red-600 bg-red-600 text-white' },
];

type Row = { status: AttendanceStatus | null; remarks: string };

/**
 * Lista de la clase: marcar a cada estudiante y guardar todo de una vez
 * (PUT /attendance/sheet). Sin permiso o fuera de fecha, solo lectura.
 */
export function AttendanceSheetForm({ sheet, scheduleId }: { sheet: AttendanceSheet; scheduleId: number }) {
  const router = useRouter();
  const editable = sheet.can_edit && !sheet.problem;
  const [rows, setRows] = useState<Record<number, Row>>(() =>
    Object.fromEntries(sheet.students.map((s) => [s.student_id, { status: s.attendance?.status ?? null, remarks: s.attendance?.remarks ?? '' }])),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const counts = useMemo(() => {
    const values = Object.values(rows);
    return {
      present: values.filter((r) => r.status === 'present').length,
      late: values.filter((r) => r.status === 'late').length,
      absent: values.filter((r) => r.status === 'absent').length,
      missing: values.filter((r) => r.status === null).length,
    };
  }, [rows]);

  const set = (id: number, patch: Partial<Row>) => setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  function markRemaining(status: AttendanceStatus) {
    setRows((prev) => Object.fromEntries(Object.entries(prev).map(([id, r]) => [id, r.status ? r : { ...r, status }])));
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const records = Object.entries(rows).map(([id, r]) => ({ student_id: Number(id), status: r.status, remarks: r.remarks.trim() || null }));
      const res = await api<{ message: string }>('/attendance/sheet', { method: 'PUT', json: { schedule_id: scheduleId, date: sheet.date, records } });
      setMessage({ tone: 'success', text: res.message });
      router.refresh();
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof ClientApiError ? (e.field('date') ?? e.field('records') ?? e.message) : 'No se pudo guardar.' });
    } finally {
      setBusy(false);
    }
  }

  if (sheet.students.length === 0) {
    return <Alert tone="info">Esta clase aún no tiene estudiantes con matrícula aprobada.</Alert>;
  }

  return (
    <div className="space-y-4">
      {editable && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={() => markRemaining('present')} disabled={counts.missing === 0}>
            Marcar asistió a los que faltan marcar
          </Button>
          <span className="text-sm text-slate-600">
            {counts.present} asistieron · {counts.late} tardanzas · {counts.absent} faltas
            {counts.missing > 0 && ` · ${counts.missing} sin marcar`}
          </span>
        </div>
      )}

      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
        {sheet.students.map((s, index) => {
          const row = rows[s.student_id];
          const status = s.student_status ? STUDENT_STATUS[s.student_status] : null;
          return (
            <li key={s.student_id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">
                  <span className="mr-2 tabular-nums text-slate-400">{index + 1}.</span>
                  {s.name}
                </p>
                <p className="text-xs text-slate-500">
                  {s.enrollment_code ?? `DNI ${s.dni ?? '—'}`} · {s.absences} falta{s.absences === 1 ? '' : 's'} en el ciclo
                  {status && s.student_status !== 'activo' && (
                    <span className="ml-2">
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div role="radiogroup" aria-label={`Asistencia de ${s.name}`} className="flex gap-1">
                  {OPTIONS.map((o) => {
                    const checked = row.status === o.value;
                    return (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        aria-label={o.label}
                        title={o.label}
                        disabled={!editable}
                        onClick={() => set(s.student_id, { status: o.value })}
                        className={`h-9 w-9 rounded-md border text-sm font-semibold disabled:cursor-not-allowed ${checked ? o.active : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'} ${!editable && !checked ? 'opacity-40' : ''}`}
                      >
                        {o.short}
                      </button>
                    );
                  })}
                </div>
                {editable ? (
                  <input
                    aria-label={`Observación de ${s.name}`}
                    placeholder="Observación"
                    value={row.remarks}
                    maxLength={255}
                    onChange={(e) => set(s.student_id, { remarks: e.target.value })}
                    className={`${inputClass} mt-0 w-40`}
                  />
                ) : (
                  row.remarks && <span className="text-xs text-slate-500">{row.remarks}</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      {editable && (
        <div className="flex items-center gap-3">
          <Button type="button" onClick={save} disabled={busy || counts.missing > 0}>
            {busy ? 'Guardando…' : 'Guardar asistencia'}
          </Button>
          {counts.missing > 0 && <span className="text-sm text-slate-500">Marca a todos los estudiantes para guardar.</span>}
        </div>
      )}
    </div>
  );
}
