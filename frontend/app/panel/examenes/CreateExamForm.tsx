'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button, Field, inputClass } from '@/components/ui';
import { api, ClientApiError } from '@/lib/client-api';
import type { Exam } from '@/lib/types';

/** Crear el primer o segundo examen del ciclo activo (borrador). */
export function CreateExamForm({ examNumber }: { examNumber: 1 | 2 }) {
  const router = useRouter();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClientApiError | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const exam = await api<Exam>('/exams', { method: 'POST', json: { exam_number: examNumber, date, name: name.trim() || null } });
      router.push(`/panel/examenes/${exam.id}`);
    } catch (err) {
      setError(err instanceof ClientApiError ? err : new ClientApiError(0, 'No se pudo crear el examen.'));
      setBusy(false);
    }
  }

  const id = (field: string) => `exam${examNumber}-${field}`;

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Fecha" htmlFor={id('date')} error={error?.field('date')}>
        <input id={id('date')} type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Nombre (opcional)" htmlFor={id('name')} error={error?.field('name')} hint="Si lo dejas vacío se usa el nombre oficial.">
        <input id={id('name')} value={name} maxLength={150} onChange={(e) => setName(e.target.value)} className={inputClass} />
      </Field>
      {error && !error.field('date') && !error.field('name') && (
        <p role="alert" className="text-sm text-red-700">
          {error.field('exam_number') ?? error.field('semester_id') ?? error.message}
        </p>
      )}
      <Button type="submit" disabled={busy || date === ''}>
        Crear {examNumber === 1 ? 'primer' : 'segundo'} examen
      </Button>
    </form>
  );
}
