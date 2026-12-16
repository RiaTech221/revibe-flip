package com.revibeflip.service;

import com.revibeflip.dto.ContactMaskingDtos.*;
import com.revibeflip.dto.UpdatePlatformStatusRequest;
import com.revibeflip.entity.ContactMaskingEvent;
import com.revibeflip.entity.User;
import com.revibeflip.repository.ContactMaskingEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Bot de détection et masquage automatique des coordonnées (numéros de téléphone,
 * emails, liens WhatsApp/Telegram) envoyées dans les messageries.
 * <p>
 * Le message reste envoyé intégralement avec chaque coordonnée remplacée par « numéro masqué »,
 * et chaque interception est journalisée pour supervision côté Mainteneur.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ContactMaskingBotService {

    public static final String MASK_LABEL = "numéro masqué";

    private static final Pattern KEYCAP_DIGIT_PATTERN = Pattern.compile("([0-9])\uFE0F?\u20E3");
    private static final Pattern LINK_PATTERN = Pattern.compile(
            "(?i)(?:https?://)?(?:wa\\.me|api\\.whatsapp\\.com|chat\\.whatsapp\\.com|t\\.me|telegram\\.me)/\\S+"
    );
    private static final Pattern EMAIL_PATTERN = Pattern.compile(
            "(?i)\\b[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}\\b"
    );
    private static final Pattern INTERNATIONAL_PHONE_PATTERN = Pattern.compile(
            "(?<!\\w)(?:\\+|00)\\s*[1-9](?:[\\s.\\-_/()]*\\d){6,14}(?!\\w)"
    );
    private static final Pattern SENEGAL_PHONE_PATTERN = Pattern.compile(
            "(?<!\\d)(?:7[\\s.\\-_/]*[05678]|3[\\s.\\-_/]*[03])(?:[\\s.\\-_/]*\\d){7}(?!\\d)"
    );
    private static final Pattern GROUPED_PHONE_PATTERN = Pattern.compile(
            "(?<!\\d)(?:0[1-9]|[1-9]\\d)(?:[\\s.\\-_/]+\\d{2,3}){3,4}(?!\\s*(?:fcfa|cfa|xof|€|\\$))(?!\\d)",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern CONTIGUOUS_LONG_DIGITS_PATTERN = Pattern.compile(
            "(?<!\\d)\\d{8,15}(?!\\s*(?:fcfa|cfa|xof))(?!\\d)",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern KEYWORD_PHONE_PATTERN = Pattern.compile(
            "(?i)((?:whatsapp|watsap|wathsapp|wattsap|insta|instagram|snap|snapchat|telegram|tel|tél|téléphone|telephone|num|numéro|numero|appel|appelle|appelez|contact|joindre)\\s*[:=\\-]?\\s*)((?:\\+?\\d[\\s.\\-_/]*){7,15})"
    );

    private final ContactMaskingEventRepository eventRepository;

    @Autowired(required = false)
    private PlatformStatusService platformStatusService;

    @Autowired(required = false)
    private AdminService adminService;

    public record MaskingResult(
            String sanitizedText,
            boolean masked,
            int matchCount,
            String detectionType
    ) {}

    public boolean isBotEnabled() {
        return platformStatusService == null || platformStatusService.isContactMaskingBotEnabled();
    }

    /**
     * Analyse le texte et remplace toute coordonnée détectée par « numéro masqué »,
     * sans bloquer ni rejeter l'envoi du message.
     */
    public MaskingResult sanitizeText(String rawText) {
        if (rawText == null || rawText.isBlank() || !isBotEnabled()) {
            return new MaskingResult(rawText, false, 0, null);
        }

        // Normaliser d'éventuels émojis chiffres (7️⃣7️⃣...) uniquement pour l'analyse
        String normalized = KEYCAP_DIGIT_PATTERN.matcher(rawText).replaceAll("$1");

        Set<String> types = new LinkedHashSet<>();
        int totalMatches = 0;
        String current = normalized;

        // 1. Liens WhatsApp / Telegram
        ReplacementPass linkPass = replaceAllMatches(current, LINK_PATTERN, MASK_LABEL);
        if (linkPass.count() > 0) {
            current = linkPass.text();
            totalMatches += linkPass.count();
            types.add("LINK");
        }

        // 2. Emails
        ReplacementPass emailPass = replaceAllMatches(current, EMAIL_PATTERN, MASK_LABEL);
        if (emailPass.count() > 0) {
            current = emailPass.text();
            totalMatches += emailPass.count();
            types.add("EMAIL");
        }

        // 3. Numéros internationaux (+221..., 00221..., +33...)
        ReplacementPass intlPass = replaceAllMatches(current, INTERNATIONAL_PHONE_PATTERN, MASK_LABEL);
        if (intlPass.count() > 0) {
            current = intlPass.text();
            totalMatches += intlPass.count();
            types.add("PHONE");
        }

        // 4. Numéros locaux sénégalais (77/78/76/70/75/33/30 + 7 chiffres, même espacés)
        ReplacementPass snPass = replaceAllMatches(current, SENEGAL_PHONE_PATTERN, MASK_LABEL);
        if (snPass.count() > 0) {
            current = snPass.text();
            totalMatches += snPass.count();
            types.add("PHONE");
        }

        // 5. Numéros groupés (06 12 34 56 78, etc.)
        ReplacementPass groupedPass = replaceAllMatches(current, GROUPED_PHONE_PATTERN, MASK_LABEL);
        if (groupedPass.count() > 0) {
            current = groupedPass.text();
            totalMatches += groupedPass.count();
            types.add("PHONE");
        }

        // 6. Séquences continues >= 8 chiffres (hors montants FCFA)
        ReplacementPass longPass = replaceAllMatches(current, CONTIGUOUS_LONG_DIGITS_PATTERN, MASK_LABEL);
        if (longPass.count() > 0) {
            current = longPass.text();
            totalMatches += longPass.count();
            types.add("PHONE");
        }

        // 7. Mot-clé de contact suivi de 7+ chiffres
        Matcher kwMatcher = KEYWORD_PHONE_PATTERN.matcher(current);
        StringBuffer kwBuf = new StringBuffer();
        int kwCount = 0;
        while (kwMatcher.find()) {
            kwCount++;
            kwMatcher.appendReplacement(kwBuf, Matcher.quoteReplacement(kwMatcher.group(1) + MASK_LABEL));
        }
        if (kwCount > 0) {
            kwMatcher.appendTail(kwBuf);
            current = kwBuf.toString();
            totalMatches += kwCount;
            types.add("PHONE");
        }

        if (totalMatches == 0) {
            return new MaskingResult(rawText, false, 0, null);
        }

        String detectionType = types.size() > 1 ? "MULTIPLE" : types.iterator().next();
        return new MaskingResult(current, true, totalMatches, detectionType);
    }

    /**
     * Analyse le message, remplace les coordonnées détectées et journalise l'interception en base.
     */
    @Transactional
    public String sanitizeAndRecord(
            String rawText,
            Long conversationId,
            Long messageId,
            User sender,
            User recipient,
            String sourceChannel
    ) {
        MaskingResult result = sanitizeText(rawText);
        if (result.masked() && sender != null) {
            try {
                ContactMaskingEvent event = ContactMaskingEvent.builder()
                        .conversationId(conversationId)
                        .messageId(messageId)
                        .sender(sender)
                        .recipient(recipient)
                        .detectionType(result.detectionType())
                        .matchCount(result.matchCount())
                        .originalExcerpt(truncate(rawText, 500))
                        .maskedContent(truncate(result.sanitizedText(), 500))
                        .sourceChannel(sourceChannel != null ? sourceChannel : "CHAT")
                        .build();
                eventRepository.save(event);
            } catch (Exception ex) {
                log.warn("Impossible d'enregistrer l'événement ContactMaskingEvent: {}", ex.getMessage());
            }
        }
        return result.sanitizedText();
    }

    @Transactional(readOnly = true)
    public ContactBotOverviewDto getMaintainerOverview(String type, String query) {
        boolean enabled = isBotEnabled();
        long total = eventRepository.count();
        long last24h = eventRepository.countByCreatedAtAfter(LocalDateTime.now().minusHours(24));
        long uniqueSenders = eventRepository.countDistinctSenders();

        List<ContactMaskingEvent> events = (type != null && !type.isBlank() && !"ALL".equalsIgnoreCase(type))
                || (query != null && !query.isBlank())
                ? eventRepository.searchRecent(
                        "ALL".equalsIgnoreCase(type) ? null : type,
                        query != null ? query.trim() : null,
                        PageRequest.of(0, 100)
                )
                : eventRepository.findTop100ByOrderByCreatedAtDesc();

        return ContactBotOverviewDto.builder()
                .enabled(enabled)
                .totalEvents(total)
                .eventsLast24h(last24h)
                .uniqueSendersCount(uniqueSenders)
                .recentEvents(events.stream().map(ContactMaskingEventDto::fromEntity).toList())
                .build();
    }

    @Transactional
    public ContactBotOverviewDto setBotEnabled(boolean enabled, User admin) {
        if (platformStatusService != null) {
            platformStatusService.updateStatus(
                    UpdatePlatformStatusRequest.builder().contactMaskingBotEnabled(enabled).build(),
                    admin
            );
        }
        if (adminService != null) {
            adminService.logAdminAction(
                    admin,
                    "MAINTENANCE_CONTACT_BOT_UPDATE",
                    "CONTACT_MASKING_BOT",
                    "GLOBAL",
                    "Bot de masquage des coordonnées dans la messagerie : " + (enabled ? "ACTIVÉ" : "DÉSACTIVÉ")
            );
        }
        return getMaintainerOverview(null, null);
    }

    private record ReplacementPass(String text, int count) {}

    private ReplacementPass replaceAllMatches(String input, Pattern pattern, String replacement) {
        Matcher matcher = pattern.matcher(input);
        StringBuffer sb = new StringBuffer();
        int count = 0;
        while (matcher.find()) {
            count++;
            matcher.appendReplacement(sb, Matcher.quoteReplacement(replacement));
        }
        if (count == 0) {
            return new ReplacementPass(input, 0);
        }
        matcher.appendTail(sb);
        return new ReplacementPass(sb.toString(), count);
    }

    private String truncate(String s, int maxLen) {
        if (s == null) return null;
        return s.length() <= maxLen ? s : s.substring(0, maxLen);
    }
}
