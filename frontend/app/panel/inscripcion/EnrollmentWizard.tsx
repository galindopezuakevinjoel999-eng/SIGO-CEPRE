'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Alert, Button, Card, Field, inputClass } from '@/components/ui';
import { api, ClientApiError } from '@/lib/client-api';
import type { Enrollment, Portal, User } from '@/lib/types';

const STEPS = ['Perfil', 'Carrera', 'Documentos', 'Confirmación'];

/**
 * Inscripción por pasos (EnrollmentStepRequest del backend):
 *  1. Revisar el perfil (DNI y celular).
 *  2. Elegir carrera → crea la matrícula (POST /enrollments, step 2).
 *  3. Subir documentos → POST multipart con _method=PUT, step 3.
 *  4. Confirmar → PUT step 4: queda enviada a revisión.
 */
export function EnrollmentWizard({ user, portal }: { user: User; portal: Portal }) {
  const router = useRouter();
  const enrollment = portal.enrollment;
  const initialStep = !user.profile_completed ? 1 : !enrollment ? 2 : Math.min(4, (enrollment.current_step ?? 1) + 1);
  const [step, setStep] = useState(initialStep);
  const [error, setError] = useState<ClientApiError | null>(null);
  const [pending, setPending] = useState(false);

  async function run(action: () => Promise<unknown>, nextStep?: number) {
    setPending(true);
    setError(null);
    try {
      await action();
      if (nextStep) setStep(nextStep);
      router.refresh();
    } catch (e) {
      setError(e instanceof ClientApiError ? e : new ClientApiError(0, 'No se pudo guardar. Inténtalo de nuevo.'));
    } finally {
      setPending(false);
    }
  }

  const generalError = error && (Object.keys(error.errors).length === 0 ? error.message : (error.field('semester') ?? null));

  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-4 gap-2 text-xs sm:text-sm" aria-label="Pasos de la inscripción">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? 'done' : n === step ? 'current' : 'todo';
          return (
            <li key={label} aria-current={state === 'current' ? 'step' : undefined}>
              <div className={`h-1.5 rounded-full ${state === 'todo' ? 'bg-slate-200' : 'bg-teal-700'}`} />
              <p className={`mt-1.5 ${state === 'current' ? 'font-medium text-slate-900' : 'text-slate-500'}`}>
                {n}. {label}
              </p>
            </li>
          );
        })}
      </ol>

      {generalError && <Alert tone="danger">{generalError}</Alert>}

      {step === 1 && (
        <Card title="1. Revisa tu perfil">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">Apellidos y nombres</dt>
              <dd className="font-medium text-slate-900">{user.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">DNI</dt>
              <dd className="font-medium text-slate-900">{user.dni ?? 'Falta'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Celular</dt>
              <dd className="font-medium text-slate-900">{user.phone ?? 'Falta'}</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            {user.profile_completed ? (
              <Button onClick={() => setStep(2)}>Continuar</Button>
            ) : (
              <Link href="/panel/perfil" className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
                Completar perfil
              </Link>
            )}
          </div>
        </Card>
      )}

      {step === 2 && (
        <CareerStep
          portal={portal}
          enrollment={enrollment}
          pending={pending}
          error={error?.field('career_id')}
          onBack={() => setStep(1)}
          onSubmit={(careerId) =>
            run(
              () =>
                enrollment
                  ? api(`/enrollments/${enrollment.id}`, { method: 'PUT', json: { step: 2, career_id: careerId } })
                  : api('/enrollments', { method: 'POST', json: { step: 2, career_id: careerId } }),
              3,
            )
          }
        />
      )}

      {step === 3 && enrollment && (
        <DocumentsStep
          portal={portal}
          enrollment={enrollment}
          pending={pending}
          error={error}
          onBack={() => setStep(2)}
          onSubmit={(form) => {
            form.set('step', '3');
            form.set('_method', 'PUT'); // Laravel solo lee archivos en POST
            return run(() => api(`/enrollments/${enrollment.id}`, { method: 'POST', form }), 4);
          }}
        />
      )}

      {step === 4 && enrollment && (
        <Card title="4. Confirma y envía">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Ciclo</dt>
              <dd className="text-right font-medium text-slate-900">{portal.semester?.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Carrera</dt>
              <dd className="text-right font-medium text-slate-900">
                {enrollment.career ? `${enrollment.career.name} (grupo ${enrollment.career.group})` : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Documentos</dt>
              <dd className="text-right font-medium text-slate-900">{enrollment.documents.length} subidos</dd>
            </div>
          </dl>
          {enrollment.certificate_status === 'pending' && (
            <div className="mt-4">
              <Alert tone="warning">
                No subiste el certificado de estudios: tu matrícula quedará con el certificado pendiente de regularizar.
              </Alert>
            </div>
          )}
          <p className="mt-4 text-sm text-slate-600">
            Al enviar, la administración revisará tus datos y documentos. La matrícula se aprueba cuando tu pago esté validado.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setStep(3)} disabled={pending}>
              Volver
            </Button>
            <Button onClick={() => run(() => api(`/enrollments/${enrollment.id}`, { method: 'PUT', json: { step: 4 } }))} disabled={pending}>
              {pending ? 'Enviando…' : 'Enviar inscripción'}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function CareerStep({
  portal,
  enrollment,
  pending,
  error,
  onBack,
  onSubmit,
}: {
  portal: Portal;
  enrollment: Enrollment | null;
  pending: boolean;
  error?: string;
  onBack: () => void;
  onSubmit: (careerId: number) => void;
}) {
  const [careerId, setCareerId] = useState<number | ''>(enrollment?.career?.id ?? '');
  const groups = [...new Set(portal.careers.map((c) => c.group))].sort();

  return (
    <Card title="2. Elige tu carrera">
      {portal.careers.length === 0 ? (
        <Alert tone="warning">Aún no hay carreras habilitadas para este ciclo. Comunícate con la administración.</Alert>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (careerId) onSubmit(careerId);
          }}
          className="space-y-4"
        >
          <Field label="Carrera" htmlFor="career" error={error} hint="Tu grupo (A, B o C) depende de la carrera.">
            <select id="career" value={careerId} onChange={(e) => setCareerId(Number(e.target.value) || '')} required className={inputClass}>
              <option value="">Selecciona…</option>
              {groups.map((group) => (
                <optgroup key={group} label={`Grupo ${group}`}>
                  {portal.careers
                    .filter((c) => c.group === group)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.vacancies !== null ? ` — ${c.vacancies} vacantes` : ''}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={onBack} disabled={pending}>
              Volver
            </Button>
            <Button type="submit" disabled={pending || !careerId}>
              {pending ? 'Guardando…' : 'Guardar y continuar'}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function DocumentsStep({
  portal,
  enrollment,
  pending,
  error,
  onBack,
  onSubmit,
}: {
  portal: Portal;
  enrollment: Enrollment;
  pending: boolean;
  error: ClientApiError | null;
  onBack: () => void;
  onSubmit: (form: FormData) => void;
}) {
  const stored = new Map(enrollment.documents.map((d) => [d.type, d]));

  return (
    <Card title="3. Sube tus documentos">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          // No enviar los campos de archivo vacíos.
          for (const [key, value] of [...form.entries()]) {
            if (value instanceof File && value.size === 0) form.delete(key);
          }
          onSubmit(form);
        }}
        className="space-y-4"
      >
        {portal.document_types.map((doc) => {
          const current = stored.get(doc.type);
          const accept = doc.extensions.map((e) => `.${e}`).join(',');
          return (
            <Field
              key={doc.type}
              label={`${doc.label}${doc.required ? '' : ' (opcional)'}`}
              htmlFor={`doc-${doc.type}`}
              error={error?.field(`documents.${doc.type}`)}
              hint={
                current ? (
                  <>
                    Subido:{' '}
                    <a href={`/api/enrollments/${enrollment.id}/documents/${current.id}`} className="underline">
                      {current.name}
                    </a>
                    . Elige otro archivo solo si quieres reemplazarlo.
                  </>
                ) : (
                  `${doc.extensions.filter((e) => e !== 'jpeg').map((e) => e.toUpperCase()).join(', ')} · máx. 5 MB`
                )
              }
            >
              <input
                id={`doc-${doc.type}`}
                name={`documents[${doc.type}]`}
                type="file"
                accept={accept}
                className="mt-1 block w-full text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-slate-200"
              />
            </Field>
          );
        })}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={onBack} disabled={pending}>
            Volver
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Subiendo…' : 'Guardar y continuar'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
