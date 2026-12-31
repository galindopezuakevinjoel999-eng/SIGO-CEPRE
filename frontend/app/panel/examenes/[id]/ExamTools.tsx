'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { Alert, Button, Field, inputClass } from '@/components/ui';
import { api, ClientApiError } from '@/lib/client-api';
import type { AnswerKeySummary, Exam, ImportReport } from '@/lib/types';

const GROUPS = ['A', 'B', 'C'];
const THEMES = ['P', 'Q', 'R', 'S', 'T'];

function messageOf(e: unknown, fallback: string): string {
  if (!(e instanceof ClientApiError)) return fallback;
  const details = Object.values(e.errors).flat();
  return details.length > 0 && details[0] !== e.message ? `${e.message} ${details.slice(0, 5).join(' ')}${details.length > 5 ? ` (y ${details.length - 5} más)` : ''}` : e.message;
}

/**
 * Claves por grupo (A, B, C) y tema (P–T). Cada una se sube como CSV
 * pregunta,clave,curso y debe tener todas las preguntas. Solo en borrador.
 */
export function AnswerKeysPanel({ exam, summary, editable }: { exam: Exam; summary: AnswerKeySummary; editable: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [group, setGroup] = useState('A');
  const [theme, setTheme] = useState('P');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const cell = (g: string, t: string) => summary.keys.find((k) => k.group === g && k.theme === t);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.append('_method', 'PUT');
      form.append('file', file);
      const res = await api<{ message: string }>(`/exams/${exam.id}/answer-keys/${group}/${theme}`, { method: 'POST', form });
      setMessage({ tone: 'success', text: res.message });
      if (fileRef.current) fileRef.current.value = '';
      router.refresh();
    } catch (err) {
      setMessage({ tone: 'danger', text: messageOf(err, 'No se pudo guardar la clave.') });
    } finally {
      setBusy(false);
    }
  }

  async function remove(g: string, t: string) {
    if (!window.confirm(`¿Quitar la clave del grupo ${g}, tema ${t}?`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await api(`/exams/${exam.id}/answer-keys/${g}/${t}`, { method: 'DELETE' });
      router.refresh();
    } catch (err) {
      setMessage({ tone: 'danger', text: messageOf(err, 'No se pudo quitar la clave.') });
    } finally {
      setBusy(false);
    }
  }

  const complete = summary.keys.filter((k) => k.complete).length;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        {complete} de {summary.keys.length} claves completas. Solo se califican las hojas cuyo grupo y tema tienen clave completa ({summary.questions} preguntas
        {summary.tiebreak_questions.length > 0 && `; ${summary.tiebreak_questions.join(' y ')} de quechua, sin curso`}).
      </p>

      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr>
              <th className="px-2 py-1 text-left text-xs font-medium text-slate-500">Grupo</th>
              {THEMES.map((t) => (
                <th key={t} className="px-2 py-1 text-xs font-medium text-slate-500">
                  Tema {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((g) => (
              <tr key={g}>
                <th className="px-2 py-1 text-left font-medium text-slate-700">{g}</th>
                {THEMES.map((t) => {
                  const k = cell(g, t);
                  return (
                    <td key={t} className="px-1 py-1">
                      <div
                        className={`flex h-12 w-20 flex-col items-center justify-center rounded-md border text-xs ${k?.complete ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : k && k.questions > 0 ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-400'}`}
                      >
                        {k?.complete ? '✓ Completa' : `${k?.questions ?? 0}/${summary.questions}`}
                        {editable && k && k.questions > 0 && (
                          <button type="button" onClick={() => remove(g, t)} disabled={busy} className="text-[11px] underline opacity-70 hover:opacity-100">
                            quitar
                          </button>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editable && (
        <form onSubmit={upload} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap gap-3">
            <Field label="Grupo" htmlFor="key-group">
              <select id="key-group" value={group} onChange={(e) => setGroup(e.target.value)} className={inputClass}>
                {GROUPS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </Field>
            <Field label="Tema" htmlFor="key-theme">
              <select id="key-theme" value={theme} onChange={(e) => setTheme(e.target.value)} className={inputClass}>
                {THEMES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Archivo CSV" htmlFor="key-file" hint="Columnas pregunta,clave,curso (código del curso).">
              <input id="key-file" ref={fileRef} type="file" accept=".csv,.txt" required className="mt-1 block text-sm" />
            </Field>
          </div>
          {message && <Alert tone={message.tone}>{message.text}</Alert>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy}>
              Guardar clave {group}-{theme}
            </Button>
            <a href={`/api/exams/${exam.id}/answer-keys/template`} className="text-sm text-teal-800 underline">
              Descargar plantilla
            </a>
          </div>
        </form>
      )}
    </div>
  );
}

/** Subir el .DAT del lector óptico (o un CSV) y ver el informe de la importación. */
export function ImportResultsForm({ exam, hasResults }: { exam: Exam; hasResults: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    if (hasResults && !window.confirm('Los resultados actuales se reemplazarán por los de este archivo. ¿Continuar?')) return;
    setBusy(true);
    setMessage(null);
    setReport(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await api<{ message: string; report: ImportReport }>(`/exams/${exam.id}/import`, { method: 'POST', form });
      setMessage({ tone: 'success', text: res.message });
      setReport(res.report);
      if (fileRef.current) fileRef.current.value = '';
      router.refresh();
    } catch (err) {
      // 422 con informe: ninguna hoja se pudo importar.
      setMessage({ tone: 'danger', text: messageOf(err, 'No se pudo importar el archivo.') });
      if (err instanceof ClientApiError && err.data.report) setReport(err.data.report as ImportReport);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <Field label="Archivo del lector óptico" htmlFor="results-file" hint=".DAT del lector, o CSV identificador,grupo,tema,r1…rN. Máximo 5 MB.">
          <input id="results-file" ref={fileRef} type="file" accept=".dat,.csv,.txt" required className="mt-1 block text-sm" />
        </Field>
        <Button type="submit" disabled={busy}>
          {busy ? 'Importando…' : 'Importar resultados'}
        </Button>
        <a href={`/api/exams/${exam.id}/import-template`} className="pb-2 text-sm text-teal-800 underline">
          Plantilla CSV
        </a>
      </form>

      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      {report && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
          <p className="font-medium text-slate-900">
            Informe: {report.imported} de {report.total_rows} hojas importadas
          </p>
          {report.not_found.length > 0 && (
            <div className="mt-3">
              <p className="font-medium text-amber-800">Identificador no encontrado ({report.not_found.length})</p>
              <ul className="mt-1 list-inside list-disc text-slate-600">
                {report.not_found.slice(0, 50).map((r) => (
                  <li key={r.line}>
                    Línea {r.line}: {r.identifier || '(vacío)'}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.errors.length > 0 && (
            <div className="mt-3">
              <p className="font-medium text-red-700">Hojas con errores ({report.errors.length})</p>
              <ul className="mt-1 space-y-1 text-slate-600">
                {report.errors.slice(0, 50).map((r) => (
                  <li key={r.line}>
                    Línea {r.line} ({r.identifier || 'sin identificador'}): {r.errors.join(' ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Fecha y puntos del examen (borrador). Cambiar los puntos recalcula puntajes y ranking. */
export function ExamSettingsForm({ exam }: { exam: Exam }) {
  const router = useRouter();
  const [values, setValues] = useState({ date: exam.date.slice(0, 10), points_correct: String(exam.points_correct), points_wrong: String(exam.points_wrong), points_blank: String(exam.points_blank) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClientApiError | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await api(`/exams/${exam.id}`, {
        method: 'PUT',
        json: { date: values.date, points_correct: Number(values.points_correct), points_wrong: Number(values.points_wrong), points_blank: Number(values.points_blank) },
      });
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err : new ClientApiError(0, 'No se pudo guardar.'));
    } finally {
      setBusy(false);
    }
  }

  const input = (field: keyof typeof values, label: string, type = 'number') => (
    <Field label={label} htmlFor={`exam-${field}`} error={error?.field(field)}>
      <input
        id={`exam-${field}`}
        type={type}
        step={type === 'number' ? '0.001' : undefined}
        required
        value={values[field]}
        onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
        className={inputClass}
      />
    </Field>
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      {input('date', 'Fecha', 'date')}
      <div className="grid grid-cols-3 gap-2">
        {input('points_correct', 'Correcta')}
        {input('points_wrong', 'Incorrecta')}
        {input('points_blank', 'En blanco')}
      </div>
      {error && !Object.keys(values).some((f) => error.field(f)) && <Alert tone="danger">{error.message}</Alert>}
      {saved && <Alert tone="success">Guardado. Si cambiaste los puntos, el ranking se recalculó.</Alert>}
      <Button type="submit" variant="secondary" disabled={busy}>
        Guardar cambios
      </Button>
    </form>
  );
}

/** Publicar (los estudiantes ven sus resultados; ya no se puede modificar) o eliminar el borrador. */
export function ExamLifecycle({ exam, canPublish }: { exam: Exam; canPublish: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function publish() {
    if (!window.confirm('Al publicar, los estudiantes verán sus resultados y el examen ya no se podrá modificar. ¿Publicar?')) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/exams/${exam.id}/publish`, { method: 'PUT' });
      router.refresh();
    } catch (err) {
      setError(messageOf(err, 'No se pudo publicar.'));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('¿Eliminar este examen con sus claves y resultados?')) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/exams/${exam.id}`, { method: 'DELETE' });
      router.push('/panel/examenes');
    } catch (err) {
      setError(messageOf(err, 'No se pudo eliminar.'));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button type="button" onClick={publish} disabled={busy || !canPublish} className="w-full">
        Publicar resultados
      </Button>
      {!canPublish && <p className="text-xs text-slate-500">Importa los resultados para poder publicar.</p>}
      <Button type="button" variant="secondary" onClick={remove} disabled={busy} className="w-full text-red-700">
        Eliminar examen
      </Button>
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}
