'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { generalError, useApiAction } from '@/components/useApiAction';
import { Button, Field, FormFeedback, inputClass } from '@/components/ui';
import { api } from '@/lib/client-api';
import { formatTime, WEEK_DAYS } from '@/lib/format';
import type { Schedule } from '@/lib/types';

import type { ScheduleOptions } from './options';

const FIELDS = ['course_id', 'teacher_id', 'classroom_id', 'career_id', 'days', 'start_time', 'end_time'];

/** Minutos entre dos horas "HH:MM". */
const minutes = (from: string, to: string) => {
  const [h1, m1] = from.split(':').map(Number);
  const [h2, m2] = to.split(':').map(Number);
  return h2 * 60 + m2 - (h1 * 60 + m1);
};

/** Crear o editar una clase. Valida en la API que el docente y el aula no se crucen. */
export function ScheduleForm({ options, schedule }: { options: ScheduleOptions; schedule?: Schedule }) {
  const router = useRouter();
  const { busy, error, message, run } = useApiAction();
  const [form, setForm] = useState({
    course_id: schedule?.course_id ? String(schedule.course_id) : '',
    teacher_id: schedule?.teacher_id ? String(schedule.teacher_id) : '',
    classroom_id: schedule?.classroom_id ? String(schedule.classroom_id) : '',
    career_id: schedule?.career_id ? String(schedule.career_id) : '',
    start_time: formatTime(schedule?.start_time) || '08:00',
    end_time: formatTime(schedule?.end_time) || '10:00',
  });
  const [days, setDays] = useState<string[]>(schedule?.days ?? []);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  const daysError = error?.field('days') ?? Object.entries(error?.errors ?? {}).find(([k]) => k.startsWith('days.'))?.[1][0];
  const duration = form.start_time && form.end_time ? minutes(form.start_time, form.end_time) : 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      course_id: Number(form.course_id) || null,
      teacher_id: Number(form.teacher_id) || null,
      classroom_id: Number(form.classroom_id) || null,
      career_id: Number(form.career_id) || null,
      days: WEEK_DAYS.map((d) => d.value).filter((d) => days.includes(d)),
      start_time: form.start_time,
      end_time: form.end_time,
    };

    if (schedule) {
      await run(() => api(`/schedules/${schedule.id}`, { method: 'PUT', json: body }), { success: 'Clase actualizada.' });
    } else {
      const created = await run(() => api<Schedule>('/schedules', { method: 'POST', json: body }), { success: 'Clase creada.' });
      if (created) {
        setDays([]);
        router.refresh();
      }
    }
  }

  const select = (key: 'course_id' | 'teacher_id' | 'classroom_id' | 'career_id', label: string, empty: string, items: { id: number; label: string }[], hint?: string) => (
    <Field label={label} htmlFor={`sch-${key}`} error={error?.field(key)} hint={hint}>
      <select id={`sch-${key}`} value={form[key]} onChange={set(key)} className={inputClass}>
        <option value="">{empty}</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.label}
          </option>
        ))}
      </select>
    </Field>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {select('course_id', 'Curso', 'Elige un curso', options.courses.map((c) => ({ id: c.id, label: `${c.name} (${c.code})` })))}
        {select('teacher_id', 'Docente', 'Elige un docente', options.teachers.map((t) => ({ id: t.id, label: t.name })))}
        {select('classroom_id', 'Aula', 'Sin aula', options.classrooms.map((c) => ({ id: c.id, label: c.name && c.name !== `Aula ${c.number}` ? `Aula ${c.number} · ${c.name}` : `Aula ${c.number}` })))}
        {select('career_id', 'Carrera', 'Sin carrera', options.careers.map((c) => ({ id: c.id, label: c.name })), 'Si no tiene aula, la lista son los matriculados de esta carrera.')}
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Días</legend>
        <div className="mt-2 flex flex-wrap gap-3">
          {WEEK_DAYS.map((d) => (
            <label key={d.value} className="flex items-center gap-1.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={days.includes(d.value)}
                onChange={(e) => setDays(e.target.checked ? [...days, d.value] : days.filter((x) => x !== d.value))}
                className="h-4 w-4 accent-teal-700"
              />
              {d.label}
            </label>
          ))}
        </div>
        {daysError && <p className="mt-1 text-sm text-red-700">{daysError}</p>}
      </fieldset>

      <div className="grid max-w-md grid-cols-2 gap-4">
        <Field label="Inicio" htmlFor="sch-start" error={error?.field('start_time')}>
          <input id="sch-start" type="time" required value={form.start_time} onChange={set('start_time')} className={inputClass} />
        </Field>
        <Field label="Fin" htmlFor="sch-end" error={error?.field('end_time')}>
          <input id="sch-end" type="time" required value={form.end_time} onChange={set('end_time')} className={inputClass} />
        </Field>
      </div>
      {duration > 0 && duration < 120 && (
        <p className="text-sm text-amber-800">Dura menos de 2 horas: en esta clase no se pasa lista (las faltas se cuentan en bloques de 2 horas o más).</p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {schedule ? 'Guardar cambios' : 'Crear clase'}
        </Button>
        <FormFeedback error={generalError(error, FIELDS)} message={message} />
      </div>
    </form>
  );
}
