# Coordinación de monaguillos

Aplicación web administrativa para la coordinación de monaguillos. Incluye frontend React/TypeScript, API REST en PHP con PDO, migraciones SQL, autenticación por sesión, administración básica de usuarios, expedientes, horarios habituales de misa por periodos, asistencias, evaluaciones configurables, celebraciones con asignaciones y una PWA instalable. La aplicación conserva el shell público sin conexión, pero las consultas y cambios requieren conexión con el servidor; no hay sincronización ni edición offline.

## Requisitos locales

- Node.js y npm para el frontend.
- Laragon 8.9.0 con PHP CLI 8.3.37 en este equipo (el código PHP debe seguir siendo compatible con PHP 8.2).
- PHP debe tener habilitado `pdo_mysql`.
- El motor local detectado es MySQL Community Server 8.4.3, no MariaDB. La conexión y las migraciones locales se verificaron contra esta versión; inicia MySQL desde Laragon antes de usar la aplicación.
- El hosting NEUBOX confirmó MariaDB 11.4.13; la compatibilidad SQL aún no se ha probado directamente en ese motor.

## Iniciar el backend PHP

Desde la raíz del repositorio, abre una terminal y ejecuta el servidor de desarrollo de PHP:

```powershell
& 'C:\laragon\bin\php\php-8.3.37-Win32-vs16-x64\php.exe' -S 127.0.0.1:8000 -t backend/public backend/public/router.php
```

Si PHP ya está en el `PATH`, también puedes ejecutar:

```powershell
php -S 127.0.0.1:8000 -t backend/public backend/public/router.php
```

El endpoint no requiere base de datos. Para comprobarlo directamente abre <http://127.0.0.1:8000/api/health>; debe devolver JSON con `status: "ok"`.

## Preparar la base de datos local

1. Inicia el servicio MySQL desde Laragon. No se modifican archivos ni ajustes de Laragon.
2. Desde la raíz del proyecto, copia y edita el archivo de ejemplo:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   notepad backend\.env
   ```

   Configura `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` y `DB_PASSWORD` con valores locales. `DB_USERNAME`/`DB_PASSWORD` son para la aplicación y solo deben tener permisos sobre su base. `DB_CREATE_USERNAME`/`DB_CREATE_PASSWORD` son temporales para crear la base y deben pertenecer a una cuenta con permiso `CREATE DATABASE`. Configura también `DIAGNOSTICS_TOKEN` con un valor aleatorio privado y `APP_STORAGE_PATH` como ruta absoluta privada, exclusiva de esta instalación y fuera del webroot. Para conservar fotos y respaldos existentes, usa como valor la ruta absoluta de la carpeta `backend/storage`; no compartas esa ruta con pruebas u otras instalaciones.

3. Crea la base automáticamente:

   ```powershell
   & 'C:\laragon\bin\php\php-8.3.37-Win32-vs16-x64\php.exe' backend\bin\create-database.php
   ```

   Si el usuario no tiene permiso `CREATE DATABASE`, abre la sesión local en HeidiSQL y ejecuta únicamente:

   ```sql
   CREATE DATABASE monaguillos_local CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

   Usa en ese comando el mismo nombre configurado en `DB_DATABASE`, y asegúrate de que `DB_USERNAME` tenga permisos sobre esa base. **No crees tablas manualmente.**

4. Aplica y verifica las migraciones:

   ```powershell
   & 'C:\laragon\bin\php\php-8.3.37-Win32-vs16-x64\php.exe' backend\bin\migrate.php migrate
   & 'C:\laragon\bin\php\php-8.3.37-Win32-vs16-x64\php.exe' backend\bin\migrate.php status
   ```

   El segundo comando debe indicar que las migraciones están actualizadas. Ejecutar `migrate` de nuevo no repite migraciones registradas. Los archivos aplicados no se editan; cualquier cambio futuro del esquema requiere un archivo de migración nuevo.

La migración `202612020005_add_monaguillo_profiles.sql` agrega campos de expediente, un índice de búsqueda y permisos granulares. Se ejecuta con el mismo comando, sin crear tablas manualmente. El expediente se ingresa desde la aplicación; no se importan los datos del Excel.

La migración `202612020006_expand_attendance_workflow.sql` extiende las tablas de asistencia existentes: añade estados de sesión, códigos estables para las marcas, observaciones y responsables de registro, e introduce permisos específicos. Ejecuta las migraciones solo después de respaldar la base local. Al crear una sesión, los monaguillos activos se agregan como **Pendiente**; las personas incorporadas después requieren una acción explícita. Los estados finales para el porcentaje son Presente, Ausente y Justificado; Pendiente y Sin clasificar se excluyen.

La migración `202612020007_expand_evaluation_workflow.sql` amplía las tablas de evaluaciones ya existentes con snapshots versionados de plantillas, respuestas por criterio, cierre de aplicaciones, observaciones protegidas y permisos granulares. No importa datos del Excel. Haz respaldo antes de aplicar esta migración.

La migración `202612030001_expand_celebration_assignments.sql` amplía las estructuras existentes de celebraciones y asignaciones: conserva snapshots de tipos, roles y nombres, define cupos por rol y agrega titular/suplente, responsables y permisos granulares. Las asignaciones se retiran lógicamente y no se borran físicamente. No importa datos del Excel.

Las migraciones se validaron localmente contra MySQL 8.4.3; la compatibilidad con la versión de MariaDB de NEUBOX todavía debe comprobarse antes del despliegue. MySQL y MariaDB hacen commits implícitos en DDL, así que una migración de creación de tablas no puede ser atómica en una sola transacción.

## Crear el primer administrador

Después de aplicar las migraciones, abre una terminal interactiva en la raíz del proyecto y ejecuta:

```powershell
& 'C:\laragon\bin\php\php-8.3.37-Win32-vs16-x64\php.exe' backend\bin\create-admin.php
```

El comando solicita un nombre de usuario (3 a 120 letras, números, punto, guion o guion bajo) y una contraseña dos veces. En Windows, PowerShell recibe la contraseña como entrada segura y no la muestra. La contraseña debe tener entre 12 y 72 bytes. No la escribas como argumento del comando ni la guardes en un archivo. Si PHP no permite `proc_open` o el ingreso oculto falla, el comando aborta en vez de pedir la contraseña en texto visible.

El comando crea solamente la primera cuenta con rol Administrador. Si ya existe cualquier cuenta Administrador, incluso desactivada, no la modifica ni crea otra. No hay registro público ni contraseña predeterminada. En Windows, PHP debe permitir `proc_open` y PowerShell debe estar disponible; si el ingreso oculto no funciona, el comando aborta sin crear la cuenta.

## Diagnóstico protegido

Se conserva `GET /api/health` para comprobar únicamente la API. El estado de base de datos y migraciones está en `GET /api/health/database`; requiere el secreto de `DIAGNOSTICS_TOKEN` mediante el encabezado:

```powershell
$headers = @{ 'X-Diagnostics-Token' = 'el-valor-local-de-DIAGNOSTICS_TOKEN' }
Invoke-RestMethod -Headers $headers http://127.0.0.1:8000/api/health/database
```

La respuesta indica `backend`, `database` y `migrations_up_to_date`, sin exponer errores internos ni datos de conexión. No configures el token en el frontend.

## Iniciar el frontend

En una segunda terminal:

```powershell
Set-Location frontend
npm install
npm run dev
```

Abre <http://127.0.0.1:5173> e inicia sesión con la cuenta creada o con otra cuenta administrada. Vite reenvía `/api` al servidor PHP en `127.0.0.1:8000`; ambos procesos y MySQL deben estar activos. El navegador usa una cookie de sesión HttpOnly y obtiene el token CSRF de `/api/auth/me`; no almacena la sesión en `localStorage`.

Para comprobar la misma ruta pasando por Vite, visita <http://127.0.0.1:5173/api/health>.

La URL base puede configurarse con `frontend/.env.example` como referencia. Por defecto es `/api`, que funciona con el proxy local y con una futura publicación de mismo origen. Las variables `VITE_*` son públicas y no deben contener secretos.

## Verificaciones disponibles

Desde `frontend/`:

```powershell
npm run lint
npm run build
```

Comprobación de la API sin conexión a la base:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/health
```

Comprobación de autenticación con la interfaz:

1. Inicia el servidor PHP y el servicio MySQL de Laragon.
2. Ejecuta `npm run dev` desde `frontend/`.
3. Abre <http://127.0.0.1:5173>, inicia sesión y confirma que se muestra el panel protegido.
4. Cierra sesión y comprueba que la pantalla de inicio de sesión vuelve a aparecer.

La cuenta inicial se crea de forma interactiva en el paso anterior; no se incluyen usuarios o contraseñas de prueba.

## Instalar y usar la PWA

En producción, abre la aplicación mediante HTTPS. En desarrollo, los navegadores permiten el Service Worker en `localhost`. La aplicación debe publicarse desde la raíz del origen porque el manifest y el Service Worker tienen alcance `/`; la API debe seguir disponible en el mismo origen bajo `/api`.

- **Android (Chrome):** abre el sitio, usa el menú del navegador y selecciona **Instalar aplicación** o **Agregar a pantalla principal**, según la versión.
- **iPhone/iPad (Safari):** abre el sitio en Safari, toca **Compartir** y selecciona **Agregar a pantalla de inicio**. Confirma el nombre y toca **Agregar**. iOS no utiliza el mismo aviso de instalación que Chrome en Android.
- **Computadora (Chrome/Edge compatibles):** usa el icono **Instalar** de la barra de direcciones o la opción de instalación del menú del navegador.

La PWA utiliza el nombre e iconos del manifest y adapta el viewport a las áreas seguras de dispositivos móviles. Si aparece un aviso de actualización, guarda primero cualquier cambio y elige cuándo recargar. Sin conexión se muestra un aviso; no se guardan cambios ni se muestran datos privados antiguos. Al volver la conexión se vuelve a verificar la sesión con el servidor.

### Publicación PWA en NEUBOX

Las condiciones, rutas y comprobaciones pendientes del hosting se detallan en [DEPLOYMENT.md](./DEPLOYMENT.md).

## Probar expedientes manualmente

1. Confirma que `php backend\bin\migrate.php status` indique que las migraciones están actualizadas.
2. Inicia el backend y Vite, inicia sesión con una cuenta Administrador o Coordinador y abre **Monaguillos**.
3. Registra un expediente ficticio (sin datos de una persona real): nombre, apellidos y fecha de ingreso son obligatorios; nacimiento, observaciones y contacto del tutor son opcionales.
4. Comprueba búsqueda, filtro de estado, detalle, edición, desactivación y reactivación. Si pruebas fotografía, usa una imagen JPG, PNG o WebP de hasta 2 MB; la carga se sirve solo a cuentas con permiso.
5. Si pruebas con una cuenta Consulta, debe poder ver los datos básicos y no debe recibir contacto del tutor ni fotografías; no verá acciones de escritura.

No existe borrado físico desde la interfaz, para conservar el expediente y sus futuras relaciones históricas. En la base local se pueden conservar expedientes ficticios para pruebas o retirarlos únicamente mediante un procedimiento controlado de desarrollo, nunca eliminando registros reales.

## Probar asistencias manualmente

1. Confirma que la migración `202612020006_expand_attendance_workflow.sql` está aplicada y usa una cuenta Administrador o Coordinador.
2. Abre **Asistencias** y crea un tipo de actividad configurable si no existe; crea una sesión con fecha, nombre y tipo. Las sesiones de la misma fecha son independientes.
3. La sesión incluye como Pendiente a los monaguillos activos existentes en ese momento. Revisa cada fila y guarda Presente, Ausente, Justificado o Pendiente; no se deduce ausencia de una fila pendiente. Los nuevos monaguillos se agregan explícitamente.
4. Comprueba los filtros, el detalle, las estadísticas y el historial desde el expediente. El porcentaje usa `presentes / (presentes + ausentes + justificados) × 100`; si no hay marcas finales se muestra sin porcentaje.
5. Cierra la sesión y confirma que no admite cambios ordinarios. Reabre con permiso `attendance.close` para continuar corrigiéndola.
6. La cuenta Consulta puede leer sesiones e historial, pero no observaciones individuales ni realizar cambios.

## Probar evaluaciones manualmente

1. Aplica la migración `202612020007_expand_evaluation_workflow.sql` con el comando de migraciones y confirma el estado `current`.
2. Usa datos sintéticos. En **Tipos**, crea una categoría; en **Plantillas**, define criterios numéricos, Cumple/No cumple, escala con o sin puntos y texto cualitativo.
3. Crea una aplicación, selecciona fecha, plantilla y participantes concretos. Los monaguillos activos no se agregan automáticamente.
4. Captura respuestas y comprueba que la puntuación solo aparece cuando están contestados los criterios puntuables. Guarda resultados cualitativos con una cuenta que tenga `evaluations.read_observations`.
5. Edita una plantilla para crear una nueva versión y abre una aplicación anterior: debe conservar los criterios y nombres anteriores. Cierra la aplicación y comprueba que impide cambios; reabre con `evaluations.close`.
6. Revisa filtros, estadísticas por versión e historial dentro del expediente. Consulta puede leer resultados, pero no texto cualitativo u observaciones individuales.

## Probar celebraciones manualmente

1. Confirma que `202612030001_expand_celebration_assignments.sql` esté aplicada con `php backend\bin\migrate.php status`.
2. Usa una cuenta Administrador o Coordinador y crea tipos de celebración y roles desde **Celebraciones**. Ambos catálogos se pueden desactivar sin alterar asignaciones históricas.
3. Programa celebraciones, incluso varias en la misma fecha, y define los cupos requeridos para cada rol. Solo se pueden asignar monaguillos activos.
4. Asigna titulares y, cuando corresponda, suplentes. Si una persona ya ocupa otro puesto, incluso del mismo rol, la interfaz pide confirmación explícita. No se permite que sea titular y suplente del mismo puesto. Los cupos vacantes cuentan titulares requeridos aún no asignados; suplentes no los ocupan.
5. Comprueba sustituciones, el detalle de la celebración y el historial de cada expediente. Marca una celebración como completada o cancelada; las asignaciones no se borran físicamente.
6. La cuenta Consulta puede leer celebraciones e historial, pero no crear ni modificar catálogos, eventos o asignaciones.

## Estructura actual

```text
frontend/
  public/                 # favicon y recursos estáticos
  src/
    app/                  # sesión, login, navegación y páginas
    features/monaguillos/ # lista, detalle, historial y formulario de expedientes
    features/mass-schedules/ # horarios habituales, periodos y catálogo de tipos litúrgicos
    features/attendance/  # sesiones configurables, marcas, historial y estadísticas
    features/evaluations/ # tipos, plantillas versionadas, aplicaciones e historial
    features/celebrations/ # agenda, catálogos, cupos, asignaciones e historial
    services/             # cliente tipado para la API
backend/
  bin/                    # creación de base, administrador inicial y migraciones
  public/                 # entrada HTTP y router del servidor PHP local
  src/
    Config/               # carga de variables de entorno
    Http/                 # router y respuestas JSON
    Http/Controllers/     # salud, autenticación, usuarios y módulos de dominio
    Infrastructure/Database/ # PDO y ejecutor de migraciones
    Infrastructure/Users/ # administración de cuentas
    Infrastructure/Monaguillos/ # expedientes y almacenamiento privado de fotografías
    Infrastructure/Evaluations/ # validación, snapshots, resultados e informes
    Infrastructure/Celebrations/ # catálogos, eventos, cupos, asignaciones e historial
    Infrastructure/MassSchedules/ # tipos litúrgicos y periodos de horarios habituales
    Security/              # sesiones, CSRF y permisos
    bootstrap.php
    routes.php            # declaración de rutas
  .env.example            # configuración ficticia, sin credenciales reales
database/
  migrations/             # esquema versionado y tracking de migraciones
docs/                     # análisis, estrategia de importación y requisitos
ARCHITECTURE.md
DATABASE.md
SECURITY.md
BACKUP.md
```

El directorio `database/migrations/` contiene el esquema versionado; las migraciones solo se ejecutan mediante el comando CLI indicado arriba.

## API disponible

| Método | Ruta | Propósito |
|---|---|---|
| `GET` | `/api/health` | Confirma que el backend responde sin consultar la base de datos. |
| `GET` | `/api/health/database` | Diagnóstico protegido de conexión y estado de migraciones. |
| `GET` | `/api/auth/me` | Consulta la sesión y entrega un token CSRF. |
| `POST` | `/api/auth/login` | Inicia sesión con usuario y contraseña; requiere CSRF. |
| `POST` | `/api/auth/logout` | Cierra la sesión; requiere CSRF. |
| `GET` | `/api/users` | Lista usuarios y roles; requiere permiso `users.read`. |
| `POST` | `/api/users` | Crea una cuenta; requiere permiso `users.manage` y CSRF. |
| `PATCH` | `/api/users/{id}` | Cambia rol o estado de una cuenta; requiere permiso `users.manage` y CSRF. |
| `POST` | `/api/users/{id}/password` | Restablece contraseña e invalida sesiones existentes; requiere permiso `users.manage` y CSRF. |
| `GET` | `/api/monaguillos` | Lista, busca y filtra expedientes; requiere `monaguillos.read`. |
| `GET` | `/api/monaguillos/{id}` | Consulta expediente; datos del tutor requieren `monaguillos.read_contact`. |
| `POST` | `/api/monaguillos` | Registra expediente; requiere `monaguillos.create` y CSRF. |
| `PATCH` | `/api/monaguillos/{id}` | Edita expediente; requiere `monaguillos.update` y CSRF. |
| `PATCH` | `/api/monaguillos/{id}/status` | Activa/desactiva con fecha efectiva; requiere `monaguillos.manage_status` y CSRF. |
| `GET` | `/api/monaguillos/{id}/photo` | Lee fotografía privada; requiere `monaguillos.read_photo`. |
| `POST` | `/api/monaguillos/{id}/photo` | Sube fotografía; requiere `monaguillos.update` y CSRF. |
| `DELETE` | `/api/monaguillos/{id}/photo` | Retira fotografía; requiere `monaguillos.update` y CSRF. |
| `GET` | `/api/attendance/session-types` | Lista tipos de actividad; requiere `attendance.read`. |
| `POST` | `/api/attendance/session-types` | Crea tipo configurable; requiere `attendance.create` y CSRF. |
| `GET` | `/api/attendance/sessions` | Lista y filtra sesiones; requiere `attendance.read`. |
| `POST` | `/api/attendance/sessions` | Crea sesión y su lista inicial Pendiente; requiere `attendance.create` y CSRF. |
| `GET` | `/api/attendance/sessions/{id}` | Consulta detalle y marcas; requiere `attendance.read`. |
| `PATCH` | `/api/attendance/sessions/{id}` | Edita sesión abierta; requiere `attendance.update` y CSRF. |
| `PATCH` | `/api/attendance/sessions/{id}/status` | Cierra/reabre; requiere `attendance.close` y CSRF. |
| `GET` | `/api/attendance/sessions/{id}/eligible-participants` | Consulta monaguillos activos aún no agregados; requiere lectura. |
| `POST` | `/api/attendance/sessions/{id}/participants` | Agrega participante explícitamente; requiere `attendance.update` y CSRF. |
| `PATCH` | `/api/attendance/sessions/{id}/records` | Guarda estados individuales; requiere `attendance.manage_status` y CSRF. |
| `GET` | `/api/attendance/statistics` | Consulta estadísticas por fecha; requiere `attendance.read`. |
| `GET` | `/api/attendance/monaguillos/{monaguilloId}/history` | Consulta historial individual; requiere lectura de asistencia y expedientes. |
| `GET` | `/api/evaluations/types` | Lista tipos configurables; requiere `evaluations.read`. |
| `POST` / `PATCH` | `/api/evaluations/types[/{id}]` | Crea/edita tipos; requiere `evaluations.manage_templates` y CSRF. |
| `GET` | `/api/evaluations/templates` | Lista plantillas y su versión más reciente. |
| `POST` / `PATCH` | `/api/evaluations/templates[/{id}]` | Crea/edita plantillas; cada edición crea una versión nueva. |
| `GET` / `POST` | `/api/evaluations/applications` | Lista aplicaciones o crea una con participantes explícitos. |
| `GET` | `/api/evaluations/applications/{id}` | Consulta snapshot y resultados; observaciones requieren permiso adicional. |
| `PATCH` | `/api/evaluations/applications/{id}` | Edita metadatos de una aplicación abierta. |
| `PATCH` | `/api/evaluations/applications/{id}/status` | Cierra o reabre una aplicación con `evaluations.close`. |
| `POST` | `/api/evaluations/applications/{id}/participants` | Agrega un participante activo explícitamente. |
| `PATCH` | `/api/evaluations/applications/{id}/participants/{monaguilloId}/result` | Registra respuestas validadas y auditoría de responsable. |
| `GET` | `/api/evaluations/monaguillos/{monaguilloId}/history` | Consulta historial filtrado; requiere permisos de evaluaciones y expedientes. |
| `GET` | `/api/evaluations/statistics` | Consulta resultados y tendencias separados por versión. |
| `GET` | `/api/celebrations/types` | Lista tipos; requiere `celebrations.read`. |
| `POST` / `PATCH` | `/api/celebrations/types[/{id}]` | Crea o edita tipos; requiere `celebrations.manage_types` y CSRF. |
| `GET` | `/api/celebrations/roles` | Lista roles litúrgicos; requiere `celebrations.read`. |
| `POST` / `PATCH` | `/api/celebrations/roles[/{id}]` | Crea o edita roles; requiere `celebrations.manage_roles` y CSRF. |
| `GET` | `/api/celebrations` | Lista y filtra celebraciones por texto, fecha, tipo y estado; requiere `celebrations.read`. |
| `POST` | `/api/celebrations` | Programa una celebración con cupos explícitos; requiere `celebrations.create` y CSRF. |
| `GET` | `/api/celebrations/{id}` | Consulta evento, cupos y asignaciones; requiere `celebrations.read` y `monaguillos.read`. |
| `PATCH` | `/api/celebrations/{id}` | Edita datos de una celebración programada; requiere `celebrations.update` y CSRF. |
| `PATCH` | `/api/celebrations/{id}/status` | Completa o cancela; requiere `celebrations.update` o `celebrations.cancel`, según el estado. |
| `PATCH` | `/api/celebrations/{id}/requirements` | Actualiza cupos; requiere `celebrations.update` y CSRF. |
| `POST` | `/api/celebrations/{id}/assignments` | Asigna titular o suplente; requiere `celebrations.manage_assignments` y CSRF. Un conflicto con otro rol exige confirmación explícita. |
| `DELETE` | `/api/celebrations/{id}/assignments/{assignmentId}` | Retira una asignación de forma lógica; requiere `celebrations.manage_assignments` y CSRF. |
| `GET` | `/api/celebrations/monaguillos` | Lista monaguillos activos para asignación; requiere `celebrations.read` y `monaguillos.read`. |
| `GET` | `/api/celebrations/monaguillos/{monaguilloId}/history` | Consulta historial por periodo/tipo; requiere `celebrations.read_history` y `monaguillos.read`. |
| `GET` | `/api/mass-schedules/services` | Lista tipos de servicio litúrgico; requiere `mass_schedules.read`. |
| `POST` / `PATCH` | `/api/mass-schedules/services[/{id}]` | Crea/edita tipos; requiere `mass_schedules.manage` y CSRF. |
| `GET` | `/api/mass-schedules/periods` | Lista periodos de horarios; requiere `mass_schedules.read`. |
| `POST` | `/api/mass-schedules/periods` | Crea periodo y aplica cambios explícitos; requiere `mass_schedules.manage` y CSRF. |
| `GET` | `/api/mass-schedules` | Consulta el periodo vigente con filtros; requiere `mass_schedules.read`. |
| `GET` | `/api/mass-schedules/periods/{id}` | Consulta un periodo histórico; requiere `mass_schedules.read`. |
| `GET` | `/api/mass-schedules/monaguillos/{monaguilloId}/history` | Consulta horarios anteriores del expediente; requiere `mass_schedules.read`. |

Roles iniciales: Administrador, Coordinador y Consulta. Expedientes está habilitado para Administrador y Coordinador; Consulta tiene lectura de datos básicos, sin contacto del tutor ni fotografías. El servidor aplica los permisos; la interfaz solo oculta opciones no autorizadas y no sustituye esa validación. Las imágenes y respaldos se guardan bajo `APP_STORAGE_PATH`, fuera del webroot y en una ruta exclusiva por instalación. El backend envía respuestas JSON también para rutas inexistentes y métodos no permitidos. Las credenciales reales van en `backend/.env`, excluido de Git; `backend/.env.example` solo contiene valores ficticios.
