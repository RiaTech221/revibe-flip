-- Migration V14 (MySQL 8.0) : Module de gestion financière Wave Business manuel (rôle FINANCIAL_MANAGER, preuves Wave, reversements, litiges, remboursements, journal immuable, rapprochement)
-- Compatible MySQL 8.0 & Hibernate ddl-auto=validate en production.

-- 1. Élargir la colonne role sur users pour accueillir ROLE_FINANCIAL_MANAGER (22 caractères)
ALTER TABLE users MODIFY COLUMN role VARCHAR(32) NOT NULL;

-- 2. Colonnes sur orders (taux figés à la création de la commande)
SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'commission_rate_applied'),
        'SELECT 1',
        'ALTER TABLE orders ADD COLUMN commission_rate_applied DECIMAL(5,2) NOT NULL DEFAULT 20.00'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'validation_fee_rate_applied'),
        'SELECT 1',
        'ALTER TABLE orders ADD COLUMN validation_fee_rate_applied DECIMAL(5,2) NOT NULL DEFAULT 1.00'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Colonnes sur payments pour suivi et vérification manuelle Wave Business
SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'provider_mode'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN provider_mode VARCHAR(30) NOT NULL DEFAULT ''WAVE_MANUAL'''
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'wave_transaction_reference'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN wave_transaction_reference VARCHAR(120) NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'proof_image_url'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN proof_image_url VARCHAR(500) NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'proof_submitted_at'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN proof_submitted_at DATETIME(6) NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'verified_by_id'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN verified_by_id BIGINT NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'verified_by_name'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN verified_by_name VARCHAR(150) NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'verified_at'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN verified_at DATETIME(6) NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'verification_notes'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN verification_notes TEXT NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'rejection_reason'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN rejection_reason TEXT NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'info_request_message'),
        'SELECT 1',
        'ALTER TABLE payments ADD COLUMN info_request_message TEXT NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4. Colonnes sur platform_settings (compte Wave Business marchand & solde déclaré)
SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'platform_settings' AND COLUMN_NAME = 'wave_merchant_name'),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN wave_merchant_name VARCHAR(120) NULL DEFAULT ''ReVibe FliP Wave Business'''
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'platform_settings' AND COLUMN_NAME = 'wave_merchant_phone'),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN wave_merchant_phone VARCHAR(40) NULL DEFAULT NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'platform_settings' AND COLUMN_NAME = 'wave_payment_instructions'),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN wave_payment_instructions TEXT NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'platform_settings' AND COLUMN_NAME = 'wave_business_reported_balance'),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN wave_business_reported_balance DECIMAL(14,2) NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'platform_settings' AND COLUMN_NAME = 'wave_balance_updated_at'),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN wave_balance_updated_at DATETIME(6) NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'platform_settings' AND COLUMN_NAME = 'wave_balance_updated_by'),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN wave_balance_updated_by VARCHAR(150) NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 5. Table seller_payouts (reversements vendeurs manuels avec contrainte anti-doublon)
CREATE TABLE IF NOT EXISTS seller_payouts (
    id BIGINT NOT NULL AUTO_INCREMENT,
    order_id BIGINT NOT NULL,
    seller_id BIGINT NOT NULL,
    order_number VARCHAR(64) NOT NULL,
    sale_price DECIMAL(12,2) NOT NULL,
    platform_commission DECIMAL(12,2) NOT NULL,
    net_amount DECIMAL(12,2) NOT NULL,
    amount_sent DECIMAL(12,2) NULL,
    status VARCHAR(30) NOT NULL,
    wave_transfer_reference VARCHAR(120) NULL,
    transfer_date DATETIME(6) NULL,
    beneficiary_name VARCHAR(150) NOT NULL,
    beneficiary_phone VARCHAR(40) NOT NULL,
    proof_image_url VARCHAR(500) NULL,
    operator_user_id BIGINT NULL,
    operator_name VARCHAR(150) NULL,
    notes TEXT NULL,
    blocked_by_dispute BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME(6) NOT NULL,
    completed_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    CONSTRAINT uq_seller_payout_order UNIQUE (order_id),
    CONSTRAINT fk_seller_payouts_order FOREIGN KEY (order_id) REFERENCES orders(id),
    CONSTRAINT fk_seller_payouts_seller FOREIGN KEY (seller_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Table disputes (litiges acheteurs bloquant le reversement)
CREATE TABLE IF NOT EXISTS disputes (
    id BIGINT NOT NULL AUTO_INCREMENT,
    order_id BIGINT NOT NULL,
    payment_id BIGINT NULL,
    opened_by_id BIGINT NOT NULL,
    seller_id BIGINT NOT NULL,
    order_number VARCHAR(64) NOT NULL,
    disputed_amount DECIMAL(12,2) NOT NULL,
    reason VARCHAR(40) NOT NULL,
    description TEXT NOT NULL,
    proof_urls_json TEXT NULL,
    status VARCHAR(40) NOT NULL,
    requested_info_message TEXT NULL,
    buyer_additional_info TEXT NULL,
    buyer_additional_proof_urls_json TEXT NULL,
    admin_decision VARCHAR(40) NULL,
    decision_justification TEXT NULL,
    decided_by_id BIGINT NULL,
    decided_by_name VARCHAR(150) NULL,
    decided_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_disputes_order FOREIGN KEY (order_id) REFERENCES orders(id),
    CONSTRAINT fk_disputes_payment FOREIGN KEY (payment_id) REFERENCES payments(id),
    CONSTRAINT fk_disputes_buyer FOREIGN KEY (opened_by_id) REFERENCES users(id),
    CONSTRAINT fk_disputes_seller FOREIGN KEY (seller_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Table dispute_histories (historique immuable des décisions sur litiges)
CREATE TABLE IF NOT EXISTS dispute_histories (
    id BIGINT NOT NULL AUTO_INCREMENT,
    dispute_id BIGINT NOT NULL,
    action_type VARCHAR(40) NOT NULL,
    actor_user_id BIGINT NULL,
    actor_name VARCHAR(150) NOT NULL,
    actor_role VARCHAR(40) NOT NULL,
    comment TEXT NULL,
    attachment_url VARCHAR(500) NULL,
    previous_status VARCHAR(40) NULL,
    new_status VARCHAR(40) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_dispute_histories_dispute FOREIGN KEY (dispute_id) REFERENCES disputes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Table refunds (remboursements manuels Wave Business après autorisation Admin)
CREATE TABLE IF NOT EXISTS refunds (
    id BIGINT NOT NULL AUTO_INCREMENT,
    order_id BIGINT NOT NULL,
    payment_id BIGINT NOT NULL,
    dispute_id BIGINT NULL,
    buyer_id BIGINT NOT NULL,
    order_number VARCHAR(64) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    status VARCHAR(30) NOT NULL,
    reason TEXT NOT NULL,
    authorized_by_id BIGINT NOT NULL,
    authorized_by_name VARCHAR(150) NOT NULL,
    authorized_at DATETIME(6) NOT NULL,
    prepared_by_id BIGINT NULL,
    prepared_by_name VARCHAR(150) NULL,
    prepared_at DATETIME(6) NULL,
    wave_refund_reference VARCHAR(120) NULL,
    refund_date DATETIME(6) NULL,
    proof_image_url VARCHAR(500) NULL,
    operator_user_id BIGINT NULL,
    operator_name VARCHAR(150) NULL,
    notes TEXT NULL,
    completed_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_refunds_order FOREIGN KEY (order_id) REFERENCES orders(id),
    CONSTRAINT fk_refunds_payment FOREIGN KEY (payment_id) REFERENCES payments(id),
    CONSTRAINT fk_refunds_dispute FOREIGN KEY (dispute_id) REFERENCES disputes(id),
    CONSTRAINT fk_refunds_buyer FOREIGN KEY (buyer_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Table financial_operations (journal financier complet immuable avec opérations correctives)
CREATE TABLE IF NOT EXISTS financial_operations (
    id BIGINT NOT NULL AUTO_INCREMENT,
    operation_reference VARCHAR(100) NOT NULL,
    operation_type VARCHAR(40) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    order_id BIGINT NULL,
    order_number VARCHAR(64) NULL,
    payment_id BIGINT NULL,
    buyer_id BIGINT NULL,
    buyer_name VARCHAR(150) NULL,
    seller_id BIGINT NULL,
    seller_name VARCHAR(150) NULL,
    actor_user_id BIGINT NULL,
    actor_name VARCHAR(150) NOT NULL,
    actor_role VARCHAR(40) NULL,
    status VARCHAR(40) NOT NULL,
    wave_reference VARCHAR(120) NULL,
    corrects_operation_id BIGINT NULL,
    justification TEXT NULL,
    description TEXT NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uq_finop_ref UNIQUE (operation_reference),
    INDEX idx_finop_order (order_id),
    INDEX idx_finop_type (operation_type),
    INDEX idx_finop_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Table wave_reconciliation_batches (lots de rapprochement Wave Business)
CREATE TABLE IF NOT EXISTS wave_reconciliation_batches (
    id BIGINT NOT NULL AUTO_INCREMENT,
    batch_reference VARCHAR(80) NOT NULL,
    created_by_id BIGINT NULL,
    created_by_name VARCHAR(150) NOT NULL,
    period_start DATETIME(6) NULL,
    period_end DATETIME(6) NULL,
    wave_reported_balance DECIMAL(14,2) NULL,
    app_confirmed_payments_total DECIMAL(14,2) NULL,
    total_wave_lines INT NOT NULL DEFAULT 0,
    matched_count INT NOT NULL DEFAULT 0,
    anomaly_count INT NOT NULL DEFAULT 0,
    notes TEXT NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uq_wave_rec_batch_ref UNIQUE (batch_reference)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Table reconciliation_anomalies (anomalies détectées lors du rapprochement Wave)
CREATE TABLE IF NOT EXISTS reconciliation_anomalies (
    id BIGINT NOT NULL AUTO_INCREMENT,
    batch_id BIGINT NOT NULL,
    anomaly_type VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL,
    direction VARCHAR(30) NULL,
    wave_reference VARCHAR(120) NULL,
    wave_amount DECIMAL(12,2) NULL,
    wave_counterparty_phone VARCHAR(40) NULL,
    wave_transaction_date DATETIME(6) NULL,
    order_id BIGINT NULL,
    order_number VARCHAR(64) NULL,
    payment_id BIGINT NULL,
    seller_payout_id BIGINT NULL,
    expected_amount DECIMAL(12,2) NULL,
    amount_gap DECIMAL(12,2) NULL,
    description TEXT NOT NULL,
    resolution_notes TEXT NULL,
    resolved_by_id BIGINT NULL,
    resolved_by_name VARCHAR(150) NULL,
    resolved_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_rec_anomalies_batch FOREIGN KEY (batch_id) REFERENCES wave_reconciliation_batches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
