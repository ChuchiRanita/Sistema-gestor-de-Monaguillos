ALTER TABLE audit_log
    ADD COLUMN module VARCHAR(32) NULL AFTER actor_user_id,
    ADD COLUMN result VARCHAR(16) NOT NULL DEFAULT 'success' AFTER action;

UPDATE audit_log
SET module = CASE entity_type
    WHEN 'monaguillo' THEN 'monaguillos'
    WHEN 'attendance' THEN 'attendance'
    WHEN 'evaluation' THEN 'evaluations'
    WHEN 'celebration' THEN 'celebrations'
    WHEN 'mass_schedule_period' THEN 'mass_schedules'
    WHEN 'service' THEN 'mass_schedules'
    WHEN 'user' THEN 'users'
    ELSE 'system'
END;

ALTER TABLE audit_log
    MODIFY COLUMN module VARCHAR(32) NOT NULL,
    ADD KEY idx_audit_log_module_occurred (module, occurred_at),
    ADD KEY idx_audit_log_action (action);
