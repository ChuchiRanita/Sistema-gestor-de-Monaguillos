# Arquitectura técnica

## Alcance y decisiones

La aplicación será una PWA administrativa de una sola coordinación y de hasta cinco cuentas operadoras activas. Se propone un **monolito modular**: frontend React estático, una API REST en PHP y una base MariaDB. No se requieren microservicios, contenedores, servicios externos ni procesos programados.

Esta arquitectura cumple los requisitos de `AGENTS.md`, `docs/ANALISIS_EXCEL.md`, `docs/IMPORT_STRATEGY.md` y `docs/REQUIREMENTS.md`. El Excel sirve como referencia de los procesos actuales; no fija el número de tipos de evaluación, sesiones, celebraciones, servicios o roles.

La hoja INVENTARIO no participa en el modelo ni en una importación futura.

La implementación actual incluye expedientes, asistencia, evaluaciones, celebraciones/asignaciones, horarios habituales de misa, configuración general, consulta de auditoría y respaldos administrativos. Configuración guarda el nombre institucional, enlaza a los módulos que ya administran sus catálogos y muestra el estado de la API; no duplica catálogos ni expone el diagnóstico protegido de la base de datos. Celebraciones permanece independiente de los horarios habituales y reutiliza las tablas de dominio existentes, con una migración incremental para snapshots, cupos, suplencias, auditoría de responsables y permisos. Los eventos de auditoría se guardan en la misma transacción que la operación y la API de consulta no devuelve los valores internos antes/después. Los horarios de misa reutilizan `services` y `monaguillo_services`, con periodos de vigencia y periodos de participación históricos; `availability` sigue siendo un concepto separado y aún no está implementado. La PWA es instalable y conserva únicamente el shell público; no permite consultar ni modificar datos de la aplicación sin conexión.

## Arquitectura general

```text
Navegador en Android / iOS / computadora
┌───────────────────────────────────────────────┐
│ React + TypeScript + Vite (PWA estática)      │
│ UI mobile-first · Service Worker · IndexedDB │
└─────────────────────┬─────────────────────────┘
                      │ HTTPS, mismo origen
                      │ API REST /api/v1 (JSON)
┌─────────────────────▼─────────────────────────┐
│ PHP 8.2+ · autenticación · permisos           │
│ validación · reglas de aplicación · auditoría │
└─────────────────────┬─────────────────────────┘
                      │ PDO · consultas preparadas
┌─────────────────────▼─────────────────────────┐
│ MariaDB · InnoDB · claves foráneas · transacc.│
└───────────────────────────────────────────────┘
```

### Frontend

- React y TypeScript ofrecen una interfaz organizada por procesos: expedientes, horarios habituales de misa, asistencia, evaluaciones, celebraciones/asignaciones, consulta y administración.
- Vite sirve los archivos durante desarrollo y produce el paquete estático de producción. Node.js se usa localmente para desarrollo y compilación, no como servidor de producción.
- El diseño es responsive y mobile-first. La PWA se instala desde el navegador; no se desarrollan aplicaciones nativas ni se publica en tiendas.
- El manifest y el Service Worker se sirven desde la raíz del sitio. El Service Worker guarda el shell de la aplicación y recursos estáticos públicos versionados; excluye `/api`, respuestas JSON y toda solicitud que no sea `GET`.
- Al perderse la conexión con el navegador o la API, la interfaz desmonta las vistas autenticadas y avisa que no se guardan cambios offline. La API sigue siendo necesaria para iniciar sesión, consultar y modificar información.
- La sincronización offline y el almacenamiento local de operaciones todavía no están implementados. Cache Storage no contiene expedientes, fotografías privadas, asistencia, evaluaciones, credenciales ni respuestas API.
- La interfaz muestra claramente el estado local, pendiente, sincronizado o en conflicto. La interfaz nunca presenta una escritura local pendiente como confirmada por el servidor.

### Backend

- PHP 8.2 o superior, con código compatible con PHP 8.2 aunque Laragon local ejecute PHP 8.3.37.
- Una API REST JSON de mismo origen, con un punto de entrada pequeño y rutas explícitas. Las validaciones, permisos y reglas críticas se ejecutan en PHP; TypeScript no reemplaza validaciones del servidor.
- Un monolito modular y sencillo: controladores HTTP, validación/autorización, servicios de aplicación y acceso PDO. No se necesita un framework o una capa de mensajería adicional.
- Las escrituras que afecten varios registros usan transacciones MariaDB. Las excepciones se registran de forma segura y se devuelven como respuestas de error coherentes, sin filtrar consultas, rutas del servidor ni secretos.
- La autenticación propuesta usa sesiones PHP del lado servidor y cookies seguras de mismo origen, no tokens persistentes en `localStorage`.
- `BackupAdministration` exporta tablas InnoDB mediante PDO y guarda un archivo `tar.gz` con las fotos y migraciones en almacenamiento privado. No usa comandos de sistema, `mysqldump`, SSH ni Cron; la restauración es manual y no se ejecuta desde la API.
- Las fotografías y los respaldos usan el directorio absoluto `APP_STORAGE_PATH`, obligatorio y exclusivo por instalación; sus subdirectorios son `monaguillos/` y `backups/`. El backend rechaza rutas dentro del webroot.

### Base de datos

- MariaDB con InnoDB, claves foráneas, restricciones únicas y transacciones.
- Conjunto de tablas relacionales compartidas por tipos configurables. No se crea una tabla por cada evaluación, tipo de celebración o servicio.
- Identificadores UUID generados por cliente/servidor permiten identificar operaciones creadas offline antes de recibir respuesta. Se recomienda almacenarlos como `CHAR(36)` en esta escala, sujeto a validar colación y versión de MariaDB del hosting.
- El modelo completo y sus restricciones se describen en [DATABASE.md](./DATABASE.md).

## Comunicación y límites de confianza

1. La aplicación React solicita un recurso a `/api/...` mediante HTTPS.
2. El navegador envía la cookie de sesión de mismo origen; las operaciones que modifican datos incluyen token CSRF.
3. PHP autentica al usuario y comprueba su rol/permisos para cada operación. Valida tipos, rangos, relaciones y versiones esperadas.
4. La capa de aplicación usa PDO con parámetros enlazados. Las transacciones abarcan las escrituras relacionadas y su registro de auditoría.
5. PHP devuelve JSON con el resultado o un error identificable. La UI actualiza su estado confirmado solo con una respuesta válida del servidor.

Mantener frontend y API bajo el mismo origen reduce complejidad de CORS y permite cookies de sesión. No es autorización: PHP sigue verificando la identidad y los permisos.

## Organización de carpetas

La estructura objetivo se implementa progresivamente. Los módulos de interfaz y aplicación aún no creados son propuestas para etapas futuras.

```text
frontend/
  public/                 # manifest, iconos y activos PWA
  src/
    app/                  # arranque, rutas y configuración
    components/           # controles visuales reutilizables
    features/             # módulos funcionales, incluida auditoría
    services/             # cliente HTTP y contratos API
    offline/              # IndexedDB, cola y estado de sincronización
backend/
  bin/                    # herramientas CLI para base y migraciones
  public/
    index.php             # entrada HTTP pública de la API
  src/
    Config/               # variables de entorno
    Http/                 # rutas, controladores y respuestas JSON
    Application/          # casos de uso y validación
    Security/             # sesión, CSRF y permisos
    Infrastructure/
      Database/           # conexión PDO y migraciones
      BackupAdministration.php # exportación y custodia de respaldos privados
      Celebrations/       # catálogos, eventos, cupos, asignaciones e historial
      MassSchedules/      # tipos litúrgicos y periodos de horarios habituales
database/
  migrations/             # cambios versionados del esquema
  seed/                   # roles y permisos iniciales (etapa posterior)
docs/
```

La estructura real ya incluye `backend/src/Config`, `backend/src/Infrastructure/Database`, `backend/bin` y `database/migrations`. Se mantendrá una separación sencilla entre frontend, backend y base de datos. Las reglas de autorización y validación residen en el backend. Las migraciones son archivos versionados y se ejecutan explícitamente desde CLI, nunca en cada petición.

## Etapas futuras: funcionamiento offline y sincronización

La estrategia descrita a continuación es futura y no forma parte de la PWA instalable actual. Sus límites de seguridad y plataforma se describen también en [DATABASE.md](./DATABASE.md) y [SECURITY.md](./SECURITY.md).

- Comenzar offline progresivamente con operaciones administrativas de bajo riesgo que se definan con la coordinación; una opción inicial es capturar marcas de asistencia de sesiones descargadas previamente.
- Antes de permitir una edición offline, descargar únicamente el subconjunto de datos que el usuario necesita y está autorizado a consultar. No se permite administrar usuarios, permisos ni catálogos críticos sin conexión.
- Guardar en IndexedDB la operación pendiente, su UUID, datos mínimos, versión del registro leída y fecha local. La cola conserva orden y muestra errores/reintentos.
- Intentar sincronizar al abrir/recuperar la aplicación, al detectar conexión y mediante una acción manual. No depender de Background Sync, que no está disponible de forma uniforme, especialmente en iOS.
- El servidor aplica la operación de manera idempotente, vuelve a autenticar/autorizar y compara la versión esperada. Acepta, rechaza por validación o devuelve conflicto explícito; no hace *last write wins* silencioso.
- MariaDB es siempre la fuente oficial. El cliente conserva una operación no confirmada hasta recibir acuse; los cambios rechazados requieren revisión y no se descartan.
- iOS puede suspender la PWA, limitar almacenamiento y retirar datos locales. La PWA no promete sincronización en segundo plano ni almacenamiento offline permanente. Se informa al usuario que debe volver a abrir la app y sincronizar; la pérdida del dispositivo/almacenamiento local puede perder operaciones aún no enviadas.

## Desarrollo local

1. Abrir Laragon 8.9.0 y arrancar el servidor de base de datos instalado. En el entorno inspeccionado es MySQL Community Server 8.4.3, no MariaDB.
2. Usar PHP 8.3.37 localmente, evitando sintaxis, extensiones o comportamiento exclusivo de esa versión. La compatibilidad mínima a validar es PHP 8.2 y `pdo_mysql`.
3. Servir PHP mediante el servidor web que esté configurado en Laragon. No se presupone que sea Apache o Nginx hasta inspeccionar la instalación.
4. Ejecutar Vite localmente para la UI. En desarrollo, configurar el proxy de Vite hacia la API local para mantener rutas `/api` y evitar habilitar CORS innecesariamente.
5. Mantener credenciales locales fuera del repositorio. PHP carga `backend/.env` si existe y permite que las variables del proceso tengan prioridad; el archivo real permanece excluido de Git.
6. Crear la base local mediante `backend/bin/create-database.php` si la cuenta configurada tiene privilegio `CREATE DATABASE`, y aplicar los archivos de `database/migrations` explícitamente desde CLI.

La migración inicial utiliza tipos y sentencias comunes a MySQL 8.4 y MariaDB, fija `utf8mb4_unicode_ci` y evita JSON nativo, collations exclusivas de MySQL, columnas generadas y sintaxis específica de una sola variante. NEUBOX confirmó MariaDB 11.4.13, pero ejecutar las migraciones y validar claves foráneas en esa versión sigue pendiente; la inspección estática no certifica compatibilidad.

## Producción en NEUBOX

- Compilar Vite y subir solo los activos estáticos de producción junto al punto de entrada PHP de la API.
- Usar PHP 8.2+ y MariaDB/InnoDB del plan contratado; la aplicación no requiere Node.js persistente, contenedores, Cron Jobs o servicios adicionales.
- La función de respaldo requiere las extensiones PHP `PharData` y `zlib`; en el equipo local ambas están disponibles, pero debe comprobarse en NEUBOX. El backend rechaza la operación si faltan.
- Configurar `APP_STORAGE_PATH` con una ruta absoluta, privada y única para la instalación; no compartirla con pruebas u otras instalaciones. Para conservar datos existentes, configurar la ruta actual antes del despliegue, sin mover fotos ni respaldos.
- Servir el frontend y `/api` por HTTPS bajo el mismo dominio/origen cuando el panel de NEUBOX lo permita.
- Mantener el código privado de PHP y la configuración sensible fuera del directorio web público si el hosting permite esa disposición. Si no, el directorio público debe contener solo el punto de entrada y archivos necesarios, con acceso HTTP bloqueado a configuración y código interno.
- Configurar la conexión a MariaDB mediante variables de entorno o el mecanismo privado equivalente del panel. No incluir contraseñas en Git ni en el bundle de Vite.
- Habilitar la reescritura necesaria para las rutas de API y fallback de SPA solo después de comprobar el servidor y las reglas soportadas. No asumir que una configuración específica de Apache está disponible.

### Verificaciones pendientes del hosting

- Versión y extensiones PHP 8.2 disponibles, incluyendo PDO MySQL y soporte TLS.
- Versión de MariaDB, límites de conexiones/tamaño de importación y acceso a phpMyAdmin o a cliente CLI.
- Ubicación del directorio público, posibilidad de alojar el código PHP fuera de él, reglas de rewrite y alcance del Service Worker.
- Configuración de variables/secretos, HTTPS y límites de almacenamiento.

Estas verificaciones de despliegue no bloquean la arquitectura general, pero sí determinan la configuración exacta de publicación.
