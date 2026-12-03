INSERT IGNORE INTO permissions (id, code, description) VALUES
    ('00000000-0000-4000-8000-000000000136', 'mass_schedules.read', 'Consultar horarios habituales de misa e historial.'),
    ('00000000-0000-4000-8000-000000000137', 'mass_schedules.manage', 'Administrar tipos y periodos de horarios habituales de misa.');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code = 'mass_schedules.read'
WHERE roles.code IN ('administrator', 'coordinator', 'read_only');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code = 'mass_schedules.manage'
WHERE roles.code IN ('administrator', 'coordinator');

CREATE TABLE IF NOT EXISTS mass_schedule_periods (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    valid_from DATE NOT NULL,
    valid_to DATE NULL,
    copy_from_period_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_mass_schedule_periods_valid_from (valid_from),
    KEY idx_mass_schedule_periods_validity (valid_from, valid_to),
    CONSTRAINT fk_mass_schedule_periods_source
        FOREIGN KEY (copy_from_period_id) REFERENCES mass_schedule_periods (id) ON DELETE RESTRICT,
    CONSTRAINT fk_mass_schedule_periods_creator
        FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE monaguillo_services
    ADD COLUMN period_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER service_id,
    ADD COLUMN weekday TINYINT UNSIGNED NULL AFTER period_id,
    ADD COLUMN service_time TIME NULL AFTER weekday,
    ADD COLUMN service_name_snapshot VARCHAR(160) NULL AFTER service_time,
    ADD COLUMN assigned_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER status,
    ADD COLUMN updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER assigned_by,
    ADD KEY idx_monaguillo_services_period_person (period_id, monaguillo_id),
    ADD KEY idx_monaguillo_services_schedule (period_id, weekday, service_time, status),
    ADD UNIQUE KEY uq_monaguillo_services_period_entry
        (period_id, monaguillo_id, service_id, weekday, service_time),
    ADD CONSTRAINT fk_monaguillo_services_period
        FOREIGN KEY (period_id) REFERENCES mass_schedule_periods (id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_monaguillo_services_assigned_by
        FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_monaguillo_services_updated_by
        FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS monaguillo_participation_periods (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    monaguillo_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NULL,
    current_period_key TINYINT UNSIGNED NULL DEFAULT 1,
    created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_monaguillo_participation_current (monaguillo_id, current_period_key),
    KEY idx_monaguillo_participation_history (monaguillo_id, start_date, end_date),
    CONSTRAINT fk_monaguillo_participation_person
        FOREIGN KEY (monaguillo_id) REFERENCES monaguillos (id) ON DELETE RESTRICT,
    CONSTRAINT fk_monaguillo_participation_creator
        FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_monaguillo_participation_updater
        FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO monaguillo_participation_periods
    (id, monaguillo_id, start_date, end_date, current_period_key)
SELECT LOWER(UUID()), monaguillos.id, monaguillos.entry_date, NULL,
    CASE WHEN monaguillos.status = 'active' THEN 1 ELSE NULL END
FROM monaguillos
WHERE monaguillos.entry_date IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM monaguillo_participation_periods
      WHERE monaguillo_participation_periods.monaguillo_id = monaguillos.id
        AND monaguillo_participation_periods.start_date = monaguillos.entry_date
  );
