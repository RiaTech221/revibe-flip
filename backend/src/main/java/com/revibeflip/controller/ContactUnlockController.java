package com.revibeflip.controller;

import com.revibeflip.dto.ApiResponse;
import com.revibeflip.dto.ContactUnlockDtos.*;
import com.revibeflip.entity.User;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.service.ContactUnlockService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/**
 * Contrôleur REST pour le déblocage payant (500 FCFA) du numéro de téléphone vendeur.
 */
@RestController
@RequestMapping("/api/contact-unlock")
@RequiredArgsConstructor
@PreAuthorize("isAuthenticated()")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Déblocage Coordonnées Vendeur", description = "Paiement 500 FCFA pour accéder au numéro de téléphone d'un vendeur")
public class ContactUnlockController {

    private final ContactUnlockService contactUnlockService;
    private final UserRepository userRepository;

    private User resolveUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getName())) {
            throw new AccessDeniedException("Authentification requise.");
        }
        return userRepository.findByIdentifier(authentication.getName())
                .orElseThrow(() -> new AccessDeniedException("Utilisateur non trouvé."));
    }

    @GetMapping("/seller/{sellerId}")
    @Operation(summary = "Vérifier si le numéro du vendeur est déjà débloqué pour l'acheteur connecté")
    public ResponseEntity<ApiResponse<ContactUnlockStatusDto>> getSellerUnlockStatus(
            @PathVariable Long sellerId,
            Authentication authentication
    ) {
        User viewer = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(contactUnlockService.getStatusForSeller(sellerId, viewer)));
    }

    @PostMapping("/initiate")
    @Operation(summary = "Initier le paiement PayTech (500 FCFA) pour débloquer le numéro du vendeur")
    public ResponseEntity<ApiResponse<ContactUnlockInitiationResponse>> initiateUnlock(
            @Valid @RequestBody InitiateContactUnlockRequest request,
            Authentication authentication
    ) {
        User buyer = resolveUser(authentication);
        ContactUnlockInitiationResponse res = contactUnlockService.initiateUnlock(request, buyer);
        String msg = res.isAlreadyUnlocked()
                ? "Le numéro de ce vendeur est déjà débloqué pour votre compte."
                : "Demande de paiement initialisée. Redirection vers PayTech.";
        return ResponseEntity.ok(ApiResponse.ok(res, msg));
    }

    @GetMapping("/verify/{reference}")
    @Operation(summary = "Vérifier auprès de PayTech le statut d'un paiement de déblocage")
    public ResponseEntity<ApiResponse<ContactUnlockStatusDto>> verifyUnlock(
            @PathVariable String reference,
            Authentication authentication
    ) {
        User requester = resolveUser(authentication);
        return ResponseEntity.ok(ApiResponse.ok(contactUnlockService.verifyUnlock(reference, requester)));
    }
}
