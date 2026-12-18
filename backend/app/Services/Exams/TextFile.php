<?php

namespace App\Services\Exams;

/** Lectura de archivos de texto del lector: UTF-8 o ANSI (Windows-1252), CRLF o LF. */
final class TextFile
{
    /**
     * Líneas del archivo en UTF-8, sin el salto de línea, numeradas desde 1.
     *
     * @return array<int, string> número de línea => contenido
     */
    public static function lines(string $path): array
    {
        $content = @file_get_contents($path);

        if ($content === false) {
            throw new InvalidResultFile('No se pudo leer el archivo.');
        }

        $content = self::toUtf8($content);
        $lines = preg_split('/\r\n|\n|\r/', $content);
        $numbered = [];

        foreach ($lines as $index => $line) {
            $numbered[$index + 1] = $line;
        }

        return $numbered;
    }

    /** UTF-8 sin BOM. Si no es UTF-8 válido, se asume ANSI (Windows-1252), como guarda el lector. */
    public static function toUtf8(string $content): string
    {
        if (str_starts_with($content, "\xEF\xBB\xBF")) {
            $content = substr($content, 3);
        }

        return mb_check_encoding($content, 'UTF-8')
            ? $content
            : mb_convert_encoding($content, 'UTF-8', 'Windows-1252');
    }
}
