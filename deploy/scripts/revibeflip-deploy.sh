#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ReVibe FliP - Script immuable de déploiement automatique sécurisé (VPS)
#
# INSTALLATION (en tant que root, non modifiable par l'utilisateur deploy) :
#   sudo cp /opt/revibe-flip/deploy/scripts/revibeflip-deploy.sh /usr/local/bin/revibeflip-deploy.sh
#   sudo chown root:root /usr/local/bin/revibeflip-deploy.sh
#   sudo chmod 755 /usr/local/bin/revibeflip-deploy.sh
#
# UTILISATION AVEC SSH FORCED COMMAND (~/.ssh/authorized_keys) :
#   no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty,command="sudo -n /usr/local/bin/revibeflip-deploy.sh" ssh-ed25519 ...
#
# Protections intégrées :
#   - Verrou exclusif flock (empêche 2 déploiements simultanés)
#   - Contrôle d'espace disque préalable (< 85 %)
#   - Sauvegarde MySQL chiffrée préalable automatique si /etc/revibeflip-ops.env existe
#   - Build Docker à chaud pendant que les anciens conteneurs servent le trafic
#   - Vérification de santé locale backend + frontend avec rollback automatique en cas d'échec
#   - Nettoyage sécurisé des anciennes images/caches Docker (> 7 jours) sans JAMAIS toucher aux volumes
#   - Aucun secret affiché dans les journaux
# ==============================================================================

PROJECT_DIR="/opt/revibe-flip"
DEPLOY_USER="deploy"
LOCK_FILE="/var/lock/revibeflip-deploy.lock"
OPS_ENV_FILE="/etc/revibeflip-ops.env"
DISK_MAX_PERCENT=85

# 1. Verrou exclusif contre les déploiements concurrents
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "ERREUR : un déploiement ReVibe FliP est déjà en cours." >&2
  exit 1
fi

echo "=== [$(date -u +%Y-%m-%dT%H:%M:%SZ)] Début du déploiement sécurisé ReVibe FliP ==="

# 2. Contrôle d'espace disque avant build
DISK_PCT="$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')"
echo "Espace disque actuel sur / : ${DISK_PCT}% (seuil max : ${DISK_MAX_PERCENT}%)"
if [ -n "$DISK_PCT" ] && [ "$DISK_PCT" -ge "$DISK_MAX_PERCENT" ]; then
  echo "ERREUR : espace disque insuffisant (${DISK_PCT}% >= ${DISK_MAX_PERCENT}%). Déploiement annulé." >&2
  exit 1
fi

cd "$PROJECT_DIR"

# 3. Enregistrer le commit sain actuel pour rollback éventuel
PREV_COMMIT="$(su -s /bin/bash "$DEPLOY_USER" -c "cd '$PROJECT_DIR' && git rev-parse HEAD")"
echo "$PREV_COMMIT" > "$PROJECT_DIR/.last_deployed_commit"
chown "$DEPLOY_USER:$DEPLOY_USER" "$PROJECT_DIR/.last_deployed_commit"
echo "Commit précédent enregistré : $PREV_COMMIT"

# 4. Récupérer exclusivement origin/deploy en fast-forward (en tant que deploy)
su -s /bin/bash "$DEPLOY_USER" -c "cd '$PROJECT_DIR' && git fetch origin && git checkout deploy && git pull --ff-only origin deploy"
NEW_COMMIT="$(su -s /bin/bash "$DEPLOY_USER" -c "cd '$PROJECT_DIR' && git rev-parse HEAD")"
echo "Nouveau commit cible : $NEW_COMMIT"

if [ "$PREV_COMMIT" = "$NEW_COMMIT" ]; then
  echo "Aucun nouveau commit sur deploy ; vérification de l'état des services."
fi

# 5. Sauvegarde MySQL chiffrée préalable (si /etc/revibeflip-ops.env est configuré)
if [ -f "$OPS_ENV_FILE" ] && [ -x "$PROJECT_DIR/scripts/backup-db.sh" ]; then
  echo "Sauvegarde MySQL chiffrée préalable avant mise à jour..."
  (
    set -a
    # shellcheck disable=SC1090
    . "$OPS_ENV_FILE"
    set +a
    "$PROJECT_DIR/scripts/backup-db.sh"
  )
fi

# 6. Build à chaud des images Docker (les anciens conteneurs restent en ligne pendant le build)
echo "Construction des images Docker backend et frontend..."
docker compose build backend frontend

wait_backend_health() {
  for i in $(seq 1 24); do
    if curl -fsS --max-time 5 http://127.0.0.1:8080/actuator/health 2>/dev/null | grep -q '"status":"UP"'; then
      echo "Backend UP (vérifié à la tentative $i/24)."
      return 0
    fi
    sleep 5
  done
  return 1
}

# 7. Redémarrage progressif : backend d'abord, puis frontend uniquement si backend UP
echo "Redémarrage du conteneur backend (MySQL et volumes intacts)..."
docker compose up -d --no-deps backend

if ! wait_backend_health; then
  echo "ALERTE : le nouveau backend ($NEW_COMMIT) n'est pas devenu UP en 120 s !" >&2
  if [ "$PREV_COMMIT" != "$NEW_COMMIT" ]; then
    echo "Rollback automatique vers le commit sain précédent : $PREV_COMMIT..." >&2
    su -s /bin/bash "$DEPLOY_USER" -c "cd '$PROJECT_DIR' && git checkout '$PREV_COMMIT'"
    docker compose build backend
    docker compose up -d --no-deps backend
    wait_backend_health || true
  fi
  exit 1
fi

echo "Redémarrage du conteneur frontend..."
docker compose up -d --no-deps frontend

sleep 3
FRONT_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:3001/ || echo '000')"
if [ "$FRONT_CODE" != "200" ]; then
  echo "ERREUR : frontend local sur 127.0.0.1:3001 renvoie HTTP $FRONT_CODE" >&2
  exit 1
fi
echo "Frontend local OK (HTTP 200)."

# 8. Nettoyage sécurisé des anciennes images orphelines et caches Docker (> 7 jours)
# INTERDICTION : ne JAMAIS exécuter docker volume prune ni docker system prune --volumes
echo "Nettoyage préventif des vieilles images/caches Docker (> 168h, volumes strictement intacts)..."
docker image prune -f --filter "until=168h" >/dev/null || true
docker builder prune -f --filter "until=168h" >/dev/null || true

DISK_AFTER="$(df -P / | awk 'NR==2 {print $5}')"
echo "=== [$(date -u +%Y-%m-%dT%H:%M:%SZ)] Déploiement réussi ($NEW_COMMIT) | Disque: $DISK_AFTER ==="
