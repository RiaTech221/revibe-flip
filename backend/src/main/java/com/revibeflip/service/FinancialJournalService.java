package com.revibeflip.service;

import com.revibeflip.dto.finance.FinanceDtos.CreateCorrectionOperationRequest;
import com.revibeflip.dto.finance.FinanceDtos.FinancialOperationDto;
import com.revibeflip.entity.FinancialOperation;
import com.revibeflip.entity.Order;
import com.revibeflip.entity.Payment;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.FinancialOperationType;
import com.revibeflip.entity.enums.NotificationType;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.repository.FinancialOperationRepository;
import com.revibeflip.repository.OrderRepository;
import com.revibeflip.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Service gérant le journal financier complet immuable et les notifications ciblées finance/admin.
 */
@Service
@RequiredArgsConstructor
public class FinancialJournalService {

    private final FinancialOperationRepository financialOperationRepository;
    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final NotificationService notificationService;
    private final AdminService adminService;

    @Transactional
    public FinancialOperation recordOperation(
            FinancialOperationType type,
            BigDecimal amount,
            Order order,
            Payment payment,
            User actor,
            String status,
            String waveReference,
            String description,
            String justification,
            Long correctsOperationId
    ) {
        String prefix = switch (type) {
            case PAYMENT_SUBMITTED -> "SUB";
            case PAYMENT_FUNDS_VERIFIED -> "FVER";
            case PAYMENT_CONFIRMED -> "PAY";
            case PAYMENT_REJECTED -> "REJ";
            case PAYMENT_INFO_REQUESTED -> "INF";
            case PLATFORM_COMMISSION -> "COM";
            case VALIDATION_FEE -> "VAL";
            case PAYOUT_REQUESTED -> "PREQ";
            case PAYOUT_COMPLETED -> "POUT";
            case DISPUTE_OPENED -> "DISP";
            case DISPUTE_DECISION -> "ARBT";
            case REFUND_AUTHORIZED -> "RAUT";
            case REFUND_PREPARED -> "RPRP";
            case REFUND_COMPLETED -> "REMB";
            case CORRECTION -> "CORR";
        };
        String ref = "FIN-" + prefix + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);

        FinancialOperation op = FinancialOperation.builder()
                .operationReference(ref)
                .operationType(type)
                .amount(amount != null ? amount : BigDecimal.ZERO)
                .orderId(order != null ? order.getId() : null)
                .orderNumber(order != null ? order.getOrderNumber() : null)
                .paymentId(payment != null ? payment.getId() : null)
                .buyerId(order != null && order.getBuyer() != null ? order.getBuyer().getId() : null)
                .buyerName(order != null && order.getBuyer() != null ? order.getBuyer().getFullName() : null)
                .sellerId(order != null && order.getSeller() != null ? order.getSeller().getId() : null)
                .sellerName(order != null && order.getSeller() != null ? order.getSeller().getFullName() : null)
                .actorUserId(actor != null ? actor.getId() : null)
                .actorName(actor != null ? actor.getFullName() : "Système RevibeFlip")
                .actorRole(actor != null && actor.getRole() != null ? actor.getRole().name() : "SYSTEM")
                .status(status != null ? status : "RECORDED")
                .waveReference(waveReference)
                .correctsOperationId(correctsOperationId)
                .justification(justification)
                .description(description)
                .createdAt(LocalDateTime.now())
                .build();

        return financialOperationRepository.save(op);
    }

    @Transactional
    public FinancialOperationDto createCorrection(CreateCorrectionOperationRequest request, User actor) {
        if (request.getJustification() == null || request.getJustification().isBlank()) {
            throw new IllegalArgumentException("Une justification écrite est obligatoire pour toute opération corrective.");
        }

        Order linkedOrder = null;
        if (request.getOrderNumber() != null && !request.getOrderNumber().isBlank()) {
            linkedOrder = orderRepository.findByOrderNumber(request.getOrderNumber().trim()).orElse(null);
        }

        if (request.getCorrectsOperationId() != null) {
            FinancialOperation targetOp = financialOperationRepository.findById(request.getCorrectsOperationId())
                    .orElseThrow(() -> new IllegalArgumentException("Opération financière d'origine introuvable : " + request.getCorrectsOperationId()));
            if (linkedOrder == null && targetOp.getOrderId() != null) {
                linkedOrder = orderRepository.findById(targetOp.getOrderId()).orElse(null);
            }
        }

        String desc = (request.getDescription() != null && !request.getDescription().isBlank())
                ? request.getDescription().trim()
                : "Opération corrective sur écriture financière";

        FinancialOperation saved = recordOperation(
                FinancialOperationType.CORRECTION,
                request.getAmount(),
                linkedOrder,
                null,
                actor,
                "CORRECTED",
                request.getWaveReference(),
                desc,
                request.getJustification().trim(),
                request.getCorrectsOperationId()
        );

        adminService.logAdminAction(
                actor,
                "FINANCE_JOURNAL_CORRECTION",
                "FINANCIAL_OPERATION",
                String.valueOf(saved.getId()),
                "Écriture corrective créée (" + saved.getOperationReference() + ") : " + request.getJustification().trim()
        );

        return FinancialOperationDto.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public Page<FinancialOperationDto> searchOperations(FinancialOperationType type, String query, Pageable pageable) {
        String cleanQuery = (query != null && !query.isBlank()) ? query.trim() : null;
        return financialOperationRepository.searchOperations(type, cleanQuery, pageable)
                .map(FinancialOperationDto::fromEntity);
    }

    @Transactional(readOnly = true)
    public byte[] exportOperationsCsv() {
        List<FinancialOperation> ops = financialOperationRepository.searchOperations(null, null, Pageable.unpaged()).getContent();
        StringBuilder sb = new StringBuilder();
        sb.append("ID;Reference;Nature;Statut;Montant FCFA;Commande;Acheteur;Vendeur;Reference Wave;Operateur;Justification;Date\n");
        for (FinancialOperation op : ops) {
            sb.append(op.getId()).append(';')
                    .append(safeCsv(op.getOperationReference())).append(';')
                    .append(safeCsv(op.getOperationType().getLabel())).append(';')
                    .append(safeCsv(op.getStatus())).append(';')
                    .append(op.getAmount() != null ? op.getAmount().toPlainString() : "0").append(';')
                    .append(safeCsv(op.getOrderNumber())).append(';')
                    .append(safeCsv(op.getBuyerName())).append(';')
                    .append(safeCsv(op.getSellerName())).append(';')
                    .append(safeCsv(op.getWaveReference())).append(';')
                    .append(safeCsv(op.getActorName())).append(';')
                    .append(safeCsv(op.getJustification())).append(';')
                    .append(op.getCreatedAt()).append('\n');
        }
        return ("\uFEFF" + sb).getBytes(StandardCharsets.UTF_8);
    }

    public void notifyFinanceAndAdmins(
            Set<Role> targetRoles,
            NotificationType type,
            String title,
            String message,
            String link
    ) {
        List<User> recipients = userRepository.findByRoleIn(targetRoles);
        for (User recipient : recipients) {
            if (Boolean.TRUE.equals(recipient.getIsSuspended())) {
                continue;
            }
            notificationService.createNotification(recipient, title, message, type, link);
        }
    }

    private String safeCsv(String input) {
        if (input == null) return "";
        String cleaned = input.replace('\n', ' ').replace('\r', ' ');
        if (!cleaned.isEmpty()) {
            char first = cleaned.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t') {
                cleaned = "'" + cleaned;
            }
        }
        return "\"" + cleaned.replace("\"", "\"\"") + "\"";
    }
}
