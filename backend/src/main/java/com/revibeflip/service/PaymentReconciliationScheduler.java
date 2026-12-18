package com.revibeflip.service;

import com.revibeflip.entity.Payment;
import com.revibeflip.entity.enums.PaymentStatus;
import com.revibeflip.payment.PaymentGateway;
import com.revibeflip.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Tâches planifiées de vérification des paiements en attente (IPN tardif/perdu)
 * et de réconciliation quotidienne du grand livre.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class PaymentReconciliationScheduler {

    private final PaymentRepository paymentRepository;
    private final PaymentGateway paymentGateway;
    private final PaymentService paymentService;
    private final LedgerService ledgerService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private SystemErrorTracker systemErrorTracker;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private MaintainerAlertService maintainerAlertService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ScheduledTaskTrackerService scheduledTaskTrackerService;

    /**
     * Interroge PayTech toutes les 5 minutes pour les paiements INITIATED depuis plus de 5 minutes.
     */
    @Scheduled(fixedDelay = 300_000)
    @Transactional
    public void pollStalePendingPayments() {
        long start = System.currentTimeMillis();
        LocalDateTime threshold = LocalDateTime.now().minusMinutes(5);
        List<Payment> pendingPayments = paymentRepository.findByStatusAndCreatedAtBefore(PaymentStatus.INITIATED, threshold);
        for (Payment payment : pendingPayments) {
            if (payment.getProviderMode() == com.revibeflip.entity.enums.PaymentProviderMode.WAVE_MANUAL
                    || payment.getPaytechToken() == null
                    || payment.getPaytechToken().isBlank()) {
                continue;
            }
            try {
                PaymentGateway.PaymentStatusResult result = paymentGateway.getPaymentStatus(payment.getPaytechToken());
                if (result.found() && result.status() != null) {
                    String st = result.status().toLowerCase();
                    if ("complete".equals(st) || "completed".equals(st) || "paid".equals(st) || "success".equals(st)) {
                        if (result.amount() == null || result.amount().compareTo(payment.getOrder().getTotalAmount()) == 0) {
                            paymentService.finalizePaidOrder(payment.getOrder(), payment, payment.getPaytechToken());
                        }
                    } else if ("canceled".equals(st) || "cancelled".equals(st) || "failed".equals(st) || "expired".equals(st)) {
                        payment.setStatus(PaymentStatus.FAILED);
                        paymentRepository.save(payment);
                        if (systemErrorTracker != null) {
                            systemErrorTracker.recordError(
                                    SystemErrorTracker.LEVEL_ERROR,
                                    "PAYMENT_FAILED",
                                    "PaymentReconciliationScheduler",
                                    "Paiement échoué ou expiré (" + st + ") pour la commande " + payment.getOrder().getOrderNumber(),
                                    payment.getOrder().getOrderNumber()
                            );
                        }
                        if (maintainerAlertService != null) {
                            maintainerAlertService.recordPaymentFailure(
                                    payment.getOrder().getOrderNumber(),
                                    "Statut PayTech: " + st,
                                    payment.getOrder().getOrderNumber()
                            );
                        }
                    }
                }
            } catch (Exception e) {
                log.warn("Échec de vérification différée PayTech pour commande {}: {}",
                        payment.getOrder().getOrderNumber(), e.getMessage());
                if (systemErrorTracker != null) {
                    systemErrorTracker.recordError(
                            SystemErrorTracker.LEVEL_WARN,
                            "PAYTECH_TIMEOUT",
                            "PaymentReconciliationScheduler",
                            "Vérification PayTech impossible pour commande " + payment.getOrder().getOrderNumber() + ": " + e.getMessage(),
                            payment.getOrder().getOrderNumber()
                    );
                }
                if (maintainerAlertService != null) {
                    maintainerAlertService.recordServiceDown(
                            "PAYTECH",
                            "Vérification PayTech impossible: " + e.getMessage(),
                            payment.getOrder().getOrderNumber()
                    );
                }
            }
        }
        if (scheduledTaskTrackerService != null) {
            scheduledTaskTrackerService.recordRun(
                    ScheduledTaskTrackerService.TASK_PAYMENT_POLLING,
                    "SUCCESS",
                    pendingPayments.size() + " paiement(s) en attente vérifié(s).",
                    System.currentTimeMillis() - start
            );
        }
    }

    /**
     * Réconciliation quotidienne à 02h00 comparant les paiements réussis au grand livre immuable.
     */
    @Scheduled(cron = "0 0 2 * * *")
    @Transactional(readOnly = true)
    public void dailyLedgerReconciliation() {
        long start = System.currentTimeMillis();
        List<Payment> successfulPayments = paymentRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(p -> p.getStatus() == PaymentStatus.SUCCESS || p.getStatus() == PaymentStatus.REFUNDED)
                .toList();

        BigDecimal paymentsTotal = successfulPayments.stream()
                .map(Payment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        Map<String, BigDecimal> balances = ledgerService.getBalancesFromLedger();
        BigDecimal ledgerReceived = balances.getOrDefault("totalReceived", BigDecimal.ZERO);

        if (paymentsTotal.compareTo(ledgerReceived) != 0) {
            log.error("ALERTE RÉCONCILIATION : écart détecté entre paiements ({} XOF) et grand livre ({} XOF).",
                    paymentsTotal, ledgerReceived);
            if (maintainerAlertService != null) {
                maintainerAlertService.recordServiceDown(
                        "LEDGER_RECONCILIATION",
                        "Écart comptable détecté : paiements=" + paymentsTotal + " XOF, grand livre=" + ledgerReceived + " XOF.",
                        null
                );
            }
            if (scheduledTaskTrackerService != null) {
                scheduledTaskTrackerService.recordRun(
                        ScheduledTaskTrackerService.TASK_LEDGER_RECONCILIATION,
                        "FAILED",
                        "Écart détecté : paiements=" + paymentsTotal + " FCFA, grand livre=" + ledgerReceived + " FCFA.",
                        System.currentTimeMillis() - start
                );
            }
        } else {
            log.info("Réconciliation quotidienne OK : {} XOF alignés entre paiements et grand livre.", paymentsTotal);
            if (scheduledTaskTrackerService != null) {
                scheduledTaskTrackerService.recordRun(
                        ScheduledTaskTrackerService.TASK_LEDGER_RECONCILIATION,
                        "SUCCESS",
                        "Grand livre aligné (" + paymentsTotal + " FCFA sur " + successfulPayments.size() + " paiement(s)).",
                        System.currentTimeMillis() - start
                );
            }
        }
    }
}
