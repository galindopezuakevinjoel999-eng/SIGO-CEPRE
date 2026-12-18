<?php

namespace App\Services\Exams;

/** Elige el lector según la extensión del archivo: .dat → DAT; .csv / .txt → CSV. */
final class ResultReaders
{
    public static function forExtension(string $extension): ResultReader
    {
        return match (strtolower($extension)) {
            'dat' => app(DatFixedWidthReader::class),
            'csv', 'txt' => app(CsvAnswerSheetReader::class),
            default => throw new InvalidResultFile('Formato no soportado: usa el .DAT del lector óptico o un CSV.'),
        };
    }
}
