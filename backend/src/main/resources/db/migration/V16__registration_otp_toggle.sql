-- Migration V16 (MySQL 8.0) : Interrupteur d'activation/désactivation du code OTP SMS à l'inscription.

SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'platform_settings'
              AND COLUMN_NAME = 'registration_otp_enabled'
        ),
        'SELECT 1',
        'ALTER TABLE platform_settings ADD COLUMN registration_otp_enabled BOOLEAN NOT NULL DEFAULT TRUE'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
