# Publicacion en NEUBOX

## Estado y datos confirmados

Datos proporcionados para el hosting:

- Dominio: `chichuasa-chicome.com.mx`.
- Document root: `/home/chichuas/public_html`.
- PHP 8.2, MariaDB 11.4.13 y HTTPS activo.
- Extensiones indicadas como activas: `pdo_mysql`, `fileinfo`, `Phar` y `zlib`.
- Hosting compartido sin Cron Jobs.
- SSH, Terminal de cPanel, comandos externos, `mod_rewrite`, `AllowOverride`, `open_basedir` y funciones PHP deshabilitadas: pendientes de confirmar.
- `/home/chichuas/monaguillos-storage` es una ruta candidata. No se ha comprobado que exista, sea escribible o exclusiva.

La version local inspeccionada es MySQL Community Server 8.4.3. La conexion local responde y las 14 migraciones aparecen al dia. No hay un cliente ni un servidor MariaDB local disponible; no se instalo ni inicio otro servicio. Por tanto, la compatibilidad con MariaDB 11.4.13 sigue sin prueba directa.

## Compatibilidad SQL

Las siguientes migraciones se inspeccionaron estaticamente. La columna de estado no equivale a una ejecucion en MariaDB.

| Migracion | Evaluacion estatica | Prueba directa en MariaDB 11.4.13 |
|---|---|---|
| `202612020001_create_initial_schema.sql` | Compatible segun inspeccion: InnoDB, `CHAR`, `DATETIME`, indices y claves foraneas comunes. | Pendiente |
| `202612020002_seed_role_permissions.sql` | Compatible segun inspeccion: `INSERT IGNORE` y `INSERT ... SELECT`. | Pendiente |
| `202612020003_add_users_auth_version.sql` | Compatible segun inspeccion: `ALTER TABLE` y columnas ordinarias. | Pendiente |
| `202612020004_create_login_attempts.sql` | Compatible segun inspeccion: tabla InnoDB, claves e indices ordinarios. | Pendiente |
| `202612020005_add_monaguillo_profiles.sql` | Compatible segun inspeccion: `INSERT IGNORE` y un `ALTER TABLE` con varias adiciones. | Pendiente |
| `202612020006_expand_attendance_workflow.sql` | Compatible segun inspeccion: `ALTER TABLE`, claves foraneas, indices y semillas. | Pendiente |
| `202612020007_expand_evaluation_workflow.sql` | Compatible segun inspeccion: `ALTER TABLE`, snapshots y claves foraneas. | Pendiente |
| `202612030001_expand_celebration_assignments.sql` | Compatible segun inspeccion: `ALTER TABLE`, `UPDATE` y tablas InnoDB. | Pendiente |
| `202612030002_add_mass_schedule_periods.sql` | Compatible segun inspeccion: tablas, claves foraneas, indices e insercion de periodos. | Pendiente |
| `202612030003_add_coordination_settings.sql` | Compatible segun inspeccion: tabla InnoDB, clave primaria y fecha actualizable. | Pendiente |
| `202612030004_expand_audit_log.sql` | Compatible segun inspeccion: `ALTER TABLE` y `UPDATE ... CASE`. | Pendiente |
| `202612030005_require_audit_result.sql` | Compatible segun inspeccion: modificacion de columna con `ALTER TABLE`. | Pendiente |
| `202612030006_add_backup_permission.sql` | Compatible segun inspeccion: semillas `INSERT IGNORE`. | Pendiente |
| `202612030007_repair_backup_permission_seed.sql` | Compatible segun inspeccion: `INSERT ... SELECT ... FROM DUAL` y semillas. | Pendiente |

El esquema evita tipos JSON nativos y caracteristicas declaradas exclusivas de MySQL; usa `InnoDB`, `utf8mb4_unicode_ci`, `ascii_bin`, UUID `CHAR(36)`, `DATETIME`, claves foraneas y restricciones comunes. El SQL de la aplicacion usa `UTC_TIMESTAMP`, `DATE_ADD`/`DATE_SUB`, `COALESCE`, `FOR UPDATE`, `information_schema`, `SHOW CREATE TABLE`, `SHOW COLUMNS`, `SET FOREIGN_KEY_CHECKS`, `INSERT IGNORE` y `ON DUPLICATE KEY UPDATE`. Estas construcciones existen en ambos motores segun inspeccion.

**Riesgo potencial, no incompatibilidad confirmada:** `CoordinationSettingsAdministration` emplea `VALUES(organization_name)` dentro de `ON DUPLICATE KEY UPDATE`. MariaDB lo admite; MySQL lo marca obsoleto en versiones modernas. No es un bloqueo conocido para MariaDB 11.4.13, pero conviene cubrir esa consulta con la prueba de motor.

El exportador genera SQL a partir de `SHOW CREATE TABLE`, desactiva temporalmente la comprobacion de FKs al reconstruir tablas y reescribe los datos. No se ha exportado ni restaurado contra MariaDB. El SQL de respaldo contiene `DROP TABLE IF EXISTS`; solo debe importarse en una base aislada y vacia.

El ejecutor compara checksums y orden de migraciones. DDL puede producir commits implicitos en ambos motores; si una migracion compuesta falla despues de un `ALTER TABLE`, puede dejar una estructura parcial sin registro de migracion. Antes de ejecutar migraciones en hosting, crea un respaldo, detiene escrituras, ejecuta `status`, aplica `migrate` una sola vez y vuelve a comprobar `status`. Una falla requiere inspeccionar el estado antes de reintentar; no edites migraciones ya aplicadas.

**Conclusion:** compatibilidad probable por inspeccion, no certificada. Antes de operar con datos reales hay que ejecutar las 14 migraciones en una base MariaDB 11.4.13 vacia, repetir `status`, probar las operaciones principales y verificar un respaldo y una restauracion en otra base MariaDB aislada.

## Configuracion de produccion

El paquete incluye `private_app/backend/.env.neubox.example`. Copialo como `private_app/backend/.env` y completa solo valores proporcionados por cPanel:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://chichuasa-chicome.com.mx
APP_STORAGE_PATH=
DB_HOST=
DB_DATABASE=
DB_USERNAME=
DB_PASSWORD=
DIAGNOSTICS_TOKEN=
```

- `APP_STORAGE_PATH`, `DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` y `DIAGNOSTICS_TOKEN` deben completarse; no inventes valores. El puerto usa el valor por defecto `3306`, a menos que NEUBOX indique otro; en ese caso agrega `DB_PORT` con el valor confirmado.
- Usa el host, nombre y usuario exactos que muestra cPanel; las cuentas de hosting suelen tener prefijos.
- `APP_URL` y `APP_DEBUG` no son leidos actualmente por el codigo PHP. `APP_ENV=production` activa la cookie `Secure`; el manejador PHP desactiva la presentacion de errores. Se conservan las dos variables de documentacion, pero no controlan esas funciones.
- La interfaz usa `/api` en el mismo origen por defecto. No configures un host distinto ni secretos `VITE_*` en el frontend.
- PHP carga `private_app/backend/.env`; las variables del proceso prevalecen sobre el archivo. Mantener el archivo fuera de `public_html` y aplicar permisos privados compatibles con el usuario PHP (por ejemplo, empezar con acceso solo al usuario propietario, no `777`).
- No subir el `.env` local, credenciales, bases de datos, fotos ni respaldos.

## Almacenamiento privado

`APP_STORAGE_PATH` debe ser absoluto, sin segmentos `..`, no ser enlace simbolico y resolver fuera de `backend/public` y del `DOCUMENT_ROOT` real. Las carpetas hijas son `monaguillos/` y `backups/`. El codigo valida que PHP pueda resolver la ubicacion privada cuando la usa; no puede comprobar si otra instalacion comparte la misma ruta. La exclusividad se garantiza reservando una ruta dedicada y no configurandola en otras instalaciones.

Procedimiento cuando se haya confirmado la ruta con NEUBOX:

1. En cPanel, comprueba el arbol de directorios y confirma que la ruta este fuera de `/home/chichuas/public_html`. No asumas que `/home/chichuas/monaguillos-storage` existe o que es escribible.
2. Si no existe, creala con File Manager o desde Terminal/SSH en la ubicacion privada aprobada. No la crees dentro de `public_html`.
3. Configura esa ruta absoluta en `APP_STORAGE_PATH` del `.env` privado.
4. Desde Terminal/SSH, ejecuta desde la raiz que contiene `private_app`:

   ```sh
   php private_app/backend/bin/check-storage.php --document-root=/home/chichuas/public_html
   ```

   El comando comprueba el `DOCUMENT_ROOT`, crea si hacen falta el directorio raiz y los subdirectorios `monaguillos`/`backups`, escribe y lee un archivo aleatorio temporal en cada uno y lo elimina. Los directorios creados quedan disponibles para la aplicacion; no se abren fotos ni respaldos existentes.
5. Si PHP no puede crear, leer o eliminar la prueba, detente. Pide a NEUBOX que confirme el usuario efectivo de PHP, `open_basedir` y permisos. No cambies permisos a `777`.
6. La ruta debe ser exclusiva de esta instalacion. Esa condicion requiere comprobacion operativa; el script no puede inspeccionar configuraciones privadas de otras aplicaciones.

El comando CLI de comprobacion no se ha ejecutado en NEUBOX ni en la carpeta local existente. Si no hay Terminal/SSH, se puede probar la ruta antes de instalar la aplicacion con el comprobador web temporal `backend/bin/neubox-storage-web-check.php.template`, siguiendo el procedimiento siguiente. El comprobador no se incluye en el paquete de produccion.

### Comprobacion web temporal sin CLI

Esta alternativa crea un endpoint publico durante un intervalo breve; solo debe usarse con HTTPS, un token aleatorio fuerte en un encabezado HTTP y eliminacion inmediata. No permite consultar directorios ni recibe rutas del usuario.

1. En PowerShell local, genera un token de 256 bits y su hash SHA-256. Conserva el token solo en la memoria de esa terminal; nunca lo pongas en la URL, en un archivo o en el repositorio:

   ```powershell
   $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
   $bytes = New-Object byte[] 32
   $rng.GetBytes($bytes)
   $token = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
   $sha = [System.Security.Cryptography.SHA256]::Create()
   $tokenHash = ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($token)))).Replace('-', '').ToLowerInvariant()
   $tokenHash
   ```

2. Haz una copia de la plantilla temporal y sustituye `REPLACE_WITH_64_HEX_SHA256_HASH` por el hash mostrado, no por el token. Sube solo esa copia mediante cPanel File Manager a `/home/chichuas/public_html` con un nombre temporal impredecible y extension `.php`. No subas el token. No la subas si no esta confirmado que el servidor ejecuta los archivos `.php` con PHP; si el codigo fuente se descarga o se muestra, elimina el archivo inmediatamente y no envies el token.
3. Desde la misma PowerShell local, ejecuta una unica solicitud HTTPS POST; sustituye el nombre por el archivo temporal elegido:

   ```powershell
   $headers = @{ 'X-Storage-Check-Token' = $token }
   Invoke-RestMethod -Method Post -Uri 'https://chichuasa-chicome.com.mx/NOMBRE-ALEATORIO.php' -Headers $headers -ContentType 'application/json' -Body '{}'
   ```

   La respuesta no muestra rutas ni errores internos. `candidateDirectory` indica si la carpeta ya existia, se creo para la prueba o no estuvo disponible; `phpCanCreateDirectory` sera `null` si ya existia. `phpCanWriteReadDeleteProbe` solo sera `true` si PHP pudo crear, escribir, leer y borrar su propio archivo aleatorio. Si la carpeta se creo para la prueba, `createdDirectoryRemoved` informa si pudo quitarse al terminar. El endpoint intenta eliminarse despues del primer uso autenticado (`checkerRemoved`).
4. En cPanel File Manager, elimina inmediatamente el archivo `.php` temporal despues de cualquier intento, aunque `checkerRemoved` indique `true` o la solicitud devuelva 404; confirma que su URL ya no responda. Si `probeDeleted` indica `false`, elimina exclusivamente el archivo cuyo nombre aparece en `probeFile`. Si `createdDirectoryRemoved` indica `false`, no repitas la prueba ni borres archivos de esa carpeta: pide a NEUBOX que revise la limpieza. No borres ningun archivo preexistente.
5. Cierra la terminal que contiene `$token` para descartarlo. No publiques la respuesta completa ni el token.

La prueba comprueba exclusivamente `/home/chichuas/monaguillos-storage`; nunca enumera ni lee sus archivos. Un resultado fallido no distingue por si solo entre `open_basedir`, permisos, propietario o politicas del plan: pide a NEUBOX que revise esa causa. Una respuesta 404 puede significar tambien que el hosting no entrego el encabezado personalizado `X-Storage-Check-Token`; no intentes mover el token a la URL.

## Paquete de produccion

Desde PowerShell en la raiz del repositorio, genera el ZIP en una carpeta de salida ya existente:

```powershell
.\scripts\New-NeuboxPackage.ps1 -OutputPath 'C:\ruta\privada\monaguillos-neubox.zip'
```

El script compila el frontend fijando la API en `/api`, distribuye los archivos necesarios, lista su contenido y verifica el ZIP. No instala dependencias y no modifica `backend/.env`. El paquete contiene:

```text
public_html/                         # contenido compilado de frontend/dist
  .htaccess                          # fallback SPA; excluye /api
  api/
    .htaccess                        # reenvia rutas /api al entry point
    index.php                        # puente al backend privado
private_app/
  backend/
    .env.neubox.example
    bin/                             # migraciones, alta inicial y prueba de almacenamiento
    public/index.php
    src/
  database/migrations/               # las 14 migraciones
README.md
DEPLOYMENT.md
BACKUP.md
SECURITY.md
PACKAGE-MANIFEST.txt
```

Se excluyen `.env`, workbook, `backend/storage`, fotos, respaldos, bases de datos, `node_modules`, fuentes del frontend y archivos temporales. No incluye `backend/bin/create-database.php`; la base se crea desde cPanel y la aplicacion usa autoload propio, sin `vendor/` ni Composer.

El build y la verificacion del ZIP deben completarse cada vez antes de distribuir una nueva version. Guarda el paquete fuera del repositorio, en una ubicacion privada, y comprueba la lista `PACKAGE-MANIFEST.txt`.

## Instalacion en orden

### Acciones desde cPanel

1. Crear una base MariaDB y un usuario exclusivo para la aplicacion. Asignar al usuario los privilegios de la base necesarios para migraciones; no usar la cuenta `root` ni los datos locales.
2. Registrar el host, nombre de base, usuario y puerto que muestre el panel. No adivinar prefijos ni nombres.
3. Configurar el dominio con HTTPS activo y seleccionar PHP 8.2.
4. Confirmar las extensiones `pdo_mysql`, `fileinfo`, `Phar` y `zlib` mediante el panel o una comprobacion privada. Las extensiones fueron reportadas como activas, pero falta verificar su disponibilidad efectiva desde PHP web/CLI.
5. Confirmar si el plan permite alojar `private_app` fuera de `public_html`. No colocar el codigo ni el `.env` en una ruta que pueda servirse por HTTP.
6. Crear el almacenamiento privado solo despues de confirmar la ruta y sus permisos.
7. Subir el paquete a una ubicacion temporal privada. Distribuir el contenido de `public_html/` al document root y `private_app/` a `/home/chichuas/private_app` (hermano de `public_html`). No subir el ZIP al document root.
8. Copiar `.env.neubox.example` a `.env` dentro de `private_app/backend/`, completar los valores confirmados y proteger el archivo.
9. Antes de instalar los `.htaccess`, respaldar cualquier `.htaccess` existente e inspeccionar sus reglas. El paquete requiere Apache con `mod_rewrite` y permisos de `AllowOverride` equivalentes; confirmar estas capacidades con NEUBOX. Si no existen, no publicar hasta definir una configuracion equivalente compatible con el hosting.

### Acciones que requieren PHP CLI en SSH o Terminal de cPanel

10. Verificar que la conexion apunta a la base nueva: ejecutar `php private_app/backend/bin/migrate.php status`. La base vacia debe mostrar 14 migraciones pendientes.
11. Aplicar una sola vez `php private_app/backend/bin/migrate.php migrate`; volver a ejecutar `status` y confirmar estado al dia. En produccion, respaldar antes y no ejecutar durante escrituras. No ejecutar el comando desde una ruta web.
12. Ejecutar el comprobador de almacenamiento de la seccion anterior.
13. Crear el primer Administrador de forma interactiva:

    ```sh
    php private_app/backend/bin/create-admin.php
    ```

    No se incluye ni se debe crear un instalador HTTP publico. El script necesita una terminal interactiva y `shell_exec` para ocultar la entrada de contrasena en sistemas tipo Unix; si falta SSH/Terminal o la funcion esta deshabilitada, **detente** y solicita a NEUBOX un mecanismo privado. No insertes hashes manualmente ni expongas contrasenas en comandos o archivos.

SSH/Terminal y la disponibilidad de `shell_exec` no estan confirmados. Sin una forma privada de ejecutar migraciones y crear la primera cuenta, la instalacion no puede completarse de manera segura solo con el panel web.

### Verificaciones posteriores

14. En HTTPS, confirmar que `/`, `/manifest.webmanifest`, `/sw.js`, los iconos y `/api/health` se sirven correctamente. Confirmar que `/api/health/database` responde solo con el `DIAGNOSTICS_TOKEN` configurado y que indica migraciones actualizadas.
15. Probar inicio/cierre de sesion y permisos con cuentas autorizadas. Comprobar que una llamada privada sin sesion se rechaza; no compartir tokens o respuestas que contengan datos personales.
16. Probar la carga, lectura y retiro de una imagen sintetica. Confirmar que la imagen no tenga URL publica directa y que el endpoint respete permisos.
17. Crear un respaldo inicial, descargarlo por el flujo autenticado y verificar su SHA-256. No compartirlo ni dejarlo en `public_html`. Ensayar restauracion solo en otra base y almacenamiento aislados, nunca sobre la base activa.
18. Probar instalacion PWA en Android, iOS y computadora; confirmar que Cache Storage contiene solo recursos publicos y que las respuestas `/api` no quedan en cache.

No se ha desplegado ni probado ningun archivo en NEUBOX. La compatibilidad real de reescritura, rutas privadas, permisos, limites de tiempo/tamano, CLI, MariaDB, fotografias y respaldos debe validarse en el hosting antes de usar datos reales.

## Informacion pendiente de cPanel/NEUBOX

- Host y puerto MariaDB, nombre de base y usuario exactos.
- Confirmacion de acceso a Terminal/SSH y PHP CLI.
- Estado de `shell_exec`, `proc_open`, `open_basedir` y usuario efectivo de PHP.
- Confirmacion de que `private_app` puede permanecer fuera del document root y que `/home/chichuas/monaguillos-storage` es creable, legible, escribible y exclusiva.
- Servidor web, `mod_rewrite`, `AllowOverride` y reglas `.htaccess` disponibles.
- Limites PHP/web para subida de imagen, tiempo de solicitud, memoria y almacenamiento.
- Confirmacion efectiva de extensiones para procesos PHP web y CLI.
- Limites de importacion del panel y procedimiento permitido para restaurar en una base vacia.
