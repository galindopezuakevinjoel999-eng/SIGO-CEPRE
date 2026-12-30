<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Career;
use App\Models\Enrollment;
use App\Models\Payment;
use App\Models\Semester;
use App\Services\PaymentService;
use Illuminate\Http\Request;

/**
 * Vista del estudiante sobre su inscripción en el ciclo activo: todo lo que
 * necesita el panel en una sola respuesta (ciclo, carreras con vacantes,
 * documentos exigidos, su matrícula y el estado de sus cuotas).
 *
 * Solo lectura: inscribirse y pagar siguen en EnrollmentController y
 * PaymentController, con sus FormRequests y policies.
 */
class StudentPortalController extends Controller
{
    public function __construct(private PaymentService $payments) {}

    public function enrollment(Request $request)
    {
        abort_unless($request->user()->isEstudiante(), 403, 'Solo para estudiantes.');

        $semester = Semester::current();
        $enrollment = $semester ? $this->currentEnrollment($request->user()->id, $semester) : null;

        return response()->json([
            'semester' => $semester ? [
                ...$semester->only(['id', 'code', 'name']),
                'enrollment_open' => $semester->isEnrollmentOpen(),
                'enrollment_period' => $semester->enrollmentPeriodLabel(),
                'classes_start' => $semester->classes_start?->toDateString(),
                'classes_end' => $semester->classes_end?->toDateString(),
            ] : null,
            'careers' => $semester ? $this->careers($semester) : [],
            'document_types' => collect(Enrollment::DOCUMENT_TYPES)
                ->map(fn ($spec, $type) => ['type' => $type, ...$spec])
                ->values(),
            'enrollment' => $enrollment ? $this->enrollmentData($enrollment) : null,
            'payments' => $enrollment ? $this->paymentData($enrollment) : null,
        ]);
    }

    /** La matrícula más reciente del ciclo (pendiente, aprobada o rechazada). */
    private function currentEnrollment(int $studentId, Semester $semester): ?Enrollment
    {
        return Enrollment::with(['career:id,code,name,group', 'classroom:id,number', 'semester'])
            ->where('student_id', $studentId)
            ->where('semester_id', $semester->id)
            ->latest('id')
            ->first();
    }

    /**
     * Carreras con vacantes en el ciclo. Si el ciclo aún no tiene vacantes
     * configuradas, se listan las carreras activas sin número de vacantes.
     */
    private function careers(Semester $semester): array
    {
        $withVacancies = $semester->careers()->orderBy('group')->orderBy('name')->get();

        if ($withVacancies->isNotEmpty()) {
            return $withVacancies
                ->map(fn (Career $c) => [...$c->only(['id', 'code', 'name', 'group']), 'vacancies' => (int) $c->pivot->vacancies])
                ->values()
                ->all();
        }

        return Career::where('status', 'active')->orderBy('group')->orderBy('name')->get()
            ->map(fn (Career $c) => [...$c->only(['id', 'code', 'name', 'group']), 'vacancies' => null])
            ->all();
    }

    private function enrollmentData(Enrollment $enrollment): array
    {
        return [
            ...$enrollment->only([
                'id', 'status', 'current_step', 'enrollment_code', 'group', 'rejection_reason',
                'certificate_status', 'payment_modality',
            ]),
            'submitted_at' => $enrollment->submitted_at?->toIso8601String(),
            'approved_at' => $enrollment->approved_at?->toIso8601String(),
            'career' => $enrollment->career?->only(['id', 'code', 'name', 'group']),
            'classroom' => $enrollment->classroom?->only(['id', 'number']),
            // Sin la ruta en disco: se descargan por /enrollments/{id}/documents/{id}.
            'documents' => collect($enrollment->documents ?? [])
                ->map(fn ($d) => ['id' => $d['id'] ?? null, 'type' => $d['type'] ?? null, 'name' => $d['name'] ?? null])
                ->values(),
        ];
    }

    private function paymentData(Enrollment $enrollment): array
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
            'items' => $items->map(fn (Payment $p) => [
                ...$p->only(['id', 'amount', 'status', 'payment_method', 'receipt_number', 'receipt_name', 'installment_number', 'total_installments', 'rejection_reason']),
                'amount' => (float) $p->amount,
                'created_at' => $p->created_at?->toIso8601String(),
            ])->values(),
        ];
    }
}
