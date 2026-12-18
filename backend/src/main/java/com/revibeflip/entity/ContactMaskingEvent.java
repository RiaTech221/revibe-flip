package com.revibeflip.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Journal d'interception du bot de détection et masquage des coordonnées
 * (numéros de téléphone, emails, liens directs) dans la messagerie.
 */
@Entity
@Table(name = "contact_masking_events")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ContactMaskingEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "conversation_id")
    private Long conversationId;

    @Column(name = "message_id")
    private Long messageId;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "recipient_id")
    private User recipient;

    @Column(name = "detection_type", nullable = false, length = 40)
    private String detectionType; // PHONE, EMAIL, LINK, MULTIPLE

    @Column(name = "match_count", nullable = false)
    @Builder.Default
    private Integer matchCount = 1;

    @Column(name = "original_excerpt", length = 500)
    private String originalExcerpt;

    @Column(name = "masked_content", length = 500)
    private String maskedContent;

    @Column(name = "source_channel", nullable = false, length = 30)
    @Builder.Default
    private String sourceChannel = "CHAT";

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
