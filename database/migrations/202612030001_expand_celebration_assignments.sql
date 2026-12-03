INSERT IGNORE INTO permissions (id, code, description) VALUES
    ('00000000-0000-4000-8000-000000000129', 'celebrations.create', 'Crear celebraciones.'),
    ('00000000-0000-4000-8000-000000000130', 'celebrations.update', 'Editar celebraciones y definir puestos.'),
    ('00000000-0000-4000-8000-000000000131', 'celebrations.cancel', 'Cancelar celebraciones.'),
    ('00000000-0000-4000-8000-000000000132', 'celebrations.manage_types', 'Administrar tipos de celebración.'),
    ('00000000-0000-4000-8000-000000000133', 'celebrations.manage_roles', 'Administrar roles litúrgicos.'),
    ('00000000-0000-4000-8000-000000000134', 'celebrations.manage_assignments', 'Administrar asignaciones y suplencias.'),
    ('00000000-0000-4000-8000-000000000135', 'celebrations.read_history', 'Consultar historial de participación en celebraciones.');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code IN (
    'celebrations.create',
    'celebrations.update',
    'celebrations.cancel',
    'celebrations.manage_types',
    'celebrations.manage_roles',
    'celebrations.manage_assignments'
)
WHERE roles.code IN ('administrator', 'coordinator');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code = 'celebrations.read_history'
WHERE roles.code IN ('administrator', 'coordinator', 'read_only');

ALTER TABLE celebrations
    MODIFY status VARCHAR(32) NOT NULL DEFAULT 'scheduled',
    ADD COLUMN celebration_type_name_snapshot VARCHAR(160) NULL AFTER celebration_type_id,
    ADD COLUMN created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER archived_at,
    ADD COLUMN updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER created_by,
    ADD COLUMN canceled_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER updated_by,
    ADD KEY idx_celebrations_status_date (status, event_date),
    ADD CONSTRAINT fk_celebrations_created_by
        FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_celebrations_updated_by
        FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_celebrations_canceled_by
        FOREIGN KEY (canceled_by) REFERENCES users (id) ON DELETE RESTRICT;

UPDATE celebrations
JOIN celebration_types ON celebration_types.id = celebrations.celebration_type_id
SET celebrations.celebration_type_name_snapshot = celebration_types.name
WHERE celebrations.celebration_type_name_snapshot IS NULL;

CREATE TABLE IF NOT EXISTS celebration_role_requirements (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    celebration_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    liturgical_role_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    role_name_snapshot VARCHAR(160) NOT NULL,
    required_count SMALLINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_celebration_role_requirements_role (celebration_id, liturgical_role_id),
    CONSTRAINT fk_celebration_role_requirements_celebration
        FOREIGN KEY (celebration_id) REFERENCES celebrations (id) ON DELETE RESTRICT,
    CONSTRAINT fk_celebration_role_requirements_role
        FOREIGN KEY (liturgical_role_id) REFERENCES liturgical_roles (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE celebration_assignments
    ADD COLUMN position_number SMALLINT UNSIGNED NOT NULL DEFAULT 1 AFTER liturgical_role_id,
    ADD COLUMN assignment_type VARCHAR(16) NOT NULL DEFAULT 'titular' AFTER position_number,
    ADD COLUMN active_assignment_key TINYINT(1) NULL DEFAULT 1 AFTER assignment_type,
    ADD COLUMN role_name_snapshot VARCHAR(160) NULL AFTER active_assignment_key,
    ADD COLUMN monaguillo_name_snapshot VARCHAR(400) NULL AFTER role_name_snapshot,
    ADD COLUMN assigned_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER monaguillo_name_snapshot,
    ADD COLUMN updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER assigned_by,
    ADD KEY idx_celebration_assignments_slot (
        celebration_id, liturgical_role_id, position_number, assignment_type, active_assignment_key
    ),
    ADD KEY idx_celebration_assignments_person_history (
        monaguillo_id, archived_at, celebration_id
    ),
    ADD CONSTRAINT fk_celebration_assignments_assigned_by
        FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_celebration_assignments_updated_by
        FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE RESTRICT;

UPDATE celebration_assignments
JOIN liturgical_roles ON liturgical_roles.id = celebration_assignments.liturgical_role_id
JOIN monaguillos ON monaguillos.id = celebration_assignments.monaguillo_id
SET celebration_assignments.role_name_snapshot = liturgical_roles.name,
    celebration_assignments.monaguillo_name_snapshot = monaguillos.full_name
WHERE celebration_assignments.role_name_snapshot IS NULL
   OR celebration_assignments.monaguillo_name_snapshot IS NULL;
