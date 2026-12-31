<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Payment\StorePaymentRequest;
use App\Http\Requests\Payment\UpdatePaymentRequest;
use App\Http\Requests\Payment\ValidatePaymentRequest;
use App\Models\Payment;
use App\Services\PaymentService;
use App\Services\PrivateFiles;
use App\Support\EnrollmentPresenter;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\Gate;

/**
 * Pagos. Los permisos están en App\Policies\PaymentPolicy, la validación
 * en App\Http\Requests\Payment\* y los cálculos en App\Services\PaymentService.
 */
class PaymentController extends Controller
{
    public function __construct(private PaymentService $payments) {}

    /**
     * Listar pagos: admin/coordinador ven todos; el resto, solo los suyos (RF22).
     *
     * Filtros: status, semester_id (el de la matrícula) y q (nombre o DNI del
     * estudiante, o N° de recibo). Los pendientes se listan del más antiguo al
     * más reciente (orden de atención); el resto, los más recientes primero.
     */
    public function index(Request $request)
    {
        $filters = $request->validate([
            'status' => ['sometimes', Rule::in([Payment::STATUS_PENDING, Payment::STATUS_VALIDATED, Payment::STATUS_REJECTED])],
            'semester_id' => ['sometimes', 'integer'],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);

        $query = Payment::with([
            'student:id,name,email,dni',
            'enrollment:id,semester_id,career_id,enrollment_code,payment_modality',
            'enrollment.career:id,code,name',
            'validator:id,name',
        ]);

        if (Gate::denies('viewAll', Payment::class)) {
            $query->where('student_id', $request->user()->id);
        }

        $search = trim((string) ($filters['q'] ?? ''));

        $query
            ->when(isset($filters['status']), fn ($q) => $q->where('status', $filters['status']))
            ->when(isset($filters['semester_id']), fn ($q) => $q->whereHas('enrollment', fn ($e) => $e->where('semester_id', $filters['semester_id'])))
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('receipt_number', 'like', '%'.strtoupper(str_replace(' ', '', $search)).'%')
                ->orWhereHas('student', fn ($s) => $s->where('name', 'like', "%{$search}%")->orWhere('dni', 'like', "%{$search}%"))));

        ($filters['status'] ?? null) === Payment::STATUS_PENDING
            ? $query->orderBy('created_at')->orderBy('id')
            : $query->orderByDesc('created_at')->orderByDesc('id');

        $page = $query->paginate(20)->withQueryString();

        $page->getCollection()->transform(fn (Payment $p) => [
            ...EnrollmentPresenter::payment($p),
            'student' => $p->student?->only(['id', 'name', 'email', 'dni']),
            'enrollment' => $p->enrollment ? [
                ...$p->enrollment->only(['id', 'enrollment_code', 'payment_modality']),
                'career' => $p->enrollment->career?->only(['id', 'code', 'name']),
            ] : null,
            'validator' => $p->validator?->only(['id', 'name']),
        ]);

        return response()->json($page);
    }

    /** Registrar un pago (estudiante con perfil completo). */
    public function store(StorePaymentRequest $request)
    {
        $payment = $this->payments->register($request->user(), $request->validated());

        return response()->json($payment, 201);
    }

    public function show(Payment $payment)
    {
        Gate::authorize('view', $payment);

        return response()->json($payment);
    }

    public function update(UpdatePaymentRequest $request, Payment $payment)
    {
        return response()->json($this->payments->correct($payment, $request->validated()));
    }

    /** Descargar el comprobante (dueño, admin o coordinador). */
    public function downloadReceipt(Payment $payment, PrivateFiles $files)
    {
        Gate::authorize('view', $payment);

        return $files->download($payment->receipt_path, $payment->receipt_name);
    }

    public function destroy(Payment $payment)
    {
        Gate::authorize('delete', $payment);

        $payment->delete(); // también borra el comprobante del disco (Payment::booted)

        return response()->json(['success' => true]);
    }

    /** Validar o rechazar el pago (admin o coordinador). Queda en audit_logs. */
    public function validatePayment(ValidatePaymentRequest $request, Payment $payment)
    {
        $payment = $this->payments->review(
            $payment,
            $request->user(),
            $request->validated('status'),
            $request->validated('rejection_reason'),
        );

        return response()->json($payment);
    }
}
