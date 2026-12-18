<?php

namespace App\Http\Requests\Exam;

use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/** Subir las hojas de respuestas (.DAT del lector óptico o CSV) de un examen en borrador. */
class ImportExamResultsRequest extends FormRequest
{
    public function authorize(): Response
    {
        return Gate::inspect('import', $this->route('exam'));
    }

    public function rules(): array
    {
        return [
            // .DAT del lector óptico, o CSV. Sin regla "mimes": un .DAT no tiene tipo MIME
            // estándar. El archivo solo se lee como texto (no se guarda ni se sirve) y el
            // lector rechaza lo que no tenga la estructura esperada.
            'file' => ['required', 'file', 'extensions:dat,csv,txt', 'max:5120'],
        ];
    }

    public function messages(): array
    {
        return [
            'file.required' => 'Adjunta el archivo del lector óptico (.DAT) o un CSV.',
            'file.extensions' => 'El archivo debe ser el .DAT del lector óptico o un CSV.',
            'file.max' => 'El archivo puede pesar como máximo 5 MB.',
        ];
    }
}
