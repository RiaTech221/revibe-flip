package com.revibeflip.service.storage;

import com.revibeflip.security.SafeMediaService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Implémentation Cloudinary de {@link ImageStorageService} activée lorsque
 * {@code STORAGE_PROVIDER=cloudinary} ({@code revibeflip.storage.provider=cloudinary}).
 */
@Slf4j
@Service
@ConditionalOnProperty(name = "revibeflip.storage.provider", havingValue = "cloudinary")
public class CloudinaryImageStorageService implements ImageStorageService {

    private static final Pattern VERSION_SEGMENT = Pattern.compile("^v\\d+$");
    private static final Pattern TRANSFORM_SEGMENT = Pattern.compile("^[a-z]{1,3}_.+");

    private final String cloudName;
    private final String apiKey;
    private final String apiSecret;
    private final String baseFolder;
    private final RestTemplate restTemplate;

    public CloudinaryImageStorageService(
            @Value("${revibeflip.storage.cloudinary.cloud-name:}") String cloudName,
            @Value("${revibeflip.storage.cloudinary.api-key:}") String apiKey,
            @Value("${revibeflip.storage.cloudinary.api-secret:}") String apiSecret,
            @Value("${revibeflip.storage.cloudinary.base-folder:revibeflip}") String baseFolder) {
        this.cloudName = requireNonBlank(cloudName, "CLOUDINARY_CLOUD_NAME");
        this.apiKey = requireNonBlank(apiKey, "CLOUDINARY_API_KEY");
        this.apiSecret = requireNonBlank(apiSecret, "CLOUDINARY_API_SECRET");
        this.baseFolder = (baseFolder == null || baseFolder.isBlank()) ? "revibeflip" : baseFolder.trim();

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(15000);
        this.restTemplate = new RestTemplate(factory);
    }

    @Override
    @SuppressWarnings("unchecked")
    public String store(byte[] cleanBytes, String context, String extension, String mimeType) throws IOException {
        String safeContext = normalizeContext(context);
        String folder = baseFolder + "/" + safeContext;
        String timestamp = String.valueOf(Instant.now().getEpochSecond());
        String transformation = resolveUploadTransformation(safeContext);
        String signature = signParams(
                "folder=" + folder + "&timestamp=" + timestamp + "&transformation=" + transformation + apiSecret
        );

        String filename = UUID.randomUUID() + extension;
        ByteArrayResource fileResource = new ByteArrayResource(cleanBytes) {
            @Override
            public String getFilename() {
                return filename;
            }
        };

        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", fileResource);
        body.add("api_key", apiKey);
        body.add("timestamp", timestamp);
        body.add("folder", folder);
        body.add("transformation", transformation);
        body.add("signature", signature);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);

        String uploadUrl = "https://api.cloudinary.com/v1_1/" + cloudName + "/image/upload";
        ResponseEntity<Map> response;
        try {
            response = restTemplate.postForEntity(uploadUrl, new HttpEntity<>(body, headers), Map.class);
        } catch (HttpStatusCodeException ex) {
            log.error("Erreur HTTP Cloudinary ({}): {}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new IOException("Échec de l'envoi vers Cloudinary (" + ex.getStatusCode().value() + ").", ex);
        } catch (RestClientException ex) {
            log.error("Erreur réseau Cloudinary lors de l'upload", ex);
            throw new IOException("Service de stockage d'images temporairement indisponible.", ex);
        }
        Map<String, Object> payload = response.getBody();
        if (payload == null || !(payload.get("secure_url") instanceof String secureUrl)) {
            throw new IOException("Réponse Cloudinary invalide (secure_url manquant).");
        }
        if (!SafeMediaService.isAllowedImageUrl(secureUrl)) {
            throw new IOException("URL Cloudinary retournée non conforme à la liste blanche.");
        }
        return secureUrl;
    }

    @Override
    @SuppressWarnings("unchecked")
    public void deleteByUrl(String imageUrl) {
        Optional<String> publicIdOpt = extractManagedPublicId(imageUrl);
        if (publicIdOpt.isEmpty()) {
            return;
        }
        String publicId = publicIdOpt.get();
        String timestamp = String.valueOf(Instant.now().getEpochSecond());
        String signature = signParams(
                "invalidate=true&public_id=" + publicId + "&timestamp=" + timestamp + apiSecret
        );

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("public_id", publicId);
        body.add("timestamp", timestamp);
        body.add("invalidate", "true");
        body.add("api_key", apiKey);
        body.add("signature", signature);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        String destroyUrl = "https://api.cloudinary.com/v1_1/" + cloudName + "/image/destroy";
        try {
            ResponseEntity<Map> response = restTemplate.postForEntity(destroyUrl, new HttpEntity<>(body, headers), Map.class);
            Map<String, Object> payload = response.getBody();
            Object result = payload != null ? payload.get("result") : null;
            if ("ok".equals(result) || "not found".equals(result)) {
                log.info("Nettoyage Cloudinary effectué pour {} (résultat: {})", publicId, result);
            } else {
                log.warn("Réponse inattendue lors de la suppression Cloudinary de {} : {}", publicId, result);
            }
        } catch (HttpStatusCodeException ex) {
            log.warn("Erreur HTTP Cloudinary ({}) lors de la suppression de {}", ex.getStatusCode(), publicId);
        } catch (RestClientException ex) {
            log.warn("Erreur réseau lors de la suppression Cloudinary de {} : {}", publicId, ex.getMessage());
        }
    }

    /**
     * Extrait le {@code public_id} Cloudinary uniquement si l'URL appartient au compte configuré
     * ({@code cloudName}) et se situe dans le dossier géré ({@code baseFolder}).
     */
    Optional<String> extractManagedPublicId(String imageUrl) {
        if (imageUrl == null || imageUrl.isBlank()) {
            return Optional.empty();
        }
        String trimmed = imageUrl.trim();
        URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
        if (!"https".equalsIgnoreCase(uri.getScheme())
                || !"res.cloudinary.com".equalsIgnoreCase(uri.getHost())
                || uri.getUserInfo() != null
                || uri.getPath() == null) {
            return Optional.empty();
        }

        String uploadPrefix = "/" + cloudName + "/image/upload/";
        String path = uri.getPath();
        if (!path.startsWith(uploadPrefix)) {
            return Optional.empty();
        }

        String remainder = path.substring(uploadPrefix.length());
        String[] segments = remainder.split("/");
        int idx = 0;
        while (idx < segments.length && (segments[idx].contains(",") || TRANSFORM_SEGMENT.matcher(segments[idx]).matches())) {
            idx++;
        }
        if (idx < segments.length && VERSION_SEGMENT.matcher(segments[idx]).matches()) {
            idx++;
        }
        if (idx >= segments.length) {
            return Optional.empty();
        }

        StringBuilder assetPathBuilder = new StringBuilder();
        for (int i = idx; i < segments.length; i++) {
            String seg = segments[i];
            if (seg.isEmpty() || "..".equals(seg) || ".".equals(seg)) {
                return Optional.empty();
            }
            if (assetPathBuilder.length() > 0) {
                assetPathBuilder.append('/');
            }
            assetPathBuilder.append(seg);
        }
        String assetPath = assetPathBuilder.toString();

        String normalizedFolder = baseFolder.replaceAll("^/+|/+$", "");
        String expectedPrefix = normalizedFolder + "/";
        if (!assetPath.startsWith(expectedPrefix) || assetPath.length() <= expectedPrefix.length()) {
            return Optional.empty();
        }

        int lastSlash = assetPath.lastIndexOf('/');
        int lastDot = assetPath.lastIndexOf('.');
        String publicId = (lastDot > lastSlash) ? assetPath.substring(0, lastDot) : assetPath;
        if (publicId.length() <= expectedPrefix.length()) {
            return Optional.empty();
        }
        return Optional.of(publicId);
    }

    static String resolveUploadTransformation(String safeContext) {
        if ("avatars".equals(safeContext)) {
            return "c_fill,g_face,w_500,h_500,q_auto:good";
        }
        return "c_limit,w_1600,h_1600,q_auto:good";
    }

    private static String signParams(String toSign) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] digest = md.digest(toSign.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("Algorithme SHA-1 indisponible", ex);
        }
    }

    private static String requireNonBlank(String value, String envName) {
        if (value == null || value.isBlank()) {
            throw new IllegalStateException("Variable d'environnement obligatoire manquante pour Cloudinary : " + envName);
        }
        return value.trim();
    }
}
