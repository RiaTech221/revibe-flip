-- Migration V14 (MySQL 8.0) : Déblocage payant du numéro vendeur (500 FCFA)
-- et bot de détection/masquage des coordonnées dans la messagerie.

SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'platform_settings'
              AND COLUMN_NAME = 'seller_phone_unlock_fee'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN seller_phone_unlock_fee DECIMAL(12,2) NOT NULL DEFAULT 500.00'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'platform_settings'
              AND COLUMN_NAME = 'contact_masking_bot_enabled'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN contact_masking_bot_enabled BOOLEAN NOT NULL DEFAULT TRUE'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS seller_contact_unlocks (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    buyer_id BIGINT NOT NULL,
    seller_id BIGINT NOT NULL,
    product_id BIGINT NULL,
    conversation_id BIGINT NULL,
    transaction_reference VARCHAR(100) NOT NULL,
    paytech_token VARCHAR(120) NULL,
    payment_method VARCHAR(30) NOT NULL,
    payer_phone_number VARCHAR(30) NULL,
    amount DECIMAL(12,2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'XOF',
    status VARCHAR(30) NOT NULL DEFAULT 'INITIATED',
    gateway_response_payload TEXT NULL,
    unlocked_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_seller_contact_unlock_ref UNIQUE (transaction_reference),
    CONSTRAINT fk_contact_unlock_buyer FOREIGN KEY (buyer_id) REFERENCES users(id),
    CONSTRAINT fk_contact_unlock_seller FOREIGN KEY (seller_id) REFERENCES users(id),
    CONSTRAINT fk_contact_unlock_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
    INDEX idx_contact_unlock_buyer_seller (buyer_id, seller_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_masking_events (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT NULL,
    message_id BIGINT NULL,
    sender_id BIGINT NOT NULL,
    recipient_id BIGINT NULL,
    detection_type VARCHAR(40) NOT NULL,
    match_count INT NOT NULL DEFAULT 1,
    original_excerpt VARCHAR(500) NULL,
    masked_content VARCHAR(500) NULL,
    source_channel VARCHAR(30) NOT NULL DEFAULT 'CHAT',
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_masking_event_sender FOREIGN KEY (sender_id) REFERENCES users(id),
    CONSTRAINT fk_masking_event_recipient FOREIGN KEY (recipient_id) REFERENCES users(id),
    INDEX idx_masking_event_created (created_at),
    INDEX idx_masking_event_sender (sender_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
