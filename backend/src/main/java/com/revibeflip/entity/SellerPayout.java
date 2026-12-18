package com.revibeflip.entity;

import com.revibeflip.entity.enums.PayoutStatus;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Demande et suivi de reversement manuel Wave Business envers un vendeur.
 * La contrainte unique sur order_id empêche tout double versement pour une même commande.
 */
@Entity
@Table(name = "seller_payouts", uniqueConstraints = {
        @UniqueConstraint(name = "uq_seller_payout_order", columnNames = {"order_id"})
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SellerPayout {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", nullable = false, unique = true)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "seller_id", nullable = false)
    private User seller;

    @Column(name = "order_number", nullable = false, length = 64)
    private String orderNumber;

    @Column(name = "sale_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal salePrice;

    @Column(name = "platform_commission", nullable = false, precision = 12, scale = 2)
    private BigDecimal platformCommission;

    @Column(name = "net_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal netAmount;

    @Column(name = "amount_sent", precision = 12, scale = 2)
    private BigDecimal amountSent;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    @Builder.Default
    private PayoutStatus status = PayoutStatus.PENDING;

    @Column(name = "wave_transfer_reference", length = 120)
    private String waveTransferReference;

    @Column(name = "transfer_date")
    private LocalDateTime transferDate;

    @Column(name = "beneficiary_name", nullable = false, length = 150)
    private String beneficiaryName;

    @Column(name = "beneficiary_phone", nullable = false, length = 40)
    private String beneficiaryPhone;

    @Column(name = "proof_image_url", length = 500)
    private String proofImageUrl;

    @Column(name = "operator_user_id")
    private Long operatorUserId;

    @Column(name = "operator_name", length = 150)
    private String operatorName;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "blocked_by_dispute", nullable = false)
    @Builder.Default
    private Boolean blockedByDispute = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "completed_at")
    private LocalDateTime completedAt;
}
