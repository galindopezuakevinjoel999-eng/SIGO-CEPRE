<?php

namespace App\Support;

use App\Models\Enrollment;
use App\Models\Payment;
use App\Services\PaymentService;

/**
 * Forma en que la API muestra una matrícula y sus pagos, igual para el
 * estudiante (/me/enrollment) y para quien la revisa (/enrollments/{id}).
 * Nunca incluye rutas en disco: los archivos se descargan por sus rutas
 * protegidas (/enrollments/{id}/documents/{id}, /payments/{id}/receipt).
 */
class EnrollmentPresenter
{
    public function __construct(private PaymentService $payments) {}

    public function enrollment(Enrollment $enrollment): array
    {
        return [
            ...$enrollment->only([
                'id', 'status', 'current_step', 'enrollment_code', 'group', 'rejection_reason',
                'certificate_status', 'payment_modality',
            ]),
            'submitted_at' => $enrollment->submitted_at?->toIso8601String(),
            'approved_at' => $enrollment->approved_at?->toIso8601String(),
            'rejected_at' => $enrollment->rejected_at?->toIso8601String(),
            'career' => $enrollment->career?->only(['id', 'code', 'name', 'group']),
            'classroom' => $enrollment->classroom?->only(['id', 'number']),
            'documents' => collect($enrollment->documents ?? [])
                ->map(fn ($d) => ['id' => $d['id'] ?? null, 'type' => $d['type'] ?? null, 'name' => $d['name'] ?? null, 'mime' => $d['mime'] ?? null])
                ->values(),
        ];
    }

    public function payments(Enrollment $enrollment): array
    {
        $plans = $this->payments->plansFor($enrollment->semester);
        $plan = $this->payments->planFor($enrollment);
        $items = $enrollment->payments()->orderBy('installment_number')->orderBy('id')->get();

        return [
            'plans' => collect($plans)->map(fn ($p, $key) => ['key' => $key, ...$p])->values(),
            // Elegida con el primer pago; hasta entonces, null (el estudiante elige).
            'modality' => $enrollment->payment_modality,
            'total' => $enrollment->payment_modality ? $plan['total'] ?? null : null,
            'validated' => round((float) $items->where('status', Payment::STATUS_VALIDATED)->sum('amount'), 2),
            'outstanding' => $enrollment->payment_modality ? $this->payments->outstandingBalance($enrollment) : null,
            'next_installment' => $enrollment->payment_modality ? $this->payments->nextInstallment($enrollment) : null,
            'items' => $items->map(fn (Payment $p) => self::payment($p))->values(),
        ];
    }

    /** Un pago sin la ruta del comprobante. */
    public static function payment(Payment $p): array
    {
        return [
            ...$p->only(['id', 'amount', 'status', 'payment_method', 'receipt_number', 'receipt_name', 'installment_number', 'total_installments', 'rejection_reason']),
            'amount' => (float) $p->amount,
            'created_at' => $p->created_at?->toIso8601String(),
            'validated_at' => $p->validated_at?->toIso8601String(),
        ];
    }
}
