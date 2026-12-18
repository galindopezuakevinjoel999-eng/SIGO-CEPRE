<?php

namespace App\Services\Exams;

/**
 * Convierte un archivo del lector óptico en hojas de respuestas
 * (identificador, grupo, tema y una respuesta por pregunta).
 *
 * Implementaciones:
 *  - DatFixedWidthReader: .DAT de ancho fijo del lector (esquema en config/optical_reader.php).
 *  - CsvAnswerSheetReader: CSV identificador,grupo,tema,r1..rN (formato alternativo).
 * Para otro formato basta con otra implementación: ExamResultImporter no cambia.
 */
interface ResultReader
{
    /**
     * @return iterable<AnswerSheetRow>
     *
     * @throws InvalidResultFile si el archivo no tiene la estructura esperada
     */
    public function rows(string $path): iterable;
}
