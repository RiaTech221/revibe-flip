-- Migration V4 (MySQL 8.0) : US-14 Carte produit dans les messages du fil unique
-- Compatible MySQL 8.0 & idempotent via information_schema.COLUMNS.

SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'messages'
              AND COLUMN_NAME = 'product_id'
        ),
        'SELECT 1',
        'ALTER TABLE messages ADD COLUMN product_id BIGINT NULL AFTER image_url'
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
              AND TABLE_NAME = 'messages'
              AND COLUMN_NAME = 'product_title'
        ),
        'SELECT 1',
        'ALTER TABLE messages ADD COLUMN product_title VARCHAR(200) NULL AFTER product_id'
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
              AND TABLE_NAME = 'messages'
              AND COLUMN_NAME = 'product_image_url'
        ),
        'SELECT 1',
        'ALTER TABLE messages ADD COLUMN product_image_url VARCHAR(500) NULL AFTER product_title'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
