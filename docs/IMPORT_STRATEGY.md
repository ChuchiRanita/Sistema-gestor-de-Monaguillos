# Estrategia de importación del Excel

## Propósito y límites

Este documento propone cómo preparar y revisar una futura migración desde `Copia de Expediente de monaguillos.xlsx`. **No se ha importado información ni se diseña aquí la base de datos.**

La fuente inicial de análisis comprende únicamente **REGISTRO**, **EVALUACIÓN 1**, **EVALUACIÓN 2**, **ROLL** (pestaña cuyo nombre interno tiene un espacio final) y **Asistencias**. **INVENTARIO está fuera de alcance: no leer, transformar ni importar su contenido.**

La migración debe preservar la evidencia original y no convertir significados dudosos en datos definitivos. Cada valor que se normalice debe poder rastrearse a su origen.

## Principios de importación

1. **Fuente inalterada:** trabajar con una copia de solo lectura y conservar el archivo original. Registrar su nombre, fecha de recepción y huella digital para identificar exactamente qué versión se revisó.
2. **Trazabilidad por celda:** para cada dato preparado para importar, conservar como mínimo el nombre exacto de la hoja de origen, dirección de celda o rango/fila, columna/rótulo de origen, valor original, tipo/estilo numérico y fórmula si existe. Para valores transformados, conservar también el valor propuesto, la regla aplicada y el estado de revisión.
3. **No pérdida:** retener espacios, tildes, ortografía, vacíos, valores numéricos y fórmulas originales en la zona de revisión. La normalización nunca sustituye silenciosamente el dato original.
4. **No inferencia:** no completar años, no convertir vacíos en ausencias, no traducir números a estados de asistencia y no asociar nombres abreviados con nombres completos sin resolución humana.
5. **No catálogo cerrado:** los tipos de evaluación, asistencia, celebración, servicio, función y equipo observados son valores iniciales, no una lista completa ni fija.
6. **Revisión antes de confirmar:** presentar conteos, valores sin mapear, candidatos duplicados y conflictos a una persona autorizada antes de hacer definitiva la migración.

## Fases propuestas

### 1. Inventario técnico seguro

- Verificar que se está usando la versión acordada del libro.
- Enumerar nombres de pestañas y seleccionar las cinco indicadas arriba; excluir `INVENTARIO` antes de abrir o procesar su hoja.
- Registrar las áreas de origen que se prepararán:
  - REGISTRO: lista principal A5:F28; segundo bloque H5:O21; sección Domingo/Hora H24:I36.
  - EVALUACIÓN 1: B2:F12.
  - EVALUACIÓN 2: B2:F13.
  - ROLL: B2:F14, H2:R15, C18:E25, H20:L32 y N20:P29.
  - Asistencias: bloques B2:R22, B25:R46, B49:R70 y B72:R94.
- Guardar una copia de trabajo y conservar la referencia exacta del archivo original. No corregir el Excel como parte del proceso.

Los rangos son límites prácticos de revisión, no una regla para descartar celdas que contengan información fuera de ellos. Una revisión de diferencias debe advertir de datos extra o faltantes.

### 2. Extracción fiel a Excel

- Extraer texto, números, fechas, horas, fórmulas y valores almacenados por separado.
- En fechas y horas, conservar el serial numérico original y el formato de celda. Convertir a fecha u hora solo cuando el formato y la ubicación del dato lo respalden; conservar ambas representaciones.
- En celdas con fórmula, conservar tanto la expresión como el valor almacenado en el libro. No recalcular con una regla nueva ni reemplazar fórmulas por valores sin conservar ambos.
- Conservar celdas vacías como vacías/desconocidas, no como falso, cero, ausencia o “no aplica”.
- Mantener los rótulos automáticos `Columna1`, etc., como evidencia de la hoja, pero no adoptarlos como nombres definitivos de campos.
- Al terminar, comparar conteos de filas y valores extraídos con las áreas documentadas, mostrando explícitamente los faltantes y adicionales.

### 3. Preparación y normalización reversible

- Separar una versión literal del texto y una propuesta normalizada. Las operaciones mecánicas (por ejemplo, detectar espacios finales o comparar sin distinguir mayúsculas) pueden ayudar a encontrar coincidencias, pero no deben cambiar el original.
- No corregir automáticamente `REDENDIZ`, `HERNANDEZRAMIREZ`, `INSENSARIO`, `CREDENCIA`, espacios dobles, tildes ni otras grafías. Registrar las propuestas de corrección para revisión.
- No fusionar por similitud `Regi`/`Regina`, `Richi`/`Richar`, `Yami`/`Yamilet`, `Magly`/`Magaly`, ni ningún apodo o nombre de pila con una persona de nombre completo. Una coincidencia de nombre completo puede proponerse como candidata, no como vínculo definitivo sin confirmar identidad.
- Separar texto combinado como `DENISSE-INSENSARIO` en posibles componentes solo como propuesta para revisión; conservar la cadena original y no decidir automáticamente qué parte es persona y cuál función.
- Mantener términos originales de servicio y función y presentar posibles alias (por ejemplo `INSENSARIO`/`INCENSARIO`) para aprobación antes de mapearlos a una opción común.
- Evaluaciones diferentes deben importarse como aplicaciones/resultados con su nombre de origen. No asumir que “1” y “2” sean niveles equivalentes a una serie, ni crear un máximo de dos evaluaciones.

### 4. Cola de revisión manual

Cada dato sin significado o relación confirmados debe quedar como pendiente, con responsable de revisión y resultado explícito:

- **Personas:** resolver identidades de nombres cortos, apodos y grafías variantes. No enlazar filas de distintas hojas solo porque se parezcan.
- **Asistencias:** conservar las celdas como marcas numéricas originales. Confirmar qué significan `8`, `11`, otras cifras, fracciones, horas con formato horario y celdas vacías; no traducirlas a presente/ausente por defecto.
- **Fechas y horarios:** verificar fechas serializadas y el año de las fechas textuales del ROLL. No completar el año de los días de noviembre ni convertir las fechas de los bloques de entre semana/sabatinos en otras fechas por deducción.
- **Celebraciones/roles:** confirmar si los bloques repetidos son copias, sesiones separadas o secciones incompletas; revisar si el nombre y la función están concatenados y la diferencia entre credencia/credencial.
- **Disponibilidad y servicios:** confirmar si los datos describen capacidad, preferencia, disponibilidad recurrente, horario de sesión o asignación ya realizada.
- **Evaluaciones:** confirmar escala, validez de aciertos fraccionarios, fecha, criterio de aprobación y si debe conservarse la fórmula o el resultado como oficial.

Las decisiones humanas deben registrar quién resolvió, cuándo y con qué evidencia. Una decisión pendiente no bloquea la conservación literal del dato, pero sí su conversión a una relación o estado definitivo.

### 5. Vinculación e importación controlada

- Primero preparar una vista previa que muestre registros por hoja/rango, campos de origen, valores originales, valores propuestos y alertas.
- Permitir aprobar, corregir, dejar sin vincular o excluir cada candidato con un motivo. La exclusión debe quedar registrada y no aplicarse a INVENTARIO porque esa hoja ya está fuera del alcance.
- Crear relaciones entre una persona y sus evaluaciones, marcas de sesión, disponibilidad o asignaciones solo después de confirmar la identidad y el significado necesario.
- La importación aprobada debe ejecutarse mediante las validaciones del backend y una operación transaccional; si falla, no dejar una importación parcial.
- Prevenir duplicados mediante una referencia estable de origen (archivo/versión, pestaña, celda o registro) y permitir repetir una carga sin duplicar información.
- Al final, emitir un informe de reconciliación: valores leídos, importados, vinculados, pendientes, corregidos, excluidos y errores, con sus referencias de origen.

## Qué puede migrarse sin interpretación semántica

Puede prepararse directamente, conservando origen y valor literal:

- Los rótulos y textos originales de las áreas indicadas, incluidas variantes ortográficas y nombres abreviados como texto.
- Los 23 renglones numerados del registro principal, los 15 nombres del segundo bloque y las 12 filas de Domingo/Hora como registros de origen independientes, sin unirlos automáticamente.
- Las 9 filas de resultados de EVALUACIÓN 1 y las 10 de EVALUACIÓN 2, conservando preguntas, aciertos, calificación, fórmula/valor disponible y referencia de celdas.
- Las fechas serializadas con formato de fecha y los encabezados semanales de Asistencias, conservando serial original y fecha interpretada. Los seriales 46215 a 46320 del bloque dominical corresponden a fechas semanales del 12-jul-2026 al 25-oct-2026.
- Los valores numéricos de las celdas de asistencia como marcas sin clasificar.
- Las horas con formato numérico de hora en REGISTRO y ROLL, conservando el serial.
- Las fechas de ROLL como texto, sin añadir año, y las descripciones de celebración/equipo como valores originales.
- Las fórmulas observadas y sus valores almacenados: D15 en REGISTRO; F4 en cada evaluación; seis fórmulas en ROLL; ninguna fórmula en Asistencias.

“Migrar directamente” aquí significa preservar el dato, no afirmar que una identidad, estado o relación ambigua ya fue resuelta. Los nombres de origen pueden requerir expedientes provisionales o una aprobación antes de unificarse.

## Riesgos principales y controles

| Riesgo | Control previo a importar |
|---|---|
| Asociar un apodo con la persona equivocada | No hacer matching automático; cola de revisión y confirmación de identidad. |
| Interpretar 8, 11 o una fracción como asistencia binaria | Mantener marca literal/no clasificada hasta definir semántica. |
| Perder año, día o zona horaria al normalizar fechas/horas | Retener serial, formato y texto fuente; confirmar fechas sin año. |
| Alterar resultados al recalcular fórmulas | Preservar fórmula y valor almacenado; comparar con el resultado esperado bajo regla confirmada. |
| Fusionar servicios o funciones distintos por un error ortográfico | Conservar texto fuente; mapear alias solo con aprobación. |
| Duplicar celebraciones o perder una asignación repetida | Mantener referencias de celda y revisar evento/fecha/función, no deduplicar solo por texto. |
| Tratar celdas vacías como ausencia | Mantenerlas como vacías/no conocidas hasta confirmar. |
| No poder auditar una corrección o importación | Guardar referencia de origen y registro de decisión/cambio. |
| Importación parcial o doble | Vista previa, ejecución transaccional, validación de servidor e idempotencia. |

## Estado

Esta estrategia es una propuesta para una etapa futura. No se ha ejecutado carga, normalización definitiva ni deduplicación. La confirmación humana de las ambigüedades precede al vínculo final de datos.
