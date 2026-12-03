INSERT IGNORE INTO permissions (id, code, description) VALUES
    ('00000000-0000-4000-8000-000000000123', 'evaluations.create', 'Crear aplicaciones de evaluación.'),
    ('00000000-0000-4000-8000-000000000124', 'evaluations.update', 'Editar aplicaciones y participantes.'),
    ('00000000-0000-4000-8000-000000000125', 'evaluations.manage_templates', 'Administrar tipos y versiones de plantillas.'),
    ('00000000-0000-4000-8000-000000000126', 'evaluations.record_results', 'Capturar y corregir resultados de evaluación.'),
    ('00000000-0000-4000-8000-000000000127', 'evaluations.close', 'Cerrar y reabrir aplicaciones de evaluación.'),
    ('00000000-0000-4000-8000-000000000128', 'evaluations.read_observations', 'Consultar y registrar observaciones individuales de evaluación.');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
JOIN permissions ON permissions.code IN (
    'evaluations.create',
    'evaluations.update',
    'evaluations.manage_templates',
    'evaluations.record_results',
    'evaluations.close',
    'evaluations.read_observations'
)
WHERE roles.code IN ('administrator', 'coordinator');

ALTER TABLE evaluation_templates
    ADD COLUMN description TEXT NULL AFTER name;

ALTER TABLE evaluation_template_versions
    ADD COLUMN evaluation_type_id_snapshot CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER template_id,
    ADD COLUMN template_name_snapshot VARCHAR(200) NULL AFTER evaluation_type_id_snapshot,
    ADD COLUMN template_description_snapshot TEXT NULL AFTER template_name_snapshot,
    ADD COLUMN evaluation_type_name_snapshot VARCHAR(160) NULL AFTER template_description_snapshot,
    ADD COLUMN criteria_json LONGTEXT NULL AFTER scoring_parameters,
    ADD KEY idx_evaluation_versions_type (evaluation_type_id_snapshot),
    ADD CONSTRAINT fk_evaluation_versions_type_snapshot
        FOREIGN KEY (evaluation_type_id_snapshot) REFERENCES evaluation_types (id) ON DELETE RESTRICT;

ALTER TABLE evaluation_applications
    ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'open' AFTER notes,
    ADD COLUMN closed_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER status,
    ADD COLUMN closed_at DATETIME NULL AFTER closed_by,
    ADD COLUMN version INT UNSIGNED NOT NULL DEFAULT 1 AFTER created_by,
    ADD KEY idx_evaluation_applications_status_date (status, application_date),
    ADD CONSTRAINT fk_evaluation_applications_closed_by
        FOREIGN KEY (closed_by) REFERENCES users (id) ON DELETE RESTRICT;

ALTER TABLE evaluation_results
    ADD COLUMN answers_json LONGTEXT NULL AFTER score,
    ADD COLUMN observation TEXT NULL AFTER answers_json,
    ADD COLUMN evaluated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER observation,
    ADD COLUMN evaluated_at DATETIME NULL AFTER evaluated_by,
    ADD KEY idx_evaluation_results_person_application (monaguillo_id, application_id),
    ADD CONSTRAINT fk_evaluation_results_evaluator
        FOREIGN KEY (evaluated_by) REFERENCES users (id) ON DELETE RESTRICT;
