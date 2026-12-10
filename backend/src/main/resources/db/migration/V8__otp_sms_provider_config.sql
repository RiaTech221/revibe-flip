-- Migration V8 (MySQL / TiDB / H2) : Configuration dynamique du fournisseur OTP SMS (INTECH / TWILIO)
CREATE TABLE IF NOT EXISTS sms_provider_configs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    active_provider VARCHAR(20) NOT NULL DEFAULT 'INTECH',
    intech_api_url VARCHAR(255) NULL,
    intech_api_key_enc TEXT NULL,
    intech_sender_id VARCHAR(30) NULL,
    twilio_account_sid_enc TEXT NULL,
    twilio_auth_token_enc TEXT NULL,
    twilio_from_number VARCHAR(40) NULL,
    updated_by_id BIGINT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_sms_provider_config_updated_by
        FOREIGN KEY (updated_by_id) REFERENCES users (id) ON DELETE SET NULL
);
