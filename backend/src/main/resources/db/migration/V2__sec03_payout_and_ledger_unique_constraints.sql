-- Baseline schema migration V2 (MySQL 8.0) : SEC-03 Garanties d'unicité pour la libération de séquestre et le grand livre.
-- Idempotent : vérifie information_schema.TABLE_CONSTRAINTS avant d'ajouter chaque contrainte afin d'éviter tout doublon.
-- Requête de détection préalable des doublons sur ledger_entries (à exécuter manuellement si besoin) :
-- SELECT order_id, entry_type, COUNT(*) FROM ledger_entries GROUP BY order_id, entry_type HAVING COUNT(*) > 1;
-- Requête de détection préalable des doublons sur payments (à exécuter manuellement si besoin) :
-- SELECT payout_reference, COUNT(*) FROM payments WHERE payout_reference IS NOT NULL GROUP BY payout_reference HAVING COUNT(*) > 1;

SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'payments'
              AND CONSTRAINT_NAME = 'uq_payments_payout_reference'
        ),
        'SELECT 1',
        'ALTER TABLE payments ADD CONSTRAINT uq_payments_payout_reference UNIQUE (payout_reference)'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'ledger_entries'
              AND CONSTRAINT_NAME = 'uq_ledger_order_entry'
        ),
        'SELECT 1',
        'ALTER TABLE ledger_entries ADD CONSTRAINT uq_ledger_order_entry UNIQUE (order_id, entry_type)'
    )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
