<?php

namespace App\Http\Requests\Exam;

use App\Models\Exam;
use App\Models\Semester;
use App\Models\SystemSetting;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Crear (POST) o editar (PUT/PATCH) un examen.
 *
 * exam_number: 1 (primer examen) o 2 (segundo examen); uno de cada uno por ciclo.
 * El total de preguntas se deriva: 60, o 62 en el segundo (61–62 de quechua,
 * solo desempate). Puntos por defecto oficiales: correcta +5, incorrecta −0.1,
 * en blanco +0.5 (system_settings exam_points_*, editables por examen).
 */
class ExamRequest extends FormRequest
{
    /** campo => [clave en system_settings, valor oficial por defecto] */
    public const DEFAULT_POINTS = [
        'points_correct' => ['exam_points_correct', 5],
        'points_wrong' => ['exam_points_wrong', -0.1],
        'points_blank' => ['exam_points_blank', 0.5],
    ];

    public function authorize(): Response
    {
        return $this->isCreating()
            ? Gate::inspect('create', Exam::class)
            : Gate::inspect('update', $this->route('exam'));
    }

    public function rules(): array
    {
        $req = $this->isCreating() ? 'required' : 'sometimes';

        return [
            'exam_number' => [$req, 'integer', Rule::in(array_keys(Exam::NUMBERS))],
            'name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'date' => [$req, 'date'],
            'semester_id' => ['sometimes', 'exists:semesters,id'],
            'points_correct' => ['sometimes', 'numeric', 'between:-100,100'],
            'points_wrong' => ['sometimes', 'numeric', 'between:-100,100'],
            'points_blank' => ['sometimes', 'numeric', 'between:-100,100'],
        ];
    }

    public function messages(): array
    {
        return [
            'exam_number.in' => 'El examen debe ser el 1 (primer examen) o el 2 (segundo examen).',
        ];
    }

    /** Un primer y un segundo examen por ciclo. */
    public function after(): array
    {
        return [
            function (Validator $validator) {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $exam = $this->route('exam');
                $semester = $this->semester();
                $number = (int) $this->input('exam_number', $exam?->exam_number);

                if (! $semester) {
                    $validator->errors()->add('semester_id', 'Indica el ciclo del examen: no hay un ciclo activo.');

                    return;
                }

                $taken = Exam::where('semester_id', $semester->id)->where('exam_number', $number)
                    ->when($exam, fn ($q) => $q->whereKeyNot($exam->id))
                    ->exists();

                if ($taken) {
                    $validator->errors()->add('exam_number', 'El '.mb_strtolower(Exam::NUMBERS[$number])." del {$semester->name} ya existe.");
                }
            },
        ];
    }

    /** Datos listos para guardar: ciclo, nombre, total de preguntas y puntos por defecto. */
    public function examData(): array
    {
        $data = $this->validated();
        $semester = $this->semester();
        $number = (int) ($data['exam_number'] ?? $this->route('exam')?->exam_number);

        $data['semester_id'] = $semester->id;

        if ($this->isCreating() || array_key_exists('exam_number', $data)) {
            $data['total_questions'] = Exam::SCORED_QUESTIONS + ($number === 2 ? count(Exam::TIEBREAK_QUESTIONS) : 0);
            $data['name'] = ($data['name'] ?? null) ?: Exam::defaultName($number, $semester);
        }

        if ($this->isCreating()) {
            foreach (self::DEFAULT_POINTS as $field => [$setting, $official]) {
                $value = SystemSetting::getValue($setting);
                $data[$field] ??= is_numeric($value) ? (float) $value : $official;
            }
        }

        return $data;
    }

    private function semester(): ?Semester
    {
        if ($this->filled('semester_id')) {
            return Semester::find($this->input('semester_id'));
        }

        return $this->route('exam')?->semester ?? Semester::current();
    }

    private function isCreating(): bool
    {
        return $this->isMethod('post');
    }
}
