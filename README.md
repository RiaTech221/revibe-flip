# ReVibe FliP
> **Redonner une seconde vie — marketplace africaine de seconde main**  
> *Lancement initial au Sénégal (Dakar & régions)*

![ReVibe FliP Logo](assets/logo.png)

---

## 🌟 Présentation du Projet

**ReVibe FliP** est une plateforme web et mobile de revente d'articles de seconde main (vêtements, chaussures, accessoires, tenues traditionnelles et Wax), conçue pour les réalités sénégalaises et africaines.

### Fonctionnalités principales (100% réelles, zéro simulation) :
- **Paiements Mobiles Locaux (Wave Business Manuel actif + prêt API / PayTech)** : Mode **Wave Business Manuel** (`WAVE_MANUAL`) actif par défaut en production (QR Code + lien marchand Wave, soumission de référence par l'acheteur, vérification comptable en 2 étapes dans `/finance`, reversements vendeurs, remboursements, réconciliation et grand livre immuable `ledger_entries`). Bascule prête vers **Wave Checkout API** (`WAVE_API`, webhook HMAC-SHA256) depuis l'administration, et support optionnel **PayTech** (`PAYTECH_LEGACY` pour Wave, Orange Money et Free Money). Aucun paiement simulé.
- **Authentification & OTP SMS Réel** : Inscription et réinitialisation de mot de passe par code OTP à 6 chiffres (`SecureRandom` haché en base) envoyé via `SmsProvider` (`ConfigurableHttpSmsProvider`), avec rate limiting et rotation de Refresh Token en cookie `HttpOnly` (JWT d'accès 15 min).
- **Conservation des Fonds jusqu'à Réception** : Le paiement de l'acheteur est conservé par ReVibe FliP jusqu'à la confirmation de réception (ou auto-confirmation planifiée par `OrderAutoConfirmScheduler` après le délai paramétré, hors litige ouvert).
- **Frais de Validation (1%) & Commission (20%)** : Recalculés exclusivement côté serveur depuis la base de données.
- **Livraison Adaptée** : Choix entre **Livraison à domicile** et **Remise en main propre**, avec suivi pas à pas (`PENDING` $\rightarrow$ `PICKED_UP` $\rightarrow$ `IN_TRANSIT` $\rightarrow$ `OUT_FOR_DELIVERY` $\rightarrow$ `DELIVERED`).
- **Messagerie Acheteur-Vendeur** : Discussion instantanée réelle liée à l'annonce via WebSocket STOMP authentifié par JWT (aucune réponse vendeur simulée).
- **Système de Confiance & Avis** : Évaluation 1 à 5 étoiles, score de confiance et signalements.
- **Sécurité & Conformité RGPD** : Validation stricte des images uploadées (magic bytes + suppression EXIF), assainissement HTML anti-XSS (`HtmlSanitizerService`), blocage immédiat des comptes suspendus, CSP/CORS stricts et endpoints RGPD (export/suppression).
- **Back-Office Administrateur** : KPIs financiers, gestion et suspension des utilisateurs, modération des annonces, suivi des paiements/versements, litiges, CMS et **Journal d'Audit** dédié.

---

## 📚 Documentation & Références

- 🚀 **Guide de Déploiement en Production (VPS & Docker)** : [`DEPLOYMENT.md`](DEPLOYMENT.md)
- ⚙️ **Variables d'Environnement (Modèle)** : [`.env.example`](.env.example)
- 🌳 **Guide de Contribution & Git Workflow** : [`CONTRIBUTING.md`](CONTRIBUTING.md)
- ⚙️ **Pipelines CI/CD (GitHub Actions)** : [`.github/workflows/ci.yml`](.github/workflows/ci.yml) & [`.github/workflows/cd.yml`](.github/workflows/cd.yml)
- 📖 **Documentation Technique** : [`DOCUMENTATION_COMPLETE_REVIBE_FLIP.md`](DOCUMENTATION_COMPLETE_REVIBE_FLIP.md)
- 🧪 **Plan de Tests** : [`PLAN_DE_TESTS_ET_RECETTE.md`](PLAN_DE_TESTS_ET_RECETTE.md)
- 🔑 **Rotation des Secrets JWT** : [`ROTATION_SECRETS_JWT.md`](ROTATION_SECRETS_JWT.md)
- 🛡️ **Rollback & Exploitation Production** : [`docs/ROLLBACK_ET_BASCULE_PRODUCTION.md`](docs/ROLLBACK_ET_BASCULE_PRODUCTION.md)

---

## 🏗️ Architecture & Stack Technique

- **Backend** : Java 21, Spring Boot 3.4.3, Spring Security 6 (JWT 15 min + Refresh Token rotatif en cookie `HttpOnly`), Spring Data JPA / Hibernate, Flyway (MySQL 8 en prod), WebSocket STOMP.
- **Base de données** :
  - **Développement (`dev`)** : H2 en mémoire (`jdbc:h2:mem:revibeflip_db`) ou **MySQL 8.0** local.
  - **Production (`prod`)** : **MySQL 8.0** avec migrations **Flyway** (`ddl-auto=validate`).
- **Frontend Web & PWA** : React 18, TypeScript, Tailwind CSS, Vite, Workbox PWA (installable), Lucide Icons, Axios (token d'accès en mémoire + refresh cookie `HttpOnly`, sans sourcemaps en prod), STOMP.
- **Application Mobile** : React Native / Expo (TypeScript) dans `mobile/` (HTTPS imposé en prod, rotation du refresh token, validation des deep-links PayTech).

---

## 🚀 Démarrage en Développement Local

### 1. Backend (profil `dev`)
```powershell
cd backend
.\mvnw.cmd spring-boot:run
```
- API REST : `http://localhost:8080/api`
- Swagger UI *(désactivé en prod)* : `http://localhost:8080/swagger-ui.html`
- Console H2 *(désactivée en prod)* : `http://localhost:8080/h2-console` (`jdbc:h2:mem:revibeflip_db`, user `sa`, mot de passe vide)
- En profil `dev`, `DevDataSeeder` initialise un jeu de données local de test (exclu du JAR de production `-Pprod`).

### 2. Frontend Web
```powershell
cd frontend
npm install
npm run dev
```
- Interface web : `http://localhost:5173`

### 3. Application Mobile (Expo)
```powershell
cd mobile
npm install
npm start
```

---

## 🔐 Déploiement en Production

### 1. Configuration `.env` obligatoire
Copiez `.env.example` vers `.env` et renseignez les variables requises (au démarrage en `prod`, l'application exige la BDD et `REVIBE_JWT_SECRET`, et vérifie PayTech si `WAVE_PAYMENT_MODE=PAYTECH_LEGACY`) :
- **Base de données** : `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`
- **JWT & CORS** : `REVIBE_JWT_SECRET` (minimum 32 octets aléatoires), `REVIBE_CORS_ALLOWED_ORIGINS` (domaines exacts, sans `*`)
- **Wave Business (actif par défaut)** : `WAVE_PAYMENT_MODE` (`WAVE_MANUAL` ou `WAVE_API`), `WAVE_PAYMENT_LINK`, `WAVE_MERCHANT_NAME`, `WAVE_MERCHANT_PHONE`, `WAVE_SUCCESS_URL`, `WAVE_ERROR_URL` *(et `WAVE_API_KEY`, `WAVE_WEBHOOK_SECRET` pour le mode `WAVE_API`)*
- **PayTech (optionnel en mode `WAVE_MANUAL`)** : `PAYTECH_API_KEY`, `PAYTECH_API_SECRET`, `PAYTECH_ENV` (`test` ou `prod`), `PAYTECH_IPN_URL`, `PAYTECH_SUCCESS_URL`, `PAYTECH_CANCEL_URL`, `PAYTECH_TRANSFER_CALLBACK_URL`, `PAYTECH_ALLOWED_IPS`
- **SMS OTP** : `SMS_PROVIDER`, `SMS_API_URL`, `SMS_API_KEY`, `SMS_SENDER_ID` *(ou identifiants Twilio `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`)*
- **Cloudflare Turnstile (anti-bot)** : `VITE_TURNSTILE_SITE_KEY` *(clé publique injectée au build frontend)*, `REVIBE_TURNSTILE_ENABLED` (`true`/`false`), `REVIBE_TURNSTILE_SECRET_KEY` *(clé secrète backend ; alias de repli `TURNSTILE_SECRET_KEY`)*
- **Bootstrap du 1er Administrateur** : `REVIBE_BOOTSTRAP_ADMIN_PHONE`, `REVIBE_BOOTSTRAP_ADMIN_EMAIL` *(optionnel)*, `REVIBE_BOOTSTRAP_ADMIN_PASSWORD` (min. 12 caractères avec majuscule, minuscule, chiffre et caractère spécial — changement imposé à la première connexion)

### 2. Build Production (sans données ni classes dev)
```bash
cd backend
./mvnw clean package -Pprod -DskipTests
```
*(Le profil Maven `-Pprod` exclut `DevDataSeeder` du JAR final.)*

### 3. Nettoyage pré-lancement & Lancement Docker Production
```bash
# Optionnel : nettoyer d'éventuelles données de test d'une base existante
docker exec -i revibeflip-mysql sh -c 'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' < backend/scripts/cleanup-dev-data.sql

# Démarrer la stack de production (MySQL 8 + Backend + Frontend Nginx)
docker compose up -d --build
```
*(Les 3 services de production démarrent par défaut ; pour l'outil Adminer en dev uniquement : `docker compose --profile dev up -d adminer`.)*

### 4. Sauvegarde & Restauration chiffrées (AES-256-CBC)
```bash
./scripts/backup-db.sh
./scripts/restore-db.sh <fichier_backup.sql.gz.enc>
```

---

## 🧪 Tests & Contrôles Qualité

```powershell
# Suite de tests backend (incluant ProductionAuditSecurityTests)
cd backend
.\mvnw.cmd test

# Contrôle CI anti-résidus (mots interdits dans le code livré)
bash scripts/check-forbidden-words.sh

# Build & audit frontend
cd frontend
npm run build
npm audit --audit-level=high
```

---

## 🌳 Workflow Git

Toute évolution suit le flux strict :
`feature/<nom>` $\rightarrow$ `develop` $\rightarrow$ `main` $\rightarrow$ `deploy` (production VPS) / `livraison` (livraison client).
