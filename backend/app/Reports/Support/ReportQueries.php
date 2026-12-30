<?php

namespace App\Reports\Support;

use App\Models\Attendance;
use App\Models\Enrollment;
use App\Models\Payment;
use App\Models\Semester;
use App\Services\AttendanceRules;
use App\Services\PaymentService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Cálculos que comparten el dashboard y los reportes, para que un mismo número
 * se calcule siempre de la misma forma.
 *
 * Definiciones:
 *  - Ingreso: suma de pagos validados.
 *  - Saldo de una matrícula: total de la modalidad de pago − pagos validados.
 *  - Deudor: matrícula pendiente o aprobada (no rechazada) con saldo > 0.
 *  - Estado de pago: "pagado" (saldo 0), "parcial" (pagó algo, saldo > 0),
 *    "sin_pago" (ningún pago validado).
 *  - Asistencia: solo horarios de 2 horas o más del ciclo (AttendanceRules).
 *  - Tasa de asistencia: (presentes + tardanzas) / registros × 100.
 *  - En riesgo / inhabilitado: % de faltas ≥ absence_warning_percent (20 %) /
 *    absence_max_percent (30 %), la misma regla de User::refreshAttendanceStatus().
 */
class ReportQueries
{
    public function __construct(private PaymentService $payments, private AttendanceRules $attendance) {}

    /**
     * Modalidades de pago del semestre (vacío si no hay montos configurados).
     *
     * @return array<string, array{label: string, installments: list<float>, total: float}>
     */
    public function paymentPlans(ReportFilters $filters): array
    {
        return $this->payments->plansFor($filters->semester);
    }

    /** "Pago único S/ 600.00 · Pago fraccionado S/ 650.00 (500.00 + 150.00)" */
    public function paymentPlansLabel(ReportFilters $filters): ?string
    {
        $plans = $this->paymentPlans($filters);

        return $plans ? collect($plans)->map(fn ($p) => $p['label'].' '.self::money($p['total'])
            .(count($p['installments']) > 1 ? ' ('.implode(' + ', array_map(fn ($a) => number_format($a, 2), $p['installments'])).')' : ''))
            ->implode(' · ') : null;
    }

    /** Pagos de las matrículas que cumplen los filtros. */
    public function payments(ReportFilters $filters): Builder
    {
        return Payment::query()->whereIn('enrollment_id', $filters->enrollments()->select('enrollments.id'));
    }

    /**
     * Situación de pago de cada matrícula no rechazada. El costo es el de la
     * modalidad elegida (o el más bajo si aún no elige).
     *
     * @return Collection<int, array{enrollment: Enrollment, cost: ?float, validated: float, pending: float, balance: ?float, status: string}>
     */
    public function paymentStatusByEnrollment(ReportFilters $filters): Collection
    {
        $enrollments = $filters->enrollments()
            ->where('status', '!=', 'rejected')
            ->with(['student:id,name,dni', 'career:id,code,name,group', 'classroom:id,number,name'])
            ->withSum(['payments as validated_total' => fn ($q) => $q->where('status', Payment::STATUS_VALIDATED)], 'amount')
            ->withSum(['payments as pending_total' => fn ($q) => $q->where('status', Payment::STATUS_PENDING)], 'amount')
            ->orderBy('id')
            ->get();

        return $enrollments->map(function (Enrollment $enrollment) use ($filters) {
            $enrollment->setRelation('semester', $filters->semester);
            $cost = $this->payments->costFor($enrollment);
            $validated = round((float) $enrollment->validated_total, 2);
            $balance = $cost === null ? null : max(0, round($cost - $validated, 2));

            return [
                'enrollment' => $enrollment,
                'cost' => $cost,
                'validated' => $validated,
                'pending' => round((float) $enrollment->pending_total, 2),
                'balance' => $balance,
                'status' => match (true) {
                    $validated <= 0 => 'sin_pago',
                    $balance !== null && $balance <= 0 => 'pagado',
                    default => 'parcial',
                },
            ];
        });
    }

    /**
     * Asistencia por estudiante en los horarios del semestre.
     *
     * @return Collection<int, array{student_id: int, total: int, planned: int, present: int, late: int, absent: int, rate: ?float, risk: string}>
     */
    public function attendanceByStudent(ReportFilters $filters): Collection
    {
        // % de faltas sobre las sesiones programadas del ciclo (ver AttendanceRules).
        $planned = $this->attendance->plannedSessionsByStudent($filters->semester);

        return $this->attendances($filters)
            ->selectRaw('student_id, count(*) as total')
            ->selectRaw("sum(case when status = 'present' then 1 else 0 end) as present")
            ->selectRaw("sum(case when status = 'late' then 1 else 0 end) as late")
            ->selectRaw("sum(case when status = 'absent' then 1 else 0 end) as absent")
            ->groupBy('student_id')
            ->get()
            ->map(function ($row) use ($planned) {
                $base = AttendanceRules::sessionBase((int) $planned->get((int) $row->student_id, 0), (int) $row->total);
                $absencePercent = AttendanceRules::percent((int) $row->absent, $base);

                return [
                    'student_id' => (int) $row->student_id,
                    'total' => (int) $row->total,
                    'planned' => (int) $planned->get((int) $row->student_id, 0),
                    'present' => (int) $row->present,
                    'late' => (int) $row->late,
                    'absent' => (int) $row->absent,
                    'rate' => self::rate((int) $row->present + (int) $row->late, (int) $row->total),
                    'absence_percent' => $absencePercent,
                    'risk' => $this->attendance->statusFor($absencePercent),
                ];
            })
            ->keyBy('student_id');
    }

    /**
     * Asistencias del semestre (por el horario), de estudiantes cuya matrícula
     * cumple los filtros. El aula es la del horario.
     */
    public function attendances(ReportFilters $filters): Builder
    {
        return Attendance::query()
            // Solo horarios del ciclo que toman asistencia (2 horas o más).
            ->whereIn('attendances.schedule_id', $this->attendance->attendanceScheduleIds($filters->semester))
            ->whereHas('schedule', fn ($q) => $q->when($filters->classroom, fn ($s) => $s->where('classroom_id', $filters->classroom->id)))
            ->when($filters->career || $filters->group, fn ($q) => $q->whereIn(
                'student_id',
                $filters->enrollments()->where('status', 'approved')->select('student_id'),
            ));
    }

    /** @return array{0: float, 1: float} [% de faltas para en riesgo, % para inhabilitado] */
    public function absencePercents(): array
    {
        return [$this->attendance->warningPercent(), $this->attendance->maxPercent()];
    }

    /** Porcentaje con un decimal; null si no hay base. */
    public static function rate(int|float $part, int|float $total): ?float
    {
        return $total > 0 ? round($part / $total * 100, 1) : null;
    }

    public static function money(?float $amount): ?string
    {
        return $amount === null ? null : 'S/ '.number_format($amount, 2, '.', ',');
    }

    public static function semesterLabel(Semester $semester): string
    {
        return $semester->name ?? $semester->code;
    }
}
