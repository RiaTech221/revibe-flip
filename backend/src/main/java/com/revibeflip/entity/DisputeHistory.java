package com.revibeflip.entity;

import com.revibeflip.entity.enums.DisputeDecisionType;
import com.revibeflip.entity.enums.DisputeStatus;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Journal immuable de toutes les décisions et échanges sur un litige.
 */
@Entity
@Table(name = "dispute_histories")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DisputeHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "dispute_id", nullable = false)
    private Dispute dispute;

    @Enumerated(EnumType.STRING)
    @Column(name = "action_type", nullable = false, length = 40)
    private DisputeDecisionType actionType;

    @Column(name = "actor_user_id")
    private Long actorUserId;

    @Column(name = "actor_name", nullable = false, length = 150)
    private String actorName;

    @Column(name = "actor_role", nullable = false, length = 40)
    private String actorRole;

    @Column(name = "comment", columnDefinition = "TEXT")
    private String comment;

    @Column(name = "attachment_url", length = 500)
    private String attachmentUrl;

    @Enumerated(EnumType.STRING)
    @Column(name = "previous_status", length = 40)
    private DisputeStatus previousStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_status", nullable = false, length = 40)
    private DisputeStatus newStatus;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @PreUpdate
    public void preventModification() {
        throw new UnsupportedOperationException("Historique de litige immuable : modification interdite.");
    }

    @PreRemove
    public void preventDeletion() {
        throw new UnsupportedOperationException("Historique de litige immuable : suppression interdite.");
    }
}
