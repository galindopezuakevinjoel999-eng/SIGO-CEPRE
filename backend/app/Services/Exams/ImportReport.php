<?php

namespace App\Services\Exams;

use JsonSerializable;

/** Informe de una importación de hojas de respuestas. */
final class ImportReport implements JsonSerializable
{
    public int $imported = 0;

    public int $totalRows = 0;

    /** @var list<array{line: int, identifier: string}> */
    public array $notFound = [];

    /** @var list<array{line: int, identifier: string, errors: list<string>}> */
    public array $errors = [];

    public function addNotFound(AnswerSheetRow $row): void
    {
        $this->notFound[] = ['line' => $row->line, 'identifier' => $row->identifier];
    }

    /** @param  list<string>  $messages */
    public function addError(AnswerSheetRow $row, array $messages): void
    {
        $this->errors[] = ['line' => $row->line, 'identifier' => $row->identifier, 'errors' => $messages];
    }

    public function jsonSerialize(): array
    {
        return [
            'total_rows' => $this->totalRows,
            'imported' => $this->imported,
            'not_found' => $this->notFound,
            'errors' => $this->errors,
        ];
    }
}
