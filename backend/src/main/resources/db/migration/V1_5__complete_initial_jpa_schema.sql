-- ============================================================================
-- Migration V1.5 (MySQL 8.0 / Hibernate 6 ddl-auto=validate)
-- Schéma JPA initial complet exécuté entre V1 et V2 pour ReVibe FliP
--
-- Objectif :
--   Créer les 26 tables JPA de base absentes de V1__baseline_schema.sql et
--   compléter de manière idempotente les tables créées par V1 (ledger_entries,
--   refresh_tokens) AVANT l'exécution des migrations incrémentales V2..V12.
--
-- Compatibilité VPS & MySQL 8.0 :
--   - V1__baseline_schema.sql reste strictement intacte (checksum préservé).
--   - Version 1.5 (1 < 1.5 < 2) : aucun outOfOrder requis après nettoyage de
--     l'entrée V2 en échec dans flyway_schema_history.
--   - Syntaxe 100 % compatible MySQL 8.0 (aucun ADD COLUMN IF NOT EXISTS).
--   - Ordre topologique strict respectant toutes les clés étrangères.
--   - Non destructif et idempotent : aucune suppression de table, colonne ou donnée.
--   - Les évolutions fonctionnelles (contraintes V2, permissions/status V3,
--     cartes produit V4, rate limiting V5, maintenance V6, token_version V7,
--     SMS V8, alertes V9, templates/FAQ V10, backups/tâches V11, rétention V12)
--     restent portées par leurs migrations dédiées V2..V12.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- NIVEAU 0 : Tables de référence sans clé étrangère
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS countries (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(10) NOT NULL,
    name VARCHAR(100) NOT NULL,
    phone_code VARCHAR(10) NOT NULL,
    currency VARCHAR(10) NOT NULL,
    flag_emoji VARCHAR(10) NULL,
    active BIT(1) NOT NULL DEFAULT b'1',
    CONSTRAINT uq_countries_code UNIQUE (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    icon VARCHAR(50) NULL,
    description VARCHAR(255) NULL,
    display_order INT NOT NULL DEFAULT 0,
    active BIT(1) NOT NULL DEFAULT b'1',
    CONSTRAINT uq_categories_name UNIQUE (name),
    CONSTRAINT uq_categories_slug UNIQUE (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faq_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    question VARCHAR(300) NOT NULL,
    answer TEXT NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT 'Général',
    sort_order INT NOT NULL DEFAULT 0,
    is_published BIT(1) NOT NULL DEFAULT b'1',
    created_at DATETIME(6) NULL,
    updated_at DATETIME(6) NULL,
    INDEX idx_faq_items_category (category),
    INDEX idx_faq_items_sort_order (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- NIVEAU 1 : Utilisateurs (dépend de countries)
-- Note : status est ajouté par V3 et token_version par V7.
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    first_name VARCHAR(60) NULL,
    last_name VARCHAR(60) NULL,
    phone VARCHAR(30) NOT NULL,
    email VARCHAR(120) NULL,
    password VARCHAR(255) NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'ROLE_USER',
    country_id BIGINT NULL,
    is_verified BIT(1) NOT NULL DEFAULT b'0',
    otp_code VARCHAR(120) NULL,
    otp_expires_at DATETIME(6) NULL,
    otp_attempts INT NOT NULL DEFAULT 0,
    otp_last_sent_at DATETIME(6) NULL,
    reset_otp_code VARCHAR(120) NULL,
    reset_otp_expires_at DATETIME(6) NULL,
    reset_otp_attempts INT NOT NULL DEFAULT 0,
    reset_otp_last_sent_at DATETIME(6) NULL,
    profile_picture VARCHAR(255) NULL,
    address VARCHAR(200) NULL,
    city VARCHAR(100) NULL,
    trust_score DOUBLE NOT NULL DEFAULT 100.0,
    rating DOUBLE NOT NULL DEFAULT 5.0,
    review_count INT NOT NULL DEFAULT 0,
    is_suspended BIT(1) NOT NULL DEFAULT b'0',
    must_change_password BIT(1) NOT NULL DEFAULT b'0',
    failed_login_attempts INT NOT NULL DEFAULT 0,
    locked_until DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NULL,
    CONSTRAINT uq_users_phone UNIQUE (phone),
    CONSTRAINT uq_users_email UNIQUE (email),
    INDEX idx_users_country_id (country_id),
    INDEX idx_users_role (role),
    CONSTRAINT fk_users_country
        FOREIGN KEY (country_id) REFERENCES countries (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- NIVEAU 2 : Tables dépendant de users, categories, countries
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS addresses (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    title VARCHAR(60) NOT NULL,
    recipient_name VARCHAR(100) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    city VARCHAR(60) NOT NULL,
    address_line VARCHAR(255) NOT NULL,
    is_default BIT(1) NOT NULL DEFAULT b'0',
    created_at DATETIME(6) NOT NULL,
    INDEX idx_addresses_user_id (user_id),
    CONSTRAINT fk_addresses_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    description TEXT NULL,
    price DECIMAL(12,2) NOT NULL,
    original_price DECIMAL(12,2) NULL,
    brand VARCHAR(60) NULL,
    size VARCHAR(30) NULL,
    color VARCHAR(50) NULL,
    defects TEXT NULL,
    measurements VARCHAR(200) NULL,
    `condition` VARCHAR(30) NOT NULL DEFAULT 'VERY_GOOD',
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    deactivation_reason VARCHAR(255) NULL,
    seller_id BIGINT NOT NULL,
    category_id BIGINT NOT NULL,
    country_id BIGINT NULL,
    location_city VARCHAR(100) NULL,
    view_count INT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NULL,
    INDEX idx_products_seller_id (seller_id),
    INDEX idx_products_category_id (category_id),
    INDEX idx_products_country_id (country_id),
    INDEX idx_products_status (status),
    INDEX idx_products_created_at (created_at),
    CONSTRAINT fk_products_seller
        FOREIGN KEY (seller_id) REFERENCES users (id),
    CONSTRAINT fk_products_category
        FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT fk_products_country
        FOREIGN KEY (country_id) REFERENCES countries (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS carts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    buyer_id BIGINT NOT NULL,
    seller_id BIGINT NULL,
    updated_at DATETIME(6) NULL,
    CONSTRAINT uq_carts_buyer_id UNIQUE (buyer_id),
    INDEX idx_carts_seller_id (seller_id),
    CONSTRAINT fk_carts_buyer
        FOREIGN KEY (buyer_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_carts_seller
        FOREIGN KEY (seller_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(40) NOT NULL,
    link VARCHAR(255) NULL,
    is_read BIT(1) NOT NULL DEFAULT b'0',
    created_at DATETIME(6) NOT NULL,
    INDEX idx_notifications_user_id (user_id),
    INDEX idx_notifications_is_read (user_id, is_read),
    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Note : les colonnes US-46 sont ajoutées par V6 et US-57 par V12.
CREATE TABLE IF NOT EXISTS platform_settings (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    commission_rate DECIMAL(5,2) NOT NULL DEFAULT 20.00,
    validation_fee_rate DECIMAL(5,2) NOT NULL DEFAULT 1.00,
    platform_name VARCHAR(100) NOT NULL DEFAULT 'ReVibe FliP',
    support_email VARCHAR(100) NOT NULL DEFAULT 'contact@revibeflip.com',
    support_phone VARCHAR(30) NOT NULL DEFAULT '+221 77 123 45 67',
    currency VARCHAR(10) NOT NULL DEFAULT 'FCFA',
    offer_validity_hours INT NOT NULL DEFAULT 24,
    reservation_duration_hours INT NOT NULL DEFAULT 24,
    footer_catchphrase VARCHAR(255) NULL,
    footer_copyright VARCHAR(255) NULL,
    support_address VARCHAR(150) NULL,
    support_hours VARCHAR(100) NULL,
    social_instagram VARCHAR(255) NULL,
    social_facebook VARCHAR(255) NULL,
    social_tiktok VARCHAR(255) NULL,
    social_whatsapp VARCHAR(255) NULL,
    socialx VARCHAR(255) NULL,
    social_youtube VARCHAR(255) NULL,
    social_linkedin VARCHAR(255) NULL,
    announcement_enabled BIT(1) NOT NULL DEFAULT b'0',
    announcement_message VARCHAR(255) NULL,
    announcement_link VARCHAR(255) NULL,
    announcement_start_date DATETIME(6) NULL,
    announcement_end_date DATETIME(6) NULL,
    hero_title VARCHAR(200) NULL,
    hero_subtitle VARCHAR(300) NULL,
    hero_cta_text VARCHAR(100) NULL,
    hero_cta_link VARCHAR(200) NULL,
    hero_image_url VARCHAR(500) NULL,
    logo_light_bg_url VARCHAR(500) NULL,
    logo_dark_bg_url VARCHAR(500) NULL,
    updated_by_id BIGINT NULL,
    updated_at DATETIME(6) NULL,
    INDEX idx_platform_settings_updated_by (updated_by_id),
    CONSTRAINT fk_platform_settings_updated_by
        FOREIGN KEY (updated_by_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_action_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    admin_id BIGINT NOT NULL,
    action_type VARCHAR(50) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id VARCHAR(50) NULL,
    details TEXT NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_admin_action_logs_admin_id (admin_id),
    INDEX idx_admin_action_logs_created_at (created_at),
    CONSTRAINT fk_admin_action_logs_admin
        FOREIGN KEY (admin_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cms_pages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(120) NOT NULL,
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PUBLISHED',
    show_in_footer BIT(1) NOT NULL DEFAULT b'1',
    footer_column VARCHAR(20) NOT NULL DEFAULT 'HELP',
    sort_order INT NOT NULL DEFAULT 0,
    is_system_page BIT(1) NOT NULL DEFAULT b'0',
    pdf_url VARCHAR(500) NULL,
    updated_by_id BIGINT NULL,
    created_at DATETIME(6) NULL,
    updated_at DATETIME(6) NULL,
    CONSTRAINT idx_cms_pages_slug UNIQUE (slug),
    INDEX idx_cms_pages_updated_by (updated_by_id),
    CONSTRAINT fk_cms_pages_updated_by
        FOREIGN KEY (updated_by_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) NULL,
    phone VARCHAR(40) NULL,
    subject VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    ip_address VARCHAR(64) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'NEW',
    admin_notes TEXT NULL,
    handled_by_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    resolved_at DATETIME(6) NULL,
    INDEX idx_contact_messages_status (status),
    INDEX idx_contact_messages_handled_by (handled_by_id),
    CONSTRAINT fk_contact_messages_handled_by
        FOREIGN KEY (handled_by_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media_assets (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    file_size BIGINT NOT NULL,
    url VARCHAR(500) NOT NULL,
    alt_text VARCHAR(255) NULL,
    uploaded_by_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_media_assets_uploaded_by (uploaded_by_id),
    CONSTRAINT fk_media_assets_uploaded_by
        FOREIGN KEY (uploaded_by_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- NIVEAU 3 : Tables dépendant de products, carts, cms_pages, users
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS product_images (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    product_id BIGINT NOT NULL,
    image_url VARCHAR(500) NOT NULL,
    is_primary BIT(1) NOT NULL DEFAULT b'0',
    display_order INT NOT NULL DEFAULT 0,
    INDEX idx_product_images_product_id (product_id),
    CONSTRAINT fk_product_images_product
        FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cart_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cart_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    added_at DATETIME(6) NULL,
    CONSTRAINT uq_cart_items_cart_product UNIQUE (cart_id, product_id),
    INDEX idx_cart_items_product_id (product_id),
    CONSTRAINT fk_cart_items_cart
        FOREIGN KEY (cart_id) REFERENCES carts (id) ON DELETE CASCADE,
    CONSTRAINT fk_cart_items_product
        FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_number VARCHAR(50) NOT NULL,
    buyer_id BIGINT NOT NULL,
    seller_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    item_price DECIMAL(12,2) NOT NULL,
    original_price DECIMAL(12,2) NULL,
    agreed_price DECIMAL(12,2) NULL,
    chat_offer_id BIGINT NULL,
    reservation_expires_at DATETIME(6) NULL,
    validation_fee DECIMAL(12,2) NOT NULL,
    delivery_fee DECIMAL(12,2) NOT NULL,
    total_amount DECIMAL(12,2) NOT NULL,
    platform_commission DECIMAL(12,2) NOT NULL,
    seller_payout DECIMAL(12,2) NOT NULL,
    delivery_mode VARCHAR(30) NOT NULL,
    delivery_address VARCHAR(200) NULL,
    delivery_city VARCHAR(100) NULL,
    delivery_phone VARCHAR(30) NULL,
    delivery_notes TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_PAYMENT',
    delivery_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NULL,
    CONSTRAINT uq_orders_order_number UNIQUE (order_number),
    INDEX idx_orders_buyer_id (buyer_id),
    INDEX idx_orders_seller_id (seller_id),
    INDEX idx_orders_product_id (product_id),
    INDEX idx_orders_status (status),
    INDEX idx_orders_created_at (created_at),
    CONSTRAINT fk_orders_buyer
        FOREIGN KEY (buyer_id) REFERENCES users (id),
    CONSTRAINT fk_orders_seller
        FOREIGN KEY (seller_id) REFERENCES users (id),
    CONSTRAINT fk_orders_product
        FOREIGN KEY (product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS conversations (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    product_id BIGINT NULL,
    buyer_id BIGINT NOT NULL,
    seller_id BIGINT NOT NULL,
    last_message_preview VARCHAR(500) NULL,
    last_message_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_conversations_product_id (product_id),
    INDEX idx_conversations_buyer_id (buyer_id),
    INDEX idx_conversations_seller_id (seller_id),
    INDEX idx_conversations_last_message_at (last_message_at),
    CONSTRAINT fk_conversations_product
        FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
    CONSTRAINT fk_conversations_buyer
        FOREIGN KEY (buyer_id) REFERENCES users (id),
    CONSTRAINT fk_conversations_seller
        FOREIGN KEY (seller_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reports (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    reporter_id BIGINT NOT NULL,
    reported_user_id BIGINT NULL,
    reported_product_id BIGINT NULL,
    reason VARCHAR(40) NOT NULL,
    details TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    admin_notes TEXT NULL,
    created_at DATETIME(6) NOT NULL,
    resolved_at DATETIME(6) NULL,
    INDEX idx_reports_reporter_id (reporter_id),
    INDEX idx_reports_reported_user_id (reported_user_id),
    INDEX idx_reports_reported_product_id (reported_product_id),
    INDEX idx_reports_status (status),
    CONSTRAINT fk_reports_reporter
        FOREIGN KEY (reporter_id) REFERENCES users (id),
    CONSTRAINT fk_reports_reported_user
        FOREIGN KEY (reported_user_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_reports_reported_product
        FOREIGN KEY (reported_product_id) REFERENCES products (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cms_page_versions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    page_id BIGINT NOT NULL,
    version_number INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    pdf_url VARCHAR(500) NULL,
    status VARCHAR(20) NULL,
    change_summary VARCHAR(255) NULL,
    created_by_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_cms_page_versions_page_id (page_id),
    INDEX idx_cms_page_versions_created_by (created_by_id),
    CONSTRAINT fk_cms_page_versions_page
        FOREIGN KEY (page_id) REFERENCES cms_pages (id) ON DELETE CASCADE,
    CONSTRAINT fk_cms_page_versions_created_by
        FOREIGN KEY (created_by_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- NIVEAU 4 : Tables dépendant de orders, conversations, products, users
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS order_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    price DECIMAL(12,2) NOT NULL,
    title VARCHAR(255) NOT NULL,
    image_url VARCHAR(500) NULL,
    INDEX idx_order_items_order_id (order_id),
    INDEX idx_order_items_product_id (product_id),
    CONSTRAINT fk_order_items_order
        FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
    CONSTRAINT fk_order_items_product
        FOREIGN KEY (product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Note : la contrainte UNIQUE uq_payments_payout_reference est ajoutée par V2.
CREATE TABLE IF NOT EXISTS payments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    payment_method VARCHAR(30) NOT NULL,
    transaction_reference VARCHAR(100) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    validation_fee DECIMAL(12,2) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'INITIATED',
    escrow_status VARCHAR(30) NOT NULL DEFAULT 'LOCKED',
    payer_phone_number VARCHAR(30) NULL,
    payment_date DATETIME(6) NULL,
    escrow_released_date DATETIME(6) NULL,
    gateway_response_payload TEXT NULL,
    paytech_token VARCHAR(120) NULL,
    gateway_fee DECIMAL(12,2) NULL,
    payout_status VARCHAR(30) NOT NULL DEFAULT 'NONE',
    payout_reference VARCHAR(120) NULL,
    payout_recipient_phone VARCHAR(30) NULL,
    payout_date DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT uq_payments_order_id UNIQUE (order_id),
    CONSTRAINT uq_payments_transaction_reference UNIQUE (transaction_reference),
    INDEX idx_payments_status (status),
    INDEX idx_payments_paytech_token (paytech_token),
    INDEX idx_payments_payout_status (payout_status),
    CONSTRAINT fk_payments_order
        FOREIGN KEY (order_id) REFERENCES orders (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS deliveries (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    tracking_number VARCHAR(60) NOT NULL,
    mode VARCHAR(30) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    carrier_name VARCHAR(100) NULL,
    carrier_phone VARCHAR(30) NULL,
    estimated_delivery DATETIME(6) NULL,
    picked_up_at DATETIME(6) NULL,
    delivered_at DATETIME(6) NULL,
    notes TEXT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NULL,
    CONSTRAINT uq_deliveries_order_id UNIQUE (order_id),
    CONSTRAINT uq_deliveries_tracking_number UNIQUE (tracking_number),
    INDEX idx_deliveries_status (status),
    CONSTRAINT fk_deliveries_order
        FOREIGN KEY (order_id) REFERENCES orders (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT NOT NULL,
    reviewer_id BIGINT NOT NULL,
    target_user_id BIGINT NOT NULL,
    rating INT NOT NULL,
    comment TEXT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT uq_reviews_order_id UNIQUE (order_id),
    INDEX idx_reviews_reviewer_id (reviewer_id),
    INDEX idx_reviews_target_user_id (target_user_id),
    CONSTRAINT fk_reviews_order
        FOREIGN KEY (order_id) REFERENCES orders (id),
    CONSTRAINT fk_reviews_reviewer
        FOREIGN KEY (reviewer_id) REFERENCES users (id),
    CONSTRAINT fk_reviews_target_user
        FOREIGN KEY (target_user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS conversation_products (
    conversation_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    INDEX idx_conversation_products_conv (conversation_id),
    INDEX idx_conversation_products_prod (product_id),
    CONSTRAINT fk_conversation_products_conversation
        FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    CONSTRAINT fk_conversation_products_product
        FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_offers (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT NOT NULL,
    seller_id BIGINT NOT NULL,
    buyer_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    initial_price DECIMAL(12,2) NOT NULL,
    agreed_price DECIMAL(12,2) NOT NULL,
    delivery_mode VARCHAR(30) NOT NULL,
    delivery_fee DECIMAL(12,2) NOT NULL,
    validation_fee DECIMAL(12,2) NOT NULL,
    total_amount DECIMAL(12,2) NOT NULL,
    validity_hours INT NOT NULL DEFAULT 24,
    expires_at DATETIME(6) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'OFFER_SENT',
    order_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NULL,
    CONSTRAINT uq_chat_offers_order_id UNIQUE (order_id),
    INDEX idx_chat_offers_conversation_id (conversation_id),
    INDEX idx_chat_offers_seller_id (seller_id),
    INDEX idx_chat_offers_buyer_id (buyer_id),
    INDEX idx_chat_offers_product_id (product_id),
    INDEX idx_chat_offers_status (status),
    CONSTRAINT fk_chat_offers_conversation
        FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_offers_seller
        FOREIGN KEY (seller_id) REFERENCES users (id),
    CONSTRAINT fk_chat_offers_buyer
        FOREIGN KEY (buyer_id) REFERENCES users (id),
    CONSTRAINT fk_chat_offers_product
        FOREIGN KEY (product_id) REFERENCES products (id),
    CONSTRAINT fk_chat_offers_order
        FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- NIVEAU 5 : Messages (dépend de conversations, users, chat_offers)
-- Note : les colonnes carte produit US-14 sont ajoutées par V4.
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT NOT NULL,
    sender_id BIGINT NOT NULL,
    content TEXT NOT NULL,
    message_type VARCHAR(20) NOT NULL DEFAULT 'TEXT',
    image_url VARCHAR(500) NULL,
    offer_id BIGINT NULL,
    is_read BIT(1) NOT NULL DEFAULT b'0',
    sent_at DATETIME(6) NOT NULL,
    INDEX idx_messages_conversation_id (conversation_id),
    INDEX idx_messages_sender_id (sender_id),
    INDEX idx_messages_offer_id (offer_id),
    INDEX idx_messages_sent_at (sent_at),
    CONSTRAINT fk_messages_conversation
        FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    CONSTRAINT fk_messages_sender
        FOREIGN KEY (sender_id) REFERENCES users (id),
    CONSTRAINT fk_messages_offer
        FOREIGN KEY (offer_id) REFERENCES chat_offers (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- NIVEAU 6 : Complétion idempotente des tables créées par V1 (MySQL 8.0)
-- Corrige les écarts entre V1__baseline_schema.sql et les entités JPA
-- LedgerEntry / RefreshToken sans modifier V1 (checksum préservé sur le VPS).
-- Note : uq_ledger_order_entry est ajoutée par V2.
-- ----------------------------------------------------------------------------

-- 6.1 ledger_entries : ajout de payment_reference (manquant dans V1 qui avait créé paytech_reference)
SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'ledger_entries'
              AND COLUMN_NAME = 'payment_reference'
        ),
        'SELECT 1',
        'ALTER TABLE ledger_entries ADD COLUMN payment_reference VARCHAR(120) NOT NULL DEFAULT '''' AFTER order_number'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Backfill non destructif de payment_reference depuis paytech_reference si la colonne V1 existe
SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'ledger_entries'
              AND COLUMN_NAME = 'paytech_reference'
        ),
        'UPDATE ledger_entries SET payment_reference = COALESCE(NULLIF(paytech_reference, ''''), order_number) WHERE payment_reference = ''''',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6.2 ledger_entries : ajout de user_id (manquant dans V1)
SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'ledger_entries'
              AND COLUMN_NAME = 'user_id'
        ),
        'SELECT 1',
        'ALTER TABLE ledger_entries ADD COLUMN user_id BIGINT NULL AFTER currency'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6.3 ledger_entries : élargissement sûr de order_number (VARCHAR(40) -> VARCHAR(50))
SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'ledger_entries'
              AND COLUMN_NAME = 'order_number'
              AND CHARACTER_MAXIMUM_LENGTH < 50
        ),
        'ALTER TABLE ledger_entries MODIFY COLUMN order_number VARCHAR(50) NOT NULL',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6.4 refresh_tokens : clé étrangère vers users(id) si absente
SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'refresh_tokens'
              AND CONSTRAINT_TYPE = 'FOREIGN KEY'
              AND CONSTRAINT_NAME = 'fk_refresh_tokens_user'
        ),
        'SELECT 1',
        'ALTER TABLE refresh_tokens ADD CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
