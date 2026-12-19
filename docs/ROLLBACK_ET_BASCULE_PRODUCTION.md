# Procédure de Rollback, Sauvegarde, Supervision et Bascule Production — ReVibe FliP (Hostinger)

> **Note d'exploitation :** Le paiement **Wave Business Manuel** (`WAVE_PAYMENT_MODE=WAVE_MANUAL`) et le module Finance (`/finance`) sont actifs en production. L'activation de l'envoi **OTP/SMS** en production et la bascule vers **Wave Checkout API** (`WAVE_API`) ou **PayTech** (`PAYTECH_LEGACY`) restent pilotables ultérieurement selon les besoins du propriétaire.

---

## 1. Architecture de production actuelle sur Hostinger

| Composant | Exposition / Emplacement | Rôle |
| --- | --- | --- |
| **Nginx hôte** | `0.0.0.0:80` (301 → HTTPS), `0.0.0.0:443` (TLS Let's Encrypt) | Reverse proxy `revibeflip.tech` / `www` → `127.0.0.1:3001`, `api.revibeflip.tech` → `127.0.0.1:8080` |
| **`revibeflip-frontend`** | `127.0.0.1:3001 -> 80/tcp` | SPA React/Vite + Nginx interne (`/api/`, `/ws/`, `/api/uploads/`) |
| **`revibeflip-backend`** | `127.0.0.1:8080 -> 8080/tcp` | Spring Boot 3.4 / Java 21, profil `prod`, `ddl-auto=validate`, Flyway |
| **`revibeflip-mysql`** | Réseau interne Docker `revibeflip-network` uniquement (`3306` non exposé) | MySQL 8.0, volume persistant `revibe-flip_mysql_data` |
| **Uploads locaux** | Volume persistant `revibe-flip_uploads_data` (`/app/uploads`) | Photos d'articles et avatars (ou Cloudinary si `STORAGE_PROVIDER=cloudinary`) |

---

## 2. Procédure complète de Rollback (sans perte de données)

### Règle d'or
- **Ne jamais** exécuter `docker compose down -v`.
- **Ne jamais** supprimer le volume `revibe-flip_mysql_data` ni `revibe-flip_uploads_data`.
- **Toujours** réaliser une sauvegarde avant toute opération sur la base (`scripts/backup-db.sh`).

### 2.1 Rollback applicatif (Backend + Frontend)
Si un déploiement sur `deploy` provoque une régression applicative (sans incompatibilité de schéma) :

```bash
cd /opt/revibe-flip

# 1. Identifier le commit sain précédent (enregistré automatiquement par CD ou via git log)
cat .last_deployed_commit 2>/dev/null || git log -n 5 --oneline

# 2. Revenir au commit précédent de façon propre (détachée pour vérification immédiate)
TARGET_COMMIT="<HASH_COMMIT_SAIN>"
git checkout "$TARGET_COMMIT"

# 3. Reconstruire et redémarrer uniquement backend et frontend (MySQL et volumes intacts)
sudo docker compose build backend frontend
sudo docker compose up -d --no-deps backend
sudo docker compose up -d --no-deps frontend

# 4. Vérifier la santé
curl -fsS https://api.revibeflip.tech/actuator/health; echo ""
curl -sI https://revibeflip.tech | head -n 5
```
*Pour pérenniser le rollback sur Git, utilisez `git revert <commit_defectueux>` sur `deploy` (jamais `git push --force`).*

### 2.2 Rollback de la configuration Nginx hôte
Avant toute modification de `/etc/nginx/sites-available/revibeflip.conf`, conservez une copie horodatée :
```bash
sudo cp /etc/nginx/sites-available/revibeflip.conf /etc/nginx/sites-available/revibeflip.conf.bak.$(date +%Y%m%d_%H%M%S)
```
En cas d'erreur :
```bash
sudo cp /etc/nginx/sites-available/revibeflip.conf.bak.<HORODATAGE> /etc/nginx/sites-available/revibeflip.conf
sudo nginx -t && sudo systemctl reload nginx
```

### 2.3 Rollback de la configuration de production (`.env`)
Avant de modifier `/opt/revibe-flip/.env`, faites une copie protégée (`chmod 600`) hors du dossier public (ex. `/home/deploy/.env.bak.<DATE>`). Pour restaurer :
```bash
cp /home/deploy/.env.bak.<DATE> /opt/revibe-flip/.env
chmod 600 /opt/revibe-flip/.env
cd /opt/revibe-flip && sudo docker compose up -d --no-deps backend frontend
```

### 2.4 Rollback des migrations MySQL / Flyway
- **Principe Expand & Contract (zéro perte de données)** : les migrations Flyway ajoutent des tables/colonnes de manière non destructive. Un rollback applicatif vers une version précédente reste compatible tant qu'aucune colonne existante n'a été supprimée ou renommée.
- **Ne jamais** supprimer manuellement une migration déjà réussie de `flyway_schema_history`.
- Si une nouvelle migration échoue en cours de route :
  1. Arrêter `backend` (`sudo docker compose stop backend`).
  2. Vérifier `flyway_schema_history` et effectuer une sauvegarde de l'état courant.
  3. Restaurer la sauvegarde prise **juste avant** le déploiement via `scripts/restore-db.sh` (uniquement si un retour complet de la base est indispensable).

### 2.5 Restauration d'une sauvegarde MySQL chiffrée
```bash
# 1. Toujours tester d'abord la sauvegarde sur une base isolée :
sudo BACKUP_ENCRYPTION_KEY="<CLE>" MYSQL_ROOT_PASSWORD="<MDP_ROOT>" \
  /opt/revibe-flip/scripts/test-restore-db.sh /opt/revibe-flip/backups/<ARCHIVE>.sql.gz.enc

# 2. Restauration vers production (uniquement après arrêt du backend et confirmation explicite) :
cd /opt/revibe-flip
sudo docker compose stop backend
sudo ALLOW_PROD_OVERWRITE=YES BACKUP_ENCRYPTION_KEY="<CLE>" MYSQL_PASSWORD="<MDP_APP>" \
  /opt/revibe-flip/scripts/restore-db.sh /opt/revibe-flip/backups/<ARCHIVE>.sql.gz.enc
sudo docker compose up -d --no-deps backend
```

---

## 3. Activation sur le VPS : Sauvegardes quotidiennes & Supervision

### 3.1 Sauvegarde quotidienne chiffrée AES-256 (Cron root)
1. Générer une clé dédiée (conservée hors Git et hors VPS dans votre gestionnaire de secrets) :
   `openssl rand -base64 32`
2. Créer `/etc/revibeflip-ops.env` (`chmod 600`, propriétaire `root:root`) contenant :
   - `BACKUP_ENCRYPTION_KEY=...`
   - `MYSQL_PASSWORD=...` (identique à `.env`)
   - `MYSQL_ROOT_PASSWORD=...` (pour `test-restore-db.sh`)
   - `RETENTION_DAYS=30` (conserve au minimum les `7` dernières sauvegardes)
   - `OFFSITE_RCLONE_REMOTE=...` (ou `OFFSITE_RSYNC_TARGET=...`) pour la copie hors VPS
   - `ALERT_WEBHOOK_URL=...` (Discord / Slack / ntfy pour les alertes)
3. Planifier dans `sudo crontab -e` :
   ```cron
   # Sauvegarde quotidienne chiffrée à 02h30 UTC
   30 2 * * * set -a; . /etc/revibeflip-ops.env; set +a; /opt/revibe-flip/scripts/backup-db.sh >> /var/log/revibeflip-backup.log 2>&1

   # Test hebdomadaire automatique de restauration sur base temporaire isolée (dimanche 03h30 UTC)
   30 3 * * 0 set -a; . /etc/revibeflip-ops.env; set +a; /opt/revibe-flip/scripts/test-restore-db.sh >> /var/log/revibeflip-restore-test.log 2>&1

   # Supervision complète toutes les 5 minutes
   */5 * * * * set -a; . /etc/revibeflip-ops.env; set +a; /opt/revibe-flip/scripts/monitor-vps.sh >> /var/log/revibeflip-monitor.log 2>&1
   ```
4. Tester l'alerte **sans provoquer de panne** :
   ```bash
   sudo bash -c 'set -a; . /etc/revibeflip-ops.env; set +a; /opt/revibe-flip/scripts/monitor-vps.sh --test-alert'
   ```

---

## 4. Checklist de bascule définitive (ancien hébergement → Hostinger)

1. **Ne pas couper l'ancien hébergement** pendant la période d'observation (minimum 7 à 14 jours après bascule).
2. **Ne supprimer aucune ancienne donnée** de l'ancien hébergement avant validation complète du propriétaire.
3. **Vérifications préalables** :
   - [x] Frontend HTTPS opérationnel (`https://revibeflip.tech`, `https://www.revibeflip.tech`).
   - [x] Backend & API HTTPS opérationnels (`https://api.revibeflip.tech/actuator/health` → `UP`).
   - [x] MySQL 8 sain (migrations Flyway `V1` à `V19` — 20 scripts `success = 1`, `ddl-auto=validate` OK).
   - [x] WebSocket `/ws/info` opérationnel en WSS/HTTPS.
   - [x] Cookies `Secure; HttpOnly; SameSite=Strict`, proxy de confiance (`X-Real-IP`, `X-Forwarded-Proto`), CORS strict (`https://revibeflip.tech`, `https://www.revibeflip.tech`).
   - [ ] Validation fonctionnelle manuelle par le propriétaire (incluant le parcours Wave Business Manuel et l'espace `/finance`).
   - [ ] Changement du mot de passe admin bootstrap + vidage de `REVIBE_BOOTSTRAP_ADMIN_PASSWORD` dans `.env`.
   - [ ] Activation du cron de sauvegarde quotidienne + réplication hors VPS + webhook d'alerte.
   - [ ] Renseignement des GitHub Secrets (`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`) pour le CD automatique.
4. **Retour arrière vers l'ancien hébergement** (si nécessaire) :
   - L'ancien hébergement restant actif avec ses données intactes, un retour arrière consiste simplement à repointer les enregistrements DNS `A @`, `CNAME www` et `A api` chez Hostinger vers l'ancienne adresse IP (TTL `300 s` → propagation en ~5 min).
