<?php

namespace App\Services\Exams;

/**
 * Formato alternativo al .DAT: CSV con encabezado
 *   identificador,grupo,tema,r1,r2,…,rN
 * ("dni" o "codigo" también valen como nombre de la primera columna).
 * Coma o punto y coma; UTF-8 o ANSI; vacío, espacio o "*" = en blanco.
 */
class CsvAnswerSheetReader implements ResultReader
{
    public const IDENTIFIER_ALIASES = ['identificador', 'dni', 'codigo', 'código'];

    public function rows(string $path): iterable
    {
        $lines = array_filter(TextFile::lines($path), fn ($line) => trim($line) !== '');

        if (! $lines) {
            throw new InvalidResultFile('El archivo está vacío.');
        }

        $headerLine = array_key_first($lines);
        $header = array_shift($lines);
        $delimiter = substr_count($header, ';') > substr_count($header, ',') ? ';' : ',';
        $columns = $this->columns(str_getcsv($header, $delimiter, '"', ''));

        $rows = [];
        foreach ($lines as $number => $line) {
            $fields = array_map('trim', str_getcsv($line, $delimiter, '"', ''));
            $value = fn (int $index) => $fields[$index] ?? '';

            $rows[] = new AnswerSheetRow(
                line: $number,
                identifier: $value($columns['identifier']),
                group: strtoupper($value($columns['group'])),
                theme: strtoupper($value($columns['theme'])),
                answers: array_map(
                    fn (int $index) => in_array($value($index), ['', '*'], true) ? null : strtoupper($value($index)),
                    $columns['answers'],
                ),
            );
        }

        return $rows;
    }

    /** Plantilla vacía para un examen de $questions preguntas. */
    public static function template(int $questions): string
    {
        return implode(',', ['identificador', 'grupo', 'tema', ...array_map(fn ($i) => "r{$i}", range(1, $questions))])."\n";
    }

    /** @return array{identifier: int, group: int, theme: int, answers: list<int>} */
    private function columns(array $header): array
    {
        $normalized = array_map(fn ($h) => strtolower(trim((string) $h)), $header);
        $find = fn (array $names) => collect($names)->map(fn ($n) => array_search($n, $normalized, true))->first(fn ($i) => $i !== false);

        $identifier = $find(self::IDENTIFIER_ALIASES);
        $group = $find(['grupo']);
        $theme = $find(['tema']);

        $answers = [];
        foreach ($normalized as $index => $name) {
            if (preg_match('/^r(\d+)$/', $name, $m)) {
                $answers[(int) $m[1]] = $index;
            }
        }
        ksort($answers);

        $missing = array_keys(array_filter(['identificador' => $identifier, 'grupo' => $group, 'tema' => $theme], fn ($i) => $i === null || $i === false));
        if ($missing || ! $answers) {
            throw new InvalidResultFile(
                'Faltan columnas en el encabezado: '.implode(', ', [...$missing, ...($answers ? [] : ['r1..rN'])]).'. Usa la plantilla: identificador,grupo,tema,r1,…'
            );
        }

        if (array_keys($answers) !== range(1, count($answers))) {
            throw new InvalidResultFile('Las columnas de respuestas deben ser r1, r2, … sin saltos.');
        }

        return ['identifier' => $identifier, 'group' => $group, 'theme' => $theme, 'answers' => array_values($answers)];
    }
}
