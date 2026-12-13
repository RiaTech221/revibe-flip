-- Migration V7 (MySQL 8.0) : Versionnement des jetons JWT pour révocation immédiate des sessions.
-- Compatible MySQL 8.0 & idempotent via information_schema.COLUMNS.

SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'users'
              AND COLUMN_NAME = 'token_version'
        ),
        'SELECT 1',
        'ALTER TABLE users ADD COLUMN token_version INT NOT NULL DEFAULT 0 AFTER locked_until'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
