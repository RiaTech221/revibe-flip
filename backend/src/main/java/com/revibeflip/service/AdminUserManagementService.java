package com.revibeflip.service;

import com.revibeflip.dto.AdminCreateUserRequest;
import com.revibeflip.dto.AdminUpdateUserRequest;
import com.revibeflip.dto.UserDto;
import com.revibeflip.entity.Country;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.AccountStatus;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.repository.CartItemRepository;
import com.revibeflip.repository.CartRepository;
import com.revibeflip.repository.CountryRepository;
import com.revibeflip.repository.NotificationRepository;
import com.revibeflip.repository.OrderRepository;
import com.revibeflip.repository.ProductRepository;
import com.revibeflip.repository.RefreshTokenRepository;
import com.revibeflip.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;

/**
 * Service dédié aux opérations CRUD administrateur sur les membres (création, édition, suppression).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AdminUserManagementService {

    private final UserRepository userRepository;
    private final CountryRepository countryRepository;
    private final ProductRepository productRepository;
    private final OrderRepository orderRepository;
    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final NotificationRepository notificationRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final RefreshTokenService refreshTokenService;
    private final PasswordEncoder passwordEncoder;
    private final AdminService adminService;

    @Transactional
    public UserDto createUser(AdminCreateUserRequest request, User admin) {
        String cleanPhone = normalizePhone(request.getPhone());
        if (cleanPhone.isBlank()) {
            throw new IllegalArgumentException("Le numéro de téléphone est obligatoire.");
        }
        if (userRepository.existsByPhone(cleanPhone)) {
            throw new IllegalArgumentException("Un compte existe déjà avec ce numéro de téléphone : " + cleanPhone);
        }

        String cleanEmail = normalizeEmail(request.getEmail());
        if (cleanEmail != null && userRepository.existsByEmail(cleanEmail)) {
            throw new IllegalArgumentException("Cette adresse e-mail est déjà utilisée : " + cleanEmail);
        }

        validatePasswordStrength(request.getPassword());

        Role role = resolveAssignableRole(request.getRole());
        String countryCode = (request.getCountryCode() != null && !request.getCountryCode().isBlank())
                ? request.getCountryCode().trim().toUpperCase()
                : "SN";
        Country country = countryRepository.findByCode(countryCode)
                .orElseGet(() -> countryRepository.findByCode("SN").orElse(null));

        String city = (request.getCity() != null && !request.getCity().isBlank())
                ? request.getCity().trim()
                : "Dakar";

        User user = User.builder()
                .firstName(request.getFirstName().trim())
                .lastName(request.getLastName().trim())
                .phone(cleanPhone)
                .email(cleanEmail)
                .password(passwordEncoder.encode(request.getPassword()))
                .role(role)
                .status(AccountStatus.ACTIVE)
                .country(country)
                .city(city)
                .address(request.getAddress() != null && !request.getAddress().isBlank() ? request.getAddress().trim() : null)
                .isVerified(true)
                .isSuspended(false)
                .mustChangePassword(false)
                .trustScore(100.0)
                .rating(5.0)
                .reviewCount(0)
                .build();

        User saved = userRepository.save(user);
        adminService.invalidateDashboardCache();

        adminService.logAdminAction(
                admin,
                "USER_CREATE",
                "USER",
                String.valueOf(saved.getId()),
                "Création manuelle du membre : " + saved.getFullName() + " (" + saved.getPhone() + ", " + role.name() + ")"
        );

        return UserDto.fromEntity(saved);
    }

    @Transactional
    public UserDto updateUser(Long userId, AdminUpdateUserRequest request, User admin) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Membre introuvable avec l'identifiant : " + userId));

        String cleanPhone = normalizePhone(request.getPhone());
        if (!cleanPhone.equals(target.getPhone()) && userRepository.existsByPhone(cleanPhone)) {
            throw new IllegalArgumentException("Un compte existe déjà avec ce numéro de téléphone : " + cleanPhone);
        }

        String cleanEmail = normalizeEmail(request.getEmail());
        if (cleanEmail != null && !cleanEmail.equalsIgnoreCase(target.getEmail() != null ? target.getEmail() : "")
                && userRepository.existsByEmail(cleanEmail)) {
            throw new IllegalArgumentException("Cette adresse e-mail est déjà utilisée : " + cleanEmail);
        }

        Role previousRole = target.getRole();
        Role nextRole = request.getRole() != null ? resolveAssignableRole(request.getRole()) : previousRole;

        if (admin != null && admin.getId() != null && admin.getId().equals(userId) && !Role.ROLE_ADMIN.equals(nextRole)) {
            throw new IllegalArgumentException("Action interdite : vous ne pouvez pas retirer votre propre rôle administrateur.");
        }
        if (Role.ROLE_ADMIN.equals(previousRole) && !Role.ROLE_ADMIN.equals(nextRole) && userRepository.countActiveAdmins() <= 1) {
            throw new IllegalStateException("Action interdite : impossible de rétrograder le dernier administrateur actif.");
        }

        target.setFirstName(request.getFirstName().trim());
        target.setLastName(request.getLastName().trim());
        target.setPhone(cleanPhone);
        target.setEmail(cleanEmail);
        target.setRole(nextRole);

        if (request.getCity() != null) {
            target.setCity(request.getCity().trim());
        }
        if (request.getAddress() != null) {
            target.setAddress(request.getAddress().trim().isEmpty() ? null : request.getAddress().trim());
        }
        if (request.getCountryCode() != null && !request.getCountryCode().isBlank()) {
            countryRepository.findByCode(request.getCountryCode().trim().toUpperCase())
                    .ifPresent(target::setCountry);
        }

        if (!Role.ROLE_COLLABORATOR.equals(nextRole) && target.getAdminPermissions() != null) {
            target.getAdminPermissions().clear();
        }

        boolean shouldRevokeTokens = previousRole != nextRole
                && (Role.ROLE_USER.equals(nextRole) || (Role.ROLE_ADMIN.equals(previousRole) && !Role.ROLE_ADMIN.equals(nextRole)));

        if (request.getPassword() != null && !request.getPassword().isBlank()) {
            validatePasswordStrength(request.getPassword());
            target.setPassword(passwordEncoder.encode(request.getPassword()));
            target.setMustChangePassword(false);
            shouldRevokeTokens = true;
        }

        User saved = userRepository.save(target);
        if (shouldRevokeTokens && refreshTokenService != null) {
            refreshTokenService.revokeAllForUser(saved);
        }

        adminService.logAdminAction(
                admin,
                "USER_UPDATE",
                "USER",
                String.valueOf(saved.getId()),
                "Modification du membre : " + saved.getFullName() + " (" + saved.getPhone() + ")"
        );

        return UserDto.fromEntity(saved);
    }

    @Transactional
    public void deleteUser(Long userId, User admin) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Membre introuvable avec l'identifiant : " + userId));

        if (admin != null && admin.getId() != null && admin.getId().equals(userId)) {
            throw new IllegalArgumentException("Action interdite : vous ne pouvez pas supprimer votre propre compte.");
        }

        if (Role.ROLE_ADMIN.equals(target.getRole()) && userRepository.countActiveAdmins() <= 1) {
            throw new IllegalStateException("Action interdite : impossible de supprimer le dernier administrateur actif.");
        }

        boolean hasProducts = productRepository.countBySellerId(userId) > 0;
        boolean hasOrders = orderRepository.countBySellerId(userId) > 0
                || !orderRepository.findByBuyerIdOrderByCreatedAtDesc(userId).isEmpty();

        if (hasProducts || hasOrders) {
            throw new IllegalStateException(
                    "Protection activée : impossible de supprimer ce membre car il possède des annonces ou des commandes liées. Bloquez son compte à la place."
            );
        }

        String summary = target.getFullName() + " (" + target.getPhone() + ")";

        if (refreshTokenService != null) {
            refreshTokenService.revokeAllForUser(target);
        }
        if (refreshTokenRepository != null) {
            refreshTokenRepository.deleteByUserId(userId);
        }
        cartRepository.findByBuyerId(userId).ifPresent(cart -> {
            cartItemRepository.deleteByCartId(cart.getId());
            cartRepository.delete(cart);
        });
        notificationRepository.deleteByUserId(userId);
        if (target.getAdminPermissions() != null && !target.getAdminPermissions().isEmpty()) {
            target.setAdminPermissions(new HashSet<>());
            userRepository.saveAndFlush(target);
        }

        try {
            userRepository.delete(target);
            userRepository.flush();
        } catch (DataIntegrityViolationException ex) {
            throw new IllegalStateException(
                    "Impossible de supprimer définitivement ce membre car d'autres données (messages, avis ou signalements) y sont rattachées. Bloquez son compte à la place."
            );
        }

        adminService.invalidateDashboardCache();
        adminService.logAdminAction(
                admin,
                "USER_DELETE",
                "USER",
                String.valueOf(userId),
                "Suppression définitive du membre : " + summary
        );
    }

    private Role resolveAssignableRole(Role role) {
        if (role == null || role == Role.ROLE_COLLABORATOR) {
            return Role.ROLE_USER;
        }
        return role;
    }

    private String normalizePhone(String rawPhone) {
        if (rawPhone == null) return "";
        String cleaned = rawPhone.replaceAll("[\\s\\-\\(\\)\\.]", "");
        if (cleaned.matches("^7\\d{8}$")) {
            return "+221" + cleaned;
        }
        if (!cleaned.isBlank() && !cleaned.startsWith("+")) {
            return "+" + cleaned;
        }
        return cleaned;
    }

    private String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        return email.trim().toLowerCase();
    }

    private void validatePasswordStrength(String password) {
        if (password == null || password.length() < 8
                || !password.matches(".*[A-Z].*")
                || !password.matches(".*[a-z].*")
                || !password.matches(".*\\d.*")) {
            throw new IllegalArgumentException(
                    "Le mot de passe doit contenir au moins 8 caractères, dont une majuscule, une minuscule et un chiffre."
            );
        }
    }
}
