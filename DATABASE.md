# Modelo relacional y esquema implementado

## Propósito y principios

Este documento describe el modelo relacional y las migraciones actuales. `database/migrations/202612020001_create_initial_schema.sql` crea el esquema inicial; las migraciones `202612020002` a `202612020004` agregan permisos, revocación de sesiones y limitación de intentos de login. `202612020005_add_monaguillo_profiles.sql` agrega los datos del expediente y permisos específicos del módulo. Las migraciones `202612020006` y `202612020007` amplían asistencias y evaluaciones; `202612030001_expand_celebration_assignments.sql` amplía celebraciones, cupos, asignaciones y permisos; `202612030002_add_mass_schedule_periods.sql` agrega periodos de horarios habituales de misa y periodos de participación; `202612030006_add_backup_permission.sql` y `202612030007_repair_backup_permission_seed.sql` establecen el permiso de respaldos y su asignación únicamente al Administrador. `backend/bin/migrate.php` registra y aplica migraciones. No se han importado datos del Excel.

Principios:

- Identificadores estables (UUID) y claves foráneas para las relaciones del dominio.
- MariaDB/InnoDB, `utf8mb4`, índices en claves foráneas y campos de consulta; transacciones para operaciones relacionadas.
- Tablas comunes y tipos de catálogo administrables; sin tablas `evaluation_1`, `evaluation_2`, etc. ni tablas por festividad.
- Separar tipos litúrgicos de horarios habituales, disponibilidad personal y roles/asignaciones de celebraciones.
- Conservar resultados, asignaciones y marcas históricas; usar bajas lógicas/estado activo en lugar de borrar registros referenciados.
- Fechas de creación/actualización en UTC para registros modificables. Las fechas y horas de eventos son hora civil local, con zona horaria de aplicación por confirmar.
- Los datos fuente del Excel no son claves de identidad. Las uniones de personas o catálogos requieren resolución cuando son ambiguas.
- Los IDs de entidades son `CHAR(36)` con juego de caracteres ASCII y collation binaria. `role_permissions` usa una clave primaria compuesta; `schema_migrations` es infraestructura interna.

## Migraciones y motores

- `schema_migrations` registra el nombre de archivo, SHA-256 y fecha de ejecución. Los archivos se ordenan lexicográficamente por el prefijo `YYYYMMDDNNNN`.
- `php backend/bin/migrate.php status` consulta el estado y detecta migraciones pendientes, archivos aplicados modificados e historial desconocido. `php backend/bin/migrate.php migrate` aplica únicamente las pendientes.
- El ejecutor rechaza cambios de checksum en migraciones aplicadas y no permite saltos en el orden. Las futuras migraciones deben ser nuevas; no se reescriben migraciones ejecutadas.
- Las migraciones SQL actuales separan sentencias con `;`; para conservar el ejecutor sencillo, no incluyas punto y coma dentro de literales ni bloques procedurales.
- La migración `202612020005` se aplicó en MySQL 8.4.3. Para que el `ALTER TABLE` sea compatible tanto con MySQL como con MariaDB, las columnas e índice se agregan en una sola sentencia sin `IF NOT EXISTS`; el registro de migración evita volver a ejecutarla después de aplicarse. Las inserciones de permisos usan `INSERT IGNORE`.
- Las tablas se crean con `InnoDB`, `utf8mb4` y `utf8mb4_unicode_ci`. Los campos JSON conceptuales (`before_data`, `after_data`, parámetros/resúmenes) se guardan como texto para evitar tipos propietarios.
- El entorno local inspeccionado tiene **MySQL Community Server 8.4.3**, no MariaDB; las migraciones aparecen al día. PHP 8.3.37 tiene `PDO` y `pdo_mysql`. NEUBOX confirmó MariaDB 11.4.13, pero no se ha probado allí el esquema.
- La migración usa sintaxis común a MySQL 8 y MariaDB (incluyendo `CHAR(36)`, `LONGTEXT`, fechas estándar y restricciones InnoDB); evita `JSON` nativo, collations exclusivas, funciones/columnas generadas y características específicas de MySQL. La compatibilidad con MariaDB 11.4.13 requiere prueba directa antes del despliegue.
- MySQL y MariaDB realizan commits implícitos en DDL. Por ello la creación de tablas no puede ser atómica en una sola transacción: cada sentencia DDL se ejecuta y el registro de migración se añade al final. Las migraciones compuestas solo por sentencias transaccionales sí se envuelven en una transacción. Si una ejecución DDL falla a mitad, se corrige la causa y se vuelve a ejecutar; las tablas usan `IF NOT EXISTS` para permitir completar una creación parcial.
- La migración inicial precarga únicamente los tres roles documentados (Administrador, Coordinador y Consulta) con IDs estables. La migración `202612020002` agrega los permisos y relaciones incluidos en `SECURITY.md`; no crea usuarios. El primer Administrador se crea mediante el comando CLI descrito en `README.md`.
- La migración `202612020003` agrega `users.auth_version`, que invalida sesiones tras cambios en estado, rol o contraseña.
- La migración `202612020004` agrega `auth_login_attempts` para bloquear intentos repetidos sin almacenar nombres de usuario o IP en claro.
- La migración `202612030001` se aplicó localmente. Agrega snapshots y responsables a celebraciones/asignaciones, crea `celebration_role_requirements` y carga permisos granulares. La compatibilidad con MariaDB 11.4.13 sigue pendiente de validación directa.
- La migración `202612030002` se aplicó localmente contra MySQL Community Server 8.4.3 y el estado quedó actualizado. Reutiliza el catálogo `services` y `monaguillo_services`, crea las dos tablas de periodos y asigna los permisos de lectura/gestión. La compatibilidad con MariaDB 11.4.13 sigue pendiente de validación directa.
- La migración `202612030003` se aplicó localmente y crea `coordination_settings` para guardar el nombre institucional opcional. No carga un nombre predeterminado; la fila se crea al guardar el primer valor. La compatibilidad con MariaDB 11.4.13 sigue pendiente de validación directa.
- La migración `202612030006` intentó registrar `backups.manage` con un ID ya utilizado por `monaguillos.create`; `202612030007` lo registra con un ID libre y asegura su asignación solo al rol Administrador. No se crea una tabla de respaldos: los archivos y manifiestos permanecen en almacenamiento privado, y las acciones se registran en `audit_log`.

El diagnóstico `GET /api/health/database` informa `backend`, `database` y `migrations_up_to_date`. Requiere el secreto `DIAGNOSTICS_TOKEN` en el encabezado `X-Diagnostics-Token`; respuestas y logs no exponen credenciales ni detalles internos.

## Relaciones principales

```text
roles ──< users
roles ──< role_permissions >── permissions

monaguillos ──< monaguillo_participation_periods
monaguillos ──< monaguillo_services >── services
mass_schedule_periods ──< monaguillo_services
monaguillos ──< availability

attendance_session_types ──< attendance_sessions ──< attendance_records >── monaguillos
attendance_mark_types ───────────────────────────────┘ (opcional hasta acordar semántica)

evaluation_types ──< evaluation_templates ──< evaluation_template_versions
                                                │
                                                └──< evaluation_applications ──< evaluation_results >── monaguillos

celebration_types ──< celebrations >── teams (opcional)
                           │
                           └──< celebration_assignments >── monaguillos
                                      │
                                      └── liturgical_roles

import_batches ──< import_source_entries ──< registros de dominio importados
users ──< audit_log
users ──< sync_operations
```

Los códigos actuales de `attendance_mark_types` definen los estados para nuevas sesiones del sistema y no interpretan los valores del Excel. Las marcas antiguas sin código o con `raw_value` no se asocian automáticamente a esos estados.

## Tablas implementadas

Los nombres son los usados en la migración inicial. Los campos `id` son UUID `CHAR(36)`; las tablas mutables tienen `created_at` y `updated_at`, salvo tablas de historial inmutable que usan su fecha de ocurrencia. Los catálogos referenciados usan `is_active`/`archived_at`, no borrado físico.

### Usuarios y permisos

| Tabla | Campos importantes y propósito |
|---|---|
| `users` | `id`, `username` único, `password_hash`, `role_id`, `is_active`, `auth_version`, `last_login_at`, `created_at`, `updated_at`. Máximo de cinco cuentas activas. La aplicación lo valida al crear/activar dentro de una operación serializada para evitar altas concurrentes que excedan el límite. `auth_version` cambia al modificar rol, estado o contraseña y al actualizar un hash obsoleto; toda sesión guarda la versión observada al autenticar. |
| `roles` | `id`, `code` único, `name`, `is_active`. Datos iniciales: Administrador, Coordinador y Consulta. |
| `permissions` | `id`, `code` único, `description`. Las migraciones `202612020002` y `202612020005` registran los permisos generales y específicos de expedientes descritos en [SECURITY.md](./SECURITY.md). |
| `role_permissions` | `role_id`, `permission_id`; clave única compuesta. La migración de permisos asigna todos al Administrador; al Coordinador, permisos de lectura/gestión operativa y catálogos; a Consulta, solo lectura de expedientes, asistencia, evaluaciones, celebraciones y horarios habituales. |
| `coordination_settings` | Fila opcional con `id` fijo `1`, `organization_name` y `updated_at`. No contiene valores precargados ni información sensible. |
| `auth_login_attempts` | `login_key` SHA-256 único del par usuario/IP, `failed_attempts`, `last_failed_at`, `locked_until`, `updated_at`. No guarda usuario ni dirección IP en claro. Tras cinco fallos bloquea el par 15 minutos; filas antiguas se eliminan gradualmente, sin Cron. |

No hay registro público. El Administrador crea, desactiva y asigna cuentas. La política exacta por rol se especifica en [SECURITY.md](./SECURITY.md).

Las sesiones se almacenan del lado del servidor de PHP. No se persisten contraseñas, tokens CSRF ni IDs de sesión en tablas de la aplicación.

### Expedientes, horarios habituales y disponibilidad

| Tabla | Campos importantes y propósito |
|---|---|
| `monaguillos` | `id`, `full_name`, `first_name`, `last_name`, `birth_date` opcional, `entry_date`, `guardian_name` y `guardian_phone` opcionales, `notes`, `photo_key` y `photo_mime` opcionales, `display_name` opcional, `status`, `archived_at`, marcas de tiempo. `first_name`, `last_name` y los datos del expediente se agregaron por la migración `202612020005`; los nombres separados se usan para la búsqueda y ordenamiento, mientras `full_name` se mantiene por compatibilidad con relaciones existentes. No incluye domicilio, CURP ni documentos de identidad. |
| `person_name_variants` | `id`, `monaguillo_id`, `name_as_recorded`, `source_entry_id` opcional, `confirmed_by`, `confirmed_at`. Solo para variantes/apodos cuya relación con la persona haya sido confirmada; una cadena sin resolver permanece como dato de importación pendiente. |
| `services` | `id`, `name`, `description`, `is_active`, marcas de tiempo. Catálogo configurable de tipos de servicio litúrgico habitual (por ejemplo, Credencia); no es el catálogo de roles de celebraciones. |
| `monaguillo_services` | `id`, `monaguillo_id`, `service_id`, `period_id`, `weekday` ISO (1=lunes a 7=domingo), `service_time`, `service_name_snapshot`, `valid_from`, `valid_to`, `status`, responsables y `source_entry_id` opcional. Cada fila es un horario de un monaguillo dentro de un periodo; una clave única impide duplicar servicio/día/hora/persona en el mismo periodo. |
| `mass_schedule_periods` | `id`, `valid_from`, `valid_to` opcional, `copy_from_period_id`, `created_by` y marcas de tiempo. Cada versión global de horarios conserva su intervalo y el periodo del que se copiaron los horarios. Los periodos se crean cronológicamente; al iniciar uno nuevo se cierra el anterior el día previo, si seguía vigente. Sus fechas pueden editarse sin solaparse con otros periodos; solo se puede eliminar un periodo sin horarios ni periodos dependientes. |
| `monaguillo_participation_periods` | `id`, `monaguillo_id`, `start_date`, `end_date` opcional, `current_period_key` único para el periodo actual, responsables y marcas de tiempo. Conserva los periodos de ingreso/baja y reactivación; los registros heredados sin fecha de baja conocida permanecen con fin desconocido. |
| `availability` | `id`, `monaguillo_id`, `weekday`, `start_time`, `end_time`, `valid_from`, `valid_to`, `is_active`, `source_entry_id` opcional, marcas de tiempo. `weekday` se almacena como entero ISO (1=lunes a 7=domingo); no cargar los datos de REGISTRO aquí hasta confirmar su semántica. |

Las fechas de **INICIO/TERMINO** de REGISTRO no se asignarán a `valid_from/valid_to` hasta que la coordinación confirme qué periodo representan. Si tienen un significado distinto, se deberá modelar ese significado, no reutilizar esos campos por conveniencia. Los horarios habituales implementados proceden de captura manual, no de una importación del libro.

### Asistencia

| Tabla | Campos importantes y propósito |
|---|---|
| `attendance_session_types` | `id`, `name`, `is_active`, marcas de tiempo. Tipos agregables desde la aplicación (dominical, entre semana y sabatino son ejemplos). |
| `attendance_sessions` | `id`, `session_type_id`, `session_date`, `start_time` opcional, `title`/`notes`, `status` (`open`/`closed`), `closed_by`/`closed_at`, `created_by`, `version`, marcas de tiempo y `archived_at` opcional. Una sesión concreta; varias actividades pueden ocurrir en la misma fecha. |
| `attendance_mark_types` | `id`, `name`, `code` estable, `is_active`, `description`, marcas de tiempo. La migración `202612020006_expand_attendance_workflow.sql` carga `pending`, `present`, `absent` y `justified`; Pendiente no representa ausencia. |
| `attendance_records` | `id`, `session_id`, `monaguillo_id`, `mark_type_id` nullable, `raw_value` nullable, `observation` opcional, `recorded_by`/`recorded_at`, `source_entry_id` opcional, `version`, marcas de tiempo. Una marca por persona/sesión con unicidad `(session_id, monaguillo_id)`. `raw_value` preexistente se conserva y no se interpreta. |

Al crear una sesión se registra una instantánea explícita de los monaguillos activos como Pendiente. Las altas posteriores no se agregan automáticamente; un operador con permiso las agrega explícitamente. Las marcas históricas sin tipo permanecen sin clasificar y no se convierten en Pendiente. Los cambios de marca y de sesión se registran en `audit_log`.

El porcentaje se calcula como `presentes / (presentes + ausentes + justificados) × 100`; los pendientes y los registros sin clasificar se excluyen. Si el denominador es cero, la API devuelve `null`. El esquema permite una sola marca por monaguillo y sesión; si se necesitara marcar varias partes/horarios independientes dentro de una actividad, se requeriría modelar segmentos.

### Evaluaciones

| Tabla | Campos importantes y propósito |
|---|---|
| `evaluation_types` | `id`, `name`, `description`, `is_active`, marcas de tiempo. Clasificación configurable. |
| `evaluation_templates` | `id`, `evaluation_type_id`, `name`, `description`, `is_active`, marcas de tiempo. Identidad estable de una plantilla reutilizable. |
| `evaluation_template_versions` | `id`, `template_id`, `version_number`, snapshot de nombre/descripción/tipo, `criteria_json`, `questions_possible`, `max_score`, `scoring_method`/parámetros declarativos, `created_at`. Cada guardado de plantilla crea una nueva versión con criterios ordenados y tipos de respuesta; no ejecutar fórmulas arbitrarias almacenadas como código. |
| `evaluation_applications` | `id`, `template_version_id`, `application_date`, `title`/`notes`, `status` (`open`/`closed`), `closed_by`/`closed_at`, `created_by`, `version`, marcas de tiempo y `archived_at` opcional. Aplicación concreta de una versión; el cierre bloquea edición normal. |
| `evaluation_results` | Una fila por `(application_id, monaguillo_id)` explícitamente inscrito; conserva `answers_json`, `score`, observación individual, `evaluated_by`/`evaluated_at`, campos heredados de puntuación, `source_entry_id`, `version` y marcas de tiempo. Un nuevo intento se registra en otra aplicación. |

Las versiones y aplicaciones conservan snapshots; editar o desactivar una plantilla o tipo no cambia los resultados ya registrados. La estructura de criterios admite respuestas numéricas con máximo, Cumple/No cumple, escalas configurables con o sin puntos y texto cualitativo. El backend valida cada respuesta según el snapshot. La calificación total solo existe si la plantilla incluye criterios puntuables y se capturaron todos; criterios cualitativos o escalas sin puntuación no se convierten en números. Las estadísticas y comparaciones se agrupan por la misma versión.

Al crear una aplicación se insertan filas de resultado vacías para los participantes activos que el operador seleccionó explícitamente. Las altas posteriores requieren una acción explícita; no se añaden monaguillos retroactivamente. Las aplicaciones y plantillas no se borran físicamente. El campo `observation` y las respuestas de criterios cualitativos solo se exponen o modifican con `evaluations.read_observations`; el resto de respuestas y puntuaciones requieren lectura de evaluaciones.

### Celebraciones, equipos, funciones y asignaciones

| Tabla | Campos importantes y propósito |
|---|---|
| `celebration_types` | `id`, `name`, `description`, `is_active`, marcas de tiempo. Catálogo configurable de tipos de celebración. |
| `teams` | `id`, `name`, `description`, `is_active`, marcas de tiempo. Catálogo opcional para conceptos como ordinario/solemne, pendiente de validación. |
| `celebrations` | `id`, `celebration_type_id`, `celebration_type_name_snapshot`, `team_id` nullable, `title`, `event_date`, `start_time`, `end_time` nullable, `officiant_name` opcional como texto literal del campo PADRE, `notes`, `status` (`scheduled`, `completed`, `cancelled`), `created_by`, `updated_by`, `canceled_by`, `version`, `source_entry_id` opcional, marcas de tiempo y `archived_at`. Una instancia concreta; fechas iguales no implican duplicidad. Los snapshots y actores históricos no dependen de cambios posteriores al catálogo. |
| `liturgical_roles` | `id`, `name`, `description`, `is_active`, marcas de tiempo. Catálogo configurable de funciones para asignaciones; no se fuerza su equivalencia con `services`. |
| `celebration_role_requirements` | `id`, `celebration_id`, `liturgical_role_id`, `role_name_snapshot`, `required_count`, marcas de tiempo. Define el número de puestos de un rol requerido en una celebración; unicidad por evento y rol. |
| `celebration_assignments` | `id`, `celebration_id`, `monaguillo_id`, `liturgical_role_id`, `position_number`, `assignment_type` (`titular`/`suplente`), `active_assignment_key`, `role_name_snapshot`, `monaguillo_name_snapshot`, `assigned_by`, `updated_by`, `notes`, `source_entry_id` opcional, `version`, marcas de tiempo y `archived_at`. Enlaza persona, evento, rol y puesto; los retiros son lógicos. |

Se mantienen separados `services` (tipo de servicio litúrgico de un horario habitual) y `liturgical_roles` (función en una asignación histórica de celebración). Los horarios habituales no crean ni actualizan asignaciones de celebraciones.

Cada puesto requerido cuenta con una asignación titular posible y, si se registra, una suplencia. Los suplentes no satisfacen el cupo titular ni reducen el conteo de vacantes. Una persona no puede ocupar como titular y suplente el mismo puesto. Asignarla a otro puesto, incluso del mismo rol, requiere confirmación explícita. Solo se asignan monaguillos activos y solo se modifican asignaciones mientras el evento está programado. La desactivación de tipos y roles conserva los nombres guardados en snapshots.

Las fechas de ROLL sin año se conservan como texto de origen hasta aclararlas. Para fechas futuras del sistema, se usa fecha y hora local de la celebración; la zona horaria de la coordinación debe configurarse antes de conversiones UTC.

### Auditoría, importación y sincronización

| Tabla | Campos importantes y propósito |
|---|---|
| `audit_log` | `id`, `actor_user_id` nullable, `module`, `action`, `result`, `entity_type`, `entity_id`, `occurred_at`, `before_data`/`after_data` mínimos. Los registros representan operaciones exitosas y se escriben en la misma transacción del cambio; la consulta web no devuelve los valores internos. La aplicación no expone operaciones API para editarlos o eliminarlos. `entity_type` + `entity_id` no tiene FK polimórfica; se conserva como referencia de auditoría, mientras `actor_user_id` sí referencia a `users`. |
| `import_batches` | `id`, `file_name`, `file_sha256`, `started_by`, `status`, `created_at`, `updated_at`, `completed_at`, resumen. Una versión exacta de fuente por lote. |
| `import_source_entries` | `id`, `batch_id`, `sheet_name` exacto, `cell_reference`, `source_column`, `raw_value`, `raw_formula`, `number_format`, `proposed_value`, `review_status`, `reviewed_by`, `reviewed_at`, `decision_notes`, marcas de tiempo. Retiene trazabilidad incluso si la fila queda sin vincular. Los registros de dominio importados pueden referenciarla mediante `source_entry_id` nullable. |
| `sync_operations` | UUID de operación único, `user_id`, `payload_hash`, `received_at`, `processed_at`, `status`/`result_code`, `updated_at`. Recibo idempotente para no aplicar dos veces la misma operación; no hace falta guardar una segunda copia indefinida del payload sensible. |

Los archivos de respaldo contienen el volcado lógico de las tablas InnoDB, `schema_migrations`, las fotografías privadas y una copia de los archivos de migración. El manifiesto de archivo y su suma SHA-256 se guardan en `${APP_STORAGE_PATH}/backups`; no se agrega una tabla de respaldos a MariaDB. El evento de creación se escribe después de completar el volcado, por lo que queda en la base activa y en respaldos posteriores, pero no en el snapshot que lo generó.

La cola de cambios no sincronizados vive en IndexedDB; MariaDB conserva el recibo/resultado de operaciones ya recibidas. Las filas editables que participen en sincronización usan `version` entera para control optimista. El servidor rechaza la repetición del UUID con contenido diferente y devuelve conflicto si la versión esperada no coincide.

## Claves, restricciones e índices

- UUID estable en todas las entidades públicas/offline; `id` único y no reutilizable. La elección de `CHAR(36)` mantiene la implementación portable en MariaDB y usable desde navegador/PHP; confirmar impacto de índices con la versión real y el volumen previsto.
- La relación `role_permissions` se identifica por el par `(role_id, permission_id)` y no tiene ID independiente. `schema_migrations` usa el nombre de migración como clave técnica.
- `username` único; `role_permissions` único por par; resultados únicos por aplicación/persona; marcas únicas por sesión/persona, sujeto a la decisión sobre múltiples marcas.
- Claves foráneas con `ON DELETE RESTRICT` para expedientes, evaluaciones, celebraciones, sesiones y asignaciones históricas. Usar baja lógica (`is_active`, `archived_at`, `status`) para usuarios y catálogos referenciados.
- No borrar una versión de evaluación usada. Archivar catálogos, no eliminar opciones históricas.
- Índices por claves foráneas y consultas de historial: fecha de sesión/celebración/aplicación, persona-fecha y tipo-fecha. Añadir índices adicionales solo cuando consultas reales lo justifiquen.
- Los registros mutables tienen `created_at`, `updated_at` y, si son editables offline, `version`. Las entradas de auditoría son append-only con `occurred_at`; no se actualizan.
- `audit_log.module` agrupa los eventos para consulta y `result` identifica explícitamente el resultado, sin un valor predeterminado para nuevas escrituras. Las migraciones `202612030004_expand_audit_log.sql` y `202612030005_require_audit_result.sql` asignan valores a los eventos anteriores y obligan a especificar el resultado en eventos nuevos. El módulo `backups` audita creación, descarga solicitada, eliminación y registro de restauración manual.
- Toda escritura que actualiza un resultado y su auditoría, o procesa una operación sincronizada y su recibo, se ejecuta en una transacción.

## Decisiones que requieren confirmación

1. Significado de INICIO/TERMINO y de las tablas de disponibilidad del registro.
2. Semántica de cada valor/espacio de asistencia y si se permite más de una marca por persona/sesión.
3. Identidad de alias y nombres cortos antes de asociar referencias.
4. El significado de credencia y de los campos de ROLL en el Excel. En el sistema, tipos de servicio habitual y roles de celebraciones se modelan separados por decisión explícita.
5. Escalas, reglas de puntuación y detalles que forman una versión de plantilla de evaluación.
6. Zona horaria de la coordinación y versión de MariaDB de NEUBOX.
7. Datos personales exactos que necesita el expediente; no agregar datos sensibles no requeridos.
8. Prueba de migraciones, collation y consultas en MariaDB 11.4.13 de NEUBOX. La versión fue confirmada, pero la compatibilidad se diseñó con sintaxis común y necesita validación directa antes de producción.

La migración inicial no resuelve las ambigüedades de importación ni carga datos del Excel. Los campos de marcas de asistencia y disponibilidad se han preparado sin inferir valores personales o semánticas no confirmadas.

## Expedientes implementados

El módulo registra manualmente monaguillos y no importa ni completa datos desde Excel. Los listados muestran nombre, estado, fecha de ingreso y marcas de tiempo; la búsqueda se aplica a `full_name`. Los datos de tutor solo se devuelven en el expediente individual cuando el usuario tiene `monaguillos.read_contact`. Las fechas se reciben como `YYYY-MM-DD`; no se infiere una fecha de nacimiento ni de ingreso.

Las fotografías son opcionales. La base guarda solo una clave UUID y el MIME validado; el archivo se guarda fuera del webroot, en `${APP_STORAGE_PATH}/monaguillos`, con nombre generado por el servidor. Se aceptan JPG, PNG y WebP de hasta 2 MB y 6000 px por lado. La lectura requiere `monaguillos.read_photo`; cargar o quitar requiere `monaguillos.update`. `APP_STORAGE_PATH` debe ser absoluto, privado y exclusivo de cada instalación. El despliegue debe mantener esa carpeta escribible por PHP y respaldar tanto la base como los archivos para conservar referencias válidas.

Los cambios de creación, edición, estado y fotografía generan entradas en `audit_log`; los valores de contacto y observaciones no se copian al registro de auditoría. Los expedientes no se eliminan físicamente: las bajas se representan con `status` y los periodos en `monaguillo_participation_periods`.

## Horarios habituales de misa

La migración `202612030002_add_mass_schedule_periods.sql` reutiliza `services` como catálogo configurable de tipos de servicio litúrgico y `monaguillo_services` como filas de horario. Añade `mass_schedule_periods` para versionar la distribución general por fechas y `monaguillo_participation_periods` para el historial de ingreso, baja y reactivación. `availability` permanece independiente y sin operaciones nuevas en este módulo.

Al crear un periodo se puede copiar otro y enviar únicamente los cambios explícitos por monaguillo; los demás horarios activos se conservan sin volver a capturarlos. Un periodo nuevo cierra el anterior el día previo cuando sus fechas se solapan. Las fechas deben formar periodos cronológicos no solapados. Al editar horarios de un periodo, las filas retiradas se marcan inactivas y se conservan; las modificaciones quedan auditadas. Solo se puede eliminar un periodo si no tiene filas de horario (activas ni retiradas) ni periodos que lo usen como origen. La clave única `(period_id, monaguillo_id, service_id, weekday, service_time)` evita entradas idénticas dentro del mismo periodo.

La migración genera un periodo de participación inicial para cada expediente con `entry_date`. No inventa fechas de baja para expedientes inactivos heredados: su `end_date` queda desconocida. Los expedientes sin fecha de ingreso no reciben un periodo por backfill; antes de registrar su baja se debe completar la fecha de ingreso. Las nuevas altas crean un periodo de participación vigente desde la fecha de ingreso. La desactivación registra una fecha efectiva, cierra el periodo vigente y marca inactivos sus horarios; la reactivación crea un periodo nuevo y no vuelve a activar horarios anteriores. No se admiten fechas efectivas futuras para cambios de estado: esta aplicación no programa cambios automáticos ni depende de tareas Cron.

La lectura y gestión usan `mass_schedules.read` y `mass_schedules.manage`, con lectura asignada a Administrador, Coordinador y Consulta, y gestión a Administrador y Coordinador. La API requiere además `monaguillos.read` para consultar horarios y participantes.
