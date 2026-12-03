# Respaldos y recuperación

## Objetivo y alcance

Definir un proceso manual que permita recuperar la información administrativa sin Cron Jobs ni servicios externos. La aplicación usa MariaDB/InnoDB en NEUBOX y hasta cinco operadores; el servidor conserva la versión oficial de los datos.

Este documento es una política propuesta, no ejecuta respaldos ni instala herramientas. Las credenciales y los archivos de respaldo no se almacenan en el repositorio ni en el directorio público.

## Qué respaldar

- Exportación lógica completa de la base MariaDB: estructura, datos, claves/índices, restricciones y objetos auxiliares que efectivamente utilice la aplicación.
- Archivos de fotografías de expedientes en `backend/storage/monaguillos`, junto con la base. La base guarda referencias UUID a estos archivos; respaldar solo una de las dos fuentes puede dejar fotos o referencias huérfanas.
- Código fuente y documentos mediante el control de versiones; no incluir secretos. Para restaurar, seleccionar una versión de aplicación compatible con el esquema respaldado.
- Configuración privada necesaria para reconectar, respaldada por separado y protegida; nunca guardar contraseñas en el dump de aplicación ni en Git.
- Mantener los archivos privados fuera del webroot, restringir el acceso al respaldo y conservar la estructura de nombres UUID. No copiar archivos de fotografía a una carpeta pública.

Las entradas de auditoría e importación y los recibos de sincronización deben incluirse en el respaldo de base de datos, salvo que se acuerde una retención distinta compatible con auditoría y trazabilidad.

La base incluye resultados y observaciones cualitativas de evaluaciones, que pueden ser información sensible de menores. Los dumps deben recibir la misma protección de acceso, cifrado, transporte y retención que el resto de datos personales; no incluir respuestas individuales en reportes o logs externos.

## Frecuencia y retención propuestas

Sin Cron Jobs, una persona designada realiza el respaldo y anota fecha, versión de aplicación, método y resultado:

- Antes y después de una importación de datos, cambio de esquema, actualización importante o corrección masiva.
- Como pauta inicial, una vez por semana mientras haya actividad; aumentar la frecuencia si la coordinación no acepta perder hasta una semana de cambios.
- Conservar, como propuesta a aprobar, cuatro respaldos semanales recientes y tres cierres mensuales. Eliminar copias excedentes de forma segura tras confirmar que hay copias válidas y restaurables.

La frecuencia y retención final deben definirse con la coordinación según cuánto trabajo se puede perder y cuánto espacio privado ofrece el hosting.

## Métodos de exportación

### Opción A: panel de hosting/phpMyAdmin

1. Acceder con una cuenta autorizada al panel/gestor de base de datos que provea NEUBOX.
2. Seleccionar solo la base de producción correcta y exportar el esquema y todos sus datos como dump SQL; conservar codificación `utf8mb4`.
3. Usar una exportación consistente con InnoDB. Si el panel no ofrece un modo consistente o falla por tamaño/permisos, detenerse y usar el método aprobado por el hosting.
4. Descargar el resultado directamente a un equipo autorizado. No dejar dumps descargables en `public_html`.

La disponibilidad y límites exactos de phpMyAdmin en el plan contratado deben confirmarse.

### Opción B: cliente MariaDB/MySQL

Si existe acceso a terminal/SSH y está autorizado, usar `mariadb-dump` o `mysqldump` contra la base correcta, incluyendo esquema y datos, con opción de snapshot consistente para InnoDB. Especificar usuario y base; solicitar la contraseña de forma interactiva o mediante configuración privada, nunca como texto en el historial del shell.

El cliente MariaDB de la instalación Laragon puede exportar la base local. En producción no se presupone que SSH o estos binarios estén disponibles; comprobarlo con NEUBOX antes de depender de ello.

## Protección y verificación del respaldo

- Guardar el dump en una ubicación privada, con acceso limitado al responsable y a quien lo sustituya. Cifrar la copia almacenada fuera del equipo/hosting con herramientas confiables del sistema usado.
- No usar email, repositorios Git, carpetas públicas ni enlaces de descarga sin protección para transportar respaldos.
- Registrar nombre/version de la aplicación, fecha, base origen, método, tamaño y resultado. Calcular y guardar una suma SHA-256 para detectar corrupción, sin publicar datos del dump.
- Confirmar que el archivo no esté vacío, que el proceso finalizó correctamente y que el dump contiene estructura y datos esperados. Una exportación exitosa no reemplaza una prueba de restauración.
- Borrar archivos temporales y copias no autorizadas del servidor después de verificar la descarga, según la política aprobada.

## Procedimiento de restauración

1. Autorizar la intervención, informar a operadores y detener temporalmente escrituras para evitar cambios durante la restauración.
2. Antes de reemplazar producción, exportar el estado actual aunque se sospeche corrupción; conservarlo como evidencia de recuperación.
3. Validar integridad (hash), procedencia, versión de aplicación y compatibilidad de MariaDB/PHP del respaldo.
4. Restaurar primero en una base aislada o entorno local de prueba, no sobre producción. Revisar que esquema y datos se carguen completos y que relaciones clave sean coherentes; restaurar también el directorio privado de fotografías en la ruta configurada.
5. Verificar inicio de sesión, lectura de expedientes y fotografías, consultas de historial y operaciones de prueba que no alteren registros reales. Confirmar conteos y fechas contra el informe del respaldo.
6. Solo con aprobación, poner la instancia de producción en mantenimiento, restaurar la base elegida, aplicar la configuración privada y desplegar una versión compatible del frontend/backend.
7. Comprobar HTTPS, conexión PHP/PDO, permisos, consultas principales y estado de sincronización. Informar el punto de recuperación y los cambios posteriores que pudieron perderse.
8. Documentar responsable, respaldo usado, duración, fallos y verificaciones. Retener temporalmente el estado previo hasta cerrar la recuperación.

No se garantiza recuperación de transacciones ocurridas después del último dump: no se presupone que NEUBOX ofrezca binlogs o recuperación punto-en-tiempo.

## Prueba de recuperación

- Ensayar restauración manual periódicamente en una base local o entorno aislado, nunca sobre la única copia de producción.
- Hacer una prueba también antes de una importación inicial o cambio importante de esquema.
- Verificar que la persona sustituta conozca el procedimiento y tenga acceso autorizado a los respaldos y secretos de recuperación.
- Registrar fecha, versión probada, duración, incidencias y resultado. Sin Cron, el calendario y el registro son responsabilidad del equipo.

## Decisiones pendientes

- Método disponible y límites reales en NEUBOX: phpMyAdmin, SSH, `mariadb-dump`, tamaño máximo y ubicación privada.
- Responsable primario y suplente, frecuencia, retención y plazo de notificación de restauraciones.
- Repositorio/ubicación cifrada aceptada para copias externas y gestión de su clave.
- Compatibilidad entre versión MariaDB local de Laragon, producción y futuras exportaciones.
