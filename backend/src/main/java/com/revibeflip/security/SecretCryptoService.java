package com.revibeflip.security;

import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Service de chiffrement symétrique authentifié (AES-256-GCM) pour stocker
 * de manière sécurisée les clés API des fournisseurs SMS en base de données.
 */
@Service
@Slf4j
public class SecretCryptoService {

    private static final String PREFIX = "enc:v1:";
    private static final int IV_LENGTH = 12;
    private static final int TAG_LENGTH_BITS = 128;

    private final Environment environment;
    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${revibeflip.sms.encryption-key:}")
    private String smsEncryptionKey;

    @Value("${revibeflip.jwt.secret:}")
    private String jwtSecret;

    private SecretKey secretKey;

    public SecretCryptoService(Environment environment) {
        this.environment = environment;
    }

    @PostConstruct
    void initKey() {
        String source = (smsEncryptionKey != null && !smsEncryptionKey.isBlank())
                ? smsEncryptionKey.trim()
                : (jwtSecret != null && !jwtSecret.isBlank() ? jwtSecret.trim() : null);

        boolean isProd = environment != null &&
                (environment.matchesProfiles("prod") || "production".equalsIgnoreCase(environment.getProperty("APP_ENV")));

        if (source == null) {
            if (isProd) {
                throw new IllegalStateException(
                        "Configuration chiffrement manquante en production : définissez REVIBE_SMS_ENCRYPTION_KEY ou REVIBE_JWT_SECRET."
                );
            }
            byte[] randomBytes = new byte[32];
            secureRandom.nextBytes(randomBytes);
            this.secretKey = new SecretKeySpec(randomBytes, "AES");
            log.debug("SecretCryptoService initialisé avec une clé éphémère locale (hors production).");
            return;
        }

        this.secretKey = deriveAesKey(source);
    }

    public String encrypt(String plaintext) {
        if (plaintext == null || plaintext.isBlank()) {
            return null;
        }
        try {
            byte[] iv = new byte[IV_LENGTH];
            secureRandom.nextBytes(iv);

            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, new GCMParameterSpec(TAG_LENGTH_BITS, iv));
            byte[] ciphertext = cipher.doFinal(plaintext.trim().getBytes(StandardCharsets.UTF_8));

            ByteBuffer buffer = ByteBuffer.allocate(iv.length + ciphertext.length);
            buffer.put(iv);
            buffer.put(ciphertext);
            return PREFIX + Base64.getEncoder().encodeToString(buffer.array());
        } catch (Exception e) {
            throw new IllegalStateException("Erreur lors du chiffrement du secret fournisseur.", e);
        }
    }

    public String decrypt(String encryptedValue) {
        if (encryptedValue == null || encryptedValue.isBlank()) {
            return null;
        }
        if (!encryptedValue.startsWith(PREFIX)) {
            return encryptedValue;
        }
        try {
            byte[] packed = Base64.getDecoder().decode(encryptedValue.substring(PREFIX.length()));
            ByteBuffer buffer = ByteBuffer.wrap(packed);
            byte[] iv = new byte[IV_LENGTH];
            buffer.get(iv);
            byte[] ciphertext = new byte[buffer.remaining()];
            buffer.get(ciphertext);

            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(TAG_LENGTH_BITS, iv));
            byte[] plain = cipher.doFinal(ciphertext);
            return new String(plain, StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException("Impossible de déchiffrer la clé fournisseur enregistrée.", e);
        }
    }

    private SecretKey deriveAesKey(String secret) {
        try {
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            byte[] keyBytes = sha256.digest(("revibeflip-sms-key:" + secret).getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(keyBytes, "AES");
        } catch (Exception e) {
            throw new IllegalStateException("Erreur de dérivation de clé AES-256.", e);
        }
    }
}
