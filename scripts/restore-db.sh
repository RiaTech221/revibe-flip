#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ReVibe FliP - Restauration sécurisée d'une sauvegarde chiffrée AES-256 MySQL 8
# Usage :
#   BACKUP_ENCRYPTION_KEY=... MYSQL_PASSWORD=... ./scripts/restore-db.sh <fichier.sql.gz.enc>
#
# Sécurité :
#   - Par défaut, refuse d'écraser la base de production 'revibeflip' sauf si
#     ALLOW_PROD_OVERWRITE=YES est explicitement défini.
#   - Pour tester une restauration sans toucher la production, utilisez plutôt
#     TARGET_DATABASE=revibeflip_restore_verify (ou ./scripts/test-restore-db.sh).
# ==============================================================================

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <fichier_backup.sql.gz.enc>" >&2
  exit 1
fi

BACKUP_FILE="$1"
if [ ! -f "$BACKUP_FILE" ] || [ ! -s "$BACKUP_FILE" ]; then
  echo "ERREUR : fichier de sauvegarde introuvable ou vide : $BACKUP_FILE" >&2
  exit 1
fi

: "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY doit être défini}"
: "${MYSQL_PASSWORD:?MYSQL_PASSWORD doit être défini}"

MYSQL_CONTAINER="${MYSQL_CONTAINER:-revibeflip-mysql}"
MYSQL_USER="${MYSQL_USER:-revibeflip_user}"
TARGET_DATABASE="${TARGET_DATABASE:-${MYSQL_DATABASE:-revibeflip}}"
ALLOW_PROD_OVERWRITE="${ALLOW_PROD_OVERWRITE:-NO}"

if [ "$TARGET_DATABASE" = "revibeflip" ] && [ "$ALLOW_PROD_OVERWRITE" != "YES" ]; then
  echo "REFUS DE SÉCURITÉ : pour écraser la base de production 'revibeflip', exportez ALLOW_PROD_OVERWRITE=YES après avoir réalisé une sauvegarde préalable." >&2
  exit 2
fi

# 1. Contrôle d'intégrité avant toute restauration
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "$BACKUP_FILE" | gzip -t
echo "OK : intégrité de l'archive chiffrée vérifiée."

# 2. Restauration vers la base cible
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "$BACKUP_FILE" \
  | gunzip \
  | docker exec -i -e MYSQL_PWD="$MYSQL_PASSWORD" "$MYSQL_CONTAINER" mysql -u "$MYSQL_USER" "$TARGET_DATABASE"

echo "OK : restauration terminée dans '$TARGET_DATABASE' depuis $BACKUP_FILE"
