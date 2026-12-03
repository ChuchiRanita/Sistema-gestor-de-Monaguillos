INSERT IGNORE INTO permissions (id, code, description) VALUES
    ('00000000-0000-4000-8000-000000000118', 'attendance.create', 'Crear sesiones y tipos de actividad.' ),
    ('00000000-0000-4000-8000-000000000119', 'attendance.update', 'Editar sesiones y participantes.' ),
    ('00000000-0000-4000-8000-000000000120', 'attendance.manage_status', 'Registrar y corregir estados de asistencia.' ),
    ('00000000-0000-4000-8000-000000000121', 'attendance.close', 'Cerrar y reabrir sesiones de asistencia.' ),
    ('00000000-0000-4000-8000-000000000122', 'attendance.read_observations', 'Consultar y editar observaciones privadas de asistencia.' );

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code IN (
    'attendance.create',
    'attendance.update',
    'attendance.manage_status',
    'attendance.close',
    'attendance.read_observations'
)
WHERE roles.code IN ('administrator', 'coordinator');

ALTER TABLE attendance_session_types
    ADD UNIQUE KEY uq_attendance_session_types_name (name);

ALTER TABLE attendance_mark_types
    ADD COLUMN code VARCHAR(32) NULL AFTER name,
    ADD UNIQUE KEY uq_attendance_mark_types_code (code);

ALTER TABLE attendance_sessions
    ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'open' AFTER notes,
    ADD COLUMN closed_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER status,
    ADD COLUMN closed_at DATETIME NULL AFTER closed_by,
    ADD KEY idx_attendance_sessions_status_date (status, session_date),
    ADD CONSTRAINT fk_attendance_sessions_closed_by
        FOREIGN KEY (closed_by) REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE attendance_records
    ADD COLUMN observation TEXT NULL AFTER raw_value,
    ADD COLUMN recorded_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER observation,
    ADD COLUMN recorded_at DATETIME NULL AFTER recorded_by,
    ADD KEY idx_attendance_records_person_session (monaguillo_id, session_id),
    ADD CONSTRAINT fk_attendance_records_recorder
        FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE RESTRICT;

INSERT IGNORE INTO attendance_mark_types (id, name, code, description) VALUES
    ('00000000-0000-4000-8000-000000000201', 'Pendiente', 'pending', 'La asistencia aún no se ha revisado.'),
    ('00000000-0000-4000-8000-000000000202', 'Presente', 'present', 'Asistencia confirmada.'),
    ('00000000-0000-4000-8000-000000000203', 'Ausente', 'absent', 'Ausencia confirmada.'),
    ('00000000-0000-4000-8000-000000000204', 'Justificado', 'justified', 'Ausencia justificada.');
