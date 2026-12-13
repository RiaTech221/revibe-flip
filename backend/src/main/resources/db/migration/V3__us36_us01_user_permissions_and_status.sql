-- Migration V3 (MySQL 8.0) : US-36 (Collaborateurs & permissions) + US-01 (Inscription OTP numéro seul)
-- Compatible MySQL 8.0 & Hibernate ddl-auto=validate en production (sans ADD COLUMN IF NOT EXISTS).

-- 1. Table des permissions granulaires pour les collaborateurs (US-36)
CREATE TABLE IF NOT EXISTS user_admin_permissions (
    user_id BIGINT NOT NULL,
    permission VARCHAR(40) NOT NULL,
    PRIMARY KEY (user_id, permission),
    CONSTRAINT fk_user_admin_permissions_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. S'assurer que la colonne role accepte ROLE_COLLABORATOR (17 caractères, VARCHAR(20))
ALTER TABLE users MODIFY COLUMN role VARCHAR(20) NOT NULL;

-- 3. Colonne status (PENDING_OTP / ACTIVE / SUSPENDED) pour l'inscription OTP (US-01)
SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'users'
              AND COLUMN_NAME = 'status'
        ),
        'SELECT 1',
        'ALTER TABLE users ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT ''ACTIVE'' AFTER role'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Index sur users.status si absent
SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'users'
              AND INDEX_NAME = 'idx_users_status'
        ),
        'SELECT 1',
        'CREATE INDEX idx_users_status ON users (status)'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4. Rendre first_name, last_name et password nullable pour l'inscription par numéro seul (US-01)
ALTER TABLE users MODIFY COLUMN first_name VARCHAR(60) NULL;
ALTER TABLE users MODIFY COLUMN last_name VARCHAR(60) NULL;
ALTER TABLE users MODIFY COLUMN password VARCHAR(255) NULL;
