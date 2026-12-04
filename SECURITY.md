# Seguridad y permisos

## Objetivos

Proteger confidencialidad, integridad y disponibilidad con medidas proporcionadas a una aplicación local de hasta cinco operadores que manejará información de monaguillos, posiblemente menores. La aplicación será de mismo origen (PWA + API PHP) sobre HTTPS en producción y MariaDB en hosting compartido.

## Roles y permisos implementados

Los roles existentes en `roles` son Administrador (`administrator`), Coordinador (`coordinator`) y Consulta (`read_only`). La migración `202612020002_seed_role_permissions.sql` carga los permisos y sus relaciones. La API vuelve a consultar los permisos del rol en cada petición; ocultar botones en React no constituye autorización.

| Permiso | Administrador | Coordinador | Consulta |
|---|---|---|---|
| `users.read`, `users.manage` | Sí | No | No |
| `monaguillos.read`, `monaguillos.manage` | Sí | Sí | Solo lectura |
| `monaguillos.create`, `monaguillos.update`, `monaguillos.manage_status` | Sí | Sí | No |
| `monaguillos.read_contact`, `monaguillos.read_photo` | Sí | Sí | No |
| `attendance.read` | Sí | Sí | Sí |
| `attendance.create`, `attendance.update`, `attendance.manage_status`, `attendance.close` | Sí | Sí | No |
| `attendance.read_observations` | Sí | Sí | No |
| `evaluations.read` | Sí | Sí | Sí |
| `evaluations.create`, `evaluations.update`, `evaluations.manage_templates`, `evaluations.record_results`, `evaluations.close`, `evaluations.read_observations` | Sí | Sí | No |
| `celebrations.read`, `celebrations.read_history` | Sí | Sí | Solo lectura |
| `celebrations.create`, `celebrations.update`, `celebrations.cancel`, `celebrations.manage_types`, `celebrations.manage_roles`, `celebrations.manage_assignments` | Sí | Sí | No |
| `mass_schedules.read` | Sí | Sí | Sí |
| `mass_schedules.manage` | Sí | Sí | No |
| `catalogs.manage` | Sí | Sí | No |
| `audit.read` | Sí | No | No |
| `backups.manage` | Sí | No | No |

Los permisos operativos están precargados para los módulos previstos. El módulo de expedientes ya aplica `monaguillos.read` a listados y expedientes, `monaguillos.create` al alta, `monaguillos.update` a edición y fotografías, y `monaguillos.manage_status` a activación/desactivación. `monaguillos.read_contact` controla tanto la respuesta como el envío de datos del tutor; `monaguillos.read_photo` protege la lectura de imágenes. La migración asigna estos permisos específicos a Administrador y Coordinador, no a Consulta. La coordinación debe confirmar qué campos personales y resultados podrá consultar cada rol antes de habilitar los demás módulos de dominio.

El backend impone un máximo de cinco cuentas activas. No hay autorregistro. Desactivar un usuario, cambiar su rol o restablecer su contraseña incrementa `users.auth_version` e invalida sus sesiones existentes; las referencias históricas de auditoría permanecen. Un operador no puede desactivar su propia cuenta ni quitarse el rol de Administrador.

La migración `202612020006_expand_attendance_workflow.sql` agrega permisos específicos de asistencia para Administrador y Coordinador; Consulta conserva solo lectura. `attendance.read_observations` controla la inclusión de observaciones individuales en los detalles y el historial, y el backend rechaza también intentos de modificarlas sin ese permiso. `attendance.manage` permanece como permiso preexistente, pero las operaciones del módulo usan los permisos específicos.

La migración `202612020007_expand_evaluation_workflow.sql` agrega permisos granulares de evaluaciones para Administrador y Coordinador; Consulta conserva `evaluations.read`. `evaluations.manage` es un permiso heredado y no sustituye los permisos nuevos. Las respuestas cualitativas y las observaciones individuales solo se devuelven o aceptan con `evaluations.read_observations`; el backend vuelve a validar el tipo y el rango de cada respuesta. Cerrar una aplicación impide editar participantes, metadatos o resultados hasta su reapertura por una cuenta con `evaluations.close`.

La migración `202612030001_expand_celebration_assignments.sql` agrega `celebrations.create`, `celebrations.update`, `celebrations.cancel`, `celebrations.manage_types`, `celebrations.manage_roles`, `celebrations.manage_assignments` y `celebrations.read_history`. Las operaciones mutantes requieren el permiso correspondiente y CSRF. El endpoint de historial requiere además `monaguillos.read`. Asignar a una persona a otro puesto, incluso del mismo rol, requiere confirmación explícita; el backend vuelve a validar esa confirmación. Una persona no puede ocupar como titular y suplente el mismo puesto. Solo monaguillos activos pueden asignarse. La finalización o cancelación impide cambios ordinarios a requisitos y asignaciones; no existe borrado físico de eventos ni asignaciones.

La migración `202612030002_add_mass_schedule_periods.sql` agrega `mass_schedules.read` y `mass_schedules.manage`. Las consultas y modificaciones de horarios requieren estos permisos; las operaciones sobre horarios/participantes también verifican `monaguillos.read`. Las altas o ediciones de catálogos y periodos requieren CSRF. La baja/reactivación de expedientes sigue bajo `monaguillos.manage_status` y registra la fecha efectiva en el historial de participación; cerrar horarios asociados ocurre en la misma transacción.

## Autenticación y sesiones

- Contraseñas almacenadas solo como hash mediante `password_hash()` de PHP y verificadas con `password_verify()`. La política actual acepta de 12 a 72 bytes y rechaza el byte NUL; el límite evita la truncación que aplican versiones de bcrypt usadas por `PASSWORD_DEFAULT`. Se permite rehash al autenticar si los parámetros cambian.
- Crear la primera cuenta Administrador mediante `php backend/bin/create-admin.php` desde una terminal interactiva. El proceso no sobrescribe administradores existentes ni usa credenciales predeterminadas. En Windows solicita la contraseña mediante PowerShell como texto seguro oculto.
- Sesiones del lado servidor mediante cookies, sin guardar tokens en el navegador. Se activa `session.use_strict_mode`, solo cookies, `HttpOnly`, `SameSite=Lax`, y `Secure` cuando `APP_ENV=production` o la petición usa HTTPS. El identificador se regenera al iniciar sesión y al invalidar una sesión.
- La sesión expira tras 30 minutos de inactividad. `POST /api/auth/logout` destruye la sesión y vence su cookie. Los cambios de `auth_version` invalidan sesiones al siguiente acceso.
- No guardar contraseñas, identificadores de sesión ni tokens de autenticación en `localStorage`, logs, IndexedDB ni bundle de Vite.
- Tras cinco intentos fallidos para el par de usuario/IP se bloquean nuevos intentos de ese par durante 15 minutos. La tabla `auth_login_attempts` guarda un hash SHA-256 del par, no el nombre de usuario ni la IP en claro; los registros inactivos por más de un día se limpian gradualmente, hasta 100 por petición de login. Los errores de usuario inexistente, contraseña incorrecta, cuenta desactivada y bloqueo usan el mismo mensaje HTTP 401. No requiere Redis ni Cron.
- La recuperación de cuenta es administrativa y manual mientras no se apruebe un canal de correo seguro; no incluir servicios externos no autorizados.

## Autorización, validación y API

- Resolver el usuario y el permiso requeridos en el backend para cada recurso y acción, incluyendo listados, reportes, importación, sincronización y exportación.
- Denegar por defecto; no aceptar un `user_id`, rol o propietario enviado por el navegador como prueba de autorización.
- Validar tipos, rangos, longitudes, pertenencia de FKs, estado activo y versión esperada en el servidor. Usar PDO con consultas preparadas y transacciones.
- Para sesión autenticada por cookie, toda operación mutante requiere `X-CSRF-Token`, contrastado con el token de sesión en el servidor. El frontend obtiene el token mediante `GET /api/auth/me`; login y logout también validan el token. La API restringe métodos HTTP y tipos de contenido JSON esperados.
- Escapar datos al renderizar; no tratar nombres o notas importadas como HTML confiable. Evitar XSS, inyección SQL, exposición de errores PHP y acceso directo a archivos privados.
- Mantener API y PWA bajo mismo origen cuando sea posible; no habilitar CORS abierto.
- Aplicar límites de tamaño y validación estricta a cargas/importaciones futuras. Ningún archivo de respaldo se expone mediante una ruta pública de la aplicación.
- Respuestas de error no incluyen stack traces, SQL, variables de entorno ni rutas del servidor. Logs de error deben ser privados y no incluir contraseñas, tokens, nombres completos o marcas sensibles innecesariamente.

## Protección de datos personales

- Recopilar solo campos necesarios para coordinar expedientes y operaciones; el Excel no justifica agregar fecha de nacimiento, domicilio u otros datos sensibles por defecto.
- Restringir consultas de expedientes, evaluaciones y asistencia a cuentas autorizadas. Revisar la matriz por rol antes de producción.
- Transmitir por HTTPS. Limitar acceso de sistema al directorio de datos y a las credenciales de MariaDB.
- Evitar que identificadores sensibles se filtren en URLs, analítica externa, mensajes de error o logs.
- Definir responsables y plazos de conservación, archivo y eliminación lógica. Una baja no debe borrar resultados, asignaciones o auditoría necesarios para historia.
- La información offline reside en el almacenamiento del navegador y puede ser accedida por quien controle el dispositivo desbloqueado. Mantener el conjunto local mínimo, ofrecer bloqueo/cierre de sesión y no afirmar que IndexedDB tiene cifrado garantizado por la aplicación.

## PWA y conectividad actual

- El Service Worker guarda únicamente el shell público de la aplicación y recursos estáticos permitidos. No intercepta solicitudes a `/api`, solicitudes que no sean `GET` ni respuestas JSON.
- No se guardan datos privados, sesiones, cookies, tokens, expedientes, fotografías, asistencias ni resultados en Cache Storage o IndexedDB.
- Si el navegador pierde conexión o una solicitud a la API falla por red, la interfaz desmonta las vistas autenticadas, muestra un aviso y no permite continuar hasta recuperar el acceso. Los cambios sin respuesta del servidor no se presentan como guardados.
- Al recuperar conexión, la aplicación vuelve a solicitar la sesión al backend. La cookie de sesión existente no se copia a almacenamiento local ni queda en Cache Storage.
- La aplicación instalada requiere HTTPS en producción. La actualización del Service Worker espera la confirmación explícita del usuario antes de activar la nueva versión y recargar.

## Futuro funcionamiento offline y control de conflictos

La captura o consulta offline no está implementada. Si se aprueba posteriormente:

- Guardar en IndexedDB solo operaciones y datos mínimos autorizados. Cada operación deberá incluir UUID idempotente, actor de sesión, referencia del registro y versión base; nunca credenciales.
- Al sincronizar, el servidor deberá revalidar sesión, permiso, datos y versión actual. Operaciones de usuarios desactivados o sesiones expiradas requieren volver a autenticar antes del envío.
- No sobrescribir si la versión cambió: devolver conflicto y pedir una decisión explícita. Los registros históricos y resultados confirmados no se resolverán mediante *last write wins*.
- iOS puede pausar la aplicación o desalojar almacenamiento. No depender de ejecución en segundo plano; mostrar operaciones pendientes, permitir sincronización manual y advertir del riesgo de perder trabajo no enviado.
- Una operación offline no equivale a una autorización definitiva; la autorización se verifica al llegar al servidor.

## Auditoría

Registrar actor, fecha/hora del servidor, módulo, acción, resultado y entidad afectada para las operaciones relevantes de expedientes, asistencia, evaluaciones, celebraciones, horarios de misa, usuarios y configuración. Los eventos actuales representan operaciones exitosas y se insertan dentro de la misma transacción que el cambio; si esta falla o se revierte, tampoco queda el evento. No se registran consultas ni navegaciones.

La consulta `GET /api/audit` exige `audit.read`, asignado únicamente al Administrador. La API solo permite consultar; no expone rutas para modificar o borrar eventos. La respuesta muestra contexto resumido y no devuelve `before_data` ni `after_data`. No guardar hashes de contraseña, contraseñas, cookies, tokens, respuestas de evaluación, observaciones ni datos personales que no sean necesarios para identificar el evento. Una cuenta desactivada no se borra si es necesaria para atribuir eventos anteriores. Los intentos fallidos no se registran actualmente; nunca deben presentarse como exitosos.

## Respaldos

`backups.manage` se asigna únicamente a Administradores. El backend exige el permiso y token CSRF en las operaciones de creación, eliminación y registro de una restauración manual; las consultas y descargas también requieren sesión y permiso. Los respaldos se escriben fuera del directorio público en `${APP_STORAGE_PATH}/backups`; las fotografías se guardan en `${APP_STORAGE_PATH}/monaguillos`. `APP_STORAGE_PATH` debe ser absoluto, privado y único por instalación. PHP comprueba que las carpetas usadas no queden dentro de `backend/public` ni del `DOCUMENT_ROOT` activo; si no puede comprobar el aislamiento, rechaza la operación. No se debe compartir esta ruta entre producción y pruebas.

El archivo contiene todos los datos de las tablas InnoDB de la base, incluidas las cuentas y sus hashes, la auditoría y `schema_migrations`, además de las fotografías y migraciones SQL. No incluye contraseñas en texto claro, `.env`, credenciales de conexión, código del proyecto ni dependencias. Los hashes de contraseña son verificadores sensibles: restringe el acceso al archivo, descarga solo por el endpoint autenticado y protege las copias guardadas fuera del servidor. No hay un endpoint de carga de archivos ni de restauración automática.

El backend genera un SQL consistente con PDO, crea un `tar.gz` con `PharData`/`zlib`, valida el manifiesto y entradas, y calcula SHA-256. Antes de descargar, vuelve a comprobar tamaño y hash. El hosting aún debe confirmar `PharData`, `zlib`, permisos de almacenamiento y límites de tiempo/tamaño. No cambies la carpeta a un directorio público para resolver problemas de permisos.

Las acciones de creación, descarga solicitada, eliminación y registro de restauración manual generan eventos en `audit_log`. El registro de restauración significa que el Administrador declaró completar el procedimiento externo; la aplicación no ejecuta ni verifica la importación. Para detalles operativos y límites de recuperación, consulta [BACKUP.md](./BACKUP.md).

## Configuración y despliegue seguro

- Secretos y credenciales en variables de entorno o configuración privada fuera del webroot, no en Git ni en archivos compilados del frontend.
- Usuario MariaDB exclusivo de la aplicación, con privilegios mínimos sobre su base; no usar la cuenta `root` en runtime.
- Separar valores locales de producción. `.env.example` puede nombrar variables sin valores reales; el archivo local con secretos debe quedar ignorado por Git.
- En producción, PHP 8.2+, HTTPS, errores detallados desactivados para usuarios y archivos privados fuera del directorio público cuando NEUBOX lo permita.
- Actualizaciones manuales, revisadas y con respaldo previo; no depender de procesos programados o servicios no disponibles.

El diagnóstico de base de datos (`GET /api/health/database`) requiere el secreto configurado en `DIAGNOSTICS_TOKEN`, enviado mediante `X-Diagnostics-Token`. La respuesta solo indica si el backend, la conexión y las migraciones están disponibles; no incluye errores del controlador, credenciales, rutas ni versiones. El token debe ser aleatorio, mantenerse fuera de Git y no reutilizarse como contraseña de usuario. Este mecanismo protege únicamente el diagnóstico y no reemplaza la autenticación de la aplicación.

## Endpoints implementados

| Método | Ruta | Acceso |
|---|---|---|
| `POST` | `/api/auth/login` | Público con token CSRF de sesión; error genérico para credenciales inválidas. |
| `POST` | `/api/auth/logout` | Token CSRF requerido. |
| `GET` | `/api/auth/me` | Público; devuelve estado de autenticación y CSRF, nunca datos de contraseña. |
| `GET` | `/api/settings/coordination` | Requiere una sesión autenticada; solo devuelve el nombre institucional opcional. |
| `PATCH` | `/api/settings/coordination` | Requiere `catalogs.manage`, token CSRF y nombre validado en el servidor. |
| `GET` | `/api/backups` | Requiere `backups.manage`; lista solo metadatos de archivos privados. |
| `POST` | `/api/backups` | Requiere `backups.manage` y token CSRF; crea y verifica el archivo. |
| `GET` | `/api/backups/{id}/download` | Requiere `backups.manage`; valida UUID, metadatos, tamaño y SHA-256 antes de enviar el archivo. |
| `DELETE` | `/api/backups/{id}` | Requiere `backups.manage` y token CSRF; exige confirmación en la interfaz. |
| `POST` | `/api/backups/{id}/restore-record` | Requiere `backups.manage`, token CSRF y confirmación explícita; solo registra que el operador afirma completar la restauración manual. |
| `GET` | `/api/users` | Requiere `users.read`. |
| `POST` | `/api/users` | Requiere `users.manage` y token CSRF. |
| `PATCH` | `/api/users/{id}` | Requiere `users.manage` y token CSRF; cambia rol o estado. |
| `POST` | `/api/users/{id}/password` | Requiere `users.manage` y token CSRF; invalida sesiones existentes. |
| `GET` | `/api/monaguillos` | Requiere `monaguillos.read`; permite búsqueda, filtro de estado y paginación. |
| `GET` | `/api/monaguillos/{id}` | Requiere `monaguillos.read`; incluye tutor solo con `monaguillos.read_contact`. |
| `POST` | `/api/monaguillos` | Requiere `monaguillos.create` y token CSRF. |
| `PATCH` | `/api/monaguillos/{id}` | Requiere `monaguillos.update` y token CSRF; valida los campos en servidor. |
| `PATCH` | `/api/monaguillos/{id}/status` | Requiere `monaguillos.manage_status` y token CSRF; acepta fecha efectiva opcional para baja/reactivación. |
| `GET` | `/api/monaguillos/{id}/photo` | Requiere `monaguillos.read_photo`; respuesta privada sin caché. |
| `POST` | `/api/monaguillos/{id}/photo` | Requiere `monaguillos.update` y token CSRF; valida formato, tamaño y dimensiones. |
| `DELETE` | `/api/monaguillos/{id}/photo` | Requiere `monaguillos.update` y token CSRF. |
| `GET` | `/api/attendance/session-types` | Requiere `attendance.read`. |
| `POST` | `/api/attendance/session-types` | Requiere `attendance.create` y token CSRF. |
| `GET` | `/api/attendance/sessions` | Requiere `attendance.read`; admite búsqueda, tipo, estado, fechas y paginación. |
| `POST` | `/api/attendance/sessions` | Requiere `attendance.create`, `monaguillos.read` y token CSRF; crea marcas Pendiente para la lista activa inicial. |
| `GET` | `/api/attendance/sessions/{id}` | Requiere `attendance.read` y `monaguillos.read`; observaciones/fotografías se omiten sin sus permisos. |
| `PATCH` | `/api/attendance/sessions/{id}` | Requiere `attendance.update` y token CSRF; no modifica sesiones cerradas. |
| `PATCH` | `/api/attendance/sessions/{id}/status` | Requiere `attendance.close` y token CSRF; permite cerrar y reabrir. |
| `GET` | `/api/attendance/sessions/{id}/eligible-participants` | Requiere `attendance.read` y `monaguillos.read`. |
| `POST` | `/api/attendance/sessions/{id}/participants` | Requiere `attendance.update`, `monaguillos.read` y token CSRF. |
| `PATCH` | `/api/attendance/sessions/{id}/records` | Requiere `attendance.manage_status` y token CSRF; observaciones requieren además `attendance.read_observations`. |
| `GET` | `/api/attendance/statistics` | Requiere `attendance.read`; pendientes y sin clasificar no cuentan como ausencia ni entran al porcentaje. |
| `GET` | `/api/attendance/monaguillos/{monaguilloId}/history` | Requiere `attendance.read` y `monaguillos.read`; observaciones privadas se omiten sin `attendance.read_observations`. |
| `GET` | `/api/evaluations/types` | Requiere `evaluations.read`. |
| `POST` / `PATCH` | `/api/evaluations/types[/{id}]` | Requiere `evaluations.manage_templates` y token CSRF. |
| `GET` | `/api/evaluations/templates` | Requiere `evaluations.read`; incluye criterios de la versión más reciente. |
| `POST` / `PATCH` | `/api/evaluations/templates[/{id}]` | Requiere `evaluations.manage_templates` y token CSRF; cada edición crea una versión nueva. |
| `GET` | `/api/evaluations/applications` | Requiere `evaluations.read`; admite búsqueda, tipo, estado, fechas y paginación. |
| `POST` | `/api/evaluations/applications` | Requiere `evaluations.create`, `monaguillos.read` y token CSRF; participantes explícitos. |
| `GET` | `/api/evaluations/applications/{id}` | Requiere `evaluations.read` y `monaguillos.read`; las respuestas cualitativas/observaciones se omiten sin permiso. |
| `PATCH` | `/api/evaluations/applications/{id}` | Requiere `evaluations.update` y token CSRF; no modifica aplicaciones cerradas. |
| `PATCH` | `/api/evaluations/applications/{id}/status` | Requiere `evaluations.close` y token CSRF; permite cerrar y reabrir. |
| `GET` | `/api/evaluations/applications/{id}/eligible-participants` | Requiere `evaluations.read` y `monaguillos.read`. |
| `POST` | `/api/evaluations/applications/{id}/participants` | Requiere `evaluations.update`, `monaguillos.read` y token CSRF. |
| `PATCH` | `/api/evaluations/applications/{id}/participants/{monaguilloId}/result` | Requiere `evaluations.record_results`, `evaluations.read` y token CSRF; texto/observaciones requieren además `evaluations.read_observations`. |
| `GET` | `/api/evaluations/monaguillos` | Requiere `evaluations.read` y `monaguillos.read`; lista expedientes activos para selección. |
| `GET` | `/api/evaluations/monaguillos/{monaguilloId}/history` | Requiere `evaluations.read` y `monaguillos.read`; filtros por fechas y tipo, observaciones protegidas. |
| `GET` | `/api/evaluations/statistics` | Requiere `evaluations.read`; promedios separados por versión de plantilla. |
| `GET` | `/api/celebrations/types` | Requiere `celebrations.read`. |
| `POST` / `PATCH` | `/api/celebrations/types[/{id}]` | Requiere `celebrations.manage_types` y token CSRF. |
| `GET` | `/api/celebrations/roles` | Requiere `celebrations.read`. |
| `POST` / `PATCH` | `/api/celebrations/roles[/{id}]` | Requiere `celebrations.manage_roles` y token CSRF. |
| `GET` | `/api/celebrations` | Requiere `celebrations.read`; admite filtros por texto, fecha, tipo y estado. |
| `POST` | `/api/celebrations` | Requiere `celebrations.create` y token CSRF. |
| `GET` | `/api/celebrations/{id}` | Requiere `celebrations.read` y `monaguillos.read`. |
| `PATCH` | `/api/celebrations/{id}` | Requiere `celebrations.update` y token CSRF. |
| `PATCH` | `/api/celebrations/{id}/status` | Requiere `celebrations.update` para completar o `celebrations.cancel` para cancelar, más CSRF. |
| `PATCH` | `/api/celebrations/{id}/requirements` | Requiere `celebrations.update` y token CSRF. |
| `POST` | `/api/celebrations/{id}/assignments` | Requiere `celebrations.manage_assignments` y token CSRF. |
| `DELETE` | `/api/celebrations/{id}/assignments/{assignmentId}` | Retiro lógico; requiere `celebrations.manage_assignments` y token CSRF. |
| `GET` | `/api/celebrations/monaguillos` | Requiere `celebrations.read` y `monaguillos.read`. |
| `GET` | `/api/celebrations/monaguillos/{monaguilloId}/history` | Requiere `celebrations.read_history` y `monaguillos.read`. |
| `GET` | `/api/mass-schedules/services` | Requiere `mass_schedules.read`. |
| `POST` / `PATCH` | `/api/mass-schedules/services[/{id}]` | Requiere `mass_schedules.manage` y token CSRF. |
| `GET` | `/api/mass-schedules/periods` | Requiere `mass_schedules.read`. |
| `POST` | `/api/mass-schedules/periods` | Requiere `mass_schedules.manage`, `monaguillos.read` y token CSRF. |
| `PATCH` | `/api/mass-schedules/periods/{id}` | Requiere `mass_schedules.manage`, `monaguillos.read` y token CSRF; registra los cambios en auditoría y conserva las asignaciones retiradas. |
| `DELETE` | `/api/mass-schedules/periods/{id}` | Requiere `mass_schedules.manage` y token CSRF; solo permite eliminar periodos sin horarios ni periodos dependientes. |
| `GET` | `/api/mass-schedules/periods/{id}` | Requiere `mass_schedules.read` y `monaguillos.read`. |
| `GET` | `/api/mass-schedules` | Requiere `mass_schedules.read` y `monaguillos.read`; admite filtros de consulta. |
| `GET` | `/api/mass-schedules/monaguillos` | Requiere `mass_schedules.read` y `monaguillos.read`. |
| `GET` | `/api/mass-schedules/monaguillos/{monaguilloId}/history` | Requiere `mass_schedules.read` y `monaguillos.read`. |

Las sesiones cerradas no aceptan cambios de datos, participantes ni marcas hasta ser reabiertas por una cuenta con `attendance.close`. El registro inicial de participantes conserva Pendiente; no se marca automáticamente presente ni ausente.

Las aplicaciones cerradas no aceptan modificaciones hasta ser reabiertas con `evaluations.close`. Los snapshots históricos incluyen criterios y nombres de tipo/plantilla. El registro de auditoría no almacena respuestas ni observaciones textuales.

Las celebraciones completadas o canceladas no aceptan cambios ordinarios de requisitos o asignaciones. Los nombres de tipo, rol y monaguillo quedan conservados en snapshots; las asignaciones retiradas se archivan lógicamente.

Los horarios de misa guardan snapshots del tipo de servicio y son independientes de roles/asignaciones de celebraciones. Un tipo desactivado no se borra y los historiales siguen mostrando el nombre guardado. Al reactivar un monaguillo no se reactivan sus horarios anteriores. Al editar un periodo, los horarios que se retiran quedan inactivos para conservarlos en el historial y cada cambio se registra en `audit_log`. La API rechaza eliminar periodos que todavía tengan filas de horario o que sirvan de referencia a otro periodo; esos periodos se conservan y se pueden corregir mediante edición.

Las fotografías se guardan fuera del webroot con nombre UUID y permisos restrictivos. Solo se aceptan JPG, PNG y WebP, hasta 2 MB y 6000 px por lado. El despliegue debe proteger también los logs y respaldos; la tabla `monaguillos` conserva metadatos, no bytes de imagen. Los expedientes se desactivan en vez de eliminarse para conservar relaciones e historial.

Las respuestas de usuario omiten hashes. Los cambios de creación, rol, estado y contraseña escriben auditoría sin registrar contraseñas ni sus hashes.

## Riesgos y verificaciones pendientes

- Confirmar HTTPS, versión de PHP, permisos de archivo, aislamiento del webroot y mecanismo de variables secretas disponibles en el plan NEUBOX.
- Confirmar matriz de acceso para datos de menores, evaluaciones y exportaciones.
- Confirmar si el umbral y duración del bloqueo de login son adecuados para operadores que pudieran compartir una IP.
- Probar en iOS la instalación, almacenamiento, expiración de sesión y sincronización reanudada.
- Definir política local de retención de datos en dispositivos compartidos y de backups exportados.
