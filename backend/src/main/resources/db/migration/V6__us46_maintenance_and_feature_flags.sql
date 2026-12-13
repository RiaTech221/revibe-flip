-- Migration V6 (MySQL 8.0) : US-46 Mode maintenance et interrupteurs de fonctionnalités
-- Compatible MySQL 8.0 & Hibernate ddl-auto=validate en production (sans ADD COLUMN IF NOT EXISTS).

SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'platform_settings'
              AND COLUMN_NAME = 'maintenance_mode'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN maintenance_mode BIT(1) NOT NULL DEFAULT b''0'''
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
              AND COLUMN_NAME = 'maintenance_message'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN maintenance_message VARCHAR(500) NULL'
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
              AND COLUMN_NAME = 'registration_enabled'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN registration_enabled BIT(1) NOT NULL DEFAULT b''1'''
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
              AND COLUMN_NAME = 'payment_enabled'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN payment_enabled BIT(1) NOT NULL DEFAULT b''1'''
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
              AND COLUMN_NAME = 'listing_publication_enabled'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN listing_publication_enabled BIT(1) NOT NULL DEFAULT b''1'''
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
              AND COLUMN_NAME = 'messaging_enabled'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN messaging_enabled BIT(1) NOT NULL DEFAULT b''1'''
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
