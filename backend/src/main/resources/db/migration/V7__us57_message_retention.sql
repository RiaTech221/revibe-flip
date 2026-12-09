-- Migration V7 (MySQL / TiDB / H2) : US-57 Suppression automatique des anciens messages
-- Compatible Hibernate ddl-auto=validate en production.

ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS message_retention_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS message_retention_days INT NOT NULL DEFAULT 90;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS last_message_purge_at DATETIME NULL;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS last_message_purge_count BIGINT NULL;
