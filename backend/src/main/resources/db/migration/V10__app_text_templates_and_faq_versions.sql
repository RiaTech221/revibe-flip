-- Migration V10 (MySQL / TiDB / H2) : Modèles de textes configurables (OTP SMS, Notifications, Pages d'aide) et historique de versions
CREATE TABLE IF NOT EXISTS app_text_templates (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    template_key VARCHAR(100) NOT NULL UNIQUE,
    category VARCHAR(30) NOT NULL,
    label VARCHAR(160) NOT NULL,
    description VARCHAR(300) NULL,
    title VARCHAR(255) NULL,
    body TEXT NOT NULL,
    available_variables VARCHAR(400) NULL,
    current_version INT NOT NULL DEFAULT 1,
    updated_by_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_app_text_template_updated_by
        FOREIGN KEY (updated_by_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS app_text_template_versions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    template_id BIGINT NOT NULL,
    version_number INT NOT NULL,
    title VARCHAR(255) NULL,
    body TEXT NOT NULL,
    change_summary VARCHAR(255) NULL,
    created_by_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_app_text_template_version_template
        FOREIGN KEY (template_id) REFERENCES app_text_templates (id) ON DELETE CASCADE,
    CONSTRAINT fk_app_text_template_version_created_by
        FOREIGN KEY (created_by_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT uq_app_text_template_version UNIQUE (template_id, version_number)
);

CREATE TABLE IF NOT EXISTS faq_item_versions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    faq_item_id BIGINT NOT NULL,
    version_number INT NOT NULL,
    question VARCHAR(300) NOT NULL,
    answer TEXT NOT NULL,
    category VARCHAR(100) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    change_summary VARCHAR(255) NULL,
    created_by_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_faq_item_version_item
        FOREIGN KEY (faq_item_id) REFERENCES faq_items (id) ON DELETE CASCADE,
    CONSTRAINT fk_faq_item_version_created_by
        FOREIGN KEY (created_by_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT uq_faq_item_version UNIQUE (faq_item_id, version_number)
);
