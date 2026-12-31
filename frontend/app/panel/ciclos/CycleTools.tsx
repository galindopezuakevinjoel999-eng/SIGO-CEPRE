'use client';

import { useState } from 'react';

import { useApiAction } from '@/components/useApiAction';
import { Button, FormFeedback, inputClass } from '@/components/ui';
import { api } from '@/lib/client-api';
import { formatNumber } from '@/lib/format';
import type { SemesterDetail } from '@/lib/types';

/**
 * Activar el ciclo. Semester::activate() desactiva el anterior y reinicia las
 * faltas y el estado de asistencia de todos los estudiantes: se pide confirmar.
 */
export function ActivateCycle({ semesterId, name, currentName }: { semesterId: number; name: string; currentName: string | null }) {
  const { busy, error, run } = useApiAction();
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p>Actívalo cuando empiece su inscripción.</p>
        <Button type="button" variant="secondary" onClick={() => setConfirming(true)}>
          Activar este ciclo
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p>
        Al activar el <strong>{name}</strong>
        {currentName ? (
          <>
            {' '}
            se desactiva el <strong>{currentName}</strong> y
          </>
        ) : null}{' '}
        se reinician las faltas y el estado de asistencia de todos los estudiantes. Las inscripciones, la asistencia y los exámenes pasan a este ciclo.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={busy} onClick={() => run(() => api(`/semesters/${semesterId}`, { method: 'PUT', json: { is_active: true } }))}>
          Sí, activar
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
          Cancelar
        </Button>
        <FormFeedback error={error?.message} />
      </div>
    </div>
  );
}

const GROUP_LABEL: Record<string, string> = { A: 'Grupo A', B: 'Grupo B', C: 'Grupo C' };

/** Vacantes por carrera del ciclo (PUT /semesters/{id}/vacancies). */
export function VacanciesForm({ semesterId, careers }: { semesterId: number; careers: SemesterDetail['careers'] }) {
  const { busy, error, message, run } = useApiAction();
  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(careers.map((c) => [c.id, c.vacancies != null ? String(c.vacancies) : ''])),
  );

  const filled = careers.filter((c) => values[c.id]?.trim() !== '');
  const total = filled.reduce((sum, c) => sum + (Number(values[c.id]) || 0), 0);
  const groups = [...new Set(careers.map((c) => c.group))];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () =>
        api(`/semesters/${semesterId}/vacancies`, {
          method: 'PUT',
          json: { vacancies: filled.map((c) => ({ career_id: c.id, vacancies: Number(values[c.id]) })) },
        }),
      { success: 'Vacantes guardadas.' },
    );
  }

  const rowError = (careerId: number) => {
    const index = filled.findIndex((c) => c.id === careerId);
    return index >= 0 ? error?.field(`vacancies.${index}.vacancies`) : undefined;
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        {groups.map((group) => (
          <fieldset key={group}>
            <legend className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">{GROUP_LABEL[group] ?? `Grupo ${group}`}</legend>
            <ul className="space-y-2">
              {careers
                .filter((c) => c.group === group)
                .map((c) => (
                  <li key={c.id}>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`vac-${c.id}`} className="text-sm text-slate-700">
                        {c.name}
                      </label>
                      <input
                        id={`vac-${c.id}`}
                        type="number"
                        min={0}
                        max={1000}
                        value={values[c.id]}
                        onChange={(e) => setValues({ ...values, [c.id]: e.target.value })}
                        className={`${inputClass} mt-0 w-20 text-right tabular-nums`}
                      />
                    </div>
                    {rowError(c.id) && <p className="text-xs text-red-700">{rowError(c.id)}</p>}
                  </li>
                ))}
            </ul>
          </fieldset>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
        <Button type="submit" disabled={busy || filled.length === 0}>
          Guardar vacantes
        </Button>
        <span className="text-sm text-slate-600">
          Total: <span className="font-medium tabular-nums">{formatNumber(total)}</span> vacantes en {filled.length} de {careers.length} carreras
        </span>
        <FormFeedback error={error && !Object.keys(error.errors).some((k) => k.startsWith('vacancies.')) ? error.message : null} message={message} />
      </div>
    </form>
  );
}
