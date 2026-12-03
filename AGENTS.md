
# PROMPT 00 — Configuración de las reglas permanentes del proyecto

Actúa como arquitecto de software y desarrollador full-stack senior. Vamos a construir una aplicación web para administrar la coordinación de monaguillos de una iglesia.

Antes de desarrollar funcionalidades, necesito que establezcas las reglas técnicas y de trabajo que deberán respetarse durante todo el proyecto.

## 1. Objetivo del sistema

Reemplazar el uso de hojas de cálculo de Excel para administrar:

- Expedientes de monaguillos.
- Asistencias.
- Evaluaciones.
- Celebraciones y asignación de roles.
- Disponibilidad y servicios.
- Historiales, consultas y reportes.
- Administración de usuarios y auditoría.

El sistema debe ser sencillo de utilizar para los responsables de la coordinación, principalmente desde teléfonos móviles.

## 2. Tecnologías obligatorias

La arquitectura debe respetar estas decisiones:

**Frontend**
- React.
- TypeScript.
- Vite.
- Diseño responsive con enfoque mobile-first.
- PWA para permitir instalación y algunas operaciones sin conexión.

**Backend**
- PHP 8.2.
- API REST con respuestas JSON.
- PDO para conectarse a la base de datos.
- Consultas preparadas y validación de datos en el servidor.

**Base de datos**
- MariaDB.
- Motor InnoDB.
- Claves foráneas, restricciones y transacciones.

**Entorno**
- VS Code.
- Node.js únicamente para desarrollo, dependencias y compilación del frontend.
- Producción en hosting compartido NEUBOX, con PHP 8.2 y MariaDB.
- No asumir que existe Node.js persistente en producción.

## 3. Restricciones importantes

Este proyecto debe mantenerse pequeño, comprensible y fácil de heredar a otros responsables.

Por lo tanto:

- No utilizar microservicios.
- No utilizar Kubernetes ni Docker.
- No implementar arquitecturas innecesariamente complejas.
- No introducir tecnologías que requieran servicios no disponibles en hosting compartido.
- No depender de Cron Jobs: el hosting no dispone de ellos.
- No utilizar servicios externos de pago sin autorización.
- No duplicar lógica entre frontend y backend.
- No crear tablas o módulos separados para cada evaluación o tipo de celebración si pueden resolverse mediante estructuras configurables.

Prioriza soluciones mantenibles y documentadas sobre soluciones sofisticadas.

## 4. Reglas de seguridad

El sistema debe contemplar los tres principios CIA:

- Confidencialidad: acceso únicamente a usuarios autorizados.
- Integridad: evitar modificaciones incorrectas, inconsistentes o no autorizadas.
- Disponibilidad: prevenir pérdida de información y facilitar su recuperación.

Implementar progresivamente:

- Contraseñas protegidas mediante algoritmos seguros.
- Sesiones protegidas mediante cookies HttpOnly, Secure y SameSite cuando corresponda.
- Validación de permisos en el backend.
- Protección contra inyección SQL, CSRF y ataques de fuerza bruta.
- Validación de todos los datos recibidos.
- Auditoría de operaciones importantes.
- Respaldos y procedimientos de restauración.
- Minimización de datos personales, especialmente porque se administrará información de menores.

Nunca almacenar contraseñas, secretos o credenciales en el código fuente.

## 5. Reglas de desarrollo

1. Antes de implementar una funcionalidad, explica brevemente qué se va a construir y qué archivos se modificarán.
2. Divide el trabajo en etapas pequeñas y verificables.
3. No avances a una etapa posterior si existen errores importantes en la anterior.
4. No inventes requisitos ni datos.
5. Si una decisión afecta la arquitectura, seguridad o estructura de datos, explica sus consecuencias antes de aplicarla.
6. Evita modificar archivos no relacionados con la tarea.
7. Mantén el código organizado y utiliza nombres claros.
8. No elimines funcionalidades existentes para resolver problemas sin explicar primero la razón.
9. Después de cada etapa, ejecuta las pruebas o verificaciones pertinentes y comunica sus resultados.
10. Actualiza la documentación cuando cambie la arquitectura o el comportamiento del sistema.

## 6. Documentación obligatoria

Mantén actualizados estos documentos conforme avance el proyecto:

- `AGENTS.md`: instrucciones permanentes para agentes de programación.
- `README.md`: descripción general e instrucciones para ejecutar el proyecto.
- `ARCHITECTURE.md`: arquitectura y organización del sistema.
- `DATABASE.md`: estructura y relaciones de la base de datos.
- `SECURITY.md`: medidas de seguridad.
- `BACKUP.md`: respaldos y recuperación.
- `DEPLOYMENT.md`: instrucciones de publicación en NEUBOX.
- `CHANGELOG.md`: registro de cambios importantes.

No inventes contenido para documentos que todavía no puedan completarse.

## 7. Forma de trabajar

Quiero trabajar mediante prompts independientes y progresivos.

No desarrolles toda la aplicación de una sola vez. Espera instrucciones para cada etapa.

Cuando una instrucción sea ambigua, pregunta antes de tomar decisiones que puedan afectar datos, seguridad o arquitectura.

## Tarea actual

Analiza estas instrucciones y crea el archivo `AGENTS.md` en la raíz del proyecto.

El archivo debe contener las reglas permanentes anteriores, organizadas y redactadas de manera clara para que futuros agentes de programación puedan seguirlas.

No generes todavía componentes, endpoints, tablas, migraciones ni funcionalidades de la aplicación.

Al terminar, indícame:
1. Qué archivo creaste.
2. Qué reglas quedaron establecidas.
3. Si detectaste alguna contradicción o decisión técnica pendiente.
4. Qué debo hacer para continuar con la siguiente etapa.
## Compatibilidad multiplataforma y distribución

La aplicación debe funcionar como una Progressive Web App (PWA).

Requisitos obligatorios:

- Compatibilidad con Android y iOS.
- Diseño mobile-first, adaptable a teléfonos, tabletas y computadoras.
- Posibilidad de instalar la aplicación desde el navegador y agregarla a la pantalla de inicio.
- Iconos, nombre y pantalla de inicio propios.
- Utilizar HTTPS en producción.
- No desarrollar aplicaciones nativas independientes para Android o iOS en esta primera versión.
- No requerir publicación ni validación en Google Play Store o Apple App Store.
- No depender de servicios exclusivos de una plataforma.
- Implementar funcionamiento offline progresivamente, considerando las diferencias entre navegadores y sistemas operativos.
- Mantener el servidor como fuente oficial de los datos.
- Gestionar la sincronización y los conflictos de modificaciones realizadas sin conexión.

La aplicación es un proyecto de uso local para una coordinación de iglesia. No se requiere distribución comercial ni publicación en tiendas.