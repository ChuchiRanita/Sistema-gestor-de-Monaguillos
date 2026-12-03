CREATE TABLE IF NOT EXISTS roles (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    code VARCHAR(80) NOT NULL,
    name VARCHAR(120) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_roles_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    code VARCHAR(100) NOT NULL,
    description VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_permissions_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    username VARCHAR(120) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_username (username),
    KEY idx_users_role_id (role_id),
    CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    permission_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (role_id, permission_id),
    KEY idx_role_permissions_permission (permission_id),
    CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS import_batches (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    started_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    status VARCHAR(32) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    completed_at DATETIME NULL,
    summary LONGTEXT NULL,
    PRIMARY KEY (id),
    KEY idx_import_batches_started_by (started_by),
    CONSTRAINT fk_import_batches_started_by FOREIGN KEY (started_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS import_source_entries (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    batch_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    sheet_name VARCHAR(120) NOT NULL,
    cell_reference VARCHAR(32) NULL,
    source_column VARCHAR(120) NULL,
    raw_value LONGTEXT NULL,
    raw_formula LONGTEXT NULL,
    number_format VARCHAR(120) NULL,
    proposed_value LONGTEXT NULL,
    review_status VARCHAR(32) NOT NULL,
    reviewed_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    reviewed_at DATETIME NULL,
    decision_notes TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_import_source_entries_batch (batch_id),
    KEY idx_import_source_entries_reviewed_by (reviewed_by),
    CONSTRAINT fk_import_source_entries_batch FOREIGN KEY (batch_id) REFERENCES import_batches (id) ON DELETE RESTRICT,
    CONSTRAINT fk_import_source_entries_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS monaguillos (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    full_name VARCHAR(200) NOT NULL,
    display_name VARCHAR(200) NULL,
    status VARCHAR(32) NOT NULL,
    archived_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_monaguillos_status (status),
    KEY idx_monaguillos_archived_at (archived_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS person_name_variants (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    monaguillo_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name_as_recorded VARCHAR(200) NOT NULL,
    source_entry_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    confirmed_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    confirmed_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_person_name_variants_monaguillo (monaguillo_id),
    KEY idx_person_name_variants_source (source_entry_id),
    KEY idx_person_name_variants_confirmer (confirmed_by),
    CONSTRAINT fk_person_name_variants_monaguillo FOREIGN KEY (monaguillo_id) REFERENCES monaguillos (id) ON DELETE RESTRICT,
    CONSTRAINT fk_person_name_variants_source FOREIGN KEY (source_entry_id) REFERENCES import_source_entries (id) ON DELETE RESTRICT,
    CONSTRAINT fk_person_name_variants_confirmer FOREIGN KEY (confirmed_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_services_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS monaguillo_services (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    monaguillo_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    service_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    valid_from DATE NULL,
    valid_to DATE NULL,
    status VARCHAR(32) NOT NULL,
    source_entry_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_monaguillo_services_person (monaguillo_id),
    KEY idx_monaguillo_services_service (service_id),
    KEY idx_monaguillo_services_source (source_entry_id),
    CONSTRAINT fk_monaguillo_services_person FOREIGN KEY (monaguillo_id) REFERENCES monaguillos (id) ON DELETE RESTRICT,
    CONSTRAINT fk_monaguillo_services_service FOREIGN KEY (service_id) REFERENCES services (id) ON DELETE RESTRICT,
    CONSTRAINT fk_monaguillo_services_source FOREIGN KEY (source_entry_id) REFERENCES import_source_entries (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS availability (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    monaguillo_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    weekday TINYINT UNSIGNED NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    valid_from DATE NULL,
    valid_to DATE NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    source_entry_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_availability_person (monaguillo_id),
    KEY idx_availability_source (source_entry_id),
    CONSTRAINT fk_availability_person FOREIGN KEY (monaguillo_id) REFERENCES monaguillos (id) ON DELETE RESTRICT,
    CONSTRAINT fk_availability_source FOREIGN KEY (source_entry_id) REFERENCES import_source_entries (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_session_types (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(160) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_attendance_session_types_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_sessions (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    session_type_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    session_date DATE NOT NULL,
    start_time TIME NULL,
    title VARCHAR(200) NULL,
    notes TEXT NULL,
    created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    archived_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_attendance_sessions_type (session_type_id),
    KEY idx_attendance_sessions_date (session_date),
    KEY idx_attendance_sessions_creator (created_by),
    CONSTRAINT fk_attendance_sessions_type FOREIGN KEY (session_type_id) REFERENCES attendance_session_types (id) ON DELETE RESTRICT,
    CONSTRAINT fk_attendance_sessions_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_mark_types (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(160) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    description TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_attendance_mark_types_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_records (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    session_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    monaguillo_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    mark_type_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    raw_value TEXT NULL,
    source_entry_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_attendance_records_session_person (session_id, monaguillo_id),
    KEY idx_attendance_records_person (monaguillo_id),
    KEY idx_attendance_records_mark_type (mark_type_id),
    KEY idx_attendance_records_source (source_entry_id),
    CONSTRAINT fk_attendance_records_session FOREIGN KEY (session_id) REFERENCES attendance_sessions (id) ON DELETE RESTRICT,
    CONSTRAINT fk_attendance_records_person FOREIGN KEY (monaguillo_id) REFERENCES monaguillos (id) ON DELETE RESTRICT,
    CONSTRAINT fk_attendance_records_mark_type FOREIGN KEY (mark_type_id) REFERENCES attendance_mark_types (id) ON DELETE RESTRICT,
    CONSTRAINT fk_attendance_records_source FOREIGN KEY (source_entry_id) REFERENCES import_source_entries (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluation_types (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_evaluation_types_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluation_templates (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    evaluation_type_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(200) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_evaluation_templates_type (evaluation_type_id),
    KEY idx_evaluation_templates_active (is_active),
    CONSTRAINT fk_evaluation_templates_type FOREIGN KEY (evaluation_type_id) REFERENCES evaluation_types (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluation_template_versions (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    template_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    version_number INT UNSIGNED NOT NULL,
    questions_possible DECIMAL(8,2) NULL,
    max_score DECIMAL(8,2) NULL,
    scoring_method VARCHAR(80) NULL,
    scoring_parameters LONGTEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_evaluation_template_versions_number (template_id, version_number),
    CONSTRAINT fk_evaluation_template_versions_template FOREIGN KEY (template_id) REFERENCES evaluation_templates (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluation_applications (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    template_version_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    application_date DATE NOT NULL,
    title VARCHAR(200) NULL,
    notes TEXT NULL,
    created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    archived_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_evaluation_applications_version (template_version_id),
    KEY idx_evaluation_applications_date (application_date),
    KEY idx_evaluation_applications_creator (created_by),
    CONSTRAINT fk_evaluation_applications_version FOREIGN KEY (template_version_id) REFERENCES evaluation_template_versions (id) ON DELETE RESTRICT,
    CONSTRAINT fk_evaluation_applications_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluation_results (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    application_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    monaguillo_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    questions_possible DECIMAL(8,2) NULL,
    correct_count DECIMAL(8,2) NULL,
    score DECIMAL(8,2) NULL,
    source_entry_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_evaluation_results_application_person (application_id, monaguillo_id),
    KEY idx_evaluation_results_person (monaguillo_id),
    KEY idx_evaluation_results_source (source_entry_id),
    CONSTRAINT fk_evaluation_results_application FOREIGN KEY (application_id) REFERENCES evaluation_applications (id) ON DELETE RESTRICT,
    CONSTRAINT fk_evaluation_results_person FOREIGN KEY (monaguillo_id) REFERENCES monaguillos (id) ON DELETE RESTRICT,
    CONSTRAINT fk_evaluation_results_source FOREIGN KEY (source_entry_id) REFERENCES import_source_entries (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS celebration_types (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_celebration_types_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teams (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_teams_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS celebrations (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    celebration_type_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    team_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    title VARCHAR(200) NOT NULL,
    event_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NULL,
    officiant_name VARCHAR(200) NULL,
    notes TEXT NULL,
    status VARCHAR(32) NOT NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    source_entry_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    archived_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_celebrations_type (celebration_type_id),
    KEY idx_celebrations_team (team_id),
    KEY idx_celebrations_event_date (event_date),
    KEY idx_celebrations_source (source_entry_id),
    CONSTRAINT fk_celebrations_type FOREIGN KEY (celebration_type_id) REFERENCES celebration_types (id) ON DELETE RESTRICT,
    CONSTRAINT fk_celebrations_team FOREIGN KEY (team_id) REFERENCES teams (id) ON DELETE RESTRICT,
    CONSTRAINT fk_celebrations_source FOREIGN KEY (source_entry_id) REFERENCES import_source_entries (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS liturgical_roles (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_liturgical_roles_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS celebration_assignments (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    celebration_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    monaguillo_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    liturgical_role_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    start_time TIME NULL,
    end_time TIME NULL,
    notes TEXT NULL,
    source_entry_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    archived_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_celebration_assignments_celebration (celebration_id),
    KEY idx_celebration_assignments_person (monaguillo_id),
    KEY idx_celebration_assignments_role (liturgical_role_id),
    KEY idx_celebration_assignments_source (source_entry_id),
    CONSTRAINT fk_celebration_assignments_celebration FOREIGN KEY (celebration_id) REFERENCES celebrations (id) ON DELETE RESTRICT,
    CONSTRAINT fk_celebration_assignments_person FOREIGN KEY (monaguillo_id) REFERENCES monaguillos (id) ON DELETE RESTRICT,
    CONSTRAINT fk_celebration_assignments_role FOREIGN KEY (liturgical_role_id) REFERENCES liturgical_roles (id) ON DELETE RESTRICT,
    CONSTRAINT fk_celebration_assignments_source FOREIGN KEY (source_entry_id) REFERENCES import_source_entries (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_log (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    actor_user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    before_data LONGTEXT NULL,
    after_data LONGTEXT NULL,
    PRIMARY KEY (id),
    KEY idx_audit_log_actor (actor_user_id),
    KEY idx_audit_log_entity (entity_type, entity_id),
    KEY idx_audit_log_occurred_at (occurred_at),
    CONSTRAINT fk_audit_log_actor FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_operations (
    operation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    payload_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processed_at DATETIME NULL,
    status VARCHAR(32) NOT NULL,
    result_code VARCHAR(100) NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (operation_id),
    KEY idx_sync_operations_user (user_id),
    KEY idx_sync_operations_status (status),
    CONSTRAINT fk_sync_operations_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO roles (id, code, name) VALUES
    ('00000000-0000-4000-8000-000000000001', 'administrator', 'Administrador'),
    ('00000000-0000-4000-8000-000000000002', 'coordinator', 'Coordinador'),
    ('00000000-0000-4000-8000-000000000003', 'read_only', 'Consulta');
