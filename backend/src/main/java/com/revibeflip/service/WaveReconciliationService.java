package com.revibeflip.service;

import com.revibeflip.dto.finance.FinanceDtos.*;
import com.revibeflip.entity.*;
import com.revibeflip.entity.enums.*;
import com.revibeflip.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Moteur de rapprochement entre les écritures internes RevibeFlip et les opérations Wave Business.
 * Détecte les 6 catégories d'anomalies financières et génère un rapport actionnable.
 */
@Service
@RequiredArgsConstructor
public class WaveReconciliationService {

    private final WaveReconciliationBatchRepository batchRepository;
    private final ReconciliationAnomalyRepository anomalyRepository;
    private final PaymentRepository paymentRepository;
    private final SellerPayoutRepository sellerPayoutRepository;
    private final OrderRepository orderRepository;
    private final PlatformSettingRepository platformSettingRepository;
    private final FinancialJournalService financialJournalService;
    private final AdminService adminService;

    @Transactional
    public ReconciliationBatchDto runReconciliation(RunReconciliationRequest request, User actor) {
        LocalDateTime now = LocalDateTime.now();
        String batchRef = "REC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);

        if (request.getWaveReportedBalance() != null) {
            PlatformSetting setting = platformSettingRepository.findFirstByOrderByIdAsc()
                    .orElseGet(() -> PlatformSetting.builder().build());
            setting.setWaveBusinessReportedBalance(request.getWaveReportedBalance());
            setting.setWaveBalanceUpdatedAt(now);
            setting.setWaveBalanceUpdatedBy(actor.getFullName());
            platformSettingRepository.save(setting);
        }

        BigDecimal appConfirmedTotal = paymentRepository.sumAmountByStatus(PaymentStatus.SUCCESS);

        WaveReconciliationBatch batch = batchRepository.save(WaveReconciliationBatch.builder()
                .batchReference(batchRef)
                .createdById(actor.getId())
                .createdByName(actor.getFullName())
                .periodStart(request.getPeriodStart())
                .periodEnd(request.getPeriodEnd())
                .waveReportedBalance(request.getWaveReportedBalance())
                .appConfirmedPaymentsTotal(appConfirmedTotal)
                .totalWaveLines(request.getLines().size())
                .matchedCount(0)
                .anomalyCount(0)
                .notes(request.getNotes())
                .createdAt(now)
                .build());

        List<Payment> allPayments = paymentRepository.findAllByOrderByCreatedAtDesc();
        Map<String, Payment> paymentByWaveRef = new HashMap<>();
        Map<String, Payment> paymentByOrderNumber = new HashMap<>();
        for (Payment p : allPayments) {
            if (p.getWaveTransactionReference() != null && !p.getWaveTransactionReference().isBlank()) {
                paymentByWaveRef.put(p.getWaveTransactionReference().trim().toUpperCase(Locale.ROOT), p);
            }
            if (p.getOrder() != null && p.getOrder().getOrderNumber() != null) {
                paymentByOrderNumber.put(p.getOrder().getOrderNumber().trim().toUpperCase(Locale.ROOT), p);
            }
        }

        List<SellerPayout> allPayouts = sellerPayoutRepository.findAllByOrderByCreatedAtDesc();
        Map<String, SellerPayout> payoutByWaveRef = new HashMap<>();
        Map<String, SellerPayout> payoutByOrderNumber = new HashMap<>();
        for (SellerPayout sp : allPayouts) {
            if (sp.getWaveTransferReference() != null && !sp.getWaveTransferReference().isBlank()) {
                payoutByWaveRef.put(sp.getWaveTransferReference().trim().toUpperCase(Locale.ROOT), sp);
            }
            if (sp.getOrderNumber() != null) {
                payoutByOrderNumber.put(sp.getOrderNumber().trim().toUpperCase(Locale.ROOT), sp);
            }
        }

        Set<String> waveInboundRefs = new HashSet<>();
        Set<String> waveOutboundRefs = new HashSet<>();
        List<ReconciliationAnomaly> anomalies = new ArrayList<>();
        int matched = 0;

        for (WaveStatementLineRequest line : request.getLines()) {
            String normalizedRef = line.getWaveReference().trim().toUpperCase(Locale.ROOT);
            String orderHint = line.getOrderNumberHint() != null ? line.getOrderNumberHint().trim().toUpperCase(Locale.ROOT) : null;

            if (line.getDirection() == WaveStatementDirection.INBOUND_PAYMENT) {
                waveInboundRefs.add(normalizedRef);

                Payment byRef = paymentByWaveRef.get(normalizedRef);
                Payment byOrder = orderHint != null ? paymentByOrderNumber.get(orderHint) : null;

                if (byRef == null && byOrder == null) {
                    anomalies.add(buildAnomaly(
                            batch, ReconciliationAnomalyType.WAVE_PAYMENT_MISSING_IN_APP, line,
                            null, null, null, null, null, null,
                            "Paiement reçu sur Wave (" + line.getWaveReference() + ", " + line.getAmount() + " FCFA) introuvable dans RevibeFlip."
                    ));
                } else if (byRef != null) {
                    boolean hasIssue = false;
                    if (orderHint != null && byRef.getOrder() != null
                            && !orderHint.equalsIgnoreCase(byRef.getOrder().getOrderNumber())) {
                        hasIssue = true;
                        anomalies.add(buildAnomaly(
                                batch, ReconciliationAnomalyType.WRONG_ORDER_MATCH, line,
                                byRef.getOrder().getId(), byRef.getOrder().getOrderNumber(), byRef.getId(), null,
                                byRef.getAmount(), line.getAmount().subtract(byRef.getAmount()),
                                "Référence Wave " + line.getWaveReference() + " rattachée à la commande "
                                        + byRef.getOrder().getOrderNumber() + " alors que le libellé Wave indique " + orderHint + "."
                        ));
                    }
                    if (line.getAmount().compareTo(byRef.getAmount()) != 0) {
                        hasIssue = true;
                        BigDecimal gap = line.getAmount().subtract(byRef.getAmount());
                        anomalies.add(buildAnomaly(
                                batch, ReconciliationAnomalyType.AMOUNT_MISMATCH, line,
                                byRef.getOrder() != null ? byRef.getOrder().getId() : null,
                                byRef.getOrder() != null ? byRef.getOrder().getOrderNumber() : null,
                                byRef.getId(), null,
                                byRef.getAmount(), gap,
                                "Montant incorrect sur Wave (" + line.getAmount() + " FCFA) vs RevibeFlip ("
                                        + byRef.getAmount() + " FCFA) pour la réf. " + line.getWaveReference() + "."
                        ));
                    }
                    if (!hasIssue) matched++;
                } else {
                    // byOrder found via orderHint, but ref differs from buyer's declared waveTransactionReference
                    String existingRef = byOrder.getWaveTransactionReference();
                    if (existingRef != null && !existingRef.isBlank() && !existingRef.equalsIgnoreCase(normalizedRef)) {
                        anomalies.add(buildAnomaly(
                                batch, ReconciliationAnomalyType.WRONG_ORDER_MATCH, line,
                                byOrder.getOrder().getId(), byOrder.getOrder().getOrderNumber(), byOrder.getId(), null,
                                byOrder.getAmount(), line.getAmount().subtract(byOrder.getAmount()),
                                "Commande " + byOrder.getOrder().getOrderNumber() + " déclare la réf. " + existingRef
                                        + " mais le relevé Wave associe la réf. " + line.getWaveReference() + "."
                        ));
                    } else if (line.getAmount().compareTo(byOrder.getAmount()) != 0) {
                        anomalies.add(buildAnomaly(
                                batch, ReconciliationAnomalyType.AMOUNT_MISMATCH, line,
                                byOrder.getOrder().getId(), byOrder.getOrder().getOrderNumber(), byOrder.getId(), null,
                                byOrder.getAmount(), line.getAmount().subtract(byOrder.getAmount()),
                                "Montant incorrect sur la commande " + byOrder.getOrder().getOrderNumber() + " : Wave "
                                        + line.getAmount() + " FCFA vs attendu " + byOrder.getAmount() + " FCFA."
                        ));
                    } else if (byOrder.getStatus() == PaymentStatus.INITIATED || byOrder.getStatus() == PaymentStatus.REJECTED) {
                        anomalies.add(buildAnomaly(
                                batch, ReconciliationAnomalyType.WAVE_PAYMENT_MISSING_IN_APP, line,
                                byOrder.getOrder().getId(), byOrder.getOrder().getOrderNumber(), byOrder.getId(), null,
                                byOrder.getAmount(), BigDecimal.ZERO,
                                "Paiement reçu sur Wave pour " + byOrder.getOrder().getOrderNumber()
                                        + " mais non encore confirmé ni soumis dans RevibeFlip."
                        ));
                    } else {
                        matched++;
                    }
                }
            } else if (line.getDirection() == WaveStatementDirection.OUTBOUND_PAYOUT) {
                waveOutboundRefs.add(normalizedRef);

                SellerPayout payout = payoutByWaveRef.get(normalizedRef);
                if (payout == null && orderHint != null) {
                    payout = payoutByOrderNumber.get(orderHint);
                }

                if (payout == null) {
                    anomalies.add(buildAnomaly(
                            batch, ReconciliationAnomalyType.PAYOUT_AMOUNT_GAP, line,
                            null, orderHint, null, null,
                            BigDecimal.ZERO, line.getAmount(),
                            "Transfert sortant Wave (" + line.getWaveReference() + ", " + line.getAmount()
                                    + " FCFA) sans demande de reversement correspondante dans RevibeFlip."
                    ));
                } else if (line.getAmount().compareTo(payout.getNetAmount()) != 0) {
                    BigDecimal gap = line.getAmount().subtract(payout.getNetAmount());
                    anomalies.add(buildAnomaly(
                            batch, ReconciliationAnomalyType.PAYOUT_AMOUNT_GAP, line,
                            payout.getOrder() != null ? payout.getOrder().getId() : null,
                            payout.getOrderNumber(), null, payout.getId(),
                            payout.getNetAmount(), gap,
                            "Écart sur reversement " + payout.getOrderNumber() + " : attendu net "
                                    + payout.getNetAmount() + " FCFA vs transféré Wave " + line.getAmount() + " FCFA."
                    ));
                } else {
                    matched++;
                }
            } else {
                // REFUND_OUTBOUND matched minimally
                matched++;
            }
        }

        // Vérifier paiements déclarés dans RevibeFlip mais absents du relevé Wave (si au moins 1 ligne inbound fournie ou période fournie)
        if (!waveInboundRefs.isEmpty()) {
            for (Payment p : allPayments) {
                if (p.getProviderMode() != PaymentProviderMode.WAVE_MANUAL) continue;
                if (p.getStatus() != PaymentStatus.PENDING_VERIFICATION
                        && p.getStatus() != PaymentStatus.FUNDS_VERIFIED
                        && p.getStatus() != PaymentStatus.SUCCESS) continue;
                if (!inPeriod(p.getProofSubmittedAt() != null ? p.getProofSubmittedAt() : p.getCreatedAt(), request.getPeriodStart(), request.getPeriodEnd())) {
                    continue;
                }
                if (p.getWaveTransactionReference() == null || p.getWaveTransactionReference().isBlank()) continue;

                String refKey = p.getWaveTransactionReference().trim().toUpperCase(Locale.ROOT);
                if (!waveInboundRefs.contains(refKey)) {
                    anomalies.add(ReconciliationAnomaly.builder()
                            .batch(batch)
                            .anomalyType(ReconciliationAnomalyType.APP_PAYMENT_MISSING_IN_WAVE)
                            .status(AnomalyStatus.OPEN)
                            .direction(WaveStatementDirection.INBOUND_PAYMENT)
                            .waveReference(p.getWaveTransactionReference())
                            .waveAmount(null)
                            .waveCounterpartyPhone(p.getPayerPhoneNumber())
                            .orderId(p.getOrder() != null ? p.getOrder().getId() : null)
                            .orderNumber(p.getOrder() != null ? p.getOrder().getOrderNumber() : null)
                            .paymentId(p.getId())
                            .expectedAmount(p.getAmount())
                            .amountGap(p.getAmount().negate())
                            .description("Paiement déclaré par l'acheteur (Réf. " + p.getWaveTransactionReference()
                                    + ", " + p.getAmount() + " FCFA) sur "
                                    + (p.getOrder() != null ? p.getOrder().getOrderNumber() : "N/A")
                                    + " non retrouvé sur le relevé Wave.")
                            .createdAt(now)
                            .build());
                }
            }
        }

        // Vérifier reversements enregistrés COMPLETED mais absents du relevé Wave sortant
        if (!waveOutboundRefs.isEmpty()) {
            for (SellerPayout sp : allPayouts) {
                if (sp.getStatus() != PayoutStatus.COMPLETED) continue;
                if (!inPeriod(sp.getTransferDate() != null ? sp.getTransferDate() : sp.getCompletedAt(), request.getPeriodStart(), request.getPeriodEnd())) {
                    continue;
                }
                if (sp.getWaveTransferReference() == null || sp.getWaveTransferReference().isBlank()) continue;

                String refKey = sp.getWaveTransferReference().trim().toUpperCase(Locale.ROOT);
                if (!waveOutboundRefs.contains(refKey)) {
                    anomalies.add(ReconciliationAnomaly.builder()
                            .batch(batch)
                            .anomalyType(ReconciliationAnomalyType.APP_PAYOUT_MISSING_IN_WAVE)
                            .status(AnomalyStatus.OPEN)
                            .direction(WaveStatementDirection.OUTBOUND_PAYOUT)
                            .waveReference(sp.getWaveTransferReference())
                            .waveCounterpartyPhone(sp.getBeneficiaryPhone())
                            .orderId(sp.getOrder() != null ? sp.getOrder().getId() : null)
                            .orderNumber(sp.getOrderNumber())
                            .sellerPayoutId(sp.getId())
                            .expectedAmount(sp.getNetAmount())
                            .amountGap(sp.getNetAmount().negate())
                            .description("Reversement vendeur enregistré (" + sp.getWaveTransferReference()
                                    + ", commande " + sp.getOrderNumber() + ") non retrouvé sur le relevé Wave.")
                            .createdAt(now)
                            .build());
                }
            }
        }

        List<ReconciliationAnomaly> savedAnomalies = anomalyRepository.saveAll(anomalies);
        batch.setMatchedCount(matched);
        batch.setAnomalyCount(savedAnomalies.size());
        WaveReconciliationBatch savedBatch = batchRepository.save(batch);

        adminService.logAdminAction(
                actor,
                "FINANCE_WAVE_RECONCILIATION",
                "RECONCILIATION_BATCH",
                String.valueOf(savedBatch.getId()),
                "Rapprochement Wave " + batchRef + " : " + matched + " correspondance(s), " + savedAnomalies.size() + " anomalie(s)."
        );

        if (!savedAnomalies.isEmpty()) {
            financialJournalService.notifyFinanceAndAdmins(
                    Set.of(Role.ROLE_FINANCIAL_MANAGER, Role.ROLE_ADMIN),
                    NotificationType.RECONCILIATION_ANOMALY,
                    "Anomalie de rapprochement Wave",
                    savedAnomalies.size() + " anomalie(s) détectée(s) lors du rapprochement " + batchRef + ".",
                    "/finance?tab=reconciliation"
            );
        }

        return ReconciliationBatchDto.fromEntity(savedBatch, savedAnomalies);
    }

    @Transactional
    public ReconciliationAnomalyDto resolveAnomaly(Long anomalyId, ResolveAnomalyRequest request, User actor) {
        ReconciliationAnomaly anomaly = anomalyRepository.findById(anomalyId)
                .orElseThrow(() -> new IllegalArgumentException("Anomalie de rapprochement introuvable."));

        anomaly.setStatus(request.getStatus());
        anomaly.setResolutionNotes(request.getResolutionNotes().trim());
        anomaly.setResolvedById(actor.getId());
        anomaly.setResolvedByName(actor.getFullName());
        anomaly.setResolvedAt(LocalDateTime.now());
        ReconciliationAnomaly saved = anomalyRepository.save(anomaly);

        adminService.logAdminAction(
                actor,
                "FINANCE_ANOMALY_RESOLVED",
                "RECONCILIATION_ANOMALY",
                String.valueOf(saved.getId()),
                "Anomalie " + saved.getAnomalyType().name() + " marquée " + saved.getStatus().name() + " : " + saved.getResolutionNotes()
        );

        return ReconciliationAnomalyDto.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public List<ReconciliationBatchDto> getRecentBatches() {
        return batchRepository.findTop20ByOrderByCreatedAtDesc().stream()
                .map(b -> ReconciliationBatchDto.fromEntity(b, anomalyRepository.findByBatchIdOrderByCreatedAtDesc(b.getId())))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<ReconciliationAnomalyDto> getAnomalies(AnomalyStatus status) {
        List<ReconciliationAnomaly> list = status != null
                ? anomalyRepository.findByStatusOrderByCreatedAtDesc(status)
                : anomalyRepository.findAllByOrderByCreatedAtDesc();
        return list.stream().map(ReconciliationAnomalyDto::fromEntity).toList();
    }

    private ReconciliationAnomaly buildAnomaly(
            WaveReconciliationBatch batch,
            ReconciliationAnomalyType type,
            WaveStatementLineRequest line,
            Long orderId,
            String orderNumber,
            Long paymentId,
            Long payoutId,
            BigDecimal expectedAmount,
            BigDecimal amountGap,
            String description
    ) {
        return ReconciliationAnomaly.builder()
                .batch(batch)
                .anomalyType(type)
                .status(AnomalyStatus.OPEN)
                .direction(line.getDirection())
                .waveReference(line.getWaveReference().trim())
                .waveAmount(line.getAmount())
                .waveCounterpartyPhone(line.getCounterpartyPhone())
                .waveTransactionDate(line.getTransactionDate())
                .orderId(orderId)
                .orderNumber(orderNumber)
                .paymentId(paymentId)
                .sellerPayoutId(payoutId)
                .expectedAmount(expectedAmount)
                .amountGap(amountGap)
                .description(description)
                .createdAt(LocalDateTime.now())
                .build();
    }

    private boolean inPeriod(LocalDateTime ts, LocalDateTime start, LocalDateTime end) {
        if (ts == null) return false;
        if (start != null && ts.isBefore(start)) return false;
        if (end != null && ts.isAfter(end)) return false;
        return true;
    }
}
