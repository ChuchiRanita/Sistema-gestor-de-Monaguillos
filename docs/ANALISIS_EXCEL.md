# Análisis del Excel de coordinación de monaguillos

## Alcance y criterio

Se revisó `Copia de Expediente de monaguillos.xlsx` para describir las hojas **REGISTRO**, **EVALUACIÓN 1**, **EVALUACIÓN 2**, **ROLL** y **Asistencias**. La hoja **INVENTARIO** queda completamente excluida de este análisis y no se leyó su contenido. El nombre interno de la pestaña ROLL contiene un espacio final; se conserva como referencia de origen y aquí se presenta sin ese espacio.

Este documento describe lo que está escrito o representado en las hojas. Las inferencias sobre el significado de datos ambiguos se señalan como **pendientes de confirmación**. No se modificó ni importó información del libro.

El número y la disposición de las hojas reflejan el formato actual del Excel, no el límite funcional del sistema. La aplicación deberá permitir crear evaluaciones, sesiones de asistencia, celebraciones, roles y servicios desde sus catálogos y formularios, sin cambios de código.

## 1. Procesos representados por hoja

### REGISTRO

**Hechos observados**

- Hay una lista numerada del 1 al 23, con nombres y columnas **INICIO**, **TERMINO** y **SERVICIO**. Las fechas aparecen solo en algunas filas.
- En la misma hoja hay otra tabla de nombres y servicios. Incluye además columnas **Horario disponible** y **DIA**; hay valores como `sabado`, `domingo` y `lunes-viernes`, junto con horas numéricas almacenadas como fracciones de día.
- Hay una sección separada titulada **Domingo / Hora**, con nombres y horarios.
- Los servicios aparecen como texto libre, por ejemplo `credencia`, `credencia/naveta`, `credencia/incensario`, `credencia/cruz alta`, `credencia/cirial` y `credencia/misal`.
- Algunas fechas de inicio y término están guardadas como números de serie de Excel con formato de fecha. Ejemplos interpretables por ese formato: 13-ago-2023, 24-dic-2023, 08-ago-2025 y 17-nov-2025.
- El bloque principal ocupa aproximadamente **A5:F28**: el número está en A, el nombre en B y los valores de inicio, término y servicio en D:F. Contiene 23 renglones numerados.
- Un segundo bloque de registro está en **H5:O21**. Sus rótulos incluyen nombre, inicio, término, servicio, “Horario disponible”, “DIA” y “Domingo”; hay 15 nombres en H7:H21. La columna O contiene horas en algunos renglones, aunque el encabezado mostrado es “Domingo”.
- La sección **H24:I36** tiene el encabezado “Domingo / Hora” y 12 renglones con nombres y horas.
- El único cálculo con fórmula de esta hoja es **D15 = D16**; su valor almacenado es el serial `45151`. No se debe reemplazar la fórmula por una fecha supuesta sin conservar fórmula y valor originales.

**Proceso representado**

- Alta/listado de monaguillos y anotación de inicio o término.
- Registro de servicios o funciones que desempeña cada persona.
- Anotación de disponibilidad semanal y de horarios.

**Pendiente de confirmación**

- Si **INICIO** y **TERMINO** significan ingreso y baja de la coordinación, vigencia de un servicio u otro periodo.
- Si la segunda tabla expresa capacidades asignadas, servicios preferidos o servicios efectivamente realizados.
- Si **Horario disponible** es disponibilidad personal, horario de misa/sesión u otra cosa.
- Si los días son preferencias recurrentes, y cómo interpretar la fila **Domingo / Hora** respecto de la tabla anterior.
- No se identifica una regla que explique las filas sin fechas o la diferencia entre las dos listas.

### EVALUACIÓN 1

**Hechos observados**

- La hoja se titula “PRIMER EXAMEN DE EVALUCIÓN DE MONAGILLOS” (el texto del título contiene errores ortográficos).
- Una tabla relaciona **NOMBRE**, **PREGUNTAS**, **ACIERTOS** y **CALIFICACIÓN**.
- Hay 9 personas listadas, el total indicado es 30 preguntas y los aciertos incluyen fracciones (por ejemplo, 26.5).
- La calificación visible es compatible con una escala sobre 10; la primera fila contiene una fórmula equivalente a `aciertos * 10 / preguntas`. Las demás calificaciones están guardadas como valores.
- No se observa fecha del examen, detalle de preguntas, versión del instrumento ni criterios de evaluación.
- La tabla ocupa **B2:F12**; los campos son nombre (B), preguntas (D), aciertos (E) y calificación (F). Tiene 9 resultados en las filas 4:12.
- **F4** contiene la fórmula `E4*(10)/D4` y un valor almacenado de `8.833333333`; F5:F12 son valores numéricos, no fórmulas.

**Proceso representado**

- Registro de resultados de una evaluación individual y cálculo/almacenamiento de una calificación.

**Pendiente de confirmación**

- Si las preguntas parciales son puntaje fraccionario deliberado.
- Si todas las evaluaciones usan escala de 10 y la misma fórmula de calificación.
- Si esta evaluación tiene fecha, intentos, temario, evaluador o aprobación/reprobación que deban conservarse.

### EVALUACIÓN 2

**Hechos observados**

- La hoja se titula “SEGUNDO EXAMEN DE EVALUCIÓN DE MONAGUILLOS”.
- Tiene las mismas columnas que EVALUACIÓN 1: **NOMBRE**, **PREGUNTAS**, **ACIERTOS** y **CALIFICACIÓN**.
- Hay 10 personas listadas; el total es 15 preguntas y los aciertos observados son enteros.
- La primera fila tiene una fórmula equivalente a `aciertos * 10 / preguntas`; las demás calificaciones están guardadas como valores.
- Tampoco se observa fecha, contenido del examen ni criterio de aprobación.
- La tabla ocupa **B2:F13**, con 10 resultados en las filas 4:13 y los mismos campos que la primera evaluación.
- **F4** contiene `E4*(10)/D4` y el valor almacenado `1.333333333`; F5:F13 son valores numéricos, no fórmulas.

**Proceso representado**

- Registro de otra evaluación individual. La existencia de dos hojas no determina cuántas evaluaciones admite el sistema.

**Pendiente de confirmación**

- Si “1” y “2” indican secuencia, nivel o instrumentos distintos.
- Si las evaluaciones deben ser repetibles y conservar varios intentos por persona.
- Si las diferencias en preguntas totales reflejan dificultad, ponderación o una versión distinta.

### ROLL

**Hechos observados**

- La hoja combina varias tablas de programación y asignación:
  - Fechas, horas, padre y tipo de equipo para celebraciones patronales.
  - Bloques para Domingo de Ramos, Jueves Santo, Sábado Santo y Viernes Santo, con campos de personal, credencial/función y hora.
  - Otra sección de Fiesta Patronal con fecha, hora, padre, equipo, personal, credencial y hora.
- Hay fechas escritas como texto, por ejemplo del 10 al 19 de noviembre, pero no se indica el año.
- Entre las descripciones aparecen “primeras comuniones”, “Santa Cecilia” y “matrimonios”, incluso dos anotaciones distintas para el 17 de noviembre.
- Las horas se almacenan como fracciones de día de Excel. Ejemplos equivalentes son 08:00, 09:30, 11:00, 17:45, 18:00, 19:00 y 20:00.
- Los campos **PADRE** y **EQUIPO** contienen nombres y valores como “Equipo solemne” y “Equipo ordinario”.
- Las funciones aparecen a veces concatenadas al nombre con guion, por ejemplo `DENISSE-INSENSARIO` o `KATIA-CRUZ`; en otros renglones, personal y credencial ocupan columnas separadas.
- Se observan variantes de escritura como `INSENSARIO`/`INCENSARIO`, `CREDENCIA`/`CREDENCIAL`, y los títulos con “MANIGULLOS” además de “MONAGUILLOS”.
- La tabla inicial **B2:F14** registra 11 renglones de fechas del 10 al 19 de noviembre; el 17 aparece dos veces con descripciones distintas. Los bloques de turnos ocupan H:J, L:N y P:R, con columnas de personal, credencial y hora.
- Desde la fila 18 hay más bloques: **C18:E25** (personal/credencial/hora), **H20:L32** (fecha/hora/padre/equipo) y **N20:P29** (personal/credencial/hora).
- Las seis fórmulas de la hoja son **J5=J4**, **N5=N4**, **R5=R4**, **J11=J10**, **E21=E20** y **P23=P22**. Sus valores almacenados se deben conservar junto con la fórmula de origen.

**Proceso representado**

- Planificación de celebraciones, asignación de responsables (incluido sacerdote/padre), selección de equipo y programación de personas en funciones litúrgicas con horarios.

**Pendiente de confirmación**

- El año y, en algunos casos, la fecha completa de las celebraciones.
- Si cada tabla es un evento concreto, una plantilla anual o una propuesta de turnos.
- El significado exacto de **EQUIPO**, “ordinario” y “solemne”, y la relación entre equipo y función individual.
- Si “credencial” es el nombre de una función, un objeto litúrgico u otro dato.
- Si los nombres en mayúsculas o abreviados identifican personas, roles o la combinación de ambos.
- La relación entre las secciones repetidas de Fiesta Patronal y si hay datos duplicados deliberadamente.

### Asistencias

**Hechos observados**

- La hoja incluye una tabla **REGISTRO DOMINICALES** con 19 nombres y 16 encabezados de fecha semanales: del 12-jul-2026 al 25-oct-2026.
- También aparecen secciones **REGISTRO ENTRE SEMANA** y **REGISTRO SABATINO**. En sus encabezados visibles solo aparece la fecha 12-jul-2026; hay además un segundo bloque sabatino repetido/fragmentario con esa misma fecha.
- Los encabezados de tabla sin nombre se muestran como `Columna1`, `Columna2`, etc.
- En las celdas hay espacios vacíos, números enteros como 8 y 11 y fracciones como `0.395833...` y `0.4375`. La fracción 0.395833... equivale a 09:30 si se interpreta como hora.
- En una parte de las celdas las fracciones tienen formato de hora; en otras tienen formato general. Por lo tanto, el formato de celda no aclara uniformemente el significado.
- Los renglones de algunas personas no tienen valores para ninguna o para varias fechas.
- El bloque dominical está en **B2:R22**: 19 renglones de personas, 16 fechas semanales en C3:R3 y 164 celdas no vacías entre las 304 posibles marcas. No tiene fórmulas.
- Las otras secciones visibles son **B25:R46** (entre semana; 19 personas, una fecha en C27), **B49:R70** (sabatino; 19 personas, una fecha en C51) y **B72:R94** (otro bloque sabatino, repetido/fragmentario; 19 nombres, una fecha en C75). En estas tres secciones los valores aparecen únicamente bajo esa primera fecha; el resto de las fechas/columnas está vacío.
- En el bloque dominical los valores numéricos no vacíos aparecen así: `8` (46), `9` (2), `10` (2), `11` (47), `12` (1), `13` (1), `14` (1), `0.3958333333333333` (55), `0.4375` (3), `0.479166666666667` (3) y `0.520833333333333` (3). Son conteos de valores observados, no categorías interpretadas.
- Las fechas de encabezado dominical son celdas numéricas con formato de fecha (seriales 46215 a 46320); las celdas de las otras secciones repiten el serial 46215. Las tres últimas fracciones del bloque dominical pueden leerse como 10:30, 11:30 y 12:30 si se tratan como hora, pero esa interpretación no está confirmada.

**Proceso representado**

- Registro por persona y fecha, separado al menos en sesiones dominicales, entre semana y sabatinas.

**Pendiente de confirmación**

- Si 8 y 11 son horas, códigos, conteos u otra marca; no son valores inequívocos de asistencia.
- Si las fracciones representan hora de llegada, hora de sesión u otro dato.
- Si una celda vacía significa ausencia, falta de captura, sesión cancelada o que la persona no estaba inscrita.
- Si las fechas del encabezado dominical son sesiones realizadas o fechas planificadas.
- Si la fecha repetida 12-jul-2026 en tablas entre semana/sabatinas es un dato correcto, una plantilla sin actualizar o un error.
- Si el bloque sabatino repetido es un duplicado, un registro independiente o una plantilla incompleta.
- Si las secuencias de fracciones 0.4375, 0.479166... y 0.520833... representan horas (sus equivalentes son 10:30, 11:30 y 12:30) o datos de otra clase.

## 2. Expedientes, registros históricos y catálogos

### Datos que conviene modelar como expediente

- **Monaguillo/persona:** nombre completo preferido, variantes o alias identificados, estado de participación y datos de contacto que se acuerden recopilar posteriormente. El libro no contiene suficientes datos para inferir identidad a partir de un nombre corto.
- **Vigencia/participación:** fechas de inicio y término observadas en REGISTRO, conservando el tipo de periodo pendiente de confirmar.
- **Disponibilidad:** días y horarios asociados a una persona, si se confirma que son disponibilidades vigentes. Debe poder actualizarse sin sobrescribir asignaciones históricas.
- **Funciones o capacidades:** servicios que una persona puede desempeñar, solo después de confirmar si la columna describe capacidad o historial.

### Datos que conviene conservar como registros históricos

- **Evaluación realizada:** persona, evaluación configurable, fecha (si se obtiene), preguntas posibles, aciertos, calificación, escala y versión/criterio. Conservar intentos y resultados, no solo el último valor.
- **Sesión de asistencia:** fecha, tipo de sesión configurable (por ejemplo, dominical, entre semana o sabatina) y un registro por persona. El valor observado debe retenerse sin convertirlo a presente/ausente hasta aclarar su semántica.
- **Celebración y programación:** fecha y hora, tipo de celebración, sacerdote/padre, equipo y notas o descripción.
- **Asignación litúrgica:** persona, celebración, función y hora/turno asignado. Una asignación debe ser histórica aunque después cambien el catálogo de funciones o el expediente de la persona.
- **Cambios relevantes:** mantener trazabilidad de correcciones futuras a nombres, fechas y asignaciones, sin eliminar el dato anterior cuando sea necesario auditarlo.

### Catálogos configurables

Crear y administrar desde la aplicación, sin valores fijados en código:

- Tipos y nombres de evaluaciones, instrumentos/versiones, total de preguntas y escalas o criterios de calificación.
- Tipos de sesión de asistencia, sus fechas y, una vez aclarado, los estados/marcas de asistencia.
- Tipos de celebración y nombres de festividades o eventos especiales.
- Funciones litúrgicas/servicios (por ejemplo, credencia, naveta, incensario, misal, cruz, cruz alta, cirial, báculo y mitra), con nombres normalizados y alias de captura si se requieren.
- Tipos de equipo (por ejemplo, ordinario y solemne), sacerdotes/padres y horarios.
- Días de disponibilidad y cualquier regla de horario que se confirme.

La lista anterior es inicial y se basa en los valores encontrados; no debe limitar las opciones futuras.

## 3. Relaciones entre registros

Relaciones de diseño sugeridas, sujetas a validar los significados pendientes:

- **Persona 1—N evaluaciones realizadas**; cada resultado corresponde a una persona y a una definición/version de evaluación.
- **Evaluación 1—N resultados por persona**, permitiendo intentos o convocatorias distintas.
- **Sesión de asistencia 1—N marcas de asistencia**, cada marca enlazada a una persona. Una persona puede tener muchas marcas a lo largo del tiempo.
- **Celebración 1—N asignaciones**; cada asignación enlaza una persona con una función/servicio y opcionalmente un horario o turno.
- **Persona N—M funciones/servicios** para capacidades vigentes, si se confirma que REGISTRO guarda competencias; mantenerlas separadas de las asignaciones históricas.
- **Persona 1—N disponibilidades**, con día, intervalo horario y vigencia si corresponde.
- **Celebración N—1 tipo de celebración y N—1 equipo**, cuando aplique; sacerdote/padre puede ser una relación configurable y no texto libre.
- Usar identificadores internos para relacionar datos. Los nombres escritos en el libro no son claves fiables para vincular automáticamente registros.

## 4. Repeticiones e inconsistencias observadas

- Los nombres aparecen con distinto nivel de detalle: nombres completos, nombres de pila, diminutivos y apodos. Ejemplos: `Regina`/`Regi`, `Yamilet`/`Yami`, `Richar`/`Richi` y `Magaly`/`Magly`. `Lupita`, `Lili`, `Dani` y `Viki` también aparecen en tablas de asignaciones. No se debe fusionarlos automáticamente.
- Hay nombres completos con diferencias de grafía o espacios, como `HERNANDEZRAMIREZ` sin separación y `REDENDIZ` en el apellido de Katia. Se observan espacios finales y dobles espacios.
- `MAITE ARREOLA VIRGEN` y `MAYTE RESENDIZ HERNANDEZ` son dos nombres completos distintos; no deben normalizarse como una sola persona por la similitud de los nombres.
- Las funciones están escritas con variantes y errores tipográficos (`INSENSARIO`/`INCENSARIO`, `CREDENCIA`/`CREDENCIAL`), y a veces concatenadas con el nombre.
- Evaluación 1 y Evaluación 2 tienen totales de preguntas diferentes (30 y 15), distinta cantidad de filas de personas (9 y 10) y no comparten exactamente la misma lista. Esto puede ser deliberado y no implica error por sí solo.
- En ROLL, fechas con el mismo día pero diferente descripción pueden corresponder a eventos separados; también hay bloques de Fiesta Patronal y un bloque sabatino repetido. Confirmar antes de deduplicar.
- En Asistencias se repite el listado de personas en diferentes bloques; las sesiones entre semana y sabatinas tienen una fecha coincidente con una fecha dominical, y falta el resto de fechas de esas series.
- Las celdas vacías y los números/fracciones sin significado establecido pueden perder información si se importan como asistencia binaria.
- Varias fechas están serializadas en Excel; las fechas de ROLL son texto sin año. No deben completarse años por suposición.

## 5. Confirmaciones necesarias antes de importar

1. Identidad de las personas registradas con nombre corto, apodo o grafía inconsistente; autorizar cada vínculo con el expediente correcto.
2. Significado de INICIO/TERMINO, SERVICIO, Horario disponible, DIA y de la tabla Domingo/Hora.
3. Significado de cada valor de asistencia (incluidos 8, 11, fracciones y celdas vacías), y si los seriales/horas son asistencia o puntualidad.
4. Año y fecha real de cada evento de ROLL, y si las fechas sin año deben asociarse a una edición concreta.
5. Si “credencia/credencial” es una función; catálogo y denominación oficial de los servicios, cargos y equipos.
6. Interpretación de padre, equipo solemne/ordinario, las dos entradas del 17 de noviembre y los bloques repetidos de celebraciones.
7. Fechas, escalas, reglas de calificación y política de intentos para las evaluaciones.
8. Si los registros de disponibilidad son preferencias, capacidad o programación vigente, y cómo se actualizan con el tiempo.

Hasta resolver estos puntos, el modelo debe permitir conservar el valor original y marcarlo como no interpretado, sin inventar equivalencias ni cambiar datos históricos.
