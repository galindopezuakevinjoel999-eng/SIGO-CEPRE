<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Evaluación oficial del CEPRE UNAJMA.
 *
 *  exams.exam_number         1 = primer examen, 2 = segundo examen (uno de cada uno por ciclo).
 *  exams.type                pasa a ser opcional (solo exámenes antiguos).
 *  exam_answer_keys          clave por examen, grupo (A/B/C) y tema (P–T): letra correcta
 *                            y curso de cada pregunta.
 *  exam_results.theme        tema que marcó el estudiante.
 *  exam_results.answers      respuestas tal como las leyó el lector óptico ("AB C*E...").
 *  exam_results.tiebreak_correct  aciertos en las preguntas de quechua (61 y 62) del segundo
 *                            examen: solo para desempatar, no suman puntaje.
 *  exam_result_courses       correctas, incorrectas, en blanco y puntaje POR CURSO.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('exams', function (Blueprint $table) {
            $table->unsignedTinyInteger('exam_number')->nullable()->after('name');
            $table->unique(['semester_id', 'exam_number']);
        });

        Schema::table('exams', function (Blueprint $table) {
            $table->enum('type', ['simulacro', 'parcial', 'final'])->nullable()->change();
        });

        Schema::create('exam_answer_keys', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_id')->constrained('exams')->cascadeOnDelete();
            $table->char('group', 1);
            $table->char('theme', 1);
            $table->unsignedTinyInteger('question');
            $table->char('answer', 1);
            $table->foreignId('course_id')->nullable()->constrained('courses')->nullOnDelete();
            $table->timestamps();

            $table->unique(['exam_id', 'group', 'theme', 'question']);
        });

        Schema::table('exam_results', function (Blueprint $table) {
            $table->char('theme', 1)->nullable()->after('student_id');
            $table->string('answers', 100)->nullable()->after('theme');
            $table->unsignedTinyInteger('tiebreak_correct')->nullable()->after('score');
        });

        Schema::create('exam_result_courses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_result_id')->constrained('exam_results')->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('courses')->cascadeOnDelete();
            $table->unsignedSmallInteger('correct');
            $table->unsignedSmallInteger('wrong');
            $table->unsignedSmallInteger('blank');
            $table->decimal('score', 10, 3);
            $table->timestamps();

            $table->unique(['exam_result_id', 'course_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('exam_result_courses');

        Schema::table('exam_results', function (Blueprint $table) {
            $table->dropColumn(['theme', 'answers', 'tiebreak_correct']);
        });

        Schema::dropIfExists('exam_answer_keys');

        Schema::table('exams', function (Blueprint $table) {
            $table->dropUnique(['semester_id', 'exam_number']);
            $table->dropColumn('exam_number');
        });
    }
};
