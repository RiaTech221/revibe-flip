package com.revibeflip.service;

import com.revibeflip.dto.MessageRetentionConfigDto;
import com.revibeflip.dto.MessageRetentionPreviewDto;
import com.revibeflip.dto.UpdateMessageRetentionRequest;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.OrderStatus;
import com.revibeflip.entity.enums.ReportStatus;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Gère la configuration, l'aperçu et la purge quotidienne des anciens messages (US-57).
 * <p>
 * Protège automatiquement toute conversation liée à une commande en cours ou à un
 * signalement non traité ({@link ReportStatus#PENDING}). Journalise les changements de
 * réglage et chaque exécution sans jamais enregistrer le contenu des messages.
 * </p>
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MessageRetentionService {

    public static final int MIN_RETENTION_DAYS = 7;
    public static final int MAX_RETENTION_DAYS = 3650;
    public static final int DEFAULT_RETENTION_DAYS = 90;

    private static final Set<OrderStatus> ACTIVE_ORDER_STATUSES = EnumSet.of(
            OrderStatus.PENDING_PAYMENT,
            OrderStatus.AWAITING_PAYMENT,
            OrderStatus.PAID_ESCROW_LOCKED,
            OrderStatus.SHIPPED,
            OrderStatus.DELIVERED,
            OrderStatus.DISPUTED
    );

    private final PlatformSettingRepository platformSettingRepository;
    private final PlatformStatusService platformStatusService;
    private final MessageRepository messageRepository;
    private final ConversationRepository conversationRepository;
    private final OrderRepository orderRepository;
    private final ReportRepository reportRepository;
    private final AdminActionLogRepository adminActionLogRepository;
    private final UserRepository userRepository;

    public MessageRetentionConfigDto getConfig() {
        PlatformSetting setting = getOrCreateSetting();
        return toConfigDto(setting);
    }

    @Transactional
    public MessageRetentionConfigDto updateConfig(UpdateMessageRetentionRequest request, User admin) {
        if (request == null) {
            throw new IllegalArgumentException("Requête de configuration invalide.");
        }

        PlatformSetting setting = getOrCreateSetting();
        boolean oldEnabled = Boolean.TRUE.equals(setting.getMessageRetentionEnabled());
        int oldDays = setting.getMessageRetentionDays() != null
                ? setting.getMessageRetentionDays()
                : DEFAULT_RETENTION_DAYS;

        boolean newEnabled = request.getEnabled() != null ? request.getEnabled() : oldEnabled;
        int newDays = request.getRetentionDays() != null ? request.getRetentionDays() : oldDays;
        validateRetentionDays(newDays);

        setting.setMessageRetentionEnabled(newEnabled);
        setting.setMessageRetentionDays(newDays);
        setting.setUpdatedBy(admin);
        PlatformSetting saved = platformSettingRepository.save(setting);
        platformStatusService.evictCache();

        if (oldEnabled != newEnabled || oldDays != newDays) {
            adminActionLogRepository.save(AdminActionLog.builder()
                    .admin(admin)
                    .actionType("MESSAGE_RETENTION_UPDATE")
                    .targetType("PLATFORM_SETTING")
                    .targetId(String.valueOf(saved.getId()))
                    .details("enabled: " + oldEnabled + " -> " + newEnabled
                            + ", retentionDays: " + oldDays + " -> " + newDays)
                    .build());
            log.info("MESSAGE_RETENTION_CONFIG_UPDATED actorId={} enabled={} retentionDays={}",
                    admin != null ? admin.getId() : null, newEnabled, newDays);
        }

        return toConfigDto(saved);
    }

    @Transactional(readOnly = true)
    public MessageRetentionPreviewDto previewPurge(Integer requestedDays) {
        PlatformSetting setting = getOrCreateSetting();
        int days = requestedDays != null
                ? requestedDays
                : (setting.getMessageRetentionDays() != null ? setting.getMessageRetentionDays() : DEFAULT_RETENTION_DAYS);
        validateRetentionDays(days);

        LocalDateTime cutoff = LocalDateTime.now().minusDays(days);
        List<Message> oldMessages = messageRepository.findBySentAtBefore(cutoff);
        if (oldMessages.isEmpty()) {
            return MessageRetentionPreviewDto.builder()
                    .retentionDays(days)
                    .eligibleMessageCount(0L)
                    .protectedConversationCount(0L)
                    .build();
        }

        Set<Long> protectedConversationIds = resolveProtectedConversationIds(oldMessages);
        long eligibleCount = oldMessages.stream()
                .filter(m -> m.getConversation() != null && !protectedConversationIds.contains(m.getConversation().getId()))
                .count();

        return MessageRetentionPreviewDto.builder()
                .retentionDays(days)
                .eligibleMessageCount(eligibleCount)
                .protectedConversationCount(protectedConversationIds.size())
                .build();
    }

    /**
     * Exécute la suppression définitive des messages plus anciens que la durée configurée,
     * en préservant toutes les conversations protégées (commande en cours ou signalement non traité).
     */
    @Transactional
    public long purgeExpiredMessages() {
        if (platformStatusService.isMaintenanceMode()) {
            log.info("MESSAGE_RETENTION_PURGE skipped: maintenance mode active.");
            return 0L;
        }

        PlatformSetting setting = getOrCreateSetting();
        if (!Boolean.TRUE.equals(setting.getMessageRetentionEnabled())) {
            return 0L;
        }

        int days = setting.getMessageRetentionDays() != null
                ? setting.getMessageRetentionDays()
                : DEFAULT_RETENTION_DAYS;
        validateRetentionDays(days);

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime cutoff = now.minusDays(days);
        List<Message> oldMessages = messageRepository.findBySentAtBefore(cutoff);

        Set<Long> protectedConversationIds = resolveProtectedConversationIds(oldMessages);
        List<Message> toDelete = oldMessages.stream()
                .filter(m -> m.getConversation() != null && !protectedConversationIds.contains(m.getConversation().getId()))
                .collect(Collectors.toList());

        Set<Long> affectedConversationIds = toDelete.stream()
                .map(m -> m.getConversation().getId())
                .collect(Collectors.toSet());

        if (!toDelete.isEmpty()) {
            messageRepository.deleteAllInBatch(toDelete);
            messageRepository.flush();

            for (Long convId : affectedConversationIds) {
                conversationRepository.findById(convId).ifPresent(conv -> {
                    Optional<Message> latest = messageRepository.findTopByConversationIdOrderBySentAtDescIdDesc(convId);
                    if (latest.isPresent()) {
                        Message m = latest.get();
                        String preview = m.getContent() != null && m.getContent().length() > 120
                                ? m.getContent().substring(0, 120)
                                : m.getContent();
                        conv.setLastMessagePreview(preview);
                        conv.setLastMessageAt(m.getSentAt());
                    } else {
                        conv.setLastMessagePreview(null);
                        conv.setLastMessageAt(null);
                    }
                    conversationRepository.save(conv);
                });
            }
        }

        long deletedCount = toDelete.size();
        setting.setLastMessagePurgeAt(now);
        setting.setLastMessagePurgeCount(deletedCount);
        platformSettingRepository.save(setting);

        log.info("MESSAGE_RETENTION_PURGE date={} retentionDays={} deletedMessages={} protectedConversations={}",
                now, days, deletedCount, protectedConversationIds.size());

        User auditActor = resolveAuditAdmin(setting);
        if (auditActor != null) {
            adminActionLogRepository.save(AdminActionLog.builder()
                    .admin(auditActor)
                    .actionType("MESSAGE_RETENTION_PURGE")
                    .targetType("PLATFORM_SETTING")
                    .targetId(String.valueOf(setting.getId()))
                    .details("date=" + now + ", retentionDays=" + days
                            + ", deletedMessages=" + deletedCount
                            + ", protectedConversations=" + protectedConversationIds.size())
                    .build());
        }

        return deletedCount;
    }

    private Set<Long> resolveProtectedConversationIds(List<Message> candidateMessages) {
        if (candidateMessages.isEmpty()) {
            return Collections.emptySet();
        }

        Map<Long, Conversation> conversationsById = new HashMap<>();
        for (Message m : candidateMessages) {
            if (m.getConversation() != null && m.getConversation().getId() != null) {
                conversationsById.putIfAbsent(m.getConversation().getId(), m.getConversation());
            }
        }
        if (conversationsById.isEmpty()) {
            return Collections.emptySet();
        }

        List<Order> activeOrders = orderRepository.findAll().stream()
                .filter(o -> o.getStatus() != null && ACTIVE_ORDER_STATUSES.contains(o.getStatus()))
                .toList();

        List<Report> pendingReports = reportRepository.findAll().stream()
                .filter(r -> r.getStatus() == ReportStatus.PENDING)
                .toList();

        Set<Long> protectedIds = new HashSet<>();
        for (Conversation conv : conversationsById.values()) {
            if (isConversationProtected(conv, activeOrders, pendingReports)) {
                protectedIds.add(conv.getId());
            }
        }
        return protectedIds;
    }

    private boolean isConversationProtected(Conversation conv, List<Order> activeOrders, List<Report> pendingReports) {
        Long buyerId = conv.getBuyer() != null ? conv.getBuyer().getId() : null;
        Long sellerId = conv.getSeller() != null ? conv.getSeller().getId() : null;

        Set<Long> convProductIds = new HashSet<>();
        if (conv.getProduct() != null && conv.getProduct().getId() != null) {
            convProductIds.add(conv.getProduct().getId());
        }
        if (conv.getReferencedProducts() != null) {
            for (Product p : conv.getReferencedProducts()) {
                if (p != null && p.getId() != null) {
                    convProductIds.add(p.getId());
                }
            }
        }

        for (Order order : activeOrders) {
            Long orderBuyerId = order.getBuyer() != null ? order.getBuyer().getId() : null;
            Long orderSellerId = order.getSeller() != null ? order.getSeller().getId() : null;
            Long orderProductId = order.getProduct() != null ? order.getProduct().getId() : null;

            boolean samePair = buyerId != null && sellerId != null
                    && buyerId.equals(orderBuyerId) && sellerId.equals(orderSellerId);
            boolean sameProduct = orderProductId != null && convProductIds.contains(orderProductId);

            if (samePair || sameProduct) {
                return true;
            }
        }

        for (Report report : pendingReports) {
            Long reportedProductId = report.getReportedProduct() != null ? report.getReportedProduct().getId() : null;
            Long reportedUserId = report.getReportedUser() != null ? report.getReportedUser().getId() : null;

            if (reportedProductId != null && convProductIds.contains(reportedProductId)) {
                return true;
            }
            if (reportedUserId != null && (reportedUserId.equals(buyerId) || reportedUserId.equals(sellerId))) {
                return true;
            }
        }

        return false;
    }

    private void validateRetentionDays(int days) {
        if (days < MIN_RETENTION_DAYS || days > MAX_RETENTION_DAYS) {
            throw new IllegalArgumentException(
                    "La durée de conservation doit être comprise entre "
                            + MIN_RETENTION_DAYS + " et " + MAX_RETENTION_DAYS + " jours.");
        }
    }

    private PlatformSetting getOrCreateSetting() {
        return platformSettingRepository.findFirstByOrderByIdAsc()
                .orElseGet(() -> platformSettingRepository.save(PlatformSetting.builder().build()));
    }

    private User resolveAuditAdmin(PlatformSetting setting) {
        if (setting.getUpdatedBy() != null) {
            return setting.getUpdatedBy();
        }
        return userRepository.findAll().stream()
                .filter(u -> u.getRole() == Role.ROLE_ADMIN)
                .findFirst()
                .orElse(null);
    }

    private MessageRetentionConfigDto toConfigDto(PlatformSetting setting) {
        return MessageRetentionConfigDto.builder()
                .enabled(Boolean.TRUE.equals(setting.getMessageRetentionEnabled()))
                .retentionDays(setting.getMessageRetentionDays() != null
                        ? setting.getMessageRetentionDays()
                        : DEFAULT_RETENTION_DAYS)
                .minDays(MIN_RETENTION_DAYS)
                .maxDays(MAX_RETENTION_DAYS)
                .lastPurgeAt(setting.getLastMessagePurgeAt())
                .lastPurgeDeletedCount(setting.getLastMessagePurgeCount())
                .build();
    }
}
