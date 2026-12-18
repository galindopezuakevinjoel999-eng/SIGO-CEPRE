<?php

/*
|--------------------------------------------------------------------------
| Lector óptico de hojas de respuestas
|--------------------------------------------------------------------------
|
| El lector genera archivos .DAT: texto plano, una línea por hoja, columnas de
| ancho fijo. Este esquema dice dónde está cada dato en la línea. Posiciones
| desde 1 (la primera columna es la 1), como en el manual del lector.
|
| ESQUEMA DE EJEMPLO: ajustarlo cuando se tenga un .DAT real. Para esta línea
|
|   71234567AP ABCDEABCDE*BCDE...
|   ^       ^^ ^
|   1       910 12
|
| el identificador ocupa las columnas 1–8, el grupo la 9, el tema la 10 y las
| respuestas empiezan en la 12 (un carácter por pregunta). Un espacio o "*" es
| una respuesta en blanco. Si la línea termina antes de la última pregunta,
| las que faltan cuentan como en blanco.
|
| El CSV (identificador,grupo,tema,r1..rN) se acepta como formato alternativo.
*/

return [

    // Con qué se identifica al estudiante en la hoja: "dni" o "enrollment_code".
    'identifier' => env('OPTICAL_READER_IDENTIFIER', 'dni'),

    'dat' => [
        'identifier' => ['start' => 1, 'length' => 8],
        'group' => ['start' => 9, 'length' => 1],
        'theme' => ['start' => 10, 'length' => 1],
        'answers_start' => 12,
        'blank_characters' => [' ', '*'],
    ],

];
