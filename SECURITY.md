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
| `celebrations.read`, `celebrations.manage` | Sí | Sí | Solo lectura |
| `catalogs.manage` | Sí | Sí | No |
| `audit.read` | Sí | No | No |

Los permisos operativos están precargados para los módulos previstos. El módulo de expedientes ya aplica `monaguillos.read` a listados y expedientes, `monaguillos.create` al alta, `monaguillos.update` a edición y fotografías, y `monaguillos.manage_status` a activación/desactivación. `monaguillos.read_contact` controla tanto la respuesta como el envío de datos del tutor; `monaguillos.read_photo` protege la lectura de imágenes. La migración asigna estos permisos específicos a Administrador y Coordinador, no a Consulta. La coordinación debe confirmar qué campos personales y resultados podrá consultar cada rol antes de habilitar los demás módulos de dominio.

El backend impone un máximo de cinco cuentas activas. No hay autorregistro. Desactivar un usuario, cambiar su rol o restablecer su contraseña incrementa `users.auth_version` e invalida sus sesiones existentes; las referencias históricas de auditoría permanecen. Un operador no puede desactivar su propia cuenta ni quitarse el rol de Administrador.

La migración `202612020006_expand_attendance_workflow.sql` agrega permisos específicos de asistencia para Administrador y Coordinador; Consulta conserva solo lectura. `attendance.read_observations` controla la inclusión de observaciones individuales en los detalles y el historial, y el backend rechaza también intentos de modificarlas sin ese permiso. `attendance.manage` permanece como permiso preexistente, pero las operaciones del módulo usan los permisos específicos.

La migración `202612020007_expand_evaluation_workflow.sql` agrega permisos granulares de evaluaciones para Administrador y Coordinador; Consulta conserva `evaluations.read`. `evaluations.manage` es un permiso heredado y no sustituye los permisos nuevos. Las respuestas cualitativas y las observaciones individuales solo se devuelven o aceptan con `evaluations.read_observations`; el backend vuelve a validar el tipo y el rango de cada respuesta. Cerrar una aplicación impide editar participantes, metadatos o resultados hasta su reapertura por una cuenta con `evaluations.close`.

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

## Offline y control de conflictos

- El cliente guarda en IndexedDB solo operaciones y datos mínimos autorizados. Cada operación incluye UUID idempotente, actor de sesión, referencia del registro y versión base; no almacena credenciales.
- El Service Worker puede cachear recursos estáticos, pero no la respuesta API con datos personales mediante una caché genérica.
- Al sincronizar, el servidor revalida sesión, permiso, datos y versión actual. Operaciones de usuarios desactivados o sesiones expiradas requieren volver a autenticar antes del envío.
- No sobrescribir si la versión cambió: devolver conflicto y pedir una decisión explícita. Los registros históricos y resultados confirmados no se resuelven mediante *last write wins*.
- iOS puede pausar la aplicación o desalojar almacenamiento. No depender de ejecución en segundo plano; mostrar operaciones pendientes, permitir sincronización manual y advertir del riesgo de perder trabajo no enviado.
- Una operación offline no equivale a una autorización definitiva; la autorización se verifica al llegar al servidor.

## Auditoría

Registrar actor, fecha/hora, acción, entidad afectada y cambio mínimo necesario para operaciones relevantes: cambios de expediente, servicios, disponibilidad, marcas de asistencia, evaluaciones, eventos/asignaciones, permisos y decisiones de importación. Registrar también rechazos/conflictos de sincronización cuando ayuden a resolverlos.

La auditoría es append-only para operadores normales. No guardar hashes de contraseña, contraseñas, cookies, tokens, contenido excesivo ni datos personales que no se requieren para explicar el cambio. El acceso a auditoría se limita al Administrador. Una cuenta desactivada no se borra si es necesaria para atribuir eventos anteriores.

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
| `GET` | `/api/users` | Requiere `users.read`. |
| `POST` | `/api/users` | Requiere `users.manage` y token CSRF. |
| `PATCH` | `/api/users/{id}` | Requiere `users.manage` y token CSRF; cambia rol o estado. |
| `POST` | `/api/users/{id}/password` | Requiere `users.manage` y token CSRF; invalida sesiones existentes. |
| `GET` | `/api/monaguillos` | Requiere `monaguillos.read`; permite búsqueda, filtro de estado y paginación. |
| `GET` | `/api/monaguillos/{id}` | Requiere `monaguillos.read`; incluye tutor solo con `monaguillos.read_contact`. |
| `POST` | `/api/monaguillos` | Requiere `monaguillos.create` y token CSRF. |
| `PATCH` | `/api/monaguillos/{id}` | Requiere `monaguillos.update` y token CSRF; valida los campos en servidor. |
| `PATCH` | `/api/monaguillos/{id}/status` | Requiere `monaguillos.manage_status` y token CSRF. |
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

Las sesiones cerradas no aceptan cambios de datos, participantes ni marcas hasta ser reabiertas por una cuenta con `attendance.close`. El registro inicial de participantes conserva Pendiente; no se marca automáticamente presente ni ausente.

Las aplicaciones cerradas no aceptan modificaciones hasta ser reabiertas con `evaluations.close`. Los snapshots históricos incluyen criterios y nombres de tipo/plantilla. El registro de auditoría no almacena respuestas ni observaciones textuales.

Las fotografías se guardan fuera del webroot con nombre UUID y permisos restrictivos. Solo se aceptan JPG, PNG y WebP, hasta 2 MB y 6000 px por lado. El despliegue debe proteger también los logs y respaldos; la tabla `monaguillos` conserva metadatos, no bytes de imagen. Los expedientes se desactivan en vez de eliminarse para conservar relaciones e historial.

Las respuestas de usuario omiten hashes. Los cambios de creación, rol, estado y contraseña escriben auditoría sin registrar contraseñas ni sus hashes.

## Riesgos y verificaciones pendientes

- Confirmar HTTPS, versión de PHP, permisos de archivo, aislamiento del webroot y mecanismo de variables secretas disponibles en el plan NEUBOX.
- Confirmar matriz de acceso para datos de menores, evaluaciones y exportaciones.
- Confirmar si el umbral y duración del bloqueo de login son adecuados para operadores que pudieran compartir una IP.
- Probar en iOS la instalación, almacenamiento, expiración de sesión y sincronización reanudada.
- Definir política local de retención de datos en dispositivos compartidos y de backups exportados.
