<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Resultado de un estudiante en un examen (RF32).
 *
 *  correct / wrong / blank / score   sobre las 60 preguntas que puntúan.
 *  tiebreak_correct                  aciertos en quechua (61–62) del segundo examen; solo desempate.
 *  courses                           el mismo desglose por curso (ExamResultCourse).
 *  rank / rank_in_group / rank_in_career  puestos en el examen; los empates comparten
 *                                    puesto (1, 1, 3). Ver ExamRanking.
 */
class ExamResult extends Model
{
    use HasFactory;

    protected $fillable = [
        'exam_id', 'student_id', 'theme', 'answers', 'correct', 'wrong', 'blank', 'score', 'tiebreak_correct',
        'group', 'career_id', 'rank', 'rank_in_group', 'rank_in_career',
    ];

    protected $casts = [
        'correct' => 'integer',
        'wrong' => 'integer',
        'blank' => 'integer',
        'score' => 'float',
        'tiebreak_correct' => 'integer',
        'rank' => 'integer',
        'rank_in_group' => 'integer',
        'rank_in_career' => 'integer',
        'career_id' => 'integer',
    ];

    public function exam()
    {
        return $this->belongsTo(Exam::class);
    }

    public function career()
    {
        return $this->belongsTo(Career::class);
    }

    public function student()
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    public function courses()
    {
        return $this->hasMany(ExamResultCourse::class);
    }
}
