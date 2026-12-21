package com.revibeflip.service;

import com.revibeflip.dto.*;
import com.revibeflip.entity.Country;
import com.revibeflip.entity.OtpChallenge;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.AccountStatus;
import com.revibeflip.entity.enums.NotificationType;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.exception.TooManyRequestsException;
import com.revibeflip.repository.CountryRepository;
import com.revibeflip.repository.OtpChallengeRepository;
import com.revibeflip.repository.UserRepository;
import com.revibeflip.security.JwtUtil;
import com.revibeflip.sms.OtpRateLimiter;
import com.revibeflip.sms.SmsProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Service métier d'authentification, inscription, validation OTP par SMS et réinitialisation de mot de passe.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    private static final int OTP_TTL_MINUTES = 10;
    private static final int MAX_OTP_ATTEMPTS = 3;

    private final UserRepository userRepository;
    private final CountryRepository countryRepository;
    private final OtpChallengeRepository otpChallengeRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;
    private final NotificationService notificationService;
    private final SmsProvider smsProvider;
    private final OtpRateLimiter otpRateLimiter;
    private final RefreshTokenService refreshTokenService;
    private final Environment environment;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private FeatureGuard featureGuard;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AppTextTemplateService appTextTemplateService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private PlatformStatusService platformStatusService;

    private final SecureRandom secureRandom = new SecureRandom();

    @Transactional
    public AuthResponse register(RegisterRequest request, String clientIp) {
        if (featureGuard != null) featureGuard.assertEnabled(com.revibeflip.entity.enums.PlatformFeature.REGISTRATION);
        String cleanPhone = cleanPhoneNumber(request.getPhone());
        if (cleanPhone.isBlank()) {
            throw new IllegalArgumentException("Le numéro de téléphone est obligatoire.");
        }

        if (request.getPassword() != null && !request.getPassword().isBlank()) {
            validatePasswordStrength(request.getPassword());
        }

        if (userRepository.existsByPhone(cleanPhone)) {
            throw new IllegalStateException("Ce numéro de téléphone est déjà utilisé.");
        }

        if (request.getEmail() != null && !request.getEmail().isBlank()) {
            if (userRepository.existsByEmail(request.getEmail().trim().toLowerCase())) {
                throw new IllegalStateException("Cette adresse email est déjà utilisée.");
            }
        }

        String countryCode = request.getCountryCode() != null && !request.getCountryCode().isBlank()
                ? request.getCountryCode().toUpperCase()
                : "SN";
        String firstName = request.getFirstName() != null ? request.getFirstName().trim() : null;
        String lastName = request.getLastName() != null ? request.getLastName().trim() : null;
        String email = request.getEmail() != null && !request.getEmail().isBlank()
                ? request.getEmail().trim().toLowerCase() : null;
        boolean hasPassword = request.getPassword() != null && !request.getPassword().isBlank();
        String encodedPassword = hasPassword ? passwordEncoder.encode(request.getPassword()) : null;

        boolean requireOtp = platformStatusService == null || platformStatusService.isRegistrationOtpEnabled();
        if (!requireOtp) {
            otpChallengeRepository.findByPhone(cleanPhone).ifPresent(otpChallengeRepository::delete);
            User directUser = userRepository.save(buildVerifiedActiveUser(
                    firstName, lastName, cleanPhone, email, countryCode, encodedPassword
            ));
            sendWelcomeNotification(directUser);
            AuthResponse response = buildAuthResponse(directUser);
            response.setOtpRequired(false);
            return response;
        }

        checkSmsSendRateLimit(cleanPhone, clientIp);

        String rawOtp = generateOtp();

        // Le compte n'est PAS créé ici : le défi OTP est persisté et le User
        // sera créé dans completeRegistration() une fois OTP + mot de passe validés.
        OtpChallenge challenge = otpChallengeRepository.findByPhone(cleanPhone)
                .orElseGet(() -> OtpChallenge.builder()
                        .phone(cleanPhone)
                        .purpose(OtpChallenge.PURPOSE_REGISTER)
                        .build());

        challenge.setOtpCode(passwordEncoder.encode(rawOtp));
        challenge.setOtpExpiresAt(LocalDateTime.now().plusMinutes(OTP_TTL_MINUTES));
        challenge.setOtpAttempts(0);
        challenge.setOtpLastSentAt(LocalDateTime.now());
        challenge.setOtpVerifiedAt(null);
        challenge.setFirstName(firstName);
        challenge.setLastName(lastName);
        challenge.setEmail(email);
        challenge.setCountryCode(countryCode);
        challenge.setEncodedPassword(encodedPassword);
        otpChallengeRepository.save(challenge);

        smsProvider.sendSms(
                cleanPhone,
                renderOtpSms(
                        "otp.sms.register",
                        rawOtp,
                        "Votre code de vérification ReVibe FliP est : {code}. Valable {ttlMinutes} minutes."
                )
        );

        return AuthResponse.builder()
                .token(null)
                .tokenType("Bearer")
                .user(null)
                .otpRequired(true)
                .build();
    }

    @Transactional(noRollbackFor = {IllegalArgumentException.class, TooManyRequestsException.class})
    public AuthResponse verifyOtp(VerifyOtpRequest request) {
        return verifyOtp(request, null);
    }

    @Transactional(noRollbackFor = {IllegalArgumentException.class, TooManyRequestsException.class})
    public AuthResponse verifyOtp(VerifyOtpRequest request, String clientIp) {
        String cleanPhone = cleanPhoneNumber(request.getPhone());
        otpRateLimiter.checkOtpVerificationAttempt(cleanPhone, clientIp);

        // Inscription : le défi OTP existe et le compte n'est pas encore créé.
        var challenge = otpChallengeRepository.findByPhone(cleanPhone);
        if (challenge.isPresent()) {
            return verifyRegistrationChallenge(challenge.get(), request);
        }

        // Chemin legacy : comptes déjà en base (PENDING_OTP historiques ou
        // utilisateurs non vérifiés passant par l'OTP de connexion).
        return verifyLegacyUserOtp(cleanPhone, request);
    }

    /**
     * Validation d'un défi OTP d'inscription : marque le défi comme vérifié et
     * délivre un jeton de finalisation. Le {@link User} n'est créé qu'à
     * l'appel de {@link #completeRegistration} une fois le mot de passe saisi —
     * aucun compte sans mot de passe n'existe à ce stade.
     */
    private AuthResponse verifyRegistrationChallenge(OtpChallenge challenge, VerifyOtpRequest request) {
        if (userRepository.existsByPhone(challenge.getPhone())) {
            otpChallengeRepository.delete(challenge);
            throw new IllegalStateException("Ce numéro de téléphone est déjà utilisé.");
        }

        int attempts = challenge.getOtpAttempts() != null ? challenge.getOtpAttempts() : 0;
        if (attempts >= MAX_OTP_ATTEMPTS) {
            clearChallengeOtp(challenge);
            otpChallengeRepository.save(challenge);
            throw new TooManyRequestsException("Compte temporairement bloqué après 3 échecs. Veuillez demander un nouveau code.");
        }

        if (challenge.getOtpCode() == null || challenge.getOtpExpiresAt() == null) {
            throw new IllegalArgumentException("Aucun code OTP actif. Veuillez en demander un nouveau.");
        }

        if (challenge.getOtpExpiresAt().isBefore(LocalDateTime.now())) {
            clearChallengeOtp(challenge);
            otpChallengeRepository.save(challenge);
            throw new IllegalArgumentException("Le code OTP a expiré. Veuillez en demander un nouveau.");
        }

        String candidate = request.getOtpCode() != null ? request.getOtpCode().trim() : "";
        if (!passwordEncoder.matches(candidate, challenge.getOtpCode())) {
            int nextAttempts = attempts + 1;
            challenge.setOtpAttempts(nextAttempts);
            if (nextAttempts >= MAX_OTP_ATTEMPTS) {
                clearChallengeOtp(challenge);
                otpChallengeRepository.save(challenge);
                throw new TooManyRequestsException("Nombre maximal de tentatives atteint (3 échecs). Veuillez demander un nouveau code.");
            }
            otpChallengeRepository.save(challenge);
            throw new IllegalArgumentException("Code OTP invalide (" + nextAttempts + "/" + MAX_OTP_ATTEMPTS + ").");
        }

        challenge.setOtpVerifiedAt(LocalDateTime.now());
        clearChallengeOtp(challenge);
        otpChallengeRepository.save(challenge);

        return AuthResponse.builder()
                .token(jwtUtil.generateRegistrationToken(challenge.getPhone()))
                .tokenType("Bearer")
                .user(null)
                .build();
    }

    /**
     * Finalisation de l'inscription : crée le {@link User} à partir du défi OTP
     * vérifié et du mot de passe fourni, puis retourne la session complète.
     * C'est le seul endroit où un compte est créé dans le flux d'inscription.
     */
    @Transactional
    public AuthResponse completeRegistration(CompleteRegistrationRequest request) {
        if (featureGuard != null) featureGuard.assertEnabled(com.revibeflip.entity.enums.PlatformFeature.REGISTRATION);

        String phone;
        try {
            phone = jwtUtil.extractRegistrationPhone(request.getRegistrationToken());
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("Jeton de finalisation invalide ou expiré. Veuillez recommencer l'inscription.");
        }
        if (phone == null || phone.isBlank()) {
            throw new IllegalArgumentException("Jeton de finalisation invalide. Veuillez recommencer l'inscription.");
        }

        String cleanPhone = cleanPhoneNumber(phone);
        OtpChallenge challenge = otpChallengeRepository.findByPhone(cleanPhone)
                .orElseThrow(() -> new IllegalArgumentException("Aucune inscription en cours pour ce numéro. Veuillez recommencer."));

        if (!OtpChallenge.PURPOSE_REGISTER.equals(challenge.getPurpose())
                || challenge.getOtpVerifiedAt() == null) {
            // Le défi est conservé : l'utilisateur peut encore valider l'OTP.
            throw new IllegalArgumentException("La vérification OTP n'a pas abouti. Veuillez recommencer l'inscription.");
        }

        if (userRepository.existsByPhone(cleanPhone)) {
            throw new IllegalStateException("Ce numéro de téléphone est déjà utilisé.");
        }

        if (challenge.getEmail() != null && !challenge.getEmail().isBlank()
                && userRepository.existsByEmail(challenge.getEmail())) {
            throw new IllegalStateException("Cette adresse email est déjà utilisée.");
        }

        validatePasswordStrength(request.getPassword());

        User verifiedUser = buildUserFromChallenge(challenge);
        verifiedUser.setPassword(passwordEncoder.encode(request.getPassword()));
        verifiedUser.setMustChangePassword(false);
        verifiedUser = userRepository.save(verifiedUser);
        otpChallengeRepository.delete(challenge);

        sendWelcomeNotification(verifiedUser);

        return buildAuthResponse(verifiedUser);
    }

    private User buildUserFromChallenge(OtpChallenge challenge) {
        return buildVerifiedActiveUser(
                challenge.getFirstName(),
                challenge.getLastName(),
                challenge.getPhone(),
                challenge.getEmail(),
                challenge.getCountryCode(),
                challenge.getEncodedPassword()
        );
    }

    private User buildVerifiedActiveUser(
            String firstName,
            String lastName,
            String phone,
            String email,
            String rawCountryCode,
            String encodedPassword
    ) {
        String countryCode = rawCountryCode != null && !rawCountryCode.isBlank()
                ? rawCountryCode.toUpperCase()
                : "SN";
        Country country = countryRepository.findByCode(countryCode)
                .orElseGet(() -> countryRepository.findByCode("SN").orElse(null));
        boolean hasPassword = encodedPassword != null && !encodedPassword.isBlank();

        return User.builder()
                .firstName(firstName)
                .lastName(lastName)
                .phone(phone)
                .email(email)
                .password(encodedPassword)
                .mustChangePassword(!hasPassword)
                .role(Role.ROLE_USER)
                .status(AccountStatus.ACTIVE)
                .country(country)
                .isVerified(true)
                .city(country != null && "SN".equalsIgnoreCase(country.getCode()) ? "Dakar" : "")
                .trustScore(100.0)
                .rating(5.0)
                .reviewCount(0)
                .isSuspended(false)
                .build();
    }

    private void sendWelcomeNotification(User verifiedUser) {
        notificationService.createTemplatedNotification(
                verifiedUser,
                "notif.otp.welcome",
                Map.of("userName", verifiedUser.getFullName() != null ? verifiedUser.getFullName() : ""),
                "Bienvenue sur ReVibe FliP !",
                "Votre compte a été validé avec succès. Découvrez nos articles ou publiez votre première annonce.",
                NotificationType.OTP,
                "/catalog"
        );
    }

    private void clearChallengeOtp(OtpChallenge challenge) {
        challenge.setOtpCode(null);
        challenge.setOtpExpiresAt(null);
        challenge.setOtpAttempts(0);
    }

    /**
     * Le quota « envoi SMS » (cooldown 60s + quota horaire) ne s'applique que
     * si un SMS part réellement : en dev sans fournisseur configuré, aucun
     * coût SMS n'est engagé et le contournement OTP rend le quota inutile.
     */
    private void checkSmsSendRateLimit(String phone, String clientIp) {
        if (smsProvider.isConfigured()) {
            otpRateLimiter.checkAndRecordSend(phone, clientIp);
        }
    }

    private AuthResponse verifyLegacyUserOtp(String cleanPhone, VerifyOtpRequest request) {
        User user = userRepository.findByPhone(cleanPhone)
                .orElseThrow(() -> new IllegalArgumentException("Code OTP invalide ou expiré."));

        int attempts = user.getOtpAttempts() != null ? user.getOtpAttempts() : 0;
        if (attempts >= MAX_OTP_ATTEMPTS) {
            clearVerificationOtp(user);
            userRepository.save(user);
            throw new TooManyRequestsException("Compte temporairement bloqué après 3 échecs. Veuillez demander un nouveau code.");
        }

        if (user.getOtpCode() == null || user.getOtpExpiresAt() == null) {
            throw new IllegalArgumentException("Aucun code OTP actif. Veuillez en demander un nouveau.");
        }

        if (user.getOtpExpiresAt().isBefore(LocalDateTime.now())) {
            clearVerificationOtp(user);
            userRepository.save(user);
            throw new IllegalArgumentException("Le code OTP a expiré. Veuillez en demander un nouveau.");
        }

        String candidate = request.getOtpCode() != null ? request.getOtpCode().trim() : "";
        if (!passwordEncoder.matches(candidate, user.getOtpCode())) {
            int nextAttempts = attempts + 1;
            user.setOtpAttempts(nextAttempts);
            if (nextAttempts >= MAX_OTP_ATTEMPTS) {
                clearVerificationOtp(user);
                userRepository.save(user);
                throw new TooManyRequestsException("Nombre maximal de tentatives atteint (3 échecs). Veuillez demander un nouveau code.");
            }
            userRepository.save(user);
            throw new IllegalArgumentException("Code OTP invalide (" + nextAttempts + "/" + MAX_OTP_ATTEMPTS + ").");
        }

        user.setIsVerified(true);
        user.setStatus(AccountStatus.ACTIVE);
        clearVerificationOtp(user);
        User verifiedUser = userRepository.save(user);

        notificationService.createTemplatedNotification(
                verifiedUser,
                "notif.otp.welcome",
                Map.of("userName", verifiedUser.getFullName() != null ? verifiedUser.getFullName() : ""),
                "Bienvenue sur ReVibe FliP !",
                "Votre compte a été validé avec succès. Découvrez nos articles ou publiez votre première annonce.",
                NotificationType.OTP,
                "/catalog"
        );

        String token = jwtUtil.generateToken(verifiedUser, verifiedUser.getId(), verifiedUser.getRole().name(), verifiedUser.getFullName());
        String refreshToken = refreshTokenService.createRefreshToken(verifiedUser);

        return AuthResponse.builder()
                .token(token)
                .refreshToken(refreshToken)
                .tokenType("Bearer")
                .user(UserDto.fromEntity(verifiedUser))
                .build();
    }

    /**
     * Mode test hors production uniquement : permet au bouton « Passer » de connecter
     * un compte tout juste créé (PENDING_OTP) afin de poursuivre les tests.
     */
    @Transactional
    public AuthResponse skipOtpForDevTest(String phone) {
        if (featureGuard != null) featureGuard.assertEnabled(com.revibeflip.entity.enums.PlatformFeature.REGISTRATION);
        if (Arrays.asList(environment.getActiveProfiles()).contains("prod")) {
            throw new AccessDeniedException("Le contournement OTP est désactivé en production.");
        }
        String cleanPhone = cleanPhoneNumber(phone);

        // Défi OTP en attente : on marque le défi vérifié et on délivre un
        // jeton de finalisation — le compte sera créé par completeRegistration
        // (mode test uniquement).
        var pendingChallenge = otpChallengeRepository.findByPhone(cleanPhone);
        if (pendingChallenge.isPresent()) {
            OtpChallenge challenge = pendingChallenge.get();
            challenge.setOtpVerifiedAt(LocalDateTime.now());
            clearChallengeOtp(challenge);
            otpChallengeRepository.save(challenge);
            return AuthResponse.builder()
                    .token(jwtUtil.generateRegistrationToken(challenge.getPhone()))
                    .tokenType("Bearer")
                    .user(null)
                    .build();
        }

        User user = userRepository.findByPhone(cleanPhone)
                .orElseThrow(() -> new IllegalArgumentException("Compte introuvable."));

        if (user.getStatus() != AccountStatus.PENDING_OTP) {
            throw new AccessDeniedException("Ce compte est déjà actif et ne peut pas utiliser le mode test.");
        }

        user.setIsVerified(true);
        user.setStatus(AccountStatus.ACTIVE);
        clearVerificationOtp(user);
        User activeUser = userRepository.save(user);
        return buildAuthResponse(activeUser);
    }

    private AuthResponse buildAuthResponse(User user) {
        String token = jwtUtil.generateToken(user, user.getId(), user.getRole().name(), user.getFullName());
        String refreshToken = refreshTokenService.createRefreshToken(user);

        return AuthResponse.builder()
                .token(token)
                .refreshToken(refreshToken)
                .tokenType("Bearer")
                .user(UserDto.fromEntity(user))
                .build();
    }

    /**
     * Réponse identique que le numéro existe ou non (anti-énumération).
     */
    @Transactional
    public void resendOtp(String phone, String clientIp) {
        String cleanPhone = cleanPhoneNumber(phone);
        checkSmsSendRateLimit(cleanPhone, clientIp);

        // Défi OTP d'inscription en attente : régénérer le code.
        var pendingChallenge = otpChallengeRepository.findByPhone(cleanPhone);
        if (pendingChallenge.isPresent()) {
            OtpChallenge challenge = pendingChallenge.get();
            String rawOtp = generateOtp();
            challenge.setOtpCode(passwordEncoder.encode(rawOtp));
            challenge.setOtpExpiresAt(LocalDateTime.now().plusMinutes(OTP_TTL_MINUTES));
            challenge.setOtpAttempts(0);
            challenge.setOtpLastSentAt(LocalDateTime.now());
            otpChallengeRepository.save(challenge);

            smsProvider.sendSms(
                    cleanPhone,
                    renderOtpSms(
                            "otp.sms.resend",
                            rawOtp,
                            "Votre nouveau code de vérification ReVibe FliP est : {code}. Valable {ttlMinutes} minutes."
                    )
            );
            return;
        }

        userRepository.findByPhone(cleanPhone).ifPresent(user -> {
            if (Boolean.TRUE.equals(user.getIsVerified())) {
                return;
            }
            String rawOtp = generateOtp();
            user.setOtpCode(passwordEncoder.encode(rawOtp));
            user.setOtpExpiresAt(LocalDateTime.now().plusMinutes(OTP_TTL_MINUTES));
            user.setOtpAttempts(0);
            user.setOtpLastSentAt(LocalDateTime.now());
            userRepository.save(user);

            smsProvider.sendSms(
                    cleanPhone,
                    renderOtpSms(
                            "otp.sms.resend",
                            rawOtp,
                            "Votre nouveau code de vérification ReVibe FliP est : {code}. Valable {ttlMinutes} minutes."
                    )
            );
        });
    }

    /**
     * Mot de passe oublié : envoie un OTP à 6 chiffres par SMS, réponse identique que le numéro existe ou non.
     */
    @Transactional
    public void forgotPassword(String phone, String clientIp) {
        String cleanPhone = cleanPhoneNumber(phone);
        checkSmsSendRateLimit(cleanPhone, clientIp);

        findUserByPhoneFlexible(phone).ifPresent(user -> {
            if (Boolean.TRUE.equals(user.getIsSuspended())) {
                return;
            }
            String rawOtp = generateOtp();
            user.setResetOtpCode(passwordEncoder.encode(rawOtp));
            user.setResetOtpExpiresAt(LocalDateTime.now().plusMinutes(OTP_TTL_MINUTES));
            user.setResetOtpAttempts(0);
            user.setResetOtpLastSentAt(LocalDateTime.now());
            userRepository.save(user);

            smsProvider.sendSms(
                    cleanPhone,
                    renderOtpSms(
                            "otp.sms.password_reset",
                            rawOtp,
                            "Code de réinitialisation ReVibe FliP : {code}. Valable {ttlMinutes} minutes."
                    )
            );
        });
    }

    /**
     * Vérifie la validité du code OTP de réinitialisation avant d'afficher l'étape de saisie du nouveau mot de passe.
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void verifyResetOtp(VerifyResetOtpRequest request) {
        User user = findUserByPhoneFlexible(request.getPhone())
                .orElseThrow(() -> new IllegalArgumentException("Code OTP invalide ou expiré."));
        validateResetOtpForUser(user, request.getOtpCode());
    }

    /**
     * Réinitialisation du mot de passe via OTP SMS (usage unique, max 5 tentatives, 10 min).
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void resetPassword(ResetPasswordRequest request) {
        validatePasswordStrength(request.getNewPassword());

        User user = findUserByPhoneFlexible(request.getPhone())
                .orElseThrow(() -> new IllegalArgumentException("Code OTP invalide ou expiré."));

        validateResetOtpForUser(user, request.getOtpCode());

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        user.setMustChangePassword(false);
        clearResetOtp(user);
        userRepository.save(user);
        refreshTokenService.revokeAllForUser(user);
    }

    private void validateResetOtpForUser(User user, String otpCode) {
        if (user.getResetOtpCode() == null || user.getResetOtpExpiresAt() == null) {
            throw new IllegalArgumentException("Aucune demande de réinitialisation active.");
        }

        if (user.getResetOtpExpiresAt().isBefore(LocalDateTime.now())) {
            clearResetOtp(user);
            userRepository.save(user);
            throw new IllegalArgumentException("Le code OTP a expiré. Veuillez en demander un nouveau.");
        }

        int attempts = user.getResetOtpAttempts() != null ? user.getResetOtpAttempts() : 0;
        if (attempts >= MAX_OTP_ATTEMPTS) {
            clearResetOtp(user);
            userRepository.save(user);
            throw new IllegalArgumentException("Nombre maximal de tentatives atteint. Demandez un nouveau code.");
        }

        String candidate = otpCode != null ? otpCode.trim() : "";
        if (!passwordEncoder.matches(candidate, user.getResetOtpCode())) {
            user.setResetOtpAttempts(attempts + 1);
            if (user.getResetOtpAttempts() >= MAX_OTP_ATTEMPTS) {
                clearResetOtp(user);
            }
            userRepository.save(user);
            throw new IllegalArgumentException("Code OTP invalide ou expiré.");
        }
    }

    /**
     * Contournement temporaire de l'OTP de réinitialisation réservé aux environnements hors production.
     * Strictement désactivé dès que le profil {@code prod} est actif (même sans fournisseur SMS),
     * afin d'empêcher la prise de contrôle d'un compte avec le seul numéro de téléphone.
     */
    @Transactional
    public void skipResetOtpForDevTest(SkipResetPasswordRequest request) {
        boolean isProd = Arrays.asList(environment.getActiveProfiles()).contains("prod");
        if (isProd) {
            throw new AccessDeniedException(
                    "La réinitialisation sans code OTP est désactivée en production. Contactez le support pour récupérer l'accès à votre compte."
            );
        }
        validatePasswordStrength(request.getNewPassword());

        User user = findUserByPhoneFlexible(request.getPhone())
                .orElseThrow(() -> {
                    log.warn("skipResetOtp: aucun compte trouvé pour le numéro fourni.");
                    return new IllegalArgumentException("Impossible de réinitialiser le mot de passe pour ce compte.");
                });

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        user.setMustChangePassword(false);
        clearResetOtp(user);
        userRepository.save(user);
        refreshTokenService.revokeAllForUser(user);
    }

    @Transactional
    public UserDto setPassword(User authenticatedUser, SetPasswordRequest request) {
        if (authenticatedUser == null) {
            throw new IllegalArgumentException("Utilisateur non authentifié.");
        }
        User user = userRepository.findById(authenticatedUser.getId())
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable."));

        validatePasswordStrength(request.getPassword());

        boolean needsInitialPassword = user.getPassword() == null
                || user.getPassword().isBlank()
                || Boolean.TRUE.equals(user.getMustChangePassword());

        if (!needsInitialPassword) {
            if (request.getCurrentPassword() == null || request.getCurrentPassword().isBlank()
                    || !passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
                throw new BadCredentialsException("Le mot de passe actuel est incorrect.");
            }
        }

        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setMustChangePassword(false);
        User saved = userRepository.save(user);
        refreshTokenService.revokeAllForUser(saved);
        return UserDto.fromEntity(saved);
    }

    @Transactional(noRollbackFor = BadCredentialsException.class)
    public AuthResponse login(LoginRequest request) {
        return login(request, null);
    }

    @Transactional(noRollbackFor = BadCredentialsException.class)
    public AuthResponse login(LoginRequest request, String clientIp) {
        String identifier = request.getIdentifier().trim();
        String normalizedForLimit = identifier.contains("@") ? identifier.toLowerCase() : cleanPhoneNumber(identifier);
        otpRateLimiter.checkLoginAttempt(normalizedForLimit, clientIp);

        User user = findUserForLogin(identifier)
                .orElseThrow(() -> new BadCredentialsException("Numéro de téléphone ou mot de passe incorrect."));

        if (Boolean.TRUE.equals(user.getIsSuspended())) {
            throw new IllegalStateException("Ce compte a été suspendu par l'administration. Veuillez contacter le support.");
        }

        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(LocalDateTime.now())) {
            throw new IllegalStateException("Compte temporairement verrouillé suite à plusieurs tentatives échouées. Réessayez dans quelques minutes.");
        }

        if (user.getPassword() == null || user.getPassword().isBlank()) {
            throw new BadCredentialsException("Aucun mot de passe défini pour ce compte. Définissez-le après vérification OTP ou via « Mot de passe oublié ».");
        }

        boolean isMatch = passwordEncoder.matches(request.getPassword(), user.getPassword());
        if (!isMatch) {
            int failures = (user.getFailedLoginAttempts() != null ? user.getFailedLoginAttempts() : 0) + 1;
            user.setFailedLoginAttempts(failures);
            if (failures >= 5) {
                user.setLockedUntil(LocalDateTime.now().plusMinutes(15));
                user.setFailedLoginAttempts(0);
            }
            userRepository.save(user);
            throw new BadCredentialsException("Numéro de téléphone ou mot de passe incorrect.");
        }

        if (user.getFailedLoginAttempts() != null && user.getFailedLoginAttempts() > 0 || user.getLockedUntil() != null) {
            user.setFailedLoginAttempts(0);
            user.setLockedUntil(null);
            userRepository.save(user);
        }

        if (!Boolean.TRUE.equals(user.getIsVerified())) {
            String rawOtp = generateOtp();
            user.setOtpCode(passwordEncoder.encode(rawOtp));
            user.setOtpExpiresAt(LocalDateTime.now().plusMinutes(OTP_TTL_MINUTES));
            user.setOtpAttempts(0);
            user.setOtpLastSentAt(LocalDateTime.now());
            userRepository.save(user);

            smsProvider.sendSms(
                    user.getPhone(),
                    renderOtpSms(
                            "otp.sms.login_verify",
                            rawOtp,
                            "Votre code de vérification ReVibe FliP est : {code}. Valable {ttlMinutes} minutes."
                    )
            );

            return AuthResponse.builder()
                    .token(null)
                    .user(UserDto.fromEntity(user))
                    .build();
        }

        String token = jwtUtil.generateToken(user, user.getId(), user.getRole().name(), user.getFullName());
        String refreshToken = refreshTokenService.createRefreshToken(user);

        return AuthResponse.builder()
                .token(token)
                .refreshToken(refreshToken)
                .tokenType("Bearer")
                .user(UserDto.fromEntity(user))
                .build();
    }

    @Transactional(noRollbackFor = {IllegalArgumentException.class, IllegalStateException.class})
    public AuthResponse refreshToken(String rawRefreshToken) {
        RefreshTokenService.RotationResult rotated = refreshTokenService.rotateRefreshToken(rawRefreshToken);
        User user = rotated.user();
        String newAccessToken = jwtUtil.generateToken(user, user.getId(), user.getRole().name(), user.getFullName());
        return AuthResponse.builder()
                .token(newAccessToken)
                .refreshToken(rotated.rawRefreshToken())
                .tokenType("Bearer")
                .user(UserDto.fromEntity(user))
                .build();
    }

    @Transactional
    public void logout(String rawRefreshToken, User user) {
        refreshTokenService.revokeByRawToken(rawRefreshToken);
        if (user != null) {
            refreshTokenService.revokeAllForUser(user);
        }
    }

    private String renderOtpSms(String templateKey, String rawOtp, String fallbackTemplate) {
        Map<String, Object> vars = Map.of("code", rawOtp, "ttlMinutes", OTP_TTL_MINUTES);
        if (appTextTemplateService != null) {
            String rendered = appTextTemplateService.renderBody(templateKey, vars);
            if (!rendered.isBlank()) {
                return rendered;
            }
        }
        return AppTextTemplateService.interpolate(fallbackTemplate, vars);
    }

    private String generateOtp() {
        return String.format("%06d", 100000 + secureRandom.nextInt(900000));
    }

    private void clearVerificationOtp(User user) {
        user.setOtpCode(null);
        user.setOtpExpiresAt(null);
        user.setOtpAttempts(0);
    }

    private void clearResetOtp(User user) {
        user.setResetOtpCode(null);
        user.setResetOtpExpiresAt(null);
        user.setResetOtpAttempts(0);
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

    private Optional<User> findUserForLogin(String identifier) {
        Optional<User> user = userRepository.findByIdentifier(identifier)
                .or(() -> userRepository.findByIdentifier(identifier.toLowerCase(Locale.ROOT)))
                .or(() -> userRepository.findByIdentifier(cleanPhoneNumber(identifier)));

        if (user.isEmpty()
                && "admin".equalsIgnoreCase(identifier)
                && environment != null
                && environment.acceptsProfiles(Profiles.of("dev"))) {
            return userRepository.findFirstByRole(Role.ROLE_ADMIN);
        }
        return user;
    }

    private Optional<User> findUserByPhoneFlexible(String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) {
            return Optional.empty();
        }
        String trimmed = rawPhone.trim();
        String cleaned = cleanPhoneNumber(trimmed);
        Optional<User> found = userRepository.findByPhone(cleaned)
                .or(() -> userRepository.findByPhone(trimmed))
                .or(() -> userRepository.findByIdentifier(cleaned))
                .or(() -> userRepository.findByIdentifier(trimmed));
        if (found.isPresent()) {
            return found;
        }
        if (cleaned.startsWith("+221") && cleaned.length() == 13) {
            String localNineDigits = cleaned.substring(4);
            found = userRepository.findByPhone(localNineDigits)
                    .or(() -> userRepository.findByPhone("221" + localNineDigits))
                    .or(() -> userRepository.findByPhone("00221" + localNineDigits))
                    .or(() -> userRepository.findByPhoneDigits("221" + localNineDigits))
                    .or(() -> userRepository.findByPhoneDigits(localNineDigits));
        } else {
            String digitsOnly = cleaned.replaceAll("\\D", "");
            if (!digitsOnly.isEmpty()) {
                found = userRepository.findByPhoneDigits(digitsOnly);
            }
        }
        return found;
    }

    private String cleanPhoneNumber(String phone) {
        if (phone == null) return "";
        String cleaned = phone.replaceAll("[\\s\\-\\(\\)]", "");
        if (cleaned.matches("^7\\d{8}$")) {
            return "+221" + cleaned;
        }
        return cleaned;
    }
}
