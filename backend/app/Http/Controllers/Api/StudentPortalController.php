<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Career;
use App\Models\Enrollment;
use App\Models\Semester;
use App\Support\EnrollmentPresenter;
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
    public function __construct(private EnrollmentPresenter $presenter) {}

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
            'enrollment' => $enrollment ? $this->presenter->enrollment($enrollment) : null,
            'payments' => $enrollment ? $this->presenter->payments($enrollment) : null,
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
}
