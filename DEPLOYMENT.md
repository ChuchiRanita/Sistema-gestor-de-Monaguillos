# Publicación

## Alcance y estado

La aplicación se compila como frontend estático y API PHP del mismo origen. La PWA usa `start_url: "/"`, `scope: "/"` y registra `/sw.js` con alcance raíz; por lo tanto, la publicación prevista debe servir el frontend desde la raíz del dominio y la API bajo `/api`. No se ha comprobado el panel ni el hosting real de NEUBOX y no se presume una configuración específica de Apache o Nginx.

## Preparar el frontend

Desde `frontend/`, instala dependencias según el lockfile y compila:

```powershell
npm ci
npm run build
```

Publica el contenido de `frontend/dist/` (no la carpeta `dist` anidada) en la raíz web del dominio. El build genera el Service Worker con un identificador derivado de los recursos de frontend y los archivos públicos; esto cambia el nombre de las cachés para retirar la versión anterior cuando se activa la actualización.

La aplicación también requiere el punto de entrada PHP y las rutas `/api` en el mismo origen. No copies el almacenamiento privado de fotografías o respaldos al directorio público. Consulta [ARCHITECTURE.md](./ARCHITECTURE.md) y [BACKUP.md](./BACKUP.md) para los límites y ubicaciones privadas del backend.

## Requisitos para la PWA

- Usar HTTPS en producción. `localhost` es la excepción habitual para desarrollo.
- Servir sin autenticación y sin redirecciones a otro origen:
  - `/manifest.webmanifest`
  - `/sw.js`
  - `/favicon.svg`
  - `/icons/icon-192.png`
  - `/icons/icon-512.png`
  - `/icons/icon-maskable-512.png`
  - `/icons/apple-touch-icon.png`
- Mantener `/sw.js` en la raíz. Su alcance es `/` y necesita poder instalarse y actualizarse desde esa ruta.
- Mantener frontend y API en el mismo dominio/origen. No configurar reglas de hosting, proxy o caché que almacenen respuestas de `/api`.
- Configurar el fallback de la SPA para rutas de frontend, sin devolver `index.html` para `/api` ni sustituir los archivos públicos inexistentes por el shell.
- Servir los archivos estáticos con tipos MIME apropiados y sin bloquear los scripts o el manifest. La compatibilidad de las cabeceras del servidor debe verificarse en el dominio publicado.

La aplicación no está configurada actualmente para publicarse bajo un subdirectorio. Hacerlo requiere ajustar conjuntamente `base`, las rutas del manifest, el alcance del Service Worker y la URL de API antes del despliegue; no basta con copiar `dist` a una subcarpeta.

## Comprobaciones tras publicar

1. Abrir la URL HTTPS y confirmar que el inicio de sesión y las rutas `/api` funcionan en el mismo origen.
2. Abrir `/manifest.webmanifest` y `/sw.js`; confirmar que se entregan sus contenidos y no una página de login o un redirect.
3. En las herramientas del navegador, confirmar el alcance `/`, el estado activo del Service Worker y que Cache Storage contiene solo el shell y recursos públicos estáticos.
4. Confirmar que las solicitudes de `/api` no aparecen en Cache Storage y que un cierre de sesión seguido de navegación no recupera datos privados desde caché.
5. Probar pérdida y recuperación de conexión. Debe mostrarse el aviso offline y las escrituras deben requerir conexión al servidor.
6. Probar instalación desde Chrome/Edge y añadir a pantalla de inicio desde Safari en iOS. Los pasos de usuario están en [README.md](./README.md#instalar-y-usar-la-pwa).
7. Repetir pruebas en 375, 768 y 1280 px y comprobar el comportamiento de actualización en una versión posterior.

No se ha verificado NEUBOX, sus MIME, reglas de rewrite, políticas de caché, HTTPS, ubicación del document root ni alcance permitido para Service Workers. Confirma esas capacidades con una publicación de prueba no destructiva antes de desplegar para uso real.
