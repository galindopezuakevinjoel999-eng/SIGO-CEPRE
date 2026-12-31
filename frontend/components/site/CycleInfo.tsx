import { Badge } from '@/components/ui';
import { formatLongDate, formatMoney } from '@/lib/format';
import type { PublicCycle } from '@/lib/types';

/** Estado de la inscripción del ciclo activo, calculado por el backend en la hora de Lima. */
export function EnrollmentBadge({ cycle }: { cycle: PublicCycle }) {
  if (cycle.enrollment_open) return <Badge tone="success">Inscripción abierta hasta el {formatLongDate(cycle.enrollment_end)}</Badge>;
  if (cycle.enrollment_start && cycle.enrollment_start > new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })) {
    return <Badge tone="info">Inscripción desde el {formatLongDate(cycle.enrollment_start)}</Badge>;
  }
  return <Badge>Inscripción cerrada</Badge>;
}

export function CycleDates({ cycle }: { cycle: PublicCycle }) {
  const items = [
    cycle.enrollment_start && {
      label: 'Inscripción',
      value: cycle.enrollment_end ? `Del ${formatLongDate(cycle.enrollment_start)} al ${formatLongDate(cycle.enrollment_end)}` : formatLongDate(cycle.enrollment_start),
    },
    cycle.classes_start && { label: 'Inicio de clases', value: formatLongDate(cycle.classes_start) },
    cycle.classes_end && { label: 'Fin de clases', value: formatLongDate(cycle.classes_end) },
  ].filter((item): item is { label: string; value: string } => Boolean(item));

  if (items.length === 0) return <p className="text-sm text-slate-500">Las fechas se publicarán pronto.</p>;

  return (
    <dl className="space-y-3">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-xs uppercase tracking-wide text-slate-500">{item.label}</dt>
          <dd className="font-medium text-slate-900">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CyclePlans({ cycle }: { cycle: PublicCycle }) {
  if (cycle.plans.length === 0) return <p className="text-sm text-slate-500">Los montos se publicarán pronto.</p>;

  return (
    <ul className="space-y-3">
      {cycle.plans.map((plan) => (
        <li key={plan.key}>
          <p className="text-xs uppercase tracking-wide text-slate-500">{plan.label}</p>
          <p className="font-medium text-slate-900">
            {formatMoney(plan.total)}
            {plan.installments.length > 1 && (
              <span className="font-normal text-slate-600"> en {plan.installments.length} cuotas ({plan.installments.map(formatMoney).join(' + ')})</span>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
