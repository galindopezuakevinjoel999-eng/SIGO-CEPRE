<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Exam\ExamRequest;
use App\Http\Requests\Exam\ImportExamResultsRequest;
use App\Models\Exam;
use App\Services\AuditLogger;
use App\Services\Exams\CsvAnswerSheetReader;
use App\Services\Exams\ExamRanking;
use App\Services\Exams\ExamResultImporter;
use App\Services\Exams\InvalidResultFile;
use App\Services\Exams\ResultReaders;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Exámenes (RF30–RF33). Permisos en App\Policies\ExamPolicy.
 * Flujo: crear (borrador) → importar CSV → revisar ranking → publicar.
 */
class ExamController extends Controller
{
    public function index(Request $request)
    {
        Gate::authorize('viewAny', Exam::class);

        return response()->json(
            Exam::with('semester:id,code,name')
                ->withCount('results')
                ->when($request->filled('semester_id'), fn ($q) => $q->where('semester_id', $request->integer('semester_id')))
                ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
                ->orderByDesc('date')
                ->paginate(20)
        );
    }

    public function store(ExamRequest $request)
    {
        $exam = Exam::create([...$request->examData(), 'status' => Exam::STATUS_DRAFT]);

        return response()->json($exam->load('semester:id,code,name'), 201);
    }

    public function show(Exam $exam)
    {
        Gate::authorize('view', $exam);

        return response()->json($exam->load('semester:id,code,name')->loadCount('results'));
    }

    /** Si cambian los puntos de un examen con resultados, se recalculan puntajes y ranking. */
    public function update(ExamRequest $request, Exam $exam, ExamRanking $ranking)
    {
        DB::transaction(function () use ($request, $exam, $ranking) {
            $exam->fill($request->examData());
            $pointsChanged = $exam->isDirty(['points_correct', 'points_wrong', 'points_blank']);
            $exam->save();

            if ($pointsChanged && $exam->results()->exists()) {
                $ranking->rescore($exam);
            }
        });

        return response()->json($exam->load('semester:id,code,name'));
    }

    public function destroy(Exam $exam)
    {
        Gate::authorize('delete', $exam);

        $exam->delete();

        return response()->json(['success' => true]);
    }

    /** Plantilla CSV del examen (formato alternativo al .DAT): identificador,grupo,tema,r1..rN */
    public function template(Exam $exam)
    {
        Gate::authorize('import', $exam);

        return response(CsvAnswerSheetReader::template($exam->questionCount()), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="plantilla-respuestas-examen-'.$exam->exam_number.'.csv"',
        ]);
    }

    /**
     * Importa las hojas de respuestas: el .DAT del lector óptico o un CSV.
     * Responde el informe: importados, identificadores no encontrados y hojas
     * con errores. 422 si el archivo no tiene la estructura esperada o si
     * ninguna hoja se pudo importar (los resultados anteriores se conservan).
     */
    public function import(ImportExamResultsRequest $request, Exam $exam, ExamResultImporter $importer)
    {
        $file = $request->file('file');

        try {
            $reader = ResultReaders::forExtension($file->getClientOriginalExtension());
            $report = $importer->import($exam, $reader, $file->getRealPath(), $request->user(), $file->getClientOriginalName());
        } catch (InvalidResultFile $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        if ($report->imported === 0) {
            return response()->json([
                'message' => 'No se importó ningún resultado. Revisa el informe; los resultados anteriores se conservan.',
                'report' => $report,
            ], 422);
        }

        return response()->json([
            'message' => "Se importaron {$report->imported} resultados.",
            'report' => $report,
        ]);
    }

    /** Ranking del examen (admin y coordinador), con filtros opcionales ?group=A y ?career_id=. */
    public function results(Request $request, Exam $exam)
    {
        Gate::authorize('view', $exam);

        return response()->json(
            $exam->results()
                ->with(['student:id,name,dni', 'career:id,code,name,group'])
                ->when($request->filled('group'), fn ($q) => $q->where('group', strtoupper($request->input('group'))))
                ->when($request->filled('career_id'), fn ($q) => $q->where('career_id', $request->integer('career_id')))
                ->orderBy('rank')
                ->orderBy('id')
                ->paginate(100)
        );
    }

    /** Publica los resultados: desde ahora los estudiantes los ven (RF33). */
    public function publish(Request $request, Exam $exam, AuditLogger $audit)
    {
        Gate::authorize('publish', $exam);

        $count = $exam->results()->count();

        if ($count === 0) {
            return response()->json(['message' => 'Importa los resultados antes de publicar el examen.'], 422);
        }

        DB::transaction(function () use ($request, $exam, $audit, $count) {
            $exam->forceFill([
                'status' => Exam::STATUS_PUBLISHED,
                'published_at' => now(),
                'published_by' => $request->user()->id,
            ])->save();

            $audit->record($request->user(), null, AuditLogger::EXAM_PUBLISHED, null, [
                'exam_id' => $exam->id,
                'exam_name' => $exam->name,
                'results' => $count,
            ]);
        });

        return response()->json($exam);
    }
}
