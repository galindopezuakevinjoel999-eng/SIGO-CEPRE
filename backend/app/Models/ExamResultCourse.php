<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Resultado de un estudiante en un curso dentro de un examen (desempeño por curso). */
class ExamResultCourse extends Model
{
    protected $fillable = ['exam_result_id', 'course_id', 'correct', 'wrong', 'blank', 'score'];

    protected $casts = [
        'correct' => 'integer',
        'wrong' => 'integer',
        'blank' => 'integer',
        'score' => 'float',
    ];

    public function result()
    {
        return $this->belongsTo(ExamResult::class, 'exam_result_id');
    }

    public function course()
    {
        return $this->belongsTo(Course::class);
    }
}
