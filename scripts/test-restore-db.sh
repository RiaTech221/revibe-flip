#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ReVibe FliP - Test réel de restauration sur une base temporaire isolée
# Ne touche JAMAIS à la base de production 'revibeflip'.
# Prérequis :
#   BACKUP_ENCRYPTION_KEY (obligatoire), MYSQL_ROOT_PASSWORD (obligatoire)
# Usage :
#   BACKUP_ENCRYPTION_KEY=... MYSQL_ROOT_PASSWORD=... ./scripts/test-restore-db.sh [fichier.sql.gz.enc]
# ==============================================================================

: "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY doit être défini}"
: "${MYSQL_ROOT_PASSWORD:?MYSQL_ROOT_PASSWORD doit être défini}"

MYSQL_CONTAINER="${MYSQL_CONTAINER:-revibeflip-mysql}"
BACKUP_DIR="${BACKUP_DIR:-/opt/revibe-flip/backups}"
TEMP_DB="revibeflip_restore_verify_$(date +%Y%m%d_%H%M%S)"
EXPECTED_MIN_TABLES="${EXPECTED_MIN_TABLES:-38}"

if [ "$#" -ge 1 ]; then
  BACKUP_FILE="$1"
else
  BACKUP_FILE="$(ls -1t "$BACKUP_DIR"/*.sql.gz.enc 2>/dev/null | head -n 1 || true)"
fi

if [ -z "$BACKUP_FILE" ] || [ ! -s "$BACKUP_FILE" ]; then
  echo "ERREUR : aucune sauvegarde chiffrée (.sql.gz.enc) trouvée." >&2
  exit 1
fi

cleanup() {
  docker exec -e MYSQL_PWD="$MYSQL_ROOT_PASSWORD" "$MYSQL_CONTAINER" \
    mysql -u root -e "DROP DATABASE IF EXISTS \`$TEMP_DB\`;" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "1. Vérification intégrité archive : $BACKUP_FILE"
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "$BACKUP_FILE" | gzip -t

echo "2. Création de la base temporaire isolée : $TEMP_DB"
docker exec -e MYSQL_PWD="$MYSQL_ROOT_PASSWORD" "$MYSQL_CONTAINER" \
  mysql -u root -e "CREATE DATABASE \`$TEMP_DB\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

echo "3. Restauration de l'archive dans $TEMP_DB..."
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "$BACKUP_FILE" \
  | gunzip \
  | docker exec -i -e MYSQL_PWD="$MYSQL_ROOT_PASSWORD" "$MYSQL_CONTAINER" mysql -u root "$TEMP_DB"

echo "4. Contrôle du nombre de tables et de flyway_schema_history..."
TABLE_COUNT="$(docker exec -e MYSQL_PWD="$MYSQL_ROOT_PASSWORD" "$MYSQL_CONTAINER" \
  mysql -N -B -u root "$TEMP_DB" -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = '$TEMP_DB' AND TABLE_NAME <> 'flyway_schema_history';")"

FAILED_FLYWAY="$(docker exec -e MYSQL_PWD="$MYSQL_ROOT_PASSWORD" "$MYSQL_CONTAINER" \
  mysql -N -B -u root "$TEMP_DB" -e "SELECT COUNT(*) FROM flyway_schema_history WHERE success = 0;")"

echo "   Tables métier restaurées : $TABLE_COUNT (attendu >= $EXPECTED_MIN_TABLES)"
echo "   Migrations Flyway en échec : $FAILED_FLYWAY (attendu = 0)"

if [ "$TABLE_COUNT" -lt "$EXPECTED_MIN_TABLES" ] || [ "$FAILED_FLYWAY" -ne 0 ]; then
  echo "ÉCHEC DU TEST DE RESTAURATION !" >&2
  exit 1
fi

echo "SUCCÈS : restauration vérifiée intégralement dans $TEMP_DB (base temporaire nettoyée automatiquement)."
