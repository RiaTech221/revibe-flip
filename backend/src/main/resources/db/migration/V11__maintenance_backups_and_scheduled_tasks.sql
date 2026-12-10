-- Migration V11 (MySQL / TiDB / H2) : Sauvegardes maintenance et suivi des tâches planifiées
CREATE TABLE IF NOT EXISTS maintenance_backups (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    backup_code VARCHAR(60) NOT NULL UNIQUE,
    trigger_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    size_bytes BIGINT NOT NULL DEFAULT 0,
    record_summary VARCHAR(400) NULL,
    error_message VARCHAR(500) NULL,
    created_by_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    last_restored_at DATETIME(6) NULL,
    last_restored_by_id BIGINT NULL,
    CONSTRAINT fk_maintenance_backup_created_by
        FOREIGN KEY (created_by_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_maintenance_backup_restored_by
        FOREIGN KEY (last_restored_by_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS maintenance_scheduled_tasks (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    task_key VARCHAR(80) NOT NULL UNIQUE,
    label VARCHAR(160) NOT NULL,
    description VARCHAR(350) NULL,
    cron_expression VARCHAR(80) NOT NULL,
    schedule_label VARCHAR(120) NOT NULL,
    can_run_manually BOOLEAN NOT NULL DEFAULT TRUE,
    last_status VARCHAR(20) NOT NULL DEFAULT 'NEVER_RUN',
    last_run_at DATETIME(6) NULL,
    last_duration_ms BIGINT NULL,
    last_result_message VARCHAR(500) NULL,
    run_count BIGINT NOT NULL DEFAULT 0,
    updated_at DATETIME(6) NOT NULL
);
