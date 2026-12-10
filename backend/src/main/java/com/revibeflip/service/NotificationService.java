package com.revibeflip.service;

import com.revibeflip.dto.NotificationDto;
import com.revibeflip.entity.Notification;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.NotificationType;
import com.revibeflip.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Service d'envoi et de gestion des notifications multi-canaux (in-app, push, WebSocket).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final SimpMessagingTemplate messagingTemplate;

    @Autowired(required = false)
    private AppTextTemplateService appTextTemplateService;

    @Transactional
    public Notification createTemplatedNotification(
            User user,
            String templateKey,
            Map<String, ?> vars,
            String fallbackTitle,
            String fallbackMessage,
            NotificationType type,
            String link
    ) {
        String title = fallbackTitle;
        String message = fallbackMessage;
        if (appTextTemplateService != null) {
            String renderedTitle = appTextTemplateService.renderTitle(templateKey, vars);
            String renderedBody = appTextTemplateService.renderBody(templateKey, vars);
            if (!renderedTitle.isBlank()) {
                title = renderedTitle;
            }
            if (!renderedBody.isBlank()) {
                message = renderedBody;
            }
        } else {
            title = AppTextTemplateService.interpolate(fallbackTitle, vars);
            message = AppTextTemplateService.interpolate(fallbackMessage, vars);
        }
        return createNotification(user, title, message, type, link);
    }

    @Transactional
    public Notification createNotification(User user, String title, String message, NotificationType type, String link) {
        Notification notification = Notification.builder()
                .user(user)
                .title(title)
                .message(message)
                .type(type)
                .link(link)
                .isRead(false)
                .build();

        Notification saved = notificationRepository.save(notification);

        try {
            // Push notification to user channel in real time via WebSocket
            messagingTemplate.convertAndSend("/topic/user." + user.getId() + ".notifications",
                    NotificationDto.fromEntity(saved));
        } catch (Exception e) {
            log.debug("Impossible d'envoyer la notification WebSocket: {}", e.getMessage());
        }

        return saved;
    }

    public List<NotificationDto> getUserNotifications(Long userId) {
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(NotificationDto::fromEntity)
                .collect(Collectors.toList());
    }

    public long getUnreadCount(Long userId) {
        return notificationRepository.countByUserIdAndIsReadFalse(userId);
    }

    @Transactional
    public void markAllAsRead(Long userId) {
        notificationRepository.markAllAsReadForUser(userId);
    }

    /**
     * Marque une notification comme lue en validant son appartenance à l'utilisateur connecté (SEC-04).
     *
     * @param notificationId Identifiant de la notification.
     * @param currentUser    Utilisateur connecté effectuant la requête.
     */
    @Transactional
    public void markAsRead(Long notificationId, User currentUser) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new jakarta.persistence.EntityNotFoundException("Notification non trouvée avec l'id : " + notificationId));

        if (currentUser == null || !notification.getUser().getId().equals(currentUser.getId())) {
            throw new org.springframework.security.access.AccessDeniedException("Accès refusé : vous ne pouvez marquer que vos propres notifications.");
        }

        notification.setIsRead(true);
        notificationRepository.save(notification);
    }

    @Transactional
    public void markAsRead(Long notificationId) {
        notificationRepository.findById(notificationId).ifPresent(n -> {
            n.setIsRead(true);
            notificationRepository.save(n);
        });
    }
}
