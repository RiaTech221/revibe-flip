package com.revibeflip.service;

import com.revibeflip.dto.TextTemplateDtos.*;
import com.revibeflip.entity.AppTextTemplate;
import com.revibeflip.entity.AppTextTemplateVersion;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.TextTemplateCategory;
import com.revibeflip.repository.AppTextTemplateRepository;
import com.revibeflip.repository.AppTextTemplateVersionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * Service de gestion des modèles de textes configurables (SMS OTP, notifications, pages d'aide FAQ/Contact)
 * avec cache mémoire à mise à jour immédiate et historique de versions restaurables.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AppTextTemplateService {

    private final AppTextTemplateRepository templateRepository;
    private final AppTextTemplateVersionRepository versionRepository;
    private final AdminService adminService;

    public record TemplateSnapshot(String title, String body) {}

    private record DefaultTemplateDef(
            String key,
            TextTemplateCategory category,
            String label,
            String description,
            String defaultTitle,
            String defaultBody,
            List<String> variables
    ) {}

    private static final List<DefaultTemplateDef> DEFAULT_CATALOG = List.of(
            // --- 1. SMS OTP ---
            new DefaultTemplateDef(
                    "otp.sms.register",
                    TextTemplateCategory.OTP_SMS,
                    "SMS OTP — Inscription",
                    "Message SMS envoyé lors de la création de compte pour vérifier le numéro de téléphone.",
                    null,
                    "Votre code de vérification ReVibe FliP est : {code}. Valable {ttlMinutes} minutes.",
                    List.of("code", "ttlMinutes")
            ),
            new DefaultTemplateDef(
                    "otp.sms.resend",
                    TextTemplateCategory.OTP_SMS,
                    "SMS OTP — Renvoi du code",
                    "Message SMS envoyé lorsque l'utilisateur demande un nouveau code de vérification.",
                    null,
                    "Votre nouveau code de vérification ReVibe FliP est : {code}. Valable {ttlMinutes} minutes.",
                    List.of("code", "ttlMinutes")
            ),
            new DefaultTemplateDef(
                    "otp.sms.password_reset",
                    TextTemplateCategory.OTP_SMS,
                    "SMS OTP — Mot de passe oublié",
                    "Message SMS envoyé pour réinitialiser le mot de passe d'un utilisateur.",
                    null,
                    "Code de réinitialisation ReVibe FliP : {code}. Valable {ttlMinutes} minutes.",
                    List.of("code", "ttlMinutes")
            ),
            new DefaultTemplateDef(
                    "otp.sms.login_verify",
                    TextTemplateCategory.OTP_SMS,
                    "SMS OTP — Vérification à la connexion",
                    "Message SMS envoyé lorsqu'un compte non encore vérifié tente de se connecter.",
                    null,
                    "Votre code de vérification ReVibe FliP est : {code}. Valable {ttlMinutes} minutes.",
                    List.of("code", "ttlMinutes")
            ),

            // --- 2. NOTIFICATIONS ---
            new DefaultTemplateDef(
                    "notif.otp.welcome",
                    TextTemplateCategory.NOTIFICATION,
                    "Bienvenue après validation OTP",
                    "Notification envoyée à l'utilisateur dès que son numéro est vérifié.",
                    "Bienvenue sur ReVibe FliP !",
                    "Votre compte a été validé avec succès. Découvrez nos articles ou publiez votre première annonce.",
                    List.of("userName")
            ),
            new DefaultTemplateDef(
                    "notif.order.created",
                    TextTemplateCategory.NOTIFICATION,
                    "Nouvelle intention d'achat (Vendeur)",
                    "Notification envoyée au vendeur lorsqu'un acheteur initie une commande.",
                    "Nouvelle intention d'achat !",
                    "{buyerName} a initié une commande pour votre article : {productTitle}",
                    List.of("buyerName", "productTitle", "orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.order.cart_created",
                    TextTemplateCategory.NOTIFICATION,
                    "Nouvelle commande groupée (Vendeur)",
                    "Notification envoyée au vendeur pour une commande panier multi-articles.",
                    "Nouvelle commande groupée ({itemCount} {itemLabel}) !",
                    "{buyerName} a commandé {itemCount} article(s) dans votre boutique pour {amount} FCFA.",
                    List.of("buyerName", "itemCount", "itemLabel", "amount", "orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.order.accepted",
                    TextTemplateCategory.NOTIFICATION,
                    "Commande acceptée (Acheteur)",
                    "Notification envoyée à l'acheteur lorsque le vendeur accepte sa commande.",
                    "Commande acceptée !",
                    "Le vendeur a accepté votre commande {orderNumber}. Préparation en cours.",
                    List.of("orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.order.declined",
                    TextTemplateCategory.NOTIFICATION,
                    "Commande refusée / annulée (Acheteur)",
                    "Notification envoyée à l'acheteur lorsque le vendeur annule la commande.",
                    "Commande refusée",
                    "Le vendeur a annulé la commande {orderNumber}{reasonSuffix}. Vos fonds vous seront remboursés.",
                    List.of("orderNumber", "reasonSuffix")
            ),
            new DefaultTemplateDef(
                    "notif.delivery.picked_up",
                    TextTemplateCategory.NOTIFICATION,
                    "Colis pris en charge (Acheteur)",
                    "Notification envoyée à l'acheteur lorsque le vendeur remet le colis au transporteur.",
                    "Colis pris en charge !",
                    "Votre article pour la commande {orderNumber} a été remis au transporteur.",
                    List.of("orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.delivery.status_buyer",
                    TextTemplateCategory.NOTIFICATION,
                    "Suivi colis (Acheteur)",
                    "Notification de changement d'étape de livraison envoyée à l'acheteur.",
                    "Suivi colis : {statusLabel}",
                    "Votre commande {orderNumber} a changé de statut : {statusLabel}",
                    List.of("orderNumber", "statusLabel")
            ),
            new DefaultTemplateDef(
                    "notif.delivery.status_seller",
                    TextTemplateCategory.NOTIFICATION,
                    "Mise à jour livraison (Vendeur)",
                    "Notification de changement d'étape de livraison envoyée au vendeur.",
                    "Mise à jour livraison : {statusLabel}",
                    "La commande {orderNumber} est désormais : {statusLabel}",
                    List.of("orderNumber", "statusLabel")
            ),
            new DefaultTemplateDef(
                    "notif.payment.confirmed_seller",
                    TextTemplateCategory.NOTIFICATION,
                    "Vente confirmée sous séquestre (Vendeur)",
                    "Notification envoyée au vendeur dès validation du paiement Mobile Money.",
                    "Nouvelle vente confirmée !",
                    "L'acheteur a réglé {amount} FCFA pour '{productTitle}'. Le paiement est conservé par ReVibe FliP jusqu'à confirmation de réception.",
                    List.of("amount", "productTitle", "orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.payment.confirmed_buyer",
                    TextTemplateCategory.NOTIFICATION,
                    "Paiement confirmé (Acheteur)",
                    "Notification envoyée à l'acheteur après validation de son paiement.",
                    "Paiement confirmé !",
                    "Votre paiement de {amount} FCFA pour la commande {orderNumber} a été validé. Le vendeur prépare votre colis.",
                    List.of("amount", "orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.order.auto_confirmed",
                    TextTemplateCategory.NOTIFICATION,
                    "Réception confirmée automatiquement (Vendeur)",
                    "Notification envoyée au vendeur lorsque le délai de confirmation acheteur expire.",
                    "Réception confirmée automatiquement",
                    "Le délai de confirmation pour la commande {orderNumber} est écoulé. Le versement a été déclenché.",
                    List.of("orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.escrow.released",
                    TextTemplateCategory.NOTIFICATION,
                    "Paiement libéré (Vendeur)",
                    "Notification envoyée au vendeur lors du déblocage des fonds sous séquestre.",
                    "Paiement libéré !",
                    "L'acheteur a confirmé la bonne réception de l'article. Le versement de {sellerPayout} FCFA a été déclenché.",
                    List.of("sellerPayout", "orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.review.prompt",
                    TextTemplateCategory.NOTIFICATION,
                    "Invitation à laisser un avis (Acheteur)",
                    "Notification envoyée à l'acheteur après confirmation de réception.",
                    "Donnez votre avis !",
                    "Comment s'est passée votre transaction avec {sellerName} ? Laissez une note pour aider la communauté.",
                    List.of("sellerName", "orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.review.received",
                    TextTemplateCategory.NOTIFICATION,
                    "Nouvel avis reçu (Vendeur)",
                    "Notification envoyée au vendeur lorsqu'un acheteur publie une évaluation.",
                    "Nouvel avis reçu ({rating}/5 étoiles) !",
                    "{reviewerName} vous a évalué : {comment}",
                    List.of("rating", "reviewerName", "comment")
            ),
            new DefaultTemplateDef(
                    "notif.offer.new",
                    TextTemplateCategory.NOTIFICATION,
                    "Nouvelle offre de prix (Acheteur)",
                    "Notification envoyée à l'acheteur lorsque le vendeur lui envoie une offre.",
                    "Nouvelle offre reçue !",
                    "{sellerName} vous propose l'article \"{productTitle}\" à {amount} FCFA.",
                    List.of("sellerName", "productTitle", "amount")
            ),
            new DefaultTemplateDef(
                    "notif.offer.accepted",
                    TextTemplateCategory.NOTIFICATION,
                    "Offre acceptée (Vendeur)",
                    "Notification envoyée au vendeur lorsque l'acheteur accepte son offre.",
                    "Offre acceptée !",
                    "{buyerName} a accepté votre offre de {amount} FCFA pour \"{productTitle}\". En attente du paiement séquestre.",
                    List.of("buyerName", "amount", "productTitle")
            ),
            new DefaultTemplateDef(
                    "notif.offer.declined",
                    TextTemplateCategory.NOTIFICATION,
                    "Offre refusée (Vendeur)",
                    "Notification envoyée au vendeur lorsque l'acheteur décline son offre.",
                    "Offre refusée",
                    "{buyerName} a refusé votre offre de {amount} FCFA pour \"{productTitle}\". Vous pouvez poursuivre la discussion.",
                    List.of("buyerName", "amount", "productTitle")
            ),
            new DefaultTemplateDef(
                    "notif.offer.expiring",
                    TextTemplateCategory.NOTIFICATION,
                    "Offre bientôt expirée (Acheteur)",
                    "Rappel envoyé à l'acheteur 2h avant l'expiration d'une offre.",
                    "Offre bientôt expirée !",
                    "L'offre de {amount} FCFA pour \"{productTitle}\" expire dans moins de 2 heures.",
                    List.of("amount", "productTitle")
            ),
            new DefaultTemplateDef(
                    "notif.order.expired_buyer",
                    TextTemplateCategory.NOTIFICATION,
                    "Réservation expirée (Acheteur)",
                    "Notification envoyée à l'acheteur si la réservation expire faute de paiement.",
                    "Réservation expirée",
                    "Le délai de paiement pour la commande {orderNumber} est dépassé. L'article est remis en vente.",
                    List.of("orderNumber")
            ),
            new DefaultTemplateDef(
                    "notif.order.expired_seller",
                    TextTemplateCategory.NOTIFICATION,
                    "Réservation expirée (Vendeur)",
                    "Notification envoyée au vendeur lorsque la réservation non payée expire.",
                    "Réservation expirée",
                    "L'acheteur n'a pas finalisé le paiement pour la commande {orderNumber}. Votre article \"{productTitle}\" est automatiquement remis en vente.",
                    List.of("orderNumber", "productTitle")
            ),
            new DefaultTemplateDef(
                    "notif.chat.first_message",
                    TextTemplateCategory.NOTIFICATION,
                    "Premier message sur une annonce",
                    "Notification envoyée au vendeur lorsqu'un acheteur démarre une conversation.",
                    "Nouveau message de {senderName}",
                    "{productTitle} — {message}",
                    List.of("senderName", "productTitle", "message")
            ),
            new DefaultTemplateDef(
                    "notif.chat.message",
                    TextTemplateCategory.NOTIFICATION,
                    "Nouveau message de discussion",
                    "Notification envoyée lors d'un nouveau message dans une conversation existante.",
                    "Message de {senderName}",
                    "{message}",
                    List.of("senderName", "message")
            ),

            // --- 3. PAGES D'AIDE (FAQ & CONTACT) ---
            new DefaultTemplateDef(
                    "help.faq.hero",
                    TextTemplateCategory.HELP_PAGE,
                    "Page FAQ — En-tête & introduction",
                    "Titre principal et paragraphe d'introduction affichés en haut de la page /faq.",
                    "Foire Aux Questions (FAQ)",
                    "Retrouvez ici les réponses aux questions les plus fréquentes sur le fonctionnement des commandes, du paiement sécurisé, de la livraison et des litiges sur ReVibe FliP.",
                    List.of()
            ),
            new DefaultTemplateDef(
                    "help.faq.empty",
                    TextTemplateCategory.HELP_PAGE,
                    "Page FAQ — Aucune réponse trouvée",
                    "Titre et message affichés lorsque la recherche dans la FAQ ne donne aucun résultat.",
                    "Aucune réponse trouvée",
                    "Essayez un autre terme de recherche ou contactez directement notre support.",
                    List.of()
            ),
            new DefaultTemplateDef(
                    "help.faq.cta",
                    TextTemplateCategory.HELP_PAGE,
                    "Page FAQ — Encart d'assistance",
                    "Bloc affiché en bas de la FAQ pour rediriger vers la page de contact.",
                    "Vous n'avez pas trouvé votre réponse ?",
                    "Notre équipe de support basée à Dakar vous répond sous 24h.",
                    List.of()
            ),
            new DefaultTemplateDef(
                    "help.contact.hero",
                    TextTemplateCategory.HELP_PAGE,
                    "Page Contact — En-tête & introduction",
                    "Titre principal et texte d'accueil affichés en haut de la page /contact.",
                    "Contactez notre équipe",
                    "Une question sur une commande, un problème avec un vendeur ou une suggestion d'amélioration ? Notre équipe locale basée à Dakar est à votre écoute pour vous accompagner.",
                    List.of()
            ),
            new DefaultTemplateDef(
                    "help.contact.security",
                    TextTemplateCategory.HELP_PAGE,
                    "Page Contact — Rappel de sécurité",
                    "Encart de prévention affiché dans la colonne des coordonnées sur /contact.",
                    "Sécurité ReVibe FliP",
                    "Notre équipe ne vous demandera jamais votre code secret de paiement Wave ou Orange Money.",
                    List.of()
            ),
            new DefaultTemplateDef(
                    "help.contact.success",
                    TextTemplateCategory.HELP_PAGE,
                    "Page Contact — Confirmation d'envoi",
                    "Titre et message affichés immédiatement après l'envoi du formulaire de contact.",
                    "Message envoyé avec succès !",
                    "Merci d'avoir contacté ReVibe FliP. Notre équipe a bien reçu votre demande et vous répondra sous 24h ouvrées.",
                    List.of()
            )
    );

    private static final Map<String, DefaultTemplateDef> DEFAULT_MAP = DEFAULT_CATALOG.stream()
            .collect(Collectors.toMap(DefaultTemplateDef::key, d -> d, (a, b) -> a, LinkedHashMap::new));

    private final Map<String, TemplateSnapshot> runtimeCache = new ConcurrentHashMap<>();
    private volatile boolean seeded = false;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void onApplicationReady() {
        ensureSeededInternal();
    }

    @Transactional
    public List<AppTextTemplateDto> getAllTemplates(TextTemplateCategory category) {
        ensureSeededInternal();
        List<AppTextTemplate> items = category != null
                ? templateRepository.findByCategoryOrderByTemplateKeyAsc(category)
                : templateRepository.findAllByOrderByCategoryAscTemplateKeyAsc();
        return items.stream().map(this::toDto).collect(Collectors.toList());
    }

    @Transactional
    public AppTextTemplateDto updateTemplate(String templateKey, UpdateAppTextTemplateRequest request, User admin) {
        ensureSeededInternal();
        AppTextTemplate entity = templateRepository.findByTemplateKey(templateKey)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de texte introuvable : " + templateKey));

        String nextBody = request.getBody() != null ? request.getBody().trim() : "";
        if (nextBody.isBlank()) {
            throw new IllegalArgumentException("Le contenu du modèle ne peut pas être vide.");
        }

        if (entity.getCategory() == TextTemplateCategory.OTP_SMS && !nextBody.contains("{code}")) {
            throw new IllegalArgumentException(
                    "Le modèle SMS OTP doit contenir la variable {code} afin que l'utilisateur reçoive son code."
            );
        }

        String nextTitle = request.getTitle() != null ? request.getTitle().trim() : entity.getTitle();
        if (entity.getCategory() != TextTemplateCategory.OTP_SMS
                && entity.getTitle() != null && !entity.getTitle().isBlank()
                && (nextTitle == null || nextTitle.isBlank())) {
            throw new IllegalArgumentException("Le titre de ce modèle ne peut pas être vide.");
        }

        ensureBaselineVersion(entity);

        int nextVersion = (entity.getCurrentVersion() != null ? entity.getCurrentVersion() : 1) + 1;
        entity.setTitle(nextTitle != null && !nextTitle.isBlank() ? nextTitle : null);
        entity.setBody(nextBody);
        entity.setCurrentVersion(nextVersion);
        entity.setUpdatedBy(admin);
        entity.setUpdatedAt(LocalDateTime.now());
        AppTextTemplate saved = templateRepository.save(entity);

        String summary = request.getChangeSummary() != null && !request.getChangeSummary().isBlank()
                ? request.getChangeSummary().trim()
                : "Modification v" + nextVersion;

        versionRepository.save(AppTextTemplateVersion.builder()
                .template(saved)
                .versionNumber(nextVersion)
                .title(saved.getTitle())
                .body(saved.getBody())
                .changeSummary(summary)
                .createdBy(admin)
                .createdAt(LocalDateTime.now())
                .build());

        runtimeCache.put(saved.getTemplateKey(), new TemplateSnapshot(saved.getTitle(), saved.getBody()));

        adminService.logAdminAction(
                admin,
                "MAINTENANCE_TEXT_TEMPLATE_UPDATE",
                "TEXT_TEMPLATE",
                saved.getTemplateKey(),
                "Mise à jour du modèle '" + saved.getLabel() + "' (" + saved.getTemplateKey() + ") vers v" + nextVersion
        );

        return toDto(saved);
    }

    @Transactional
    public List<AppTextTemplateVersionDto> getTemplateVersions(String templateKey) {
        ensureSeededInternal();
        AppTextTemplate entity = templateRepository.findByTemplateKey(templateKey)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de texte introuvable : " + templateKey));
        ensureBaselineVersion(entity);
        return versionRepository.findByTemplateIdOrderByVersionNumberDesc(entity.getId())
                .stream()
                .map(this::toVersionDto)
                .collect(Collectors.toList());
    }

    @Transactional
    public AppTextTemplateDto restoreTemplateVersion(String templateKey, Integer versionNumber, User admin) {
        ensureSeededInternal();
        AppTextTemplate entity = templateRepository.findByTemplateKey(templateKey)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de texte introuvable : " + templateKey));

        AppTextTemplateVersion target = versionRepository.findByTemplateIdAndVersionNumber(entity.getId(), versionNumber)
                .orElseThrow(() -> new IllegalArgumentException("Version " + versionNumber + " introuvable pour ce modèle."));

        int nextVersion = (entity.getCurrentVersion() != null ? entity.getCurrentVersion() : 1) + 1;
        entity.setTitle(target.getTitle());
        entity.setBody(target.getBody());
        entity.setCurrentVersion(nextVersion);
        entity.setUpdatedBy(admin);
        entity.setUpdatedAt(LocalDateTime.now());
        AppTextTemplate saved = templateRepository.save(entity);

        versionRepository.save(AppTextTemplateVersion.builder()
                .template(saved)
                .versionNumber(nextVersion)
                .title(saved.getTitle())
                .body(saved.getBody())
                .changeSummary("Restauration depuis la version " + versionNumber)
                .createdBy(admin)
                .createdAt(LocalDateTime.now())
                .build());

        runtimeCache.put(saved.getTemplateKey(), new TemplateSnapshot(saved.getTitle(), saved.getBody()));

        adminService.logAdminAction(
                admin,
                "MAINTENANCE_TEXT_TEMPLATE_RESTORE",
                "TEXT_TEMPLATE",
                saved.getTemplateKey(),
                "Restauration du modèle '" + saved.getLabel() + "' vers le contenu de la version " + versionNumber + " (nouvelle v" + nextVersion + ")"
        );

        return toDto(saved);
    }

    public Map<String, HelpTextEntryDto> getPublicHelpTexts() {
        Map<String, HelpTextEntryDto> result = new LinkedHashMap<>();
        for (DefaultTemplateDef def : DEFAULT_CATALOG) {
            if (def.category() == TextTemplateCategory.HELP_PAGE) {
                TemplateSnapshot snap = resolveSnapshot(def.key());
                result.put(def.key(), HelpTextEntryDto.builder()
                        .title(snap.title())
                        .body(snap.body())
                        .build());
            }
        }
        return result;
    }

    public String renderTitle(String templateKey, Map<String, ?> vars) {
        return interpolate(resolveSnapshot(templateKey).title(), vars);
    }

    public String renderBody(String templateKey, Map<String, ?> vars) {
        return interpolate(resolveSnapshot(templateKey).body(), vars);
    }

    public TemplateSnapshot resolveSnapshot(String templateKey) {
        TemplateSnapshot cached = runtimeCache.get(templateKey);
        if (cached != null) {
            return cached;
        }
        Optional<AppTextTemplate> fromDb = templateRepository.findByTemplateKey(templateKey);
        if (fromDb.isPresent()) {
            AppTextTemplate t = fromDb.get();
            TemplateSnapshot snap = new TemplateSnapshot(t.getTitle(), t.getBody());
            runtimeCache.put(templateKey, snap);
            return snap;
        }
        DefaultTemplateDef def = DEFAULT_MAP.get(templateKey);
        if (def != null) {
            return new TemplateSnapshot(def.defaultTitle(), def.defaultBody());
        }
        return new TemplateSnapshot("", "");
    }

    public static String interpolate(String template, Map<String, ?> vars) {
        if (template == null) return "";
        if (vars == null || vars.isEmpty()) return template;
        String result = template;
        for (Map.Entry<String, ?> entry : vars.entrySet()) {
            String placeholder = "{" + entry.getKey() + "}";
            String value = entry.getValue() != null ? String.valueOf(entry.getValue()) : "";
            result = result.replace(placeholder, value);
        }
        return result;
    }

    public void evictCache() {
        runtimeCache.clear();
        seeded = false;
    }

    private synchronized void ensureSeededInternal() {
        if (seeded && templateRepository.count() >= DEFAULT_CATALOG.size()) {
            return;
        }
        for (DefaultTemplateDef def : DEFAULT_CATALOG) {
            Optional<AppTextTemplate> existing = templateRepository.findByTemplateKey(def.key());
            if (existing.isEmpty()) {
                AppTextTemplate created = templateRepository.save(AppTextTemplate.builder()
                        .templateKey(def.key())
                        .category(def.category())
                        .label(def.label())
                        .description(def.description())
                        .title(def.defaultTitle())
                        .body(def.defaultBody())
                        .availableVariables(String.join(",", def.variables()))
                        .currentVersion(1)
                        .createdAt(LocalDateTime.now())
                        .updatedAt(LocalDateTime.now())
                        .build());

                versionRepository.save(AppTextTemplateVersion.builder()
                        .template(created)
                        .versionNumber(1)
                        .title(created.getTitle())
                        .body(created.getBody())
                        .changeSummary("Version initiale par défaut")
                        .createdAt(LocalDateTime.now())
                        .build());

                runtimeCache.put(created.getTemplateKey(), new TemplateSnapshot(created.getTitle(), created.getBody()));
            } else {
                AppTextTemplate t = existing.get();
                runtimeCache.putIfAbsent(t.getTemplateKey(), new TemplateSnapshot(t.getTitle(), t.getBody()));
            }
        }
        seeded = true;
    }

    private void ensureBaselineVersion(AppTextTemplate entity) {
        if (versionRepository.findByTemplateIdOrderByVersionNumberDesc(entity.getId()).isEmpty()) {
            versionRepository.save(AppTextTemplateVersion.builder()
                    .template(entity)
                    .versionNumber(entity.getCurrentVersion() != null ? entity.getCurrentVersion() : 1)
                    .title(entity.getTitle())
                    .body(entity.getBody())
                    .changeSummary("Version initiale")
                    .createdBy(entity.getUpdatedBy())
                    .createdAt(entity.getCreatedAt() != null ? entity.getCreatedAt() : LocalDateTime.now())
                    .build());
        }
    }

    private AppTextTemplateDto toDto(AppTextTemplate entity) {
        List<String> vars = (entity.getAvailableVariables() != null && !entity.getAvailableVariables().isBlank())
                ? Arrays.stream(entity.getAvailableVariables().split(","))
                        .map(String::trim)
                        .filter(s -> !s.isEmpty())
                        .collect(Collectors.toList())
                : List.of();

        return AppTextTemplateDto.builder()
                .id(entity.getId())
                .templateKey(entity.getTemplateKey())
                .category(entity.getCategory())
                .label(entity.getLabel())
                .description(entity.getDescription())
                .title(entity.getTitle())
                .body(entity.getBody())
                .availableVariables(vars)
                .currentVersion(entity.getCurrentVersion())
                .updatedByName(entity.getUpdatedBy() != null ? entity.getUpdatedBy().getFullName() : null)
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

    private AppTextTemplateVersionDto toVersionDto(AppTextTemplateVersion v) {
        return AppTextTemplateVersionDto.builder()
                .id(v.getId())
                .versionNumber(v.getVersionNumber())
                .title(v.getTitle())
                .body(v.getBody())
                .changeSummary(v.getChangeSummary())
                .createdByName(v.getCreatedBy() != null ? v.getCreatedBy().getFullName() : null)
                .createdAt(v.getCreatedAt())
                .build();
    }
}
