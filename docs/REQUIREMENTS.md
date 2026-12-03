# Requisitos del sistema de coordinación de monaguillos

## Propósito y alcance

Reemplazar progresivamente el uso administrativo del Excel por una PWA multiplataforma para coordinar expedientes de monaguillos, sesiones de asistencia, evaluaciones, celebraciones, asignaciones litúrgicas, disponibilidad, servicios, consultas e historiales.

El libro actual es evidencia de procesos y ejemplos de datos; no limita el número de tipos de evaluación, sesiones, celebraciones, servicios, funciones ni asignaciones que podrá administrar el sistema. La hoja **INVENTARIO** está excluida del alcance.

Los requisitos sobre datos cuyo significado no se puede deducir del Excel quedan marcados como pendientes. No se asumirá que una marca de asistencia significa presente o ausente, ni se fusionarán automáticamente nombres abreviados con nombres completos.

## Procesos administrativos identificados

1. Mantener una lista/expediente de monaguillos y fechas de participación.
2. Administrar horarios habituales de misa por periodos de vigencia y conservar la disponibilidad como módulo distinto.
3. Definir y aplicar evaluaciones; registrar resultados individuales.
4. Planificar celebraciones, horarios, responsable/presidente litúrgico y tipo de equipo.
5. Asignar personas a funciones en celebraciones.
6. Registrar marcas por persona y sesión de asistencia.
7. Consultar información y conservar historial para reportes y seguimiento.
8. Administrar usuarios y auditar operaciones relevantes.

## Requisitos funcionales

### Expedientes de monaguillos

- **RF-01:** Crear, editar, consultar y mantener expedientes individuales de monaguillos.
- **RF-02:** Conservar el nombre original y permitir que un responsable revise nombres alternos, apodos y grafías. No unificar identidades por coincidencia aproximada.
- **RF-03:** Registrar y corregir la fecha de ingreso; conservar periodos de participación con fecha efectiva de baja y nuevas fechas de inicio al reactivar, sin sobrescribir periodos anteriores.
- **RF-04:** Consultar historial de cambios relevantes sin borrar información histórica necesaria para auditoría.
- **RF-05:** Minimizar los datos personales recopilados y restringir su acceso, especialmente porque algunos integrantes pueden ser menores.

### Horarios habituales de misa y disponibilidad

- **RF-06:** Administrar tipos configurables de servicio litúrgico habitual (por ejemplo, Credencia o Credencia/Cirial), independientes de los roles de celebraciones.
- **RF-07:** Registrar para cada monaguillo uno o varios horarios habituales por día, hora y tipo de servicio, con inicio y fin opcional de vigencia.
- **RF-08:** Crear periodos de horarios nuevos, conservar el periodo anterior, evitar solapamientos y permitir copiar horarios no modificados desde un periodo anterior.
- **RF-08a:** Mostrar horarios vigentes, anteriores, monaguillos sin horario y filtros por día, hora, tipo y estado; el expediente muestra el historial de periodos de horarios.
- **RF-08b:** Al dar de baja a un monaguillo, registrar una fecha efectiva y cerrar su periodo de participación y sus horarios activos. Al reactivarlo, iniciar otro periodo sin reabrir automáticamente horarios históricos.
- **RF-08c:** Administrar disponibilidad personal/excepciones en un proceso separado; no inferir disponibilidad a partir de horarios habituales de misa.
- **RF-09:** Registrar asignaciones de una persona a roles y puestos de una celebración. Mantenerlas separadas de los horarios habituales de misa.

### Asistencia

- **RF-10:** Crear, editar, consultar y cerrar sesiones de asistencia, con fecha, tipo y demás atributos configurables.
- **RF-11:** Administrar los tipos de sesión (los ejemplos dominical, entre semana y sabatino no son una lista cerrada).
- **RF-12:** Registrar por sesión una marca/valor por persona y conservar el valor original cuando su semántica no se conozca.
- **RF-13:** No convertir automáticamente celdas vacías, enteros, horas ni fracciones del Excel en presente/ausente. Los estados permitidos y sus equivalencias requieren confirmación y configuración.
- **RF-14:** Consultar el historial de marcas por persona y por sesión, incluyendo su fecha y tipo.

### Evaluaciones

- **RF-15:** Crear y administrar evaluaciones sin límite fijo ni tablas/pantallas separadas por cada número de evaluación.
- **RF-16:** Configurar tipos de evaluación, versión/instrumento, total de preguntas, escala y criterio de calificación cuando estos sean definidos.
- **RF-17:** Registrar las aplicaciones realizadas y los resultados por persona, permitiendo varios intentos sin sobrescribir resultados anteriores.
- **RF-18:** Conservar preguntas posibles, aciertos, calificación, fecha y otra información disponible; soportar puntajes fraccionarios si se confirma su uso.
- **RF-19:** Permitir consultar historiales y comparar resultados sin asumir que las evaluaciones con nombres similares comparten escala o instrumento.

### Celebraciones y asignaciones

- **RF-20:** Crear celebraciones de cualquier tipo mediante catálogos configurables, con fecha, hora, descripción y datos de responsables/equipo aplicables.
- **RF-21:** Administrar tipos de celebración, equipos y responsables sin depender de una lista codificada.
- **RF-22:** Registrar turnos y asignaciones de varias personas y funciones en una celebración; conservar las diferencias entre evento, servicio y función.
- **RF-23:** Permitir varias celebraciones en una misma fecha y evitar deduplicarlas solo por fecha o texto.
- **RF-24:** Consultar calendarios, roles asignados e historial por celebración, persona, función o tipo.

### Consulta, reportes, importación y administración

- **RF-25:** Buscar y consultar expedientes, asistencia, evaluaciones, celebraciones, disponibilidad, horarios habituales de misa e historial.
- **RF-26:** Generar reportes según filtros configurables de fecha, persona, sesión, evaluación, celebración, función y equipo.
- **RF-27:** Para la futura importación, conservar referencia a archivo/versión, hoja exacta, celda/rango/fila, columna, valor original, fórmula/formato y cualquier transformación o decisión humana.
- **RF-28:** Proporcionar revisión manual de identidades, marcas de asistencia, servicios, fechas y duplicados antes de consolidar relaciones.
- **RF-29:** Administrar cuentas, permisos y acceso a funciones/datos por usuario autorizado.
- **RF-30:** Registrar en auditoría las operaciones importantes y quién las realizó.

## Requisitos no funcionales y restricciones técnicas

### Arquitectura y despliegue

- **RNF-01:** Frontend con React, TypeScript y Vite; diseño responsive, mobile-first.
- **RNF-02:** Backend PHP 8.2 o superior, API REST con respuestas JSON y acceso a datos mediante PDO.
- **RNF-03:** Base de datos MariaDB con InnoDB, integridad referencial y transacciones donde corresponda.
- **RNF-04:** Compatible con hosting compartido NEUBOX. No asumir que hay Node.js persistente, servicios no verificados o tareas Cron disponibles en producción.
- **RNF-05:** Node.js se usa para desarrollo, dependencias y compilación del frontend; la aplicación publicada no depende de un servidor Node.js.
- **RNF-06:** Mantener una aplicación sencilla, comprensible y heredable. No usar microservicios, Docker, Kubernetes ni una arquitectura innecesariamente compleja.
- **RNF-07:** No contratar ni depender de servicios externos de pago sin autorización.

### PWA, dispositivos y conectividad

- **RNF-08:** Aplicación instalable desde el navegador en Android, iOS y computadoras, sin aplicaciones nativas independientes ni publicación en tiendas.
- **RNF-09:** Interfaz adaptable a teléfonos, tabletas y escritorio; utilizar HTTPS en producción.
- **RNF-10:** Incorporar funcionamiento offline progresivamente, considerando diferencias entre navegadores y plataformas.
- **RNF-11:** El servidor es la fuente oficial de datos. Las operaciones offline deben sincronizarse y los conflictos deben gestionarse explícitamente, sin sobrescribir silenciosamente cambios.

### Seguridad, integridad y continuidad

- **RNF-12:** Validar toda operación y permiso en backend; usar consultas preparadas y evitar exponer información a usuarios no autorizados.
- **RNF-13:** Proteger contraseñas y sesiones; utilizar cookies de sesión con atributos de seguridad apropiados, incluidos HttpOnly, Secure y SameSite cuando corresponda.
- **RNF-14:** Considerar protección contra CSRF, inyección SQL y fuerza bruta; nunca incluir secretos o credenciales en el código fuente.
- **RNF-15:** Mantener confidencialidad, integridad y disponibilidad, con auditoría y procedimientos de respaldo y recuperación.
- **RNF-16:** Evitar pérdida de historia administrativa importante; corregir datos con trazabilidad en vez de eliminar evidencia sin justificación.
- **RNF-17:** Informar errores y conflictos de forma explícita; no presentar como exitosa una operación que falló.
- **RNF-18:** Mantener documentación actualizada y verificar cambios con pruebas pertinentes antes de avanzar de etapa.

## Reglas de integridad derivadas del Excel

- Un registro de persona no se identifica únicamente por nombre visible; los nombres cortos y variantes necesitan resolución humana.
- El valor original y la referencia de origen se conservan cuando un dato se normaliza o corrige.
- La asistencia se modela inicialmente como una marca asociada a una sesión, no como booleano, hasta confirmar la semántica.
- Evaluaciones, sesiones, celebraciones, roles y tipos de servicio litúrgico son entidades configurables y extensibles; no deben limitarse a las filas/hojas actuales.
- Los horarios habituales de misa son periodos versionados, no asignaciones de celebraciones ni disponibilidad. La falta de horario se muestra como “Sin horario registrado”, nunca como ausencia.
- Una asignación histórica no se modifica retroactivamente al cambiar disponibilidad, servicio o catálogo.
- Fechas sin año, horas y fórmulas deben retener su representación de origen y no completarse o recalcularse sin una regla aprobada.

## Decisiones pendientes

Antes de diseñar el modelo de datos o implementar los procesos se requiere confirmar:

1. Qué representan INICIO/TERMINO y las tablas de disponibilidad de REGISTRO. El nuevo módulo de horarios de misa tiene una semántica definida por requerimiento y no se inferirá desde esas celdas del Excel.
2. Qué identificadores corresponden a los nombres abreviados, apodos y variantes ortográficas.
3. Qué significan los valores numéricos/fraccionarios y vacíos de Asistencias, y qué estados de asistencia se necesitan.
4. El año y la instancia de las fechas textuales en ROLL; el significado de equipos, credencial y funciones concatenadas. Los tipos de servicio litúrgico habituales y los roles de celebraciones permanecen separados.
5. La escala, criterios, fechas, versiones e intentos de cada evaluación.
6. Las reglas operativas sobre roles, asignaciones, cambios históricos, responsables y permisos.
7. Las reglas de sincronización offline y resolución de conflictos que requieren los coordinadores.

Estas decisiones no impiden conservar los datos fuente en una futura etapa de preparación, pero sí deben resolverse antes de asignarles significados o relaciones definitivas.
