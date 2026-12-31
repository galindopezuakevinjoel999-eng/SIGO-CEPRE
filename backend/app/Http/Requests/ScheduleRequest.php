<?php

namespace App\Http\Requests;

use App\Models\Schedule;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Crear (POST) o editar (PUT/PATCH) un horario de clase. Solo administración.
 *
 * La lista de una clase son los matriculados de su aula, o de su carrera si
 * no tiene aula (AttendanceSheet::roster): por eso exige aula o carrera.
 * No permite que un docente o un aula tengan dos clases a la misma hora.
 */
class ScheduleRequest extends FormRequest
{
    public const DAYS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

    public function authorize(): bool
    {
        return $this->user()->isAdmin();
    }

    /** Días en minúsculas y sin repetir, en el orden de la semana. */
    protected function prepareForValidation(): void
    {
        if (is_array($this->input('days'))) {
            $days = array_map(fn ($d) => is_string($d) ? Str::lower(Str::ascii(trim($d))) : $d, $this->input('days'));
            // Si hay un día inválido se deja tal cual para que la validación lo reporte.
            $valid = collect($days)->every(fn ($d) => in_array($d, self::DAYS, true));
            $this->merge(['days' => $valid ? array_values(array_intersect(self::DAYS, $days)) : $days]);
        }
    }

    public function rules(): array
    {
        $req = $this->isMethod('post') ? 'required' : 'sometimes';

        return [
            'course_id' => [$req, 'integer', 'exists:courses,id'],
            'teacher_id' => [$req, 'integer', Rule::exists('users', 'id')->where('role', User::ROLE_DOCENTE)],
            'career_id' => ['nullable', 'integer', 'exists:careers,id'],
            'classroom_id' => ['nullable', 'integer', 'exists:classrooms,id'],
            'semester_id' => ['sometimes', 'integer', 'exists:semesters,id'],
            'days' => [$req, 'array', 'min:1'],
            'days.*' => [Rule::in(self::DAYS)],
            'start_time' => [$req, 'date_format:H:i'],
            'end_time' => [$req, 'date_format:H:i'],
        ];
    }

    public function messages(): array
    {
        return [
            'teacher_id.exists' => 'Elige un docente.',
            'days.required' => 'Marca al menos un día.',
            'days.min' => 'Marca al menos un día.',
            'days.*.in' => 'Los días van de lunes a sábado.',
            'start_time.date_format' => 'La hora debe tener el formato HH:MM.',
            'end_time.date_format' => 'La hora debe tener el formato HH:MM.',
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator) {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $data = $this->scheduleData();

                if (! $data['semester_id']) {
                    $validator->errors()->add('semester_id', 'No hay un ciclo activo: indica el ciclo del horario.');

                    return;
                }

                if (! $data['career_id'] && ! $data['classroom_id']) {
                    $validator->errors()->add('classroom_id', 'Indica el aula o la carrera: de ahí sale la lista de estudiantes.');
                }

                if ($data['end_time'] <= $data['start_time']) {
                    $validator->errors()->add('end_time', 'La hora de fin debe ser posterior a la de inicio.');

                    return;
                }

                foreach ($this->conflicts($data) as $field => $message) {
                    $validator->errors()->add($field, $message);
                }
            },
        ];
    }

    /** Datos del horario tal como quedarían guardados (lo enviado sobre lo actual). */
    public function scheduleData(): array
    {
        /** @var Schedule|null $current */
        $current = $this->route('schedule');
        $value = fn (string $key) => $this->has($key) ? $this->input($key) : $current?->{$key};

        return [
            'course_id' => $value('course_id'),
            'teacher_id' => $value('teacher_id'),
            'career_id' => $value('career_id'),
            'classroom_id' => $value('classroom_id'),
            'semester_id' => $value('semester_id') ?? ($current ? null : Semester::current()?->id),
            'days' => $value('days') ?? [],
            // Con segundos, como las guarda y devuelve la columna TIME.
            'start_time' => substr((string) $value('start_time'), 0, 5).':00',
            'end_time' => substr((string) $value('end_time'), 0, 5).':00',
        ];
    }

    /** Clases del mismo ciclo que se cruzan en algún día y hora con el mismo docente o aula. */
    private function conflicts(array $data): array
    {
        $overlapping = Schedule::query()
            ->with(['course:id,name', 'classroom:id,number'])
            ->where('semester_id', $data['semester_id'])
            ->when($this->route('schedule'), fn ($q, $s) => $q->whereKeyNot($s->id))
            ->where('start_time', '<', $data['end_time'])
            ->where('end_time', '>', $data['start_time'])
            ->where(fn ($q) => $q->where('teacher_id', $data['teacher_id'])
                ->when($data['classroom_id'], fn ($q, $room) => $q->orWhere('classroom_id', $room)))
            ->get()
            ->filter(fn (Schedule $s) => array_intersect(self::normalizedDays($s), $data['days']) !== []);

        $errors = [];
        foreach ($overlapping as $other) {
            $when = implode(', ', array_intersect(self::normalizedDays($other), $data['days'])).' de '.substr($other->start_time, 0, 5).' a '.substr($other->end_time, 0, 5);
            $course = $other->course?->name ?? 'otra clase';

            if ((int) $other->teacher_id === (int) $data['teacher_id']) {
                $errors['teacher_id'] ??= "El docente ya tiene {$course} los {$when}.";
            }
            if ($data['classroom_id'] && (int) $other->classroom_id === (int) $data['classroom_id']) {
                $errors['classroom_id'] ??= "El aula {$other->classroom?->number} ya está ocupada por {$course} los {$when}.";
            }
        }

        return $errors;
    }

    /** Días guardados sin tildes ni mayúsculas ("Miércoles" → "miercoles"). */
    private static function normalizedDays(Schedule $schedule): array
    {
        return array_map(fn ($d) => Str::lower(Str::ascii((string) $d)), $schedule->days ?? []);
    }
}
