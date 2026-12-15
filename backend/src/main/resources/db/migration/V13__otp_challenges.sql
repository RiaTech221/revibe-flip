-- V13 : Défis OTP persistés avant création du compte (inscription différée).
-- Le User n'est créé qu'après validation du code OTP : fini les comptes
-- PENDING_OTP fantômes et l'impasse « numéro déjà utilisé » après abandon.
CREATE TABLE IF NOT EXISTS otp_challenges (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    phone VARCHAR(30) NOT NULL,
    purpose VARCHAR(30) NOT NULL DEFAULT 'REGISTER',
    otp_code VARCHAR(120) NULL,
    otp_expires_at DATETIME(6) NULL,
    otp_attempts INT NOT NULL DEFAULT 0,
    otp_last_sent_at DATETIME(6) NULL,
    first_name VARCHAR(60) NULL,
    last_name VARCHAR(60) NULL,
    email VARCHAR(120) NULL,
    country_code VARCHAR(10) NULL,
    encoded_password VARCHAR(255) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_otp_challenges_phone UNIQUE (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
