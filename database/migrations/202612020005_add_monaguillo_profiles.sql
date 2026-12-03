INSERT IGNORE INTO permissions (id, code, description) VALUES
    ('00000000-0000-4000-8000-000000000113', 'monaguillos.create', 'Crear expedientes de monaguillos.'),
    ('00000000-0000-4000-8000-000000000114', 'monaguillos.update', 'Editar expedientes y fotografías.'),
    ('00000000-0000-4000-8000-000000000115', 'monaguillos.manage_status', 'Activar y desactivar expedientes.'),
    ('00000000-0000-4000-8000-000000000116', 'monaguillos.read_contact', 'Consultar y editar el contacto del tutor.'),
    ('00000000-0000-4000-8000-000000000117', 'monaguillos.read_photo', 'Consultar fotografías de expedientes.');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code IN (
    'monaguillos.create',
    'monaguillos.update',
    'monaguillos.manage_status',
    'monaguillos.read_contact',
    'monaguillos.read_photo'
)
WHERE roles.code IN ('administrator', 'coordinator');

ALTER TABLE monaguillos
    ADD COLUMN first_name VARCHAR(100) NULL AFTER full_name,
    ADD COLUMN last_name VARCHAR(100) NULL AFTER first_name,
    ADD COLUMN birth_date DATE NULL AFTER last_name,
    ADD COLUMN entry_date DATE NULL AFTER birth_date,
    ADD COLUMN guardian_name VARCHAR(160) NULL AFTER entry_date,
    ADD COLUMN guardian_phone VARCHAR(40) NULL AFTER guardian_name,
    ADD COLUMN notes TEXT NULL AFTER guardian_phone,
    ADD COLUMN photo_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER notes,
    ADD COLUMN photo_mime VARCHAR(20) NULL AFTER photo_key,
    ADD KEY idx_monaguillos_name (last_name, first_name);
