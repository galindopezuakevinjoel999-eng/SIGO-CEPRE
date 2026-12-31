import { BarList, Meter } from '@/components/charts';
import { Card, Stat } from '@/components/ui';
import { formatDate, formatMoney, formatNumber } from '@/lib/format';
import type { Dashboard } from '@/lib/types';

const percent = (v: number | null) => (v === null ? '—' : `${formatNumber(v)} %`);

/** Resumen del ciclo con los filtros elegidos (GET /admin/dashboard). */
export function DashboardView({ data }: { data: Dashboard }) {
  const { enrollments, payments, attendance, last_exam: exam } = data;

  return (
    <div className="space-y-4">
      {/* Cifras principales: una por tarjeta, con su contexto debajo. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <Stat label="Inscripciones" value={formatNumber(enrollments.total)} hint={`${enrollments.approved} aprobadas · ${enrollments.pending} en revisión · ${enrollments.rejected} rechazadas`} />
        </Card>
        <Card>
          <Stat
            label="Ingresos validados"
            value={formatMoney(payments.income)}
            hint={`${payments.validated.count} pagos · ${formatMoney(payments.pending.amount)} por validar (${payments.pending.count})`}
          />
        </Card>
        <Card>
          <Stat
            label="Con saldo pendiente"
            value={payments.debtors ? formatNumber(payments.debtors.count) : '—'}
            hint={payments.debtors ? `Deuda total ${formatMoney(payments.debtors.total_debt)}` : 'El costo del ciclo no está configurado'}
          />
        </Card>
        <Card>
          <Stat
            label="Asistencia"
            value={percent(attendance.rate)}
            hint={`${attendance.students_at_risk} en riesgo · ${attendance.students_disabled} inhabilitados`}
          />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Inscripciones por carrera">
          <BarList
            rows={data.enrollments_by_career.map((c) => ({
              key: String(c.career?.id ?? 'sin-carrera'),
              label: c.career?.name ?? 'Sin carrera',
              value: c.total,
              detail: `${c.career?.name ?? 'Sin carrera'}: ${c.total} inscripciones, ${c.approved} aprobadas`,
            }))}
            emptyText="Aún no hay inscripciones."
          />
        </Card>

        <div className="space-y-4">
          <Card title="Inscripciones por grupo">
            <BarList
              rows={data.enrollments_by_group.map((g) => ({
                key: g.group,
                label: `${g.group} · ${g.label}`,
                value: g.total,
                detail: `Grupo ${g.group}: ${g.total} inscripciones, ${g.approved} aprobadas`,
              }))}
              emptyText="Aún no hay inscripciones."
            />
          </Card>

          <Card title="Asistencia del ciclo">
            {attendance.records === 0 ? (
              <p className="text-sm text-slate-500">Aún no se registró asistencia.</p>
            ) : (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-slate-600">
                    {formatNumber(attendance.attended)} de {formatNumber(attendance.records)} registros con asistencia o tardanza
                  </span>
                  <span className="font-semibold tabular-nums text-slate-900">{percent(attendance.rate)}</span>
                </div>
                <Meter percent={attendance.rate} label="Porcentaje de asistencia" />
                <p className="text-xs text-slate-500">
                  En riesgo desde {attendance.thresholds.at_risk_from_percent} % de faltas; inhabilitado desde {attendance.thresholds.disabled_from_percent} %.
                </p>
              </div>
            )}
          </Card>
        </div>
      </div>

      <Card title={exam ? `${exam.exam.name} (${formatDate(exam.exam.date)})` : 'Último examen publicado'}>
        {!exam ? (
          <p className="text-sm text-slate-500">Aún no hay exámenes publicados en este ciclo.</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              <Stat label="Participantes" value={formatNumber(exam.participants)} />
              <Stat label="Puntaje promedio" value={formatNumber(exam.average_score)} />
              <Stat label="Máximo / mínimo" value={`${formatNumber(exam.max_score)} / ${formatNumber(exam.min_score)}`} />
            </dl>
            <div>
              <p className="mb-3 text-sm font-medium text-slate-700">Aciertos promedio por curso</p>
              <BarList
                rows={[...exam.by_course]
                  .sort((a, b) => b.avg_correct - a.avg_correct)
                  .map((c) => ({
                    key: c.course_code,
                    label: c.course,
                    value: c.avg_correct,
                    detail: `${c.course}: ${formatNumber(c.avg_correct)} correctas, ${formatNumber(c.avg_wrong)} incorrectas, ${formatNumber(c.avg_blank)} en blanco (promedio de ${c.participants})`,
                  }))}
                format={(v) => formatNumber(v)}
                emptyText="Sin desempeño por curso."
              />
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
