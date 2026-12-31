'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { generalError, useApiAction } from '@/components/useApiAction';
import { Button, Field, FormFeedback, inputClass } from '@/components/ui';
import { api, ClientApiError } from '@/lib/client-api';
import { dateOnly } from '@/lib/format';
import type { PaymentPlan, Semester, SemesterType } from '@/lib/types';

const TYPES: { value: SemesterType; label: string }[] = [
  { value: 'intensivo', label: 'Ciclo Intensivo' },
  { value: 'ordinario_i', label: 'Ciclo Ordinario I' },
  { value: 'ordinario_ii', label: 'Ciclo Ordinario II' },
];

const FIELDS = ['type', 'year', 'name', 'enrollment_start', 'enrollment_end', 'classes_start', 'classes_end', 'min_admission_score', 'payment_plans'];

interface PlanRow {
  key: string;
  label: string;
  installments: string[];
}

/** "Pago único" → "pago_unico" (la API pide minúsculas y guiones bajos). */
function planKey(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);
}

function toRows(plans: Record<string, PaymentPlan> | null | undefined): PlanRow[] {
  return Object.entries(plans ?? {}).map(([key, plan]) => ({ key, label: plan.label, installments: plan.installments.map(String) }));
}

/** Crear o editar un ciclo: tipo y año, fechas, puntaje mínimo y modalidades de pago. */
export function SemesterForm({ semester }: { semester?: Semester }) {
  const router = useRouter();
  const { busy, error, message, run, setError } = useApiAction();
  const [type, setType] = useState<SemesterType>(semester?.type ?? 'ordinario_i');
  const [year, setYear] = useState(String(semester?.year ?? new Date().getFullYear()));
  // Si el ciclo tiene el nombre oficial, el campo queda vacío: así, al cambiar
  // el tipo o el año, el nombre se vuelve a generar en lugar de quedar el anterior.
  const officialName = (t: SemesterType, y: number | string) => `${TYPES.find((x) => x.value === t)?.label} ${y}`;
  const [name, setName] = useState(semester && semester.name !== officialName(semester.type, semester.year) ? semester.name : '');
  const [dates, setDates] = useState({
    enrollment_start: dateOnly(semester?.enrollment_start),
    enrollment_end: dateOnly(semester?.enrollment_end),
    classes_start: dateOnly(semester?.classes_start),
    classes_end: dateOnly(semester?.classes_end),
  });
  const [minScore, setMinScore] = useState(semester?.min_admission_score != null ? String(semester.min_admission_score) : '');
  const [plans, setPlans] = useState<PlanRow[]>(() => {
    const rows = toRows(semester?.payment_plans);
    return rows.length > 0 ? rows : [{ key: '', label: 'Pago único', installments: [''] }];
  });

  const setPlan = (index: number, change: Partial<PlanRow>) => setPlans((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();

    const payment_plans: Record<string, PaymentPlan> = {};
    for (const row of plans) {
      if (row.label.trim() === '' && row.installments.every((v) => v.trim() === '')) continue;
      const key = row.key || planKey(row.label);
      if (key.length < 2 || payment_plans[key]) {
        setError(new ClientApiError(422, `Revisa el nombre de la modalidad "${row.label}": debe tener letras y no repetirse.`));
        return;
      }
      payment_plans[key] = { label: row.label.trim(), installments: row.installments.filter((v) => v.trim() !== '').map(Number) };
    }

    const body = {
      type,
      year: Number(year),
      ...(name.trim() ? { name: name.trim() } : {}),
      enrollment_start: dates.enrollment_start || null,
      enrollment_end: dates.enrollment_end || null,
      classes_start: dates.classes_start || null,
      classes_end: dates.classes_end || null,
      min_admission_score: minScore.trim() === '' ? null : Number(minScore),
      payment_plans: Object.keys(payment_plans).length > 0 ? payment_plans : null,
    };

    if (semester) {
      await run(() => api(`/semesters/${semester.id}`, { method: 'PUT', json: body }), { success: 'Cambios guardados.' });
    } else {
      const created = await run(() => api<Semester>('/semesters', { method: 'POST', json: body }), { refresh: false });
      if (created) router.push(`/panel/ciclos/${created.id}`);
    }
  }

  const dateField = (key: keyof typeof dates, label: string) => (
    <Field label={label} htmlFor={`cycle-${key}`} error={error?.field(key)}>
      <input id={`cycle-${key}`} type="date" value={dates[key]} onChange={(e) => setDates({ ...dates, [key]: e.target.value })} className={inputClass} />
    </Field>
  );

  const planErrors = error ? Object.entries(error.errors).filter(([k]) => k.startsWith('payment_plans')).map(([, v]) => v[0]) : [];

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Tipo" htmlFor="cycle-type" error={error?.field('type')}>
          <select id="cycle-type" value={type} onChange={(e) => setType(e.target.value as SemesterType)} className={inputClass}>
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Año" htmlFor="cycle-year" error={error?.field('year')}>
          <input id="cycle-year" type="number" required min={2020} max={2100} value={year} onChange={(e) => setYear(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Nombre (opcional)" htmlFor="cycle-name" error={error?.field('name')} hint={`Vacío: ${officialName(type, year)}.`}>
          <input id="cycle-name" value={name} maxLength={100} placeholder={officialName(type, year)} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
      </div>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium text-slate-900">Fechas</legend>
        {dateField('enrollment_start', 'Inicio de inscripción')}
        {dateField('enrollment_end', 'Fin de inscripción')}
        {dateField('classes_start', 'Inicio de clases')}
        {dateField('classes_end', 'Fin de clases')}
      </fieldset>

      <div className="max-w-xs">
        <Field label="Puntaje mínimo de ingreso (opcional)" htmlFor="cycle-min" error={error?.field('min_admission_score')} hint="Vacío: ingresan los primeros puestos hasta cubrir las vacantes.">
          <input id="cycle-min" type="number" step="0.01" min={0} value={minScore} onChange={(e) => setMinScore(e.target.value)} className={inputClass} />
        </Field>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-slate-900">Modalidades de pago</legend>
        <p className="mb-3 text-xs text-slate-500">El estudiante elige una con su primer pago. Las cuotas pueden ser de montos distintos (S/).</p>
        <div className="space-y-3">
          {plans.map((plan, i) => (
            <div key={i} className="rounded-md border border-slate-200 p-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-48 flex-1">
                  <Field label="Nombre" htmlFor={`plan-${i}-label`}>
                    <input id={`plan-${i}-label`} value={plan.label} maxLength={60} onChange={(e) => setPlan(i, { label: e.target.value })} className={inputClass} />
                  </Field>
                </div>
                {plan.installments.map((amount, j) => (
                  <div key={j} className="w-28">
                    <Field label={`Cuota ${j + 1}`} htmlFor={`plan-${i}-${j}`}>
                      <input
                        id={`plan-${i}-${j}`}
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={amount}
                        onChange={(e) => setPlan(i, { installments: plan.installments.map((v, k) => (k === j ? e.target.value : v)) })}
                        className={inputClass}
                      />
                    </Field>
                  </div>
                ))}
                <div className="flex gap-2 pb-0.5">
                  {plan.installments.length < 6 && (
                    <button type="button" onClick={() => setPlan(i, { installments: [...plan.installments, ''] })} className="text-sm text-teal-800 hover:underline">
                      + cuota
                    </button>
                  )}
                  {plan.installments.length > 1 && (
                    <button type="button" onClick={() => setPlan(i, { installments: plan.installments.slice(0, -1) })} className="text-sm text-slate-600 hover:underline">
                      − cuota
                    </button>
                  )}
                  <button type="button" onClick={() => setPlans(plans.filter((_, k) => k !== i))} className="text-sm text-red-700 hover:underline">
                    Quitar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {plans.length < 5 && (
          <button type="button" onClick={() => setPlans([...plans, { key: '', label: '', installments: [''] }])} className="mt-2 text-sm text-teal-800 hover:underline">
            + Agregar modalidad
          </button>
        )}
        {planErrors.length > 0 && <p className="mt-2 text-sm text-red-700">{planErrors[0]}</p>}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {semester ? 'Guardar cambios' : 'Crear ciclo'}
        </Button>
        <FormFeedback error={generalError(error, FIELDS)} message={message} />
      </div>
    </form>
  );
}
