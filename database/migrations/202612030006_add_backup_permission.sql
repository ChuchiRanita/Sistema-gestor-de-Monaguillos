INSERT IGNORE INTO permissions (id, code, description)
VALUES (
    '00000000-0000-4000-8000-000000000113',
    'backups.manage',
    'Crear, consultar, descargar y eliminar respaldos.'
);

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code = 'backups.manage'
WHERE roles.code = 'administrator';
