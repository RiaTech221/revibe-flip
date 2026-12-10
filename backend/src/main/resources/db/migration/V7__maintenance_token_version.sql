-- Migration V7 (MySQL / TiDB / H2) : Versionnement des jetons JWT pour révocation immédiate des sessions.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;
