-- Migration V9 (MySQL / TiDB / H2) : Configuration des alertes mainteneur (Email / SMS) et historique des alertes
CREATE TABLE IF NOT EXISTS maintainer_alert_configs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    alert_email VARCHAR(180) NULL,
    alert_phone VARCHAR(40) NULL,
    email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sms_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    email_webhook_url_enc TEXT NULL,
    payment_failure_threshold INT NOT NULL DEFAULT 3,
    payment_failure_window_minutes INT NOT NULL DEFAULT 15,
    cooldown_minutes INT NOT NULL DEFAULT 10,
    updated_by_id BIGINT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_maintainer_alert_config_updated_by
        FOREIGN KEY (updated_by_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS maintainer_alert_events (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    alert_type VARCHAR(40) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    title VARCHAR(180) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    channel VARCHAR(40) NOT NULL,
    recipient VARCHAR(200) NULL,
    delivery_status VARCHAR(30) NOT NULL,
    delivery_detail VARCHAR(500) NULL,
    tracking_id VARCHAR(80) NULL,
    created_at DATETIME(6) NOT NULL
);
