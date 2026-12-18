<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Career;
use App\Models\Exam;
use App\Services\Exams\AnswerKeys;
use App\Services\Exams\InvalidResultFile;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * Claves de un examen por grupo (A, B, C) y tema (P–T): la letra correcta y el
 * curso de cada pregunta. Se cargan por formulario (JSON) o por CSV
 * (pregunta,clave,curso), y deben estar las 60 (o 62) preguntas.
 * Solo mientras el examen está en borrador (ExamPolicy@import).
 */
class ExamAnswerKeyController extends Controller
{
    public function __construct(private AnswerKeys $keys) {}

    /** Qué claves están cargadas (grupo × tema); con ?group=&theme= devuelve esa clave. */
    public function index(Request $request, Exam $exam)
    {
        Gate::authorize('view', $exam);

        $filter = $request->validate([
            'group' => ['sometimes', Rule::in(array_keys(Career::GROUPS))],
            'theme' => ['required_with:group', Rule::in(Exam::THEMES)],
        ]);

        if ($filter) {
            return response()->json(
                $exam->answerKeys()->where('group', $filter['group'])->where('theme', $filter['theme'])
                    ->with('course:id,code,name')->orderBy('question')->get(['question', 'answer', 'course_id'])
            );
        }

        return response()->json([
            'questions' => $exam->questionCount(),
            'tiebreak_questions' => $exam->tiebreakQuestions(),
            'keys' => $this->keys->summary($exam),
        ]);
    }

    /**
     * Reemplaza la clave de un grupo y tema.
     * JSON: {"answers": [{"question": 1, "answer": "C", "course": "RM"}, ...]}
     * o multipart con "file": CSV pregunta,clave,curso. "curso" es el código del curso.
     */
    public function update(Request $request, Exam $exam, string $group, string $theme)
    {
        Gate::authorize('import', $exam);

        $group = strtoupper($group);
        $theme = strtoupper($theme);
        abort_unless(isset(Career::GROUPS[$group]), 404, 'Grupo inválido: usa A, B o C.');
        abort_unless(in_array($theme, Exam::THEMES, true), 404, 'Tema inválido: usa P, Q, R, S o T.');

        $request->validate([
            'file' => ['required_without:answers', 'file', 'mimes:csv,txt', 'extensions:csv,txt', 'max:1024'],
            'answers' => ['required_without:file', 'array'],
        ], ['file.required_without' => 'Envía la clave (answers) o el CSV pregunta,clave,curso (file).']);

        try {
            $rows = $request->hasFile('file')
                ? $this->keys->parseCsv($request->file('file')->getRealPath())
                : $request->input('answers');
        } catch (InvalidResultFile $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        $checked = $this->keys->validate($exam, $rows);

        if ($checked['errors']) {
            return response()->json([
                'message' => "La clave del grupo {$group}, tema {$theme} tiene errores.",
                'errors' => ['answers' => $checked['errors']],
            ], 422);
        }

        $this->keys->save($exam, $group, $theme, $checked['key']);

        return response()->json([
            'message' => "Clave del grupo {$group}, tema {$theme} guardada (".count($checked['key']).' preguntas).',
            'keys' => $this->keys->summary($exam),
        ]);
    }

    public function destroy(Exam $exam, string $group, string $theme)
    {
        Gate::authorize('import', $exam);

        $exam->answerKeys()->where('group', strtoupper($group))->where('theme', strtoupper($theme))->delete();

        return response()->json(['keys' => $this->keys->summary($exam)]);
    }

    /** Plantilla CSV de la clave: pregunta,clave,curso con las preguntas numeradas. */
    public function template(Exam $exam)
    {
        Gate::authorize('import', $exam);

        $csv = "pregunta,clave,curso\n".implode('', array_map(fn ($q) => "{$q},,\n", range(1, $exam->questionCount())));

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="plantilla-clave-examen-'.$exam->exam_number.'.csv"',
        ]);
    }
}
