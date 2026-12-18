<?php

namespace App\Services\Exams;

/**
 * Lee el .DAT del lector óptico: una línea por hoja, columnas de ancho fijo.
 *
 * Las posiciones vienen de config/optical_reader.php (posición inicial desde
 * 1 y largo de identificador, grupo y tema; inicio del bloque de respuestas,
 * un carácter por pregunta). Un espacio o "*" es una respuesta en blanco.
 * Acepta ANSI (Windows-1252) o UTF-8, CRLF o LF, y omite líneas vacías.
 *
 * Cuando se tenga un .DAT real, solo hay que ajustar la configuración.
 */
class DatFixedWidthReader implements ResultReader
{
    private array $schema;

    public function __construct(?array $schema = null)
    {
        $this->schema = $schema ?? config('optical_reader.dat');
    }

    public function rows(string $path): iterable
    {
        $rows = [];

        foreach (TextFile::lines($path) as $number => $line) {
            if (trim($line) === '') {
                continue;
            }

            $rows[] = new AnswerSheetRow(
                line: $number,
                identifier: trim($this->field($line, $this->schema['identifier'])),
                group: strtoupper(trim($this->field($line, $this->schema['group']))),
                theme: strtoupper(trim($this->field($line, $this->schema['theme']))),
                answers: $this->answers($line),
            );
        }

        if (! $rows) {
            throw new InvalidResultFile('El archivo .DAT no tiene ninguna hoja de respuestas.');
        }

        return $rows;
    }

    /** @param  array{start: int, length: int}  $position */
    private function field(string $line, array $position): string
    {
        return mb_substr($line, $position['start'] - 1, $position['length']);
    }

    /** @return list<?string> */
    private function answers(string $line): array
    {
        // rtrim: los espacios al final también son respuestas en blanco.
        $block = rtrim(mb_substr($line, $this->schema['answers_start'] - 1));
        $blanks = $this->schema['blank_characters'] ?? [' ', '*'];

        return array_map(
            fn (string $char) => in_array($char, $blanks, true) ? null : strtoupper($char),
            $block === '' ? [] : mb_str_split($block),
        );
    }
}
