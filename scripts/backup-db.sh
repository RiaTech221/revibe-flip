#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ReVibe FliP - Sauvegarde quotidienne chiffrée AES-256 de MySQL 8
# Prérequis :
#   BACKUP_ENCRYPTION_KEY (obligatoire), MYSQL_PASSWORD (obligatoire)
# Optionnels :
#   MYSQL_CONTAINER=revibeflip-mysql, MYSQL_DATABASE=revibeflip, MYSQL_USER=revibeflip_user
#   BACKUP_DIR=/opt/revibe-flip/backups
#   RETENTION_DAYS=0 (désactivé par défaut ; si > 0, conserve toujours au moins MIN_KEEP=7 sauvegardes)
#   MIN_KEEP=7
#   OFFSITE_RCLONE_REMOTE=""  (ex: "s3backup:revibeflip-backups/mysql")
#   OFFSITE_RSYNC_TARGET=""   (ex: "backup@offsite-host:/backups/revibeflip/")
# ==============================================================================

: "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY doit être défini}"
: "${MYSQL_PASSWORD:?MYSQL_PASSWORD doit être défini}"

MYSQL_CONTAINER="${MYSQL_CONTAINER:-revibeflip-mysql}"
MYSQL_DATABASE="${MYSQL_DATABASE:-revibeflip}"
MYSQL_USER="${MYSQL_USER:-revibeflip_user}"
BACKUP_DIR="${BACKUP_DIR:-/opt/revibe-flip/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-0}"
MIN_KEEP="${MIN_KEEP:-7}"
OFFSITE_RCLONE_REMOTE="${OFFSITE_RCLONE_REMOTE:-}"
OFFSITE_RSYNC_TARGET="${OFFSITE_RSYNC_TARGET:-}"

umask 077
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="$BACKUP_DIR/${MYSQL_DATABASE}_${TIMESTAMP}.sql.gz.enc"
TMP_FILE="${OUT_FILE}.tmp"

cleanup() {
  rm -f "$TMP_FILE"
}
trap cleanup EXIT

# 1. Dump logique cohérent InnoDB (--no-tablespaces évite l'erreur PROCESS privilege en MySQL 8)
docker exec -e MYSQL_PWD="$MYSQL_PASSWORD" "$MYSQL_CONTAINER" \
  mysqldump --single-transaction --routines --triggers --no-tablespaces \
    -u "$MYSQL_USER" "$MYSQL_DATABASE" \
  | gzip -9 \
  | openssl enc -aes-256-cbc -salt -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -out "$TMP_FILE"

# 2. Vérification d'intégrité (fichier non vide + déchiffrement + test gzip)
if [ ! -s "$TMP_FILE" ]; then
  echo "ERREUR : le fichier de sauvegarde généré est vide." >&2
  exit 1
fi

openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "$TMP_FILE" | gzip -t

mv "$TMP_FILE" "$OUT_FILE"
chmod 600 "$OUT_FILE"
SIZE_HUMAN="$(du -h "$OUT_FILE" | awk '{print $1}')"
echo "OK : sauvegarde chiffrée et vérifiée créée -> $OUT_FILE ($SIZE_HUMAN)"

# 3. Réplication hors VPS optionnelle (rclone ou rsync/SSH)
if [ -n "$OFFSITE_RCLONE_REMOTE" ]; then
  if command -v rclone >/dev/null 2>&1; then
    rclone copy "$OUT_FILE" "$OFFSITE_RCLONE_REMOTE"
    echo "OK : sauvegarde répliquée hors VPS via rclone -> $OFFSITE_RCLONE_REMOTE"
  else
    echo "AVERTISSEMENT : OFFSITE_RCLONE_REMOTE défini mais rclone n'est pas installé." >&2
  fi
fi

if [ -n "$OFFSITE_RSYNC_TARGET" ]; then
  if command -v rsync >/dev/null 2>&1; then
    rsync -az "$OUT_FILE" "$OFFSITE_RSYNC_TARGET"
    echo "OK : sauvegarde répliquée hors VPS via rsync -> $OFFSITE_RSYNC_TARGET"
  else
    echo "AVERTISSEMENT : OFFSITE_RSYNC_TARGET défini mais rsync n'est pas installé." >&2
  fi
fi

# 4. Politique de rétention sécurisée (uniquement si RETENTION_DAYS > 0, avec garde-fou MIN_KEEP)
if [ "$RETENTION_DAYS" -gt 0 ] 2>/dev/null; then
  mapfile -t ALL_BACKUPS < <(ls -1t "$BACKUP_DIR/${MYSQL_DATABASE}_"*.sql.gz.enc 2>/dev/null || true)
  TOTAL="${#ALL_BACKUPS[@]}"
  if [ "$TOTAL" -gt "$MIN_KEEP" ]; then
    for ((i = MIN_KEEP; i < TOTAL; i++)); do
      CANDIDATE="${ALL_BACKUPS[$i]}"
      if find "$CANDIDATE" -maxdepth 0 -mtime +"$RETENTION_DAYS" | grep -q .; then
        rm -f "$CANDIDATE"
        echo "Rétention : suppression de l'ancienne archive (> ${RETENTION_DAYS}j) -> $CANDIDATE"
      fi
    done
  fi
fi
