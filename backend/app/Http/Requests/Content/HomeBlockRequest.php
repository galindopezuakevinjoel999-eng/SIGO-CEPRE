<?php

namespace App\Http\Requests\Content;

use App\Models\Content\HomeBlock;
use Illuminate\Validation\Rule;

class HomeBlockRequest extends ContentRequest
{
    protected function model(): string
    {
        return HomeBlock::class;
    }

    public function rules(): array
    {
        return [
            'type' => [$this->req(), Rule::in(HomeBlock::TYPES)],
            'order' => ['sometimes', 'integer', 'min:0'],
            // Libre: cada tipo de bloque define su forma (ver ContentSeeder).
            'data' => [$this->req(), 'array'],
            // El botón enlaza a una página del sitio (/login) o a una web http(s):
            // nunca "javascript:" u otros esquemas que ejecuten código.
            'data.cta' => ['sometimes', 'nullable', 'array'],
            'data.cta.label' => ['required_with:data.cta.href', 'string', 'max:60'],
            'data.cta.href' => ['required_with:data.cta.label', 'string', 'max:200', 'regex:#^(/(?![/\x5c])|https?://)#i'],
            'active' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * Datos a guardar. Las reglas de data.cta harían que validated() devuelva
     * solo esa parte de "data": el resto del bloque es libre y se toma completo.
     */
    public function blockData(): array
    {
        $data = $this->validated();

        if ($this->has('data')) {
            $data['data'] = $this->input('data');
        }

        return $data;
    }

    public function messages(): array
    {
        return [
            'data.cta.href.regex' => 'El enlace del botón debe ser una página del sitio (empieza con /) o una dirección http(s)://.',
            'data.cta.href.required_with' => 'Indica a dónde lleva el botón.',
            'data.cta.label.required_with' => 'Indica el texto del botón.',
        ];
    }
}
