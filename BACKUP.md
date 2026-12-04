# Respaldos y recuperación

## Alcance y estado

La aplicación permite que el Administrador cree, consulte, descargue y elimine respaldos manuales desde **Configuración → Respaldos**. No requiere Cron Jobs, SSH, `mysqldump`, `exec`, `shell_exec` ni servicios externos. La restauración es deliberadamente manual: la aplicación no importa archivos ni reemplaza automáticamente la base de datos o las fotografías.

El mecanismo local usa PDO para exportar las tablas InnoDB y `PharData` con `zlib` para crear un archivo `tar.gz`. En el equipo de desarrollo se comprobó que PHP incluye `PharData` y `zlib`; `ZipArchive` no está disponible. NEUBOX reportó activas `Phar` y `zlib`; su disponibilidad efectiva desde PHP web/CLI, permisos, tiempo máximo y espacio de almacenamiento todavía deben comprobarse. Si falta una capacidad requerida o la carpeta no puede mantenerse privada, la API rechaza la operación.

## Contenido de un respaldo

Cada `respaldo-<UUID>.tar.gz` contiene:

- `database.sql`: estructura, índices, restricciones y datos de todas las tablas InnoDB de la base. Incluye cuentas, roles y permisos, expedientes, asistencia, evaluaciones, celebraciones, horarios, configuración, auditoría y `schema_migrations`.
- `photos/<UUID>`: todas las fotografías encontradas en `${APP_STORAGE_PATH}/monaguillos`, con su nombre UUID. Se comprueba que las referencias guardadas en los expedientes tengan su archivo.
- `migrations/`: copias de los archivos SQL de migración usados por el proyecto.
- `manifest.json`: versión del formato, fecha, ID, conteos y última migración aplicada.

Un manifiesto privado junto al archivo registra tamaño, SHA-256 y resultado de validación. El endpoint de descarga vuelve a comprobar tamaño y hash antes de enviar el archivo. El dump se crea con una transacción de lectura consistente para InnoDB. La acción de creación se audita al terminar; por eso el evento `backup.created` queda en la base activa y en respaldos posteriores, no dentro del snapshot que la propia operación ya generó.

No se incluyen `.env`, contraseñas en texto claro, credenciales de conexión, código fuente, `node_modules`, ni archivos temporales de trabajo. **Sí se incluyen los hashes de contraseña existentes**, necesarios para restaurar las cuentas; deben tratarse como secretos. Los respaldos no están cifrados por la aplicación. Cifra las copias descargadas y mantenlas bajo control de acceso.

La aplicación actual no usa vistas, triggers ni procedimientos almacenados. Si detecta alguno, rechaza crear el respaldo en lugar de omitirlo silenciosamente. Todas las tablas deben usar InnoDB.

## Ubicación y acceso

- Respaldos: `${APP_STORAGE_PATH}/backups/`.
- Fotografías: `${APP_STORAGE_PATH}/monaguillos/`.
- `APP_STORAGE_PATH` es obligatorio, debe ser una ruta absoluta fuera del directorio público y debe ser única para cada instalación. No reutilices el mismo valor en producción, pruebas u otra instalación.
- Para conservar archivos de una instalación existente, configura `APP_STORAGE_PATH` con la ruta absoluta de su carpeta actual `backend/storage`; no muevas los archivos como parte de este cambio.
- Las carpetas deben quedar fuera del `DOCUMENT_ROOT` real y de `backend/public`. PHP verifica esa condición antes de operar.
- La lista y las descargas solo están disponibles con sesión y permiso `backups.manage`, asignado únicamente al Administrador. Las operaciones de escritura también requieren CSRF.
- Las descargas pasan por la API autenticada; no uses enlaces públicos ni copies el archivo a `public_html`.
- Conserva la configuración privada (`.env` o equivalente) por separado y nunca la agregues al archivo de respaldo ni a Git.

## Crear, descargar y eliminar

1. Entra con una cuenta Administrador y abre **Configuración → Respaldos**.
2. Selecciona **Crear respaldo** y espera a que la aplicación confirme que terminó y pasó la validación. No cierres la página durante el proceso.
3. Revisa fecha, tamaño, número de tablas y fotografías, estado y última migración. No se borran copias automáticamente.
4. Selecciona **Descargar respaldo** para obtener una copia autenticada. Guarda el código SHA-256 que muestra la pantalla y calcula el hash del archivo descargado con una herramienta confiable. Los hashes deben coincidir.
5. Guarda la descarga en un medio autorizado y cifrado, separado del hosting. No la envíes por correo ni la subas a repositorios.
6. Para quitar una copia del servidor, selecciona **Eliminar** y confirma. La acción se registra en auditoría.

La retención es manual. Pauta inicial propuesta: una vez por semana y antes/después de cambios importantes. Revisa las copias existentes y conserva solo la cantidad que la coordinación acuerde, sin eliminar la única copia comprobada.

## Restauración manual

La interfaz no restaura automáticamente: no puede asegurar que el plan del hosting permita crear una base vacía, importar todo el SQL y extraer fotografías en el directorio privado. No cargues un respaldo arbitrario en la aplicación ni importes directamente sobre la única base activa.

1. Informa a los operadores y detén temporalmente las escrituras.
2. Conserva una copia del estado actual de la base y de las fotografías, incluso si se sospecha que están dañadas.
3. Descarga el archivo, comprueba el SHA-256 y extráelo en un equipo protegido con una herramienta confiable para `tar.gz`. No lo extraigas en el directorio público.
4. Confirma la compatibilidad de `formatVersion`, `schemaMigration`, la versión del código y la versión de MariaDB. El respaldo debe restaurarse con una versión de aplicación compatible.
5. En el panel del hosting, crea una base de reemplazo vacía y autorizada. Importa allí `database.sql` usando la herramienta de base de datos del hosting. El SQL incluye `DROP TABLE IF EXISTS`; **no lo importes sobre una base que contenga tablas que debas conservar**.
6. Coloca los archivos de `photos/` en el directorio privado de fotografías configurado por la aplicación, sin cambiar sus nombres UUID. No los subas a una carpeta pública.
7. Solo después de comprobar el resultado, configura la aplicación para usar la base restaurada y el almacenamiento de fotos restaurado. Conserva sin cambios las credenciales privadas de conexión correctas; no las copies desde el respaldo.
8. Comprueba inicio de sesión, expedientes, fotografías, asistencia, evaluaciones, celebraciones, horarios, configuración, auditoría y estado de migraciones. Verifica además que las cuentas activas sean las esperadas.
9. En **Respaldos**, usa **Registrar restauración manual** únicamente después de terminar las verificaciones. Esto guarda una declaración del Administrador en auditoría; no ejecuta ni verifica la restauración.
10. Mantén la base y los archivos previos aislados hasta que el Administrador confirme el funcionamiento y autorice su eliminación.

Si el panel no permite crear una base de reemplazo, importar el archivo completo o escribir en el almacenamiento privado, detente. Pide al responsable técnico o a NEUBOX el procedimiento seguro; no pruebes sobre la base activa. Si la importación falla, conserva intactas las copias originales y registra el mensaje sin compartir datos del archivo.

## Información que debe guardarse por separado

- Código y versión desplegada de la aplicación, o referencia del commit compatible con la última migración del manifiesto.
- Configuración de conexión y tokens privados necesarios para operar. No guardar en el respaldo ni en el repositorio.
- Accesos autorizados al panel NEUBOX y al gestor de base de datos, custodiados por separado.
- Copia descargada cifrada y su SHA-256. La aplicación guarda el archivo del servidor sin cifrar.
- Registro humano de fecha, responsable, resultado de verificación y cualquier incidente de recuperación.

## Límites y recomendaciones

- No hay rotación ni borrado automático. No requiere procesos programados.
- La creación es una solicitud HTTP síncrona con un límite de tiempo interno de aproximadamente 110 segundos; el servidor del hosting puede imponer un límite menor. Bases grandes podrían no caber en el tiempo o espacio permitido.
- La creación del `tar.gz` requiere `PharData` y `zlib`. NEUBOX reportó ambas extensiones activas, pero la operacion aún no se ha probado en el hosting; no cambies el diseño para depender de comandos de sistema sin autorización.
- Configura `APP_STORAGE_PATH` por separado en cada entorno. Una base de datos de pruebas debe usar una carpeta privada distinta y vacía; no copies el valor de producción.
- El límite de importación del panel, el tamaño máximo de archivo, el espacio privado disponible y la extracción de `tar.gz` deben confirmarse con NEUBOX.
- Un respaldo no recupera cambios posteriores a su fecha; no se presupone que existan binlogs o recuperación punto-en-tiempo.
- Como pauta inicial, crea una copia semanal y otra antes y después de cambios importantes. Ajusta la frecuencia a la cantidad de trabajo que la coordinación acepta poder perder.
- Ensaya periódicamente una restauración en una base y carpeta aisladas. Nunca uses la base que contiene los datos actuales para una prueba destructiva.
