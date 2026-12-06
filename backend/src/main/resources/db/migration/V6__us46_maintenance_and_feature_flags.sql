-- Migration V6 (MySQL / TiDB / H2) : US-46 Mode maintenance et interrupteurs de fonctionnalités
-- Compatible Hibernate ddl-auto=validate en production.

ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS maintenance_message VARCHAR(500) NULL;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS registration_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS payment_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS listing_publication_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS messaging_enabled BOOLEAN NOT NULL DEFAULT TRUE;
