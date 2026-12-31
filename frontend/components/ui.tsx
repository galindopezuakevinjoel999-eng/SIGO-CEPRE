import Link from 'next/link';
import type { ReactNode } from 'react';

/** Piezas visuales comunes del panel (sin estado: sirven en servidor y cliente). */

export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function Card({ title, children, className = '' }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white p-4 md:p-5 ${className}`}>
      {title && <h2 className="mb-3 font-medium text-slate-900">{title}</h2>}
      {children}
    </section>
  );
}

const TONES = {
  neutral: 'bg-slate-100 text-slate-700',
  success: 'bg-emerald-50 text-emerald-800',
  warning: 'bg-amber-50 text-amber-800',
  danger: 'bg-red-50 text-red-700',
  info: 'bg-sky-50 text-sky-800',
} as const;

export type Tone = keyof typeof TONES;

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
}

export function Alert({ tone = 'info', title, children }: { tone?: Tone; title?: ReactNode; children?: ReactNode }) {
  const border = { neutral: 'border-slate-200', success: 'border-emerald-200', warning: 'border-amber-200', danger: 'border-red-200', info: 'border-sky-200' }[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : undefined} className={`rounded-lg border px-4 py-3 text-sm ${border} ${TONES[tone]}`}>
      {title && <p className="font-medium">{title}</p>}
      {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
    </div>
  );
}

/** Dato con etiqueta (resúmenes). */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{value}</p>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export const inputClass =
  'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-500';

export function Field({ label, htmlFor, error, hint, children }: { label: string; htmlFor: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {error ? <p className="mt-1 text-sm text-red-700">{error}</p> : hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-teal-700 text-white hover:bg-teal-800',
    secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
    danger: 'bg-red-700 text-white hover:bg-red-800',
  }[variant];
  return (
    <button {...props} className={`rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60 ${styles} ${props.className ?? ''}`}>
      {children}
    </button>
  );
}

export const ENROLLMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'En revisión', tone: 'warning' },
  approved: { label: 'Aprobada', tone: 'success' },
  rejected: { label: 'Rechazada', tone: 'danger' },
};

export const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Por validar', tone: 'warning' },
  validated: { label: 'Validado', tone: 'success' },
  rejected: { label: 'Rechazado', tone: 'danger' },
};

export const STUDENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  activo: { label: 'Activo', tone: 'success' },
  en_riesgo: { label: 'En riesgo', tone: 'warning' },
  inhabilitado: { label: 'Inhabilitado', tone: 'danger' },
};

export const CERTIFICATE_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Certificado pendiente', tone: 'warning' },
  uploaded: { label: 'Certificado subido', tone: 'info' },
  delivered: { label: 'Certificado entregado', tone: 'success' },
};

/** Pestañas que son enlaces (filtros por URL, sin JavaScript). */
export function Tabs({ items }: { items: { href: string; label: string; active: boolean; count?: number }[] }) {
  return (
    <nav className="mb-4 flex flex-wrap gap-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? 'page' : undefined}
          className={`rounded-full border px-3 py-1 text-sm ${item.active ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}
        >
          {item.label}
          {item.count !== undefined && <span className="ml-1 tabular-nums opacity-80">({item.count})</span>}
        </Link>
      ))}
    </nav>
  );
}

export const EXAM_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: 'Borrador', tone: 'warning' },
  published: { label: 'Publicado', tone: 'success' },
};

/** Resultado de un formulario: error (rojo) o confirmación (verde). */
export function FormFeedback({ error, message }: { error?: string | null; message?: string | null }) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-red-700">
        {error}
      </p>
    );
  }
  if (message) {
    return (
      <p role="status" className="text-sm text-emerald-800">
        {message}
      </p>
    );
  }
  return null;
}

export const CONTENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: 'Borrador', tone: 'warning' },
  published: { label: 'Publicado', tone: 'success' },
};

export const ROLE_LABEL: Record<string, string> = {
  admin: 'Administración',
  coordinador: 'Coordinación',
  docente: 'Docente',
  estudiante: 'Estudiante',
};

/** Clase de un enlace con aspecto de botón secundario. */
export const linkButtonClass = 'inline-block rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50';
