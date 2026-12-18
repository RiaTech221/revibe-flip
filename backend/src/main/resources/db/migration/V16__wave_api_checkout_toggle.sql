-- V16 : Basculement dynamique Wave Business Manuel <-> API Wave Checkout + Webhook depuis la console Admin Maintenance

ALTER TABLE platform_settings ADD COLUMN wave_payment_mode VARCHAR(30) NOT NULL DEFAULT 'WAVE_MANUAL';
ALTER TABLE platform_settings ADD COLUMN wave_checkout_success_url VARCHAR(500) NULL;
ALTER TABLE platform_settings ADD COLUMN wave_checkout_error_url VARCHAR(500) NULL;
