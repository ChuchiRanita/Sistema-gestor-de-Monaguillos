INSERT IGNORE INTO permissions (id, code, description) VALUES
    ('00000000-0000-4000-8000-000000000101', 'users.read', 'Consultar y administrar cuentas de operadores.'),
    ('00000000-0000-4000-8000-000000000102', 'users.manage', 'Crear cuentas y cambiar roles, estado y contraseñas.'),
    ('00000000-0000-4000-8000-000000000103', 'monaguillos.read', 'Consultar expedientes y disponibilidad.'),
    ('00000000-0000-4000-8000-000000000104', 'monaguillos.manage', 'Administrar expedientes, servicios y disponibilidad.'),
    ('00000000-0000-4000-8000-000000000105', 'attendance.read', 'Consultar sesiones y asistencias.'),
    ('00000000-0000-4000-8000-000000000106', 'attendance.manage', 'Administrar sesiones y asistencias.'),
    ('00000000-0000-4000-8000-000000000107', 'evaluations.read', 'Consultar evaluaciones y resultados.'),
    ('00000000-0000-4000-8000-000000000108', 'evaluations.manage', 'Administrar tipos, aplicaciones y resultados de evaluaciones.'),
    ('00000000-0000-4000-8000-000000000109', 'celebrations.read', 'Consultar celebraciones y asignaciones.'),
    ('00000000-0000-4000-8000-000000000110', 'celebrations.manage', 'Administrar celebraciones, roles y asignaciones.'),
    ('00000000-0000-4000-8000-000000000111', 'catalogs.manage', 'Administrar catálogos operativos.'),
    ('00000000-0000-4000-8000-000000000112', 'audit.read', 'Consultar el registro de auditoría.');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code IN (
    'users.read',
    'users.manage',
    'monaguillos.read',
    'monaguillos.manage',
    'attendance.read',
    'attendance.manage',
    'evaluations.read',
    'evaluations.manage',
    'celebrations.read',
    'celebrations.manage',
    'catalogs.manage',
    'audit.read'
)
WHERE roles.code = 'administrator';

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code IN (
    'monaguillos.read',
    'monaguillos.manage',
    'attendance.read',
    'attendance.manage',
    'evaluations.read',
    'evaluations.manage',
    'celebrations.read',
    'celebrations.manage',
    'catalogs.manage'
)
WHERE roles.code = 'coordinator';

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code IN (
    'monaguillos.read',
    'attendance.read',
    'evaluations.read',
    'celebrations.read'
)
WHERE roles.code = 'read_only';
