#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ReVibe FliP - Supervision VPS, Docker, MySQL, Backend, Frontend, Nginx & TLS
# Exécution recommandée via cron toutes les 5 minutes :
#   */5 * * * * ALERT_WEBHOOK_URL="https://..." /opt/revibe-flip/scripts/monitor-vps.sh >> /var/log/revibeflip-monitor.log 2>&1
#
# Mode test d'alerte (sans jamais provoquer de panne de production) :
#   ALERT_WEBHOOK_URL="https://..." /opt/revibe-flip/scripts/monitor-vps.sh --test-alert
# ==============================================================================

SITE_URL="${SITE_URL:-https://revibeflip.tech}"
WWW_URL="${WWW_URL:-https://www.revibeflip.tech}"
API_HEALTH_URL="${API_HEALTH_URL:-https://api.revibeflip.tech/actuator/health}"
TLS_DOMAIN="${TLS_DOMAIN:-revibeflip.tech}"
TLS_MIN_DAYS="${TLS_MIN_DAYS:-21}"
DISK_MAX_PERCENT="${DISK_MAX_PERCENT:-80}"
MEM_MAX_PERCENT="${MEM_MAX_PERCENT:-85}"
ALERT_WEBHOOK_URL="${ALERT_WEBHOOK_URL:-}"
ALERT_COOLDOWN_SECONDS="${ALERT_COOLDOWN_SECONDS:-900}"
STATE_FILE="${STATE_FILE:-/tmp/revibeflip_monitor_last_alert}"
HOSTNAME_STR="$(hostname 2>/dev/null || echo 'vps')"
NOW_ISO="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

send_alert() {
  local severity="$1"
  local message="$2"
  echo "[$NOW_ISO] [$severity] $message"

  if [ -z "$ALERT_WEBHOOK_URL" ]; then
    echo "[$NOW_ISO] [INFO] ALERT_WEBHOOK_URL non défini : alerte consignée localement uniquement."
    return 0
  fi

  local payload
  payload="$(printf '{"content":"[%s] ReVibe FliP (%s) : %s","text":"[%s] ReVibe FliP (%s) : %s"}' \
    "$severity" "$HOSTNAME_STR" "${message//\"/\'}" "$severity" "$HOSTNAME_STR" "${message//\"/\'}")"

  curl -fsS -m 10 -H "Content-Type: application/json" -d "$payload" "$ALERT_WEBHOOK_URL" >/dev/null
  echo "[$NOW_ISO] [OK] Alerte envoyée au webhook configuré."
}

if [ "${1:-}" = "--test-alert" ]; then
  send_alert "TEST" "Test volontaire de la chaîne de supervision ReVibe FliP (aucune panne en production)."
  exit 0
fi

ISSUES=()

# 1. Disponibilité HTTPS frontend principal & www
for url in "$SITE_URL" "$WWW_URL"; do
  CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$url" || echo "000")"
  if [ "$CODE" != "200" ]; then
    ISSUES+=("Frontend indisponible sur $url (HTTP $CODE)")
  fi
done

# 2. Disponibilité API Backend (/actuator/health)
HEALTH_BODY="$(curl -fsS --max-time 10 "$API_HEALTH_URL" 2>/dev/null || true)"
if ! echo "$HEALTH_BODY" | grep -q '"status":"UP"'; then
  ISSUES+=("API healthcheck KO sur $API_HEALTH_URL (réponse: ${HEALTH_BODY:-vide})")
fi

# 3. Validité certificat TLS Let's Encrypt
EXPIRY_RAW="$(echo | openssl s_client -servername "$TLS_DOMAIN" -connect "$TLS_DOMAIN:443" 2>/dev/null \
  | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2 || true)"
if [ -z "$EXPIRY_RAW" ]; then
  ISSUES+=("Impossible de lire le certificat TLS de $TLS_DOMAIN")
else
  EXPIRY_EPOCH="$(date -d "$EXPIRY_RAW" +%s 2>/dev/null || echo 0)"
  NOW_EPOCH="$(date +%s)"
  DAYS_LEFT=$(( (EXPIRY_EPOCH - NOW_EPOCH) / 86400 ))
  if [ "$DAYS_LEFT" -lt "$TLS_MIN_DAYS" ]; then
    ISSUES+=("Certificat TLS $TLS_DOMAIN expire dans ${DAYS_LEFT} jour(s) (seuil: ${TLS_MIN_DAYS}j)")
  fi
fi

# 4. État du service Nginx
if command -v systemctl >/dev/null 2>&1; then
  if ! systemctl is-active --quiet nginx; then
    ISSUES+=("Service système nginx inactif")
  fi
fi

# 5. État des conteneurs Docker (si exécuté avec accès au socket Docker / root)
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  for c in revibeflip-mysql revibeflip-backend revibeflip-frontend; do
    HEALTH="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$c" 2>/dev/null || echo "missing")"
    if [ "$HEALTH" != "healthy" ] && [ "$HEALTH" != "running" ]; then
      ISSUES+=("Conteneur $c en état anormal : $HEALTH")
    fi
  done
fi

# 6. Espace disque sur /
DISK_PCT="$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')"
if [ -n "$DISK_PCT" ] && [ "$DISK_PCT" -ge "$DISK_MAX_PERCENT" ]; then
  ISSUES+=("Espace disque critique sur / : ${DISK_PCT}% utilisés (seuil: ${DISK_MAX_PERCENT}%)")
fi

# 7. Mémoire RAM utilisée
if command -v free >/dev/null 2>&1; then
  MEM_PCT="$(free | awk '/^Mem:/ {printf "%d", (($2-$7)/$2)*100}')"
  if [ -n "$MEM_PCT" ] && [ "$MEM_PCT" -ge "$MEM_MAX_PERCENT" ]; then
    ISSUES+=("Mémoire RAM critique : ${MEM_PCT}% utilisés (seuil: ${MEM_MAX_PERCENT}%)")
  fi
fi

if [ "${#ISSUES[@]}" -eq 0 ]; then
  echo "[$NOW_ISO] [OK] Tous les contrôles ReVibe FliP sont au vert (disque=${DISK_PCT:-?}% ram=${MEM_PCT:-?}% tls=${DAYS_LEFT:-?}j)."
  rm -f "$STATE_FILE"
  exit 0
fi

SUMMARY="$(IFS=' | '; echo "${ISSUES[*]}")"
NOW_TS="$(date +%s)"
LAST_TS=0
if [ -f "$STATE_FILE" ]; then
  LAST_TS="$(cat "$STATE_FILE" 2>/dev/null || echo 0)"
fi

if [ $((NOW_TS - LAST_TS)) -ge "$ALERT_COOLDOWN_SECONDS" ]; then
  send_alert "ALERTE" "$SUMMARY"
  echo "$NOW_TS" > "$STATE_FILE"
else
  echo "[$NOW_ISO] [ALERTE-COOLDOWN] $SUMMARY"
fi
exit 1
