'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Alert, Button, Field, inputClass } from '@/components/ui';
import { api, ClientApiError } from '@/lib/client-api';
import type { Classroom, EnrollmentStatus } from '@/lib/types';

/**
 * Aprobar (con aula: genera el código de matrícula), rechazar con motivo o,
 * si fue rechazada, devolverla a revisión. PUT /enrollments/{id}/status.
 */
export function EnrollmentDecision({
  enrollmentId,
  status,
  canApprove,
  classroomId,
  classrooms,
}: {
  enrollmentId: number;
  status: EnrollmentStatus;
  canApprove: boolean;
  classroomId: number | null;
  classrooms: Classroom[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<'idle' | 'reject'>('idle');
  const [classroom, setClassroom] = useState(classroomId ? String(classroomId) : '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(next: EnrollmentStatus) {
    setBusy(true);
    setError(null);
    try {
      await api(`/enrollments/${enrollmentId}/status`, {
        method: 'PUT',
        json: { status: next, classroom_id: next === 'approved' ? Number(classroom) : null, rejection_reason: next === 'rejected' ? reason : null },
      });
      setMode('idle');
      router.refresh();
    } catch (e) {
      setError(e instanceof ClientApiError ? (e.field('status') ?? e.field('rejection_reason') ?? e.field('classroom_id') ?? e.message) : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }

  if (status === 'rejected') {
    return (
      <div className="space-y-2">
        <p className="text-sm text-slate-600">Si el rechazo fue un error, puedes devolverla a revisión.</p>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="button" variant="secondary" disabled={busy} onClick={() => send('pending')}>
          Volver a revisión
        </Button>
      </div>
    );
  }

  if (status === 'approved') return null;

  if (mode === 'reject') {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          send('rejected');
        }}
      >
        <Field label="Motivo del rechazo" htmlFor="rejection_reason" hint="El estudiante lo verá y podrá iniciar una nueva inscripción.">
          <textarea id="rejection_reason" className={inputClass} rows={3} maxLength={500} required value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || reason.trim() === ''} className="bg-red-700 hover:bg-red-800">
            Rechazar inscripción
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setMode('idle')}>
            Cancelar
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        send('approved');
      }}
    >
      {!canApprove && <Alert tone="warning">Para aprobarla, primero valida al menos un pago del estudiante.</Alert>}
      <Field label="Aula" htmlFor="classroom_id" hint="Con el aula se genera el código de matrícula.">
        <select id="classroom_id" className={inputClass} required value={classroom} onChange={(e) => setClassroom(e.target.value)}>
          <option value="">Selecciona…</option>
          {classrooms.map((c) => (
            <option key={c.id} value={c.id}>
              Aula {c.number}
              {c.name ? ` · ${c.name}` : ''}
            </option>
          ))}
        </select>
      </Field>
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !canApprove || classroom === ''}>
          Aprobar inscripción
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => setMode('reject')}>
          Rechazar…
        </Button>
      </div>
    </form>
  );
}

/** Marca el certificado de estudios como entregado en físico (PUT /enrollments/{id}/certificate). */
export function CertificateDelivered({ enrollmentId }: { enrollmentId: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function mark() {
    if (!window.confirm('¿El estudiante entregó su certificado de estudios en físico?')) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/enrollments/${enrollmentId}/certificate`, { method: 'PUT' });
      router.refresh();
    } catch (e) {
      setError(e instanceof ClientApiError ? e.message : 'No se pudo guardar.');
      setBusy(false);
    }
  }

  return (
    <div>
      <Button type="button" variant="secondary" disabled={busy} onClick={mark}>
        Marcar certificado como entregado
      </Button>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
