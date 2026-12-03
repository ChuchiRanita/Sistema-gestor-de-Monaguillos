# Coordinación de monaguillos

Aplicación web administrativa para la coordinación de monaguillos. Incluye frontend React/TypeScript, API REST en PHP con PDO, migraciones SQL, autenticación por sesión, administración básica de usuarios y expedientes de monaguillos. Asistencias, evaluaciones, celebraciones, PWA y sincronización offline siguen pendientes.

## Requisitos locales

- Node.js y npm para el frontend.
- Laragon 8.9.0 con PHP CLI 8.3.37 en este equipo (el código PHP debe seguir siendo compatible con PHP 8.2).
- PHP debe tener habilitado `pdo_mysql`.
- El motor local detectado es MySQL Community Server 8.4.3, no MariaDB. La conexión y las migraciones locales se verificaron contra esta versión; inicia MySQL desde Laragon antes de usar la aplicación.
- El hosting NEUBOX usará MariaDB; su versión todavía debe confirmarse.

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

   Configura `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` y `DB_PASSWORD` con valores locales. `DB_USERNAME`/`DB_PASSWORD` son para la aplicación y solo deben tener permisos sobre su base. `DB_CREATE_USERNAME`/`DB_CREATE_PASSWORD` son temporales para crear la base y deben pertenecer a una cuenta con permiso `CREATE DATABASE`. No uses los valores ficticios del ejemplo como credenciales reales. Configura también `DIAGNOSTICS_TOKEN` con un valor aleatorio privado.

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

La migración inicial es compatible con el subconjunto SQL común a MySQL 8 y MariaDB, pero debe validarse contra la versión de MariaDB de NEUBOX antes de desplegar. MySQL y MariaDB hacen commits implícitos en DDL, así que una migración de creación de tablas no puede ser atómica en una sola transacción.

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

## Probar expedientes manualmente

1. Confirma que `php backend\bin\migrate.php status` indique que las migraciones están actualizadas.
2. Inicia el backend y Vite, inicia sesión con una cuenta Administrador o Coordinador y abre **Monaguillos**.
3. Registra un expediente ficticio (sin datos de una persona real): nombre, apellidos y fecha de ingreso son obligatorios; nacimiento, observaciones y contacto del tutor son opcionales.
4. Comprueba búsqueda, filtro de estado, detalle, edición, desactivación y reactivación. Si pruebas fotografía, usa una imagen JPG, PNG o WebP de hasta 2 MB; la carga se sirve solo a cuentas con permiso.
5. Si pruebas con una cuenta Consulta, debe poder ver los datos básicos y no debe recibir contacto del tutor ni fotografías; no verá acciones de escritura.

No existe borrado físico desde la interfaz, para conservar el expediente y sus futuras relaciones históricas. En la base local se pueden conservar expedientes ficticios para pruebas o retirarlos únicamente mediante un procedimiento controlado de desarrollo, nunca eliminando registros reales.

## Estructura actual

```text
frontend/
  public/                 # favicon y recursos estáticos
  src/
    app/                  # sesión, login, navegación y páginas
    features/monaguillos/ # lista, detalle y formulario de expedientes
    services/             # cliente tipado para la API
backend/
  bin/                    # creación de base, administrador inicial y migraciones
  public/                 # entrada HTTP y router del servidor PHP local
  src/
    Config/               # carga de variables de entorno
    Http/                 # router y respuestas JSON
    Http/Controllers/     # salud, autenticación, usuarios y monaguillos
    Infrastructure/Database/ # PDO y ejecutor de migraciones
    Infrastructure/Users/ # administración de cuentas
    Infrastructure/Monaguillos/ # expedientes y almacenamiento privado de fotografías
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
| `PATCH` | `/api/monaguillos/{id}/status` | Activa/desactiva; requiere `monaguillos.manage_status` y CSRF. |
| `GET` | `/api/monaguillos/{id}/photo` | Lee fotografía privada; requiere `monaguillos.read_photo`. |
| `POST` | `/api/monaguillos/{id}/photo` | Sube fotografía; requiere `monaguillos.update` y CSRF. |
| `DELETE` | `/api/monaguillos/{id}/photo` | Retira fotografía; requiere `monaguillos.update` y CSRF. |

Roles iniciales: Administrador, Coordinador y Consulta. Expedientes está habilitado para Administrador y Coordinador; Consulta tiene lectura de datos básicos, sin contacto del tutor ni fotografías. El servidor aplica los permisos; la interfaz solo oculta opciones no autorizadas y no sustituye esa validación. Las imágenes se guardan en `backend/storage/monaguillos`, fuera del webroot. El backend envía respuestas JSON también para rutas inexistentes y métodos no permitidos. Las credenciales reales van en `backend/.env`, excluido de Git; `backend/.env.example` solo contiene valores ficticios.
