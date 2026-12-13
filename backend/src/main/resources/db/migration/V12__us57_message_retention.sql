-- Migration V12 (MySQL 8.0) : US-57 Suppression automatique des anciens messages
-- Renommée depuis V7__us57_message_retention.sql pour supprimer le doublon de version V7.
-- Compatible MySQL 8.0 & Hibernate ddl-auto=validate en production (sans ADD COLUMN IF NOT EXISTS).

SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'platform_settings'
              AND COLUMN_NAME = 'message_retention_enabled'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN message_retention_enabled BOOLEAN NOT NULL DEFAULT FALSE'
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
              AND COLUMN_NAME = 'message_retention_days'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN message_retention_days INT NOT NULL DEFAULT 90'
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
              AND COLUMN_NAME = 'last_message_purge_at'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN last_message_purge_at DATETIME(6) NULL'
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
              AND COLUMN_NAME = 'last_message_purge_count'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN last_message_purge_count BIGINT NULL'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
