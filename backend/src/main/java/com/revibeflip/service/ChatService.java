package com.revibeflip.service;

import com.revibeflip.dto.ChatOfferDto;
import com.revibeflip.dto.ConversationDto;
import com.revibeflip.dto.MessageDto;
import com.revibeflip.dto.SendMessageRequest;
import com.revibeflip.dto.StartConversationRequest;
import com.revibeflip.entity.ChatOffer;
import com.revibeflip.entity.Conversation;
import com.revibeflip.entity.Message;
import com.revibeflip.entity.Product;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.MessageType;
import com.revibeflip.entity.enums.NotificationType;
import com.revibeflip.entity.enums.OfferStatus;
import com.revibeflip.repository.ChatOfferRepository;
import com.revibeflip.repository.ConversationRepository;
import com.revibeflip.repository.MessageRepository;
import com.revibeflip.repository.ProductRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Service métier de messagerie instantanée en temps réel et archivage des conversations.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ChatService {

    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final ProductRepository productRepository;
    private final ChatOfferRepository chatOfferRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final NotificationService notificationService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private FeatureGuard featureGuard;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ContactUnlockService contactUnlockService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ContactMaskingBotService contactMaskingBotService;

    public List<ConversationDto> getUserConversations(Long userId) {
        java.util.Set<Long> unlockedSellers = contactUnlockService != null
                ? contactUnlockService.getUnlockedSellerIdsForBuyer(userId)
                : java.util.Collections.emptySet();
        java.math.BigDecimal unlockFee = contactUnlockService != null
                ? contactUnlockService.getFeeAmount()
                : java.math.BigDecimal.valueOf(500);

        return conversationRepository.findByUser(userId).stream()
                .map(c -> {
                    long unread = messageRepository.countByConversationIdAndSenderIdNotAndIsReadFalse(c.getId(), userId);
                    boolean sellerUnlocked = c.getSeller() != null && (
                            c.getSeller().getId().equals(userId) || unlockedSellers.contains(c.getSeller().getId())
                    );
                    ConversationDto dto = ConversationDto.fromEntity(c, userId, unread, sellerUnlocked, unlockFee);
                    chatOfferRepository.findFirstByConversationIdAndStatusOrderByCreatedAtDesc(c.getId(), OfferStatus.OFFER_SENT)
                            .or(() -> chatOfferRepository.findFirstByConversationIdAndStatusOrderByCreatedAtDesc(c.getId(), OfferStatus.OFFER_ACCEPTED))
                            .ifPresent(o -> dto.setActiveOffer(ChatOfferDto.fromEntity(o)));
                    return dto;
                })
                .collect(Collectors.toList());
    }

    @Transactional
    public List<MessageDto> getConversationMessages(Long conversationId, User currentUser) {
        Conversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new IllegalArgumentException("Conversation non trouvée."));

        boolean isBuyer = conversation.getBuyer().getId().equals(currentUser.getId());
        boolean isSeller = conversation.getSeller().getId().equals(currentUser.getId());

        if (!isBuyer && !isSeller && !"ROLE_ADMIN".equals(currentUser.getRole().name())) {
            throw new org.springframework.security.access.AccessDeniedException("Accès refusé à cette conversation.");
        }

        // Mark incoming messages as read & notify sender in real time
        int markedCount = messageRepository.markAsReadForUser(conversationId, currentUser.getId());
        if (markedCount > 0) {
            broadcastReadReceipt(conversationId, currentUser.getId());
        }

        return messageRepository.findByConversationIdOrderBySentAtAsc(conversationId)
                .stream()
                .map(MessageDto::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional
    public int markConversationAsRead(Long conversationId, User currentUser) {
        Conversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new IllegalArgumentException("Conversation non trouvée."));

        boolean isBuyer = conversation.getBuyer().getId().equals(currentUser.getId());
        boolean isSeller = conversation.getSeller().getId().equals(currentUser.getId());

        if (!isBuyer && !isSeller && !"ROLE_ADMIN".equals(currentUser.getRole().name())) {
            throw new org.springframework.security.access.AccessDeniedException("Accès refusé à cette conversation.");
        }

        int markedCount = messageRepository.markAsReadForUser(conversationId, currentUser.getId());
        if (markedCount > 0) {
            broadcastReadReceipt(conversationId, currentUser.getId());
        }
        return markedCount;
    }

    public long getTotalUnreadCount(Long userId) {
        return messageRepository.countTotalUnreadForUser(userId);
    }

    private void broadcastReadReceipt(Long conversationId, Long readerId) {
        try {
            messagingTemplate.convertAndSend(
                    "/topic/conversations/" + conversationId + "/read",
                    Map.of("conversationId", conversationId, "readerId", readerId)
            );
        } catch (Exception e) {
            log.debug("Erreur envoi accusé de lecture WebSocket: {}", e.getMessage());
        }
    }

    @Transactional
    public ConversationDto startConversation(StartConversationRequest request, User buyer) {
        if (featureGuard != null) featureGuard.assertEnabled(com.revibeflip.entity.enums.PlatformFeature.MESSAGING);
        if (Boolean.TRUE.equals(buyer.getIsSuspended())) {
            throw new IllegalStateException("Votre compte est actuellement suspendu. La messagerie est désactivée.");
        }

        Long primaryProductId = request.getProductId();
        if (primaryProductId == null && request.getProductIds() != null && !request.getProductIds().isEmpty()) {
            primaryProductId = request.getProductIds().get(0);
        }

        if (primaryProductId == null) {
            throw new IllegalArgumentException("Un article doit être spécifié pour démarrer la conversation.");
        }

        Product product = productRepository.findById(primaryProductId)
                .orElseThrow(() -> new IllegalArgumentException("Article non trouvé."));

        if (product.getSeller().getId().equals(buyer.getId())) {
            throw new IllegalArgumentException("Vous ne pouvez pas démarrer une conversation sur votre propre article.");
        }

        // US-14 : Un seul fil par vendeur, avec reprise de l'historique existant
        List<Conversation> existingBetweenUsers = conversationRepository.findByUsers(buyer.getId(), product.getSeller().getId());
        Conversation conversation = !existingBetweenUsers.isEmpty()
                ? existingBetweenUsers.get(0)
                : Conversation.builder()
                        .product(product)
                        .buyer(buyer)
                        .seller(product.getSeller())
                        .build();

        boolean isNew = (conversation.getId() == null);
        conversation.setProduct(product);

        // Référencer tous les articles du panier ou ajouter le produit consulté s'il n'y est pas encore
        if (request.getProductIds() != null && !request.getProductIds().isEmpty()) {
            List<Product> refList = productRepository.findAllById(request.getProductIds());
            conversation.setReferencedProducts(refList);
        } else {
            if (conversation.getReferencedProducts() == null) {
                conversation.setReferencedProducts(new ArrayList<>());
            }
            Long targetId = product.getId();
            boolean alreadyReferenced = conversation.getReferencedProducts().stream()
                    .anyMatch(p -> p.getId() != null && p.getId().equals(targetId));
            if (!alreadyReferenced) {
                conversation.getReferencedProducts().add(product);
            }
        }

        String messageContent = request.getInitialMessage();
        if (messageContent == null || messageContent.trim().isBlank()) {
            messageContent = "Je suis intéressé";
        } else {
            messageContent = messageContent.trim();
        }
        String rawInitialMessage = messageContent;
        if (contactMaskingBotService != null) {
            messageContent = contactMaskingBotService.sanitizeText(messageContent).sanitizedText();
        }

        boolean shouldInsertProductMessage = isNew || messageRepository
                .findTopByConversationIdOrderBySentAtDescIdDesc(conversation.getId())
                .map(lastMsg -> lastMsg.getProductId() == null || !lastMsg.getProductId().equals(product.getId()))
                .orElse(true);

        if (shouldInsertProductMessage) {
            conversation.setLastMessagePreview(messageContent);
            conversation.setLastMessageAt(LocalDateTime.now());
        }
        Conversation savedConversation = conversationRepository.save(conversation);

        // Insérer automatiquement la carte produit (photo, nom) et le message « Je suis intéressé »
        if (shouldInsertProductMessage) {
            String productImage = product.getPrimaryImageUrl();
            Message message = Message.builder()
                    .conversation(savedConversation)
                    .sender(buyer)
                    .content(messageContent)
                    .messageType(MessageType.TEXT)
                    .imageUrl(productImage)
                    .productId(product.getId())
                    .productTitle(product.getTitle())
                    .productImageUrl(productImage)
                    .isRead(false)
                    .build();
            Message savedMsg = messageRepository.save(message);
            if (contactMaskingBotService != null && !rawInitialMessage.equals(messageContent)) {
                contactMaskingBotService.sanitizeAndRecord(
                        rawInitialMessage,
                        savedConversation.getId(),
                        savedMsg.getId(),
                        buyer,
                        product.getSeller(),
                        "CHAT"
                );
            }

            // Notifier le vendeur
            notificationService.createTemplatedNotification(
                    product.getSeller(),
                    "notif.chat.first_message",
                    Map.of(
                            "senderName", buyer.getFullName(),
                            "productTitle", product.getTitle(),
                            "message", messageContent
                    ),
                    "Nouveau message de {senderName}",
                    "{productTitle} — {message}",
                    NotificationType.NEW_MESSAGE,
                    "/messages/" + savedConversation.getId()
            );
        }

        boolean sellerPhoneUnlocked = contactUnlockService != null
                && contactUnlockService.isSellerPhoneUnlockedForBuyer(buyer.getId(), product.getSeller().getId());
        java.math.BigDecimal unlockFee = contactUnlockService != null
                ? contactUnlockService.getFeeAmount()
                : java.math.BigDecimal.valueOf(500);
        ConversationDto dto = ConversationDto.fromEntity(savedConversation, buyer.getId(), 0L, sellerPhoneUnlocked, unlockFee);
        chatOfferRepository.findFirstByConversationIdAndStatusOrderByCreatedAtDesc(savedConversation.getId(), OfferStatus.OFFER_SENT)
                .ifPresent(o -> dto.setActiveOffer(ChatOfferDto.fromEntity(o)));
        return dto;
    }

    @Transactional
    public MessageDto sendMessage(SendMessageRequest request, User sender) {
        if (featureGuard != null) featureGuard.assertEnabled(com.revibeflip.entity.enums.PlatformFeature.MESSAGING);
        if (Boolean.TRUE.equals(sender.getIsSuspended())) {
            throw new IllegalStateException("Votre compte est actuellement suspendu. La messagerie est désactivée.");
        }

        Conversation conversation = conversationRepository.findById(request.getConversationId())
                .orElseThrow(() -> new IllegalArgumentException("Conversation non trouvée."));

        boolean isBuyer = conversation.getBuyer().getId().equals(sender.getId());
        boolean isSeller = conversation.getSeller().getId().equals(sender.getId());

        if (!isBuyer && !isSeller) {
            throw new org.springframework.security.access.AccessDeniedException("Non autorisé à envoyer un message ici.");
        }

        String textContent = request.getContent() != null ? request.getContent().trim() : "";
        String imageUrl = request.getImageUrl() != null ? request.getImageUrl().trim() : null;

        MessageType type = MessageType.TEXT;
        if (imageUrl != null && !imageUrl.isBlank()) {
            if (!com.revibeflip.security.SafeMediaService.isAllowedImageUrl(imageUrl)) {
                throw new IllegalArgumentException("URL d'image non autorisée dans la messagerie.");
            }
            type = MessageType.IMAGE;
            if (textContent.isBlank()) {
                textContent = "[Photo de détail]";
            }
        }

        if (textContent.isBlank() && imageUrl == null) {
            throw new IllegalArgumentException("Le message ne peut pas être vide.");
        }

        User recipient = isBuyer ? conversation.getSeller() : conversation.getBuyer();
        String rawTextContent = textContent;
        if (contactMaskingBotService != null && !textContent.isBlank()) {
            textContent = contactMaskingBotService.sanitizeText(textContent).sanitizedText();
        }

        Message message = Message.builder()
                .conversation(conversation)
                .sender(sender)
                .content(textContent)
                .messageType(type)
                .imageUrl(imageUrl)
                .isRead(false)
                .build();

        Message saved = messageRepository.save(message);

        if (contactMaskingBotService != null && !rawTextContent.equals(textContent)) {
            contactMaskingBotService.sanitizeAndRecord(
                    rawTextContent,
                    conversation.getId(),
                    saved.getId(),
                    sender,
                    recipient,
                    "CHAT"
            );
        }

        // Mettre à jour l'aperçu de la conversation
        conversation.setLastMessagePreview(textContent);
        conversation.setLastMessageAt(LocalDateTime.now());
        conversationRepository.save(conversation);

        MessageDto dto = MessageDto.fromEntity(saved);

        // Diffusion WebSocket temps réel sur le canal unifié
        try {
            messagingTemplate.convertAndSend("/topic/conversations/" + conversation.getId(), dto);
        } catch (Exception e) {
            log.debug("Erreur envoi message WebSocket: {}", e.getMessage());
        }

        // Notifier le destinataire
        notificationService.createTemplatedNotification(
                recipient,
                "notif.chat.message",
                Map.of(
                        "senderName", sender.getFullName(),
                        "message", textContent
                ),
                "Message de {senderName}",
                "{message}",
                NotificationType.NEW_MESSAGE,
                "/messages/" + conversation.getId()
        );

        return dto;
    }
}
