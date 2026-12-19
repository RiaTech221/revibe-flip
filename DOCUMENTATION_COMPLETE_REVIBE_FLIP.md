# Documentation Complète de Bout en Bout — ReVibe FliP

> **Plateforme sénégalaise et sous-régionale de seconde main & mode circulaire**
> *Stack technique : Spring Boot 3.4 (Java 21) • MySQL 8.0 (Flyway `V1`–`V19`) • React 18 (TypeScript, Vite, Tailwind CSS, PWA Workbox) • React Native / Expo • WebSocket STOMP • Wave Business (`WAVE_MANUAL` actif / `WAVE_API` prêt) & PayTech optionnel*

---

## Sommaire Général

1. [Vue d'Ensemble & Architecture Système](#1-vue-densemble--architecture-système)
2. [Modèle de Données & Entités JPA (Backend)](#2-modèle-de-données--entités-jpa-backend)
3. [Couche Sécurité & Authentification (Backend)](#3-couche-sécurité--authentification-backend)
4. [Couche Contrôleurs REST & WebSocket (Backend)](#4-couche-contrôleurs-rest--websocket-backend)
5. [Couche Services Métier (Backend)](#5-couche-services-métier-backend)
6. [Couche Repositories & DTOs (Backend)](#6-couche-repositories--dtos-backend)
7. [Architecture Frontend (React 18 / TypeScript)](#7-architecture-frontend-react-18--typescript)
8. [Composants UI & Navigation (Frontend)](#8-composants-ui--navigation-frontend)
9. [Pages & Parcours Utilisateur (Frontend)](#9-pages--parcours-utilisateur-frontend)
10. [Gestion d'État & Client API (Frontend)](#10-gestion-détat--client-api-frontend)
11. [Configuration, DevOps & Conception UML](#11-configuration-devops--conception-uml)

---

## 1. Vue d'Ensemble & Architecture Système

ReVibe FliP est une marketplace C2C/B2C dédiée à la mode de seconde main en Afrique de l'Ouest (Sénégal en tête, domaine `https://revibeflip.tech`, API `https://api.revibeflip.tech`). Son architecture repose sur :
- **Un Backend Spring Boot 3.4 robuste** : API RESTful (`/api/...`) sécurisée par JWT + cookies `HttpOnly`, protection anti-bot **Cloudflare Turnstile**, WebSocket STOMP pour la messagerie instantanée, services d'escrow (paiement sous séquestre avec libération conditionnelle), module comptable **Finance**, stockage médias **Cloudinary / local**, et gestion CMS/Back-office.
- **Un Frontend React 18 / Vite + PWA** : Typage TypeScript strict, design system Tailwind CSS, panier mono-vendeur sécurisé, espace Finance (`/finance`), back-office Admin (`/admin`), installable en Progressive Web App (Workbox).
- **Paiements Locaux (Wave Business Manuel actif en production)** : Mode **`WAVE_MANUAL`** actif par défaut (QR Code + lien marchand Wave Business, soumission de la référence de transaction par l'acheteur, vérification comptable en 2 étapes dans `/finance`, reversements vendeurs, remboursements, réconciliation et grand livre immuable `ledger_entries`). Bascule prête vers **`WAVE_API`** (Wave Checkout API + webhook HMAC-SHA256) depuis l'administration, et support optionnel **`PAYTECH_LEGACY`** (Wave, Orange Money, Free Money via PayTech, désactivé par défaut). Aucun paiement simulé en production.

```mermaid
flowchart LR
    subgraph Client ["Frontend (React 18 + Vite + PWA)"]
        UI["Composants UI & Pages"]
        Context["AuthContext & CartContext"]
        Axios["services/api.ts (Axios + JWT)"]
        WSClient["WebSocket STOMP Client"]
    end

    subgraph Server ["Backend Spring Boot 3.4"]
        SecFilter["Turnstile + RateLimit + JwtFilter"]
        Controllers["REST Controllers (23)"]
        Services["Business Services (61)"]
        Repos["Spring Data JPA Repositories (46)"]
        WSHandler["WebSocket Message Broker"]
    end

    subgraph Database ["Base de Données"]
        DB[("MySQL 8.0 + Flyway V1-V19")]
    end

    UI --> Context --> Axios --> SecFilter --> Controllers --> Services --> Repos --> DB
    UI --> WSClient --> WSHandler --> Services
```

---

## 2. Modèle de Données & Entités JPA (Backend)

Le backend regroupe **46 entités JPA** dans `backend/src/main/java/com/revibeflip/entity/` (versionnées par 20 migrations Flyway `V1` à `V19` en production) :

### 2.1 Utilisateurs & Profils
- [`User.java`](backend/src/main/java/com/revibeflip/entity/User.java) : Utilisateur principal (Acheteur, Vendeur, Collaborateur, Gestionnaire Financier, Administrateur). Contient téléphone (`phone`), mot de passe haché BCrypt, prénom, nom, rôle (`ROLE_USER`, `ROLE_COLLABORATOR`, `ROLE_FINANCIAL_MANAGER`, `ROLE_ADMIN`), score de confiance (`trustScore`), badge vérifié (`isVerified`), statut suspension (`isSuspended`), et relations vers annonces, commandes, avis et adresses.
- [`Address.java`](backend/src/main/java/com/revibeflip/entity/Address.java) : Carnet d'adresses multiples pour un acheteur (quartier, ville, repères GPS, téléphone de contact).
- [`Country.java`](backend/src/main/java/com/revibeflip/entity/Country.java) : Pays supportés (Sénégal, Côte d'Ivoire, etc.) avec code ISO (`SN`), indicatif (`+221`), devise (`XOF`) et drapeau emoji.

### 2.2 Produits & Catalogue
- [`Product.java`](backend/src/main/java/com/revibeflip/entity/Product.java) : Article mis en vente. Titre, description, prix unitaire, prix d'origine, marque, taille, couleur, état (`NEW_WITH_TAG`, `VERY_GOOD`, `GOOD`, `ACCEPTABLE`), statut (`ACTIVE`, `RESERVED`, `SOLD`, `SUSPENDED`), catégorie, vendeur, ville de localisation et compteurs de vues.
- [`ProductImage.java`](backend/src/main/java/com/revibeflip/entity/ProductImage.java) : Galerie d'images d'un produit avec drapeau `isPrimary` et ordre d'affichage (`displayOrder`).
- [`Category.java`](backend/src/main/java/com/revibeflip/entity/Category.java) : Arborescence de catégories (21 catégories actives avec miniatures dédiées servies via `/api/uploads/categories/*`) avec slug, icône et statut actif.

### 2.3 Panier & Commandes
- [`Cart.java`](backend/src/main/java/com/revibeflip/entity/Cart.java) : Panier d'un acheteur. Contraint par la règle d'or ReVibe FliP : **Mono-vendeur** (un panier ne regroupe que les articles d'un même vendeur pour garantir un séquestre et une expédition groupée cohérente).
- [`CartItem.java`](backend/src/main/java/com/revibeflip/entity/CartItem.java) : Ligne d'article du panier. Quantité = 1 stricte (règle pièce unique de seconde main).
- [`Order.java`](backend/src/main/java/com/revibeflip/entity/Order.java) : Commande passée. Montant articles, frais de livraison (2 000 FCFA à domicile / 0 FCFA en main propre), frais de validation/séquestre (1%), commission plateforme (20%), statut (`PENDING_PAYMENT`, `PAID_ESCROW_LOCKED`, `SHIPPED`, `DELIVERED`, `COMPLETED`, `CANCELLED`, `DISPUTED`), mode de livraison (`HOME_DELIVERY`, `HAND_DELIVERY`).
- [`OrderItem.java`](backend/src/main/java/com/revibeflip/entity/OrderItem.java) : Article(s) lié(s) à la commande avec snapshot du prix au moment de l'achat.
- [`Delivery.java`](backend/src/main/java/com/revibeflip/entity/Delivery.java) : Suivi logistique (coursier, numéro de suivi, date estimée, statut d'acheminement).

### 2.4 Séquestre, Paiements & Module Finance Wave Business
- [`Payment.java`](backend/src/main/java/com/revibeflip/entity/Payment.java) : Transaction financière réelle (Wave Business Manuel, Wave API Checkout ou PayTech optionnel), référence de transaction acheteur, preuve, vérification comptable en 2 étapes (`PENDING_VERIFICATION` → `FUNDS_VERIFIED` → `SUCCESS`), montant séquestré et statut escrow (`LOCKED`, `RELEASED_TO_SELLER`, `REFUNDED_TO_BUYER`).
- **Entités Finance & Comptabilité** : `LedgerEntry` (grand livre immuable), `SellerPayout` (reversements vendeurs Wave), `Dispute` (litiges), `Refund` (remboursements acheteurs), `FinancialJournalEntry` (journal comptable exportable CSV), `ReconciliationBatch` & `ReconciliationAnomaly` (réconciliation bancaire/Wave).

### 2.5 Messagerie & Négociation
- [`Conversation.java`](backend/src/main/java/com/revibeflip/entity/Conversation.java) : Fil de discussion entre acheteur et vendeur, rattaché à un ou plusieurs articles.
- [`Message.java`](backend/src/main/java/com/revibeflip/entity/Message.java) : Message textuel horodaté avec type (`TEXT`, `OFFER`, `SYSTEM`, `IMAGE`, `PRODUCT_CARD`) et masquage anti-contournement des coordonnées hors plateforme avant déblocage.
- [`ChatOffer.java`](backend/src/main/java/com/revibeflip/entity/ChatOffer.java) : Offre de prix négociée (proposition, contre-offre, acceptation, expiration).

### 2.6 Avis, Modération & Administration
- [`Review.java`](backend/src/main/java/com/revibeflip/entity/Review.java) : Note (1 à 5 étoiles) et commentaire vérifié après finalisation de commande.
- [`Report.java`](backend/src/main/java/com/revibeflip/entity/Report.java) : Signalement d'article, utilisateur ou avis (contrefaçon, comportement suspect, etc.).
- [`Notification.java`](backend/src/main/java/com/revibeflip/entity/Notification.java) : Alertes in-app (nouvelle commande, message reçu, offre acceptée, fonds libérés, alertes mainteneur).
- [`AdminActionLog.java`](backend/src/main/java/com/revibeflip/entity/AdminActionLog.java) : Piste d'audit des actions de modération et d'administration.

### 2.7 CMS, Maintenance & Contenu Dynamique
- [`CmsPage.java`](backend/src/main/java/com/revibeflip/entity/CmsPage.java) : Pages éditoriales (CGU, Confidentialité, Mentions légales).
- [`PageVersion.java`](backend/src/main/java/com/revibeflip/entity/PageVersion.java) : Historique de versionnement des pages CMS.
- [`ContactMessage.java`](backend/src/main/java/com/revibeflip/entity/ContactMessage.java) : Messages envoyés via le formulaire de contact.
- [`FaqItem.java`](backend/src/main/java/com/revibeflip/entity/FaqItem.java) : Questions/Réponses dynamiques par catégorie.
- [`MediaAsset.java`](backend/src/main/java/com/revibeflip/entity/MediaAsset.java) : Fichiers médias gérés en médiathèque admin.
- [`PlatformSetting.java`](backend/src/main/java/com/revibeflip/entity/PlatformSetting.java) : Paramètres globaux (taux de commission 20%, frais de validation 1%, mode de paiement Wave, activation OTP à l'inscription, bannière annonce, coordonnées).

---

## 3. Couche Sécurité & Authentification (Backend)

- [`SecurityConfig.java`](backend/src/main/java/com/revibeflip/config/SecurityConfig.java) :
  - Chaîne de filtres Spring Security (`SecurityFilterChain`) en mode Stateless (`SessionCreationPolicy.STATELESS`).
  - Politique CORS pilotée par `REVIBE_CORS_ALLOWED_ORIGINS` (strict en production : `https://revibeflip.tech,https://www.revibeflip.tech`).
  - Règles d'accès RBAC : routes publiques (`/api/auth/**`, `/api/products/**` en GET, `/api/categories/**`, `/api/countries/**`, `/api/public/**`, `/api/uploads/**` en GET), routes acheteurs/vendeurs authentifiées, routes financières restreintes à `ROLE_ADMIN` / `ROLE_FINANCIAL_MANAGER` (`/api/finance/**`), routes administratives restreintes à `ROLE_ADMIN` / `ROLE_COLLABORATOR` (`/api/admin/**`, avec alias `/api/v1/admin/**` sur collaborateurs et maintenance).
- [`JwtUtil.java`](backend/src/main/java/com/revibeflip/security/JwtUtil.java) :
  - Génération, validation et parsing des tokens JWT d'accès (15 min, HMAC-SHA256 signé via `REVIBE_JWT_SECRET`), couplés aux Refresh Tokens rotatifs en cookie `HttpOnly` (`REVIBE_COOKIE_SECURE=true`).
- [`JwtAuthenticationFilter.java`](backend/src/main/java/com/revibeflip/security/JwtAuthenticationFilter.java) :
  - Intercepteur HTTP `OncePerRequestFilter` validant `Authorization: Bearer <token>` et peuplant le `SecurityContextHolder`.
- [`TurnstileFilter.java`](backend/src/main/java/com/revibeflip/security/TurnstileFilter.java) & [`TurnstileService.java`](backend/src/main/java/com/revibeflip/security/TurnstileService.java) :
  - Vérification anti-bot Cloudflare Turnstile côté serveur sur `/api/auth/register`, `/api/auth/login`, `/api/auth/forgot-password`, `/api/auth/resend-otp` et `/api/contact` via l'en-tête `X-Turnstile-Token` (pilotée par `REVIBE_TURNSTILE_ENABLED`, `REVIBE_TURNSTILE_SECRET_KEY` côté backend et `VITE_TURNSTILE_SITE_KEY` au build frontend).
- [`CustomUserDetailsService.java`](backend/src/main/java/com/revibeflip/security/CustomUserDetailsService.java) :
  - Charge l'utilisateur depuis MySQL (ou H2 en profil `dev`) par son identifiant unique (téléphone ou email).
- [`WebSocketAuthInterceptor.java`](backend/src/main/java/com/revibeflip/security/WebSocketAuthInterceptor.java) :
  - Intercepteur de handshake WebSocket pour authentifier les sessions STOMP via token JWT.

---

## 4. Couche Contrôleurs REST & WebSocket (Backend)

Les **23 contrôleurs REST** sont situés dans `backend/src/main/java/com/revibeflip/controller/` (tous exposés sous le préfixe `/api/...`) :

| Contrôleur | Rôle Principal | Points d'Accès Clés |
|---|---|---|
| [`AuthController.java`](backend/src/main/java/com/revibeflip/controller/AuthController.java) | Connexion, inscription, OTP, rafraîchissement token | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/verify-otp`, `POST /api/auth/refresh` |
| [`ProductController.java`](backend/src/main/java/com/revibeflip/controller/ProductController.java) | Gestion et recherche d'articles du catalogue | `GET /api/products`, `GET /api/products/{id}`, `POST /api/products`, `PUT /api/products/{id}`, `DELETE /api/products/{id}` |
| [`CartController.java`](backend/src/main/java/com/revibeflip/controller/CartController.java) | Panier mono-vendeur et passage en caisse | `GET /api/cart`, `POST /api/cart/items`, `DELETE /api/cart/items/{productId}` |
| [`OrderController.java`](backend/src/main/java/com/revibeflip/controller/OrderController.java) | Création de commande, confirmation réception, litiges | `POST /api/orders`, `GET /api/orders/{id}`, `PUT /api/orders/{id}/confirm-receipt`, `POST /api/orders/{id}/dispute` |
| [`PaymentController.java`](backend/src/main/java/com/revibeflip/controller/PaymentController.java) | Paiements Wave Business (`WAVE_MANUAL` / `WAVE_API`) & PayTech optionnel | `GET /api/payments/wave-config`, `POST /api/payments/initiate`, `POST /api/payments/order/{orderId}/submit-wave-proof`, `POST /api/payments/wave-webhook`, `POST /api/payments/ipn`, `GET /api/payments/order/{orderId}/verify` |
| [`FinanceController.java`](backend/src/main/java/com/revibeflip/controller/FinanceController.java) | Module Finance & Comptabilité (`ROLE_ADMIN` / `ROLE_FINANCIAL_MANAGER`) | `GET /api/finance/dashboard`, `POST /api/finance/payments/{id}/verify-funds`, `POST /api/finance/payments/{id}/confirm`, `POST /api/finance/payouts/{id}/complete`, `POST /api/finance/disputes/{id}/decide`, `GET /api/finance/journal/export`, `POST /api/finance/reconciliation/run` |
| [`DeliveryController.java`](backend/src/main/java/com/revibeflip/controller/DeliveryController.java) | Suivi logistique et transitions de livraison | `/api/deliveries/**` |
| [`ChatController.java`](backend/src/main/java/com/revibeflip/controller/ChatController.java) | Fils de discussion et messages temps réel | `POST /api/chat/conversations`, `GET /api/chat/conversations`, `POST /api/chat/messages` |
| [`ChatOfferController.java`](backend/src/main/java/com/revibeflip/controller/ChatOfferController.java) | Négociation de prix in-chat | `POST /api/chat/offers`, `PUT /api/chat/offers/{id}/accept`, `PUT /api/chat/offers/{id}/reject` |
| [`ContactUnlockController.java`](backend/src/main/java/com/revibeflip/controller/ContactUnlockController.java) | Déblocage encadré des coordonnées après paiement | `/api/contact-unlock/**` |
| [`SellerController.java`](backend/src/main/java/com/revibeflip/controller/SellerController.java) | Espace vendeur, dressing, statistiques de vente | `GET /api/seller/dashboard`, `GET /api/seller/products`, `GET /api/seller/{id}/profile` |
| [`UserController.java`](backend/src/main/java/com/revibeflip/controller/UserController.java) | Profil utilisateur, adresses, export/suppression RGPD | `/api/users/**` |
| [`AdminController.java`](backend/src/main/java/com/revibeflip/controller/AdminController.java) | Tableau de bord admin, utilisateurs, annonces, litiges, audit | `GET /api/admin/dashboard`, `PUT /api/admin/users/{id}/suspend`, `PUT /api/admin/orders/{id}/resolve-dispute` |
| [`AdminCmsController.java`](backend/src/main/java/com/revibeflip/controller/AdminCmsController.java) | Gestion éditoriale (pages CMS, FAQ, bannières, paramètres) | `/api/admin/cms/**` |
| [`AdminCollaboratorController.java`](backend/src/main/java/com/revibeflip/controller/AdminCollaboratorController.java) | Gestion des collaborateurs et gestionnaires financiers | `/api/admin/collaborators/**` *(alias `/api/v1/admin/collaborators/**`)* |
| [`AdminMaintenanceController.java`](backend/src/main/java/com/revibeflip/controller/AdminMaintenanceController.java) | Mode maintenance, feature flags, bascule OTP & Wave API, alertes | `/api/admin/maintenance/**` *(alias `/api/v1/admin/maintenance/**`)* |
| [`PublicContentController.java`](backend/src/main/java/com/revibeflip/controller/PublicContentController.java) | Données publiques (FAQ, CGU, bannières, footer) | `GET /api/public/faq`, `GET /api/public/pages/{slug}`, `GET /api/public/banner`, `GET /api/public/footer` |
| [`UploadController.java`](backend/src/main/java/com/revibeflip/controller/UploadController.java) | Téléversement sécurisé (Cloudinary/local) et service des visuels catégories | `POST /api/uploads`, `GET /api/uploads/{context}/{fileName}` |
| [`NotificationController.java`](backend/src/main/java/com/revibeflip/controller/NotificationController.java) | Notifications utilisateur | `GET /api/notifications`, `PUT /api/notifications/{id}/read`, `PUT /api/notifications/read-all` |
| [`ReportController.java`](backend/src/main/java/com/revibeflip/controller/ReportController.java) | Signalements d'annonces, utilisateurs ou avis | `/api/reports/**` |
| [`ReviewController.java`](backend/src/main/java/com/revibeflip/controller/ReviewController.java) | Avis post-commande | `POST /api/reviews`, `GET /api/reviews/seller/{sellerId}` |
| [`CategoryController.java`](backend/src/main/java/com/revibeflip/controller/CategoryController.java) | Référentiel des catégories | `GET /api/categories`, `GET /api/categories/{id}` |
| [`CountryController.java`](backend/src/main/java/com/revibeflip/controller/CountryController.java) | Référentiel des pays supportés | `GET /api/countries` |

---

## 5. Couche Services Métier (Backend)

Les **61 classes de services** sont situées dans `backend/src/main/java/com/revibeflip/service/` (et `payment/`, `sms/`, `storage/`) :

- [`AuthService.java`](backend/src/main/java/com/revibeflip/service/AuthService.java) : Inscription avec hachage BCrypt, authentification par identifiant unique, gestion OTP conditionnelle selon le réglage Maintenance, génération JWT + rotation Refresh Token.
- [`ProductService.java`](backend/src/main/java/com/revibeflip/service/ProductService.java) : Création d'annonces, filtres multi-critères (prix min/max, ville, état, catégorie, mot-clé), incrémentation du compteur de vues, suppression logique et nettoyage des images Cloudinary associées.
- [`CartService.java`](backend/src/main/java/com/revibeflip/service/CartService.java) : Gestion du panier mono-vendeur, détection de conflits entre vendeurs (`SellerConflictException`), transition directe vers discussion ou commande.
- [`OrderService.java`](backend/src/main/java/com/revibeflip/service/OrderService.java) : Création de la commande, calcul strict côté serveur des frais de validation (1%), de livraison et de commission (20%). L'article reste **`ACTIVE`** tant que l'acheteur n'a pas soumis sa preuve de paiement Wave (réservation atomique **`RESERVED`** à la soumission de la preuve, puis **`SOLD`** dès validation comptable du paiement), avant suivi `SHIPPED` → `DELIVERED` → `COMPLETED`.
- [`PaymentService.java`](backend/src/main/java/com/revibeflip/service/PaymentService.java), `ManualWaveProvider`, `WaveApiCheckoutClient` & `PayTechGateway` *(optionnel)* :
  - **Mode `WAVE_MANUAL` (actif en production)** : génération des instructions de paiement Wave Business (lien marchand + QR code + montant exact), réception de la référence de transaction acheteur (`submitManualWaveProof`), puis vérification comptable en 2 étapes (`FUNDS_VERIFIED` → `SUCCESS`) via le module Finance.
  - **Mode `WAVE_API` (prêt via Admin > Maintenance)** : session Wave Checkout API et confirmation automatique par webhook signé HMAC-SHA256 (`/api/payments/wave-webhook`).
  - **Mode `PAYTECH_LEGACY` (optionnel)** : intégration PayTech (`Wave`, `Orange Money`, `Free Money`) avec vérification IPN SHA-256 (désactivée par défaut).
  - **Services Finance associés** : `SellerPayoutService`, `DisputeService`, `RefundService`, `WaveReconciliationService`, `FinancialJournalService`, `LedgerService` (`ledger_entries` immuable) et `OrderAutoConfirmScheduler`.
- `SmsProvider.java` & `ConfigurableHttpSmsProvider.java` : Envoi réel des codes OTP SMS à 6 chiffres (`SecureRandom` haché en base) via fournisseur HTTP ou Twilio, avec rate limiting.
- `AdminBootstrapRunner.java` : Initialisation sécurisée du premier compte administrateur en production via `REVIBE_BOOTSTRAP_ADMIN_PHONE`, `REVIBE_BOOTSTRAP_ADMIN_EMAIL` *(optionnel)* et `REVIBE_BOOTSTRAP_ADMIN_PASSWORD` (sans aucun compte par défaut).
- [`ChatService.java`](backend/src/main/java/com/revibeflip/service/ChatService.java) : Initialisation de conversation contextuelle liée à un produit, masquage automatique des coordonnées avant achat validé, distribution en direct via Spring WebSocket STOMP.
- [`ChatOfferService.java`](backend/src/main/java/com/revibeflip/service/ChatOfferService.java) : Gestion des propositions d'offres de prix et validation automatique dans le fil de discussion.
- [`SellerService.java`](backend/src/main/java/com/revibeflip/service/SellerService.java) : Agrégation des métriques vendeurs (ventes terminées, fonds en attente de déblocage, note moyenne, trust score).
- [`AdminService.java`](backend/src/main/java/com/revibeflip/service/AdminService.java) : Métriques globales de la plateforme (GMV, volume escrow sous séquestre, utilisateurs actifs), suspension de comptes, arbitrage de litiges.
- [`CmsPageService.java`](backend/src/main/java/com/revibeflip/service/CmsPageService.java) : Publication et versionnement des pages légales et informatives.
- [`HtmlSanitizerService.java`](backend/src/main/java/com/revibeflip/service/HtmlSanitizerService.java) : Nettoyage sécurisé du HTML des contenus éditoriaux contre les attaques XSS.

---

## 6. Couche Repositories & DTOs (Backend)

- **46 Repositories Spring Data JPA** (`backend/src/main/java/com/revibeflip/repository/`) : requêtes optimisées `findBySellerId`, `findActiveProductsWithFilters`, `countByStatus`, projections finance et réconciliation, etc.
- **102 DTOs rigoureusement typés** (`backend/src/main/java/com/revibeflip/dto/`) : découplage strict entre entités de base de données et contrats d'API JSON (`ProductDto`, `OrderDto`, `CartDto`, `AdminDashboardDto`, `FinanceDashboardDto`, `ApiResponse<T>`).

---

## 7. Architecture Frontend (React 18 / TypeScript / PWA)

Le frontend se situe dans `frontend/` et utilise Vite + Workbox PWA :

- [`main.tsx`](frontend/src/main.tsx) : Point d'entrée React, montage du DOM avec `createRoot`, enregistrement PWA (`registerSW`) et styles globaux Tailwind.
- [`App.tsx`](frontend/src/App.tsx) : Routeur principal (`react-router-dom`), arborescence des routes (incluant `/finance`, `/admin`, `/payment/success`, `/payment/cancel`), intégration des contextes `AuthProvider` et `CartProvider`, `Navbar`, `Footer`, `AnnouncementBanner`, `CartDrawer` et `ScrollToTop`.
- [`types/index.ts`](frontend/src/types/index.ts) : Définitions TypeScript complètes (User, Product, Order, Cart, Message, DeliveryMode, PaymentMethod, Finance).
- [`services/api.ts`](frontend/src/services/api.ts) : Instance Axios configurée avec `baseURL` issu de `VITE_API_URL` (`/api` en production derrière Nginx, `http://localhost:8080/api` en développement local), intercepteur d'injection automatique du token JWT (`Bearer <token>`), renouvellement silencieux via cookie `HttpOnly` (`/api/auth/refresh`) et exports modulaires (`authApi`, `productApi`, `cartApi`, `orderApi`, `paymentApi`, `financeApi`, `chatApi`, `adminApi`, `cmsApi`).

---

## 8. Composants UI & Navigation (Frontend)

Situés dans `frontend/src/components/` :

- [`Logo.tsx`](frontend/src/components/Logo.tsx) : **Composant Logo vectoriel épuré officiel**. Monogramme `RF` dans son badge violet/rose à anneaux circulaires + typographie nette `ReVibe FliP` avec point lumineux. Supporte les déclinaisons `light` (texte ardoise) et `dark` (texte blanc).
- [`Navbar.tsx`](frontend/src/components/Navbar.tsx) : Barre de navigation supérieure aérée et moderne. Grande barre de recherche, bouton d'action *+ Vendre* violet contrasté, accès messagerie avec pastille badge, panier avec compteur d'articles sélectionné, menu déroulant profil épuré.
- [`CartDrawer.tsx`](frontend/src/components/CartDrawer.tsx) : Tiroir latéral de sélection. Affiche les articles du panier, gère les conflits mono-vendeur avec dialogue d'explication pédagogique, offre les boutons directs *Valider la commande & Payer* ou *Discuter d'abord avec le vendeur*.
- [`Footer.tsx`](frontend/src/components/Footer.tsx) : Pied de page complet fond sombre (`slate-950`). 4 colonnes aérées (Découvrir, Vendre & Acheter, Aide & Sécurité, Légal & Contact), logo épuré en version sombre, badge de paiement sous séquestre Wave Business / Mobile Money.
- [`ProductCard.tsx`](frontend/src/components/ProductCard.tsx) : Carte article moderne. Image haute définition avec ratio seconde main soigné, badge d'état (`Neuf`, `Très bon état`), avatar et nom du vendeur vérifié, prix clair en FCFA, bouton d'ajout rapide au panier.
- [`AuthModal.tsx`](frontend/src/components/AuthModal.tsx) : Modale contextuelle de connexion/inscription sans rechargement de page pour les actions rapides (favoris, contact vendeur).
- [`EscrowShield.tsx`](frontend/src/components/EscrowShield.tsx) : Badge de réassurance pédagogique expliquant la protection séquestre ReVibe FliP (fonds bloqués jusqu'à réception et validation de l'article).
- [`AnnouncementBanner.tsx`](frontend/src/components/AnnouncementBanner.tsx) : Bandeau supérieur dynamique configurable depuis l'administration (promotions, livraisons spéciales).
- [`ProtectedRoute.tsx`](frontend/src/components/ProtectedRoute.tsx) : Gardien de routes React exigeant une authentification (ou les rôles `ROLE_ADMIN`, `ROLE_FINANCIAL_MANAGER`, `ROLE_COLLABORATOR`).
- [`ScrollToTop.tsx`](frontend/src/components/ScrollToTop.tsx) : Réinitialise automatiquement le défilement en haut de page lors des transitions de navigation.
- [`admin/AdminContentManager.tsx`](frontend/src/components/admin/AdminContentManager.tsx) : Interface complète d'administration CMS (gestion des pages, FAQ, bannières et messages de contact).

---

## 9. Pages & Parcours Utilisateur (Frontend)

Situées dans `frontend/src/pages/` (20 pages) :

```mermaid
flowchart TD
    Home["HomePage (Accueil & Carrousel)"]
    Catalog["CatalogPage (Filtres & Recherche)"]
    Detail["ProductDetailPage (Détail & Photos)"]
    Cart["CartDrawer (Sélection articles)"]
    Checkout["CheckoutPage (Livraison & Wave Business)"]
    Finance["FinancePage (Vérification 2 étapes & Reversements)"]
    Order["OrderDetailPage (Suivi Séquestre & Reçu)"]
    Chat["MessagesPage (Discussion & Négociation)"]
    Sell["SellPage (Publication d'annonce)"]

    Home --> Catalog --> Detail
    Detail --> Cart --> Checkout --> Order
    Checkout --> Finance --> Order
    Detail --> Chat
    Cart --> Chat
    Home --> Sell
```

- [`HomePage.tsx`](frontend/src/pages/HomePage.tsx) : Page d'accueil dynamique avec carrousel central, 6 bannières latérales mode africaine, 21 miniatures rondes de catégories, sélections *Coups de cœur* et *Pépites à petits prix*.
- [`CatalogPage.tsx`](frontend/src/pages/CatalogPage.tsx) & [`CategoriesPage.tsx`](frontend/src/pages/CategoriesPage.tsx) : Moteur de recherche, exploration des 21 catégories, tri par prix, filtres d'états et de localisation connectés directement à l'API backend.
- [`ProductDetailPage.tsx`](frontend/src/pages/ProductDetailPage.tsx) : Fiche produit détaillée avec carrousel photo, profil vendeur vérifié avec score de confiance, boutons d'action rapide *Acheter*, *Ajouter au panier* et *Discuter avec le vendeur*.
- [`CheckoutPage.tsx`](frontend/src/pages/CheckoutPage.tsx) : **Passage en caisse sécurisé**. Formulaire d'adresse à Dakar ou en région, choix du mode de livraison (Livraison à domicile 2 000 FCFA ou Remise en main propre gratuite), paiement **Wave Business Manuel** (QR Code + lien marchand + saisie de la référence de transaction Wave), ou redirection **Wave Checkout API / PayTech** selon le mode activé dans l'administration.
- [`PaymentReturnPage.tsx`](frontend/src/pages/PaymentReturnPage.tsx) : Page de retour post-paiement (`/payment/success`, `/payment/cancel`, `/orders/payment-return`) avec vérification du statut serveur.
- [`OrderDetailPage.tsx`](frontend/src/pages/OrderDetailPage.tsx) : Suivi en direct du cycle de vie de la commande et du séquestre, avec bouton de confirmation de réception pour libérer les fonds au vendeur.
- [`FinancePage.tsx`](frontend/src/pages/FinancePage.tsx) : **Espace Comptable & Finance (`/finance`)** réservé à `ROLE_FINANCIAL_MANAGER` et `ROLE_ADMIN` : vérification en 2 étapes des paiements Wave Business, suivi des fonds séquestrés, reversements vendeurs, arbitrage des litiges, remboursements, journal comptable exportable CSV et réconciliation.
- [`MessagesPage.tsx`](frontend/src/pages/MessagesPage.tsx) : **Messagerie instantanée**. Gestion des discussions actives en temps réel via WebSocket STOMP authentifié par JWT, prévisualisation de l'article négocié et formulaire d'offres de prix (aucune réponse simulée).
- [`SellPage.tsx`](frontend/src/pages/SellPage.tsx) : Formulaire de mise en vente d'articles (téléversement multi-photos vers Cloudinary/local, sélection d'état, description, prix en FCFA).
- [`LoginPage.tsx`](frontend/src/pages/LoginPage.tsx) : Page de connexion moderne en split-screen avec protection Cloudflare Turnstile.
- [`RegisterPage.tsx`](frontend/src/pages/RegisterPage.tsx) : Page d'inscription (avec étape OTP SMS conditionnelle selon le réglage Maintenance et protection Cloudflare Turnstile).
- [`SellerDashboardPage.tsx`](frontend/src/pages/SellerDashboardPage.tsx) : Tableau de bord complet pour les vendeurs (articles en ligne, ventes en cours, solde séquestre déblocable, historique des transactions).
- [`ProfilePage.tsx`](frontend/src/pages/ProfilePage.tsx) : Gestion du profil personnel, carnet d'adresses de livraison, favoris et historique d'achats.
- [`AdminPage.tsx`](frontend/src/pages/AdminPage.tsx) & [`MaintenancePage.tsx`](frontend/src/pages/MaintenancePage.tsx) : Espace d'administration centralisé (utilisateurs, collaborateurs, annonces, litiges, CMS, maintenance, bascule OTP / mode Wave) et page dédiée en cas de maintenance activée.
- [`CmsPageView.tsx`](frontend/src/pages/CmsPageView.tsx) : Afficheur dynamique de pages légales avec assainissement HTML.
- [`CommentCaMarchePage.tsx`](frontend/src/pages/CommentCaMarchePage.tsx) : Guide explicatif pas à pas pour acheter et vendre en toute confiance.
- [`ContactPage.tsx`](frontend/src/pages/ContactPage.tsx) : Formulaire de support client connecté à l'API backend (protégé par Turnstile).
- [`FaqPage.tsx`](frontend/src/pages/FaqPage.tsx) : Foire aux questions avec accordéons interactifs et recherche par mots-clés.

---

## 10. Gestion d'État & Client API (Frontend)

- [`context/AuthContext.tsx`](frontend/src/context/AuthContext.tsx) :
  - Conserve l'état de l'utilisateur connecté (`user`), le statut d'authentification (`isAuthenticated`), les méthodes `login`, `register`, `logout` et `updateUser`.
  - Token d'accès JWT court (15 min) conservé en mémoire et renouvelé automatiquement via cookie `HttpOnly` rotatif (`/api/auth/refresh`).
- [`context/CartContext.tsx`](frontend/src/context/CartContext.tsx) :
  - Gère les articles sélectionnés, le calcul du sous-total, l'ouverture/fermeture du tiroir de sélection.
  - Applique la règle mono-vendeur et déclenche la modale de confirmation en cas de changement de vendeur.
  - Synchronise les articles avec le backend pour les utilisateurs authentifiés.

---

## 11. Configuration, DevOps & Conception UML

- [`docker-compose.yml`](docker-compose.yml) : Déploiement multi-conteneurs (MySQL 8.0, Backend Spring Boot, Frontend Nginx démarrés par défaut ; Adminer optionnel via `--profile dev`).
- [`.gitignore`](.gitignore) : Configuration d'exclusion Git complète, organisée par modules (Maven/Java, React/Vite/Node, IDEs, OS, Uploads, Logs, `.env`).
- [`backend/pom.xml`](backend/pom.xml) : Dépendances Maven (Spring Boot 3.4.3 Starter Web, Data JPA, Security, Validation, WebSocket, JJWT, MySQL Connector/J, Flyway, Lombok, Springdoc OpenAPI Swagger) et profil `-Pprod` excluant `DevDataSeeder`.
- [`backend/src/main/resources/application.properties`](backend/src/main/resources/application.properties) & [`application-prod.properties`](backend/src/main/resources/application-prod.properties) : Paramètres de connexion (`dev` H2 ou `prod` MySQL 8.0 + Flyway `V1`–`V19`), configuration JWT, Turnstile, Wave Business, PayTech optionnel, SMS, Cloudinary et port serveur 8080.
- [`deploy/nginx/revibeflip.conf`](deploy/nginx/revibeflip.conf) & [`frontend/nginx.conf`](frontend/nginx.conf) : Reverse proxy HTTPS (`revibeflip.tech`, redirection canonique `301` depuis `www.revibeflip.tech`, `api.revibeflip.tech`), en-têtes CSP/HSTS, proxy `/api/`, `/ws/`, `/api/uploads/` et en-têtes `no-cache` PWA.
- [`conception-uml/`](conception-uml/) :
  - `DOSSIER_COMPLET_UML_REVIBE_FLIP_V1.html` : Diagrammes de cas d'utilisation, de classes, de séquence (achat sous séquestre, négociation in-chat).
  - `DESCRIPTIONS_TEXTUELLES_USE_CASES_V1.md` : Spécifications textuelles détaillées de chaque use case.
  - `USER_STORIES_BACKLOG_V1.md` : Backlog agile structuré avec critères d'acceptation.
  - `PROTOTYPE_COMPLET_REVIBE_FLIP_V1.html` : Maquette interactive standalone.


---

## 12. Normes de Commentaires & Principes d'Ingénierie Logicielle (Clean Code)

Le code source de ReVibe FliP est architecturé selon les **bonnes pratiques professionnelles du génie logiciel** :

### 12.1 Standard de Documentation du Code
1. **Javadoc Standardisé (Backend Java / Spring Boot)** :
   - Présent sur l'ensemble des services critiques ([`OrderService.java`](backend/src/main/java/com/revibeflip/service/OrderService.java), [`PaymentService.java`](backend/src/main/java/com/revibeflip/service/PaymentService.java), [`CartService.java`](backend/src/main/java/com/revibeflip/service/CartService.java), etc.).
   - Précise la responsabilité métier, les balises `@param`, `@return`, et les exceptions `@throws`.
   - Documente la justification des choix métier (le *pourquoi* plutôt que la simple paraphrase du code).
2. **TSDoc / JSDoc Typé (Frontend React / TypeScript)** :
   - Présent sur les contextes globaux ([`CartContext.tsx`](frontend/src/context/CartContext.tsx), [`AuthContext.tsx`](frontend/src/context/AuthContext.tsx)), le client Axios ([`services/api.ts`](frontend/src/services/api.ts)), et les composants maîtres ([`Logo.tsx`](frontend/src/components/Logo.tsx)).
   - Explicite les contrats d'interfaces, les props, et les états asynchrones.

### 12.2 Principes SOLID Appliqués
- **S (Single Responsibility Principle)** : Séparation étanche entre Contrôleurs (routage/validation HTTP), Services (logique métier & séquestre), Repositories (persistance JPA) et DTOs (contrats JSON).
- **O (Open/Closed Principle)** : Système de paiement et modes de livraison extensibles par énumérations et interfaces sans altérer le coeur de commande.
- **L (Liskov Substitution Principle)** : Utilisation d'abstractions Spring (`UserDetailsService`, `Pageable`, `JpaRepository`).
- **I (Interface Segregation Principle)** : Découpage granulaire des APIs frontend (`authApi`, `productApi`, `cartApi`, `orderApi`, `chatApi`) évitant un client monolithique surchargé.
- **D (Dependency Inversion Principle)** : Injection de dépendances systématique via `@RequiredArgsConstructor` (Lombok) et injection par constructeur Spring.

### 12.3 Invariants Métier Documentés dans le Code
- **Mono-vendeur** : Vérification stricte au niveau du panier (`CartService`) et de la commande pour garantir qu'un colis et un paiement séquestré correspondent toujours à un unique vendeur.
- **Pièce Unique (Quantité = 1)** : Interdiction formelle du multi-exemplaire propre au marché de seconde main C2C.
- **Séquestre à Double Clé** : Les fonds ne peuvent passer à l'état `RELEASED_TO_SELLER` qu'après confirmation explicite par l'acheteur ou arbitrage d'un administrateur.


---

## 13. Guide de Prise en Main Pas-à-Pas Post-Clonage (Spécial Novice)

Ce guide est spécialement rédigé pour permettre à **n'importe quel développeur ou intervenant, même novice**, de cloner le projet, de l'exécuter en 2 minutes et de tester chaque fonctionnalité sans bloquer.

```mermaid
flowchart TD
    Step0["0. Vérifier les Prérequis (Java 21, Node 18+)"]
    Step1["1. Cloner le Projet (git clone)"]
    Step2["2. Démarrer le Backend (mvnw spring-boot:run)"]
    Step3["3. Démarrer le Frontend (npm run dev)"]
    Step4["4. Ouvrir le Navigateur (http://localhost:5173)"]
    Step5["5. S'inscrire (/register + OTP SMS) ou tester en profil dev"]

    Step0 --> Step1 --> Step2 --> Step3 --> Step4 --> Step5
```

---

### 13.1 Prérequis Minimaux sur Votre Machine

Avant de commencer, vérifiez que vous avez ces outils installés en ouvrant un terminal (PowerShell, Invite de commande ou Terminal Bash) :

| Outil | Version Requise | Commande pour Tester | Lien de Téléchargement si Absent |
|---|---|---|---|
| **Java JDK** | 21 | `java -version` | [Adoptium Eclipse Temurin 21](https://adoptium.net/) |
| **Node.js & npm** | Node 18+ (LTS recommandé) | `node -v` et `npm -v` | [Nodejs.org](https://nodejs.org/) |
| **Git** | 2.x+ | `git --version` | [Git-scm.com](https://git-scm.com/) |

> [!TIP]
> **Bonne nouvelle :** Vous pouvez utiliser votre instance **MySQL 8.0** locale (profil `prod` / Docker) ou démarrer sans installation manuelle en profil `dev` grâce à la base H2 en mémoire et `DevDataSeeder` (exclu du JAR de production `-Pprod`).

---

### 13.2 Étape 1 : Récupérer le Projet (Clonage)

Dans votre terminal, placez-vous dans le dossier de votre choix et clonez le dépôt :

```bash
git clone <URL_DU_DEPOT_GIT>
cd revibe-flip
```

---

### 13.3 Étape 2 : Lancer le Backend (Spring Boot 3)

Ouvrez un **premier terminal** dans le dossier racine du projet :

```powershell
# 1. Naviguer dans le dossier backend
cd backend

# 2. Lancer l'application avec le wrapper Maven inclus (aucun Maven à installer !)
# Sur Windows :
.\mvnw.cmd spring-boot:run

# Sur Linux / macOS :
./mvnw spring-boot:run
```

**Comment savoir que le backend est prêt ?**
Vous verrez la ligne suivante dans le terminal :
`Started RevibeFlipBackendApplication in X.XXX seconds`

- 🌐 **API REST active sur** : `http://localhost:8080/api`
- 📑 **Swagger UI *(désactivé en prod)*** : `http://localhost:8080/swagger-ui.html`
- 🗄️ **Console Base de Données H2 *(désactivée en prod)*** : `http://localhost:8080/h2-console` *(JDBC URL: `jdbc:h2:mem:revibeflip_db`, utilisateur: `sa`, mot de passe vide)*

---

### 13.4 Étape 3 : Lancer le Frontend Web (React 18 + Vite)

Ouvrez un **deuxième terminal** (en laissant le premier tourner) :

```powershell
# 1. Naviguer dans le dossier frontend
cd frontend

# 2. Installer les dépendances JavaScript (à faire uniquement la première fois)
npm install

# 3. Lancer le serveur de développement ultra-rapide
npm run dev
```

**Comment savoir que le frontend est prêt ?**
Vous verrez affiché :
`Local: http://localhost:5173/`

👉 **Ouvrez votre navigateur web sur : [`http://localhost:5173`](http://localhost:5173)** !
La marketplace s'affiche avec son catalogue complet, son logo épuré et ses catégories aérées.

---

### 13.5 Données de Développement & Bootstrap Admin en Production

En environnement local (`dev`), `DevDataSeeder` (exclu du JAR de production `-Pprod`) initialise des données de test. En production, aucun compte par défaut ni donnée fictive n'est créé : utilisez `REVIBE_BOOTSTRAP_ADMIN_PHONE`, `REVIBE_BOOTSTRAP_ADMIN_EMAIL` et `REVIBE_BOOTSTRAP_ADMIN_PASSWORD` pour créer le premier administrateur (`AdminBootstrapRunner`, changement de mot de passe requis à la première connexion), et inscrivez vos comptes via `/register` + OTP SMS.

---

### 13.6 Parcours Fonctionnels Clés (Pas-à-Pas)

1. **Catalogue & Filtres** : explorez les 21 catégories sur `http://localhost:5173` ou utilisez la barre de recherche.
2. **Panier & Paiement Wave Business** : ajoutez un article, choisissez le mode de livraison (2 000 FCFA à domicile ou 0 FCFA en main propre) puis payez via **Wave Business Manuel** (QR Code / lien marchand + soumission de référence Wave) ; le Gestionnaire Financier ou l'Administrateur effectue la vérification comptable en 2 étapes dans `/finance` pour verrouiller le séquestre (`PAID_ESCROW_LOCKED`) et marquer l'article `SOLD`. *(En mode `WAVE_API` ou `PAYTECH_LEGACY`, la confirmation s'effectue automatiquement par webhook signé.)*
3. **Messagerie & Offres** : négociez directement avec le vendeur via WebSocket STOMP authentifié par JWT.
4. **Publication d'Annonce** : cliquez sur **+ Vendre**, téléversez une photo (validée côté serveur par signature réelle) et publiez.
5. **Administration (`/admin`) & Finance (`/finance`)** : suivez les KPIs financiers, la vérification des paiements Wave, les reversements vendeurs, le grand livre, les litiges, la réconciliation, le CMS et le **Journal d'Audit** dédié.

---

### 13.7 Foire Aux Questions & Dépannage Immédiat (Troubleshooting)

- **Question : « Le port 8080 est déjà utilisé »**
  - *Solution Windows* : Ouvrez PowerShell et tapez `Stop-Process -Id (Get-NetTCPConnection -LocalPort 8080).OwningProcess -Force` puis relancez le backend.
- **Question : « Le port 5173 est déjà utilisé »**
  - *Solution* : Vite bascule automatiquement sur le port 5174 (`http://localhost:5174`), vous pouvez y accéder directement.
- **Question : « Erreur de connexion au backend depuis le navigateur »**
  - *Solution* : Vérifiez que le premier terminal avec le backend Spring Boot tourne toujours et affiche `Started RevibeFlipBackendApplication`.
- **Question : « Comment tester les API sans passer par l'interface web ? »**
  - *Solution* : Ouvrez Swagger UI sur `http://localhost:8080/swagger-ui.html`. Tous les endpoints y sont testables en un clic avec le bouton *Try it out*.
