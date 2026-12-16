package com.revibeflip.dto;

import com.revibeflip.entity.Conversation;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * Objet de transfert de données (DTO) pour ConversationDto dans l'écosystème ReVibe FliP.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ConversationDto {
    private Long id;
    private Long productId;
    private String productTitle;
    private String productImageUrl;
    private String productPrice;
    private String productCondition;
    private java.util.List<ProductDto> referencedProducts;
    private ChatOfferDto activeOffer;
    private UserDto buyer;
    private UserDto seller;
    private Boolean sellerPhoneUnlocked;
    private String sellerPhone;
    private java.math.BigDecimal phoneUnlockFee;
    private String lastMessagePreview;
    private LocalDateTime lastMessageAt;
    private Long unreadCount;
    private LocalDateTime createdAt;

    public static ConversationDto fromEntity(Conversation c, Long currentUserId, Long unread) {
        return fromEntity(c, currentUserId, unread, false, java.math.BigDecimal.valueOf(500));
    }

    public static ConversationDto fromEntity(
            Conversation c,
            Long currentUserId,
            Long unread,
            boolean sellerPhoneUnlocked,
            java.math.BigDecimal phoneUnlockFee
    ) {
        if (c == null) return null;
        java.util.List<ProductDto> refProds = new java.util.ArrayList<>();
        if (c.getReferencedProducts() != null) {
            for (com.revibeflip.entity.Product p : c.getReferencedProducts()) {
                refProds.add(ProductDto.fromEntity(p));
            }
        }
        boolean viewerIsBuyer = currentUserId != null && c.getBuyer() != null && currentUserId.equals(c.getBuyer().getId());
        boolean viewerIsSeller = currentUserId != null && c.getSeller() != null && currentUserId.equals(c.getSeller().getId());
        boolean exposeSellerPhone = viewerIsSeller || sellerPhoneUnlocked;

        return ConversationDto.builder()
                .id(c.getId())
                .productId(c.getProduct() != null ? c.getProduct().getId() : null)
                .productTitle(c.getProduct() != null ? c.getProduct().getTitle() : null)
                .productImageUrl(c.getProduct() != null ? c.getProduct().getPrimaryImageUrl() : null)
                .productPrice(c.getProduct() != null ? c.getProduct().getPrice() + " " + (c.getProduct().getCountry() != null ? c.getProduct().getCountry().getCurrency() : "FCFA") : null)
                .productCondition(c.getProduct() != null && c.getProduct().getCondition() != null ? c.getProduct().getCondition().name() : null)
                .referencedProducts(refProds)
                .buyer(UserDto.sanitizedForParticipant(c.getBuyer(), viewerIsBuyer))
                .seller(UserDto.sanitizedForParticipant(c.getSeller(), exposeSellerPhone))
                .sellerPhoneUnlocked(exposeSellerPhone)
                .sellerPhone(exposeSellerPhone && c.getSeller() != null ? c.getSeller().getPhone() : null)
                .phoneUnlockFee(phoneUnlockFee != null ? phoneUnlockFee : java.math.BigDecimal.valueOf(500))
                .lastMessagePreview(c.getLastMessagePreview())
                .lastMessageAt(c.getLastMessageAt())
                .unreadCount(unread)
                .createdAt(c.getCreatedAt())
                .build();
    }
}
