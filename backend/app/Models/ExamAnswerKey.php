<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Clave de una pregunta: para un examen, grupo (A/B/C) y tema (P–T), la
 * letra correcta y el curso al que pertenece la pregunta.
 */
class ExamAnswerKey extends Model
{
    protected $fillable = ['exam_id', 'group', 'theme', 'question', 'answer', 'course_id'];

    protected $casts = [
        'question' => 'integer',
        'course_id' => 'integer',
    ];

    public function exam()
    {
        return $this->belongsTo(Exam::class);
    }

    public function course()
    {
        return $this->belongsTo(Course::class);
    }
}
