INSERT INTO permissions (id, code, description)
SELECT '00000000-0000-4000-8000-000000000138',
       'backups.manage',
       'Crear, consultar, descargar y eliminar respaldos.'
FROM DUAL
WHERE NOT EXISTS (
    SELECT 1
    FROM permissions
    WHERE code = 'backups.manage'
);

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code = 'backups.manage'
WHERE roles.code = 'administrator';
