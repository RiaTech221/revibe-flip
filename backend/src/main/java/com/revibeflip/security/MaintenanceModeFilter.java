package com.revibeflip.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revibeflip.dto.ApiResponse;
import com.revibeflip.dto.PlatformStatusDto;
import com.revibeflip.service.PlatformStatusService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Locale;
import java.util.Map;

/**
 * Filtre HTTP du mode maintenance de la plateforme (US-46).
 * <p>
 * Ordre dans la chaîne : annoté {@code @Order(0)}, il s'exécute automatiquement après
 * {@code springSecurityFilterChain} (ordre -100), donc après {@link PathNormalizationFilter},
 * {@code CorsFilter} (les en-têtes CORS sont déjà positionnés sur la réponse 503),
 * {@link JwtAuthenticationFilter} et l'autorisation Spring Security (un jeton expiré sur route
 * protégée reçoit donc 401 avant d'atteindre ce filtre).
 * </p>
 * <p>
 * Exceptions exactes (méthode + chemin) lorsque la maintenance est active :
 * {@code OPTIONS} (preflight CORS), {@code GET /api/content/status} (lecture état),
 * {@code GET /actuator/health} (sonde santé), {@code POST /api/auth/login},
 * {@code POST /api/auth/refresh}, {@code POST /api/auth/logout}, {@code GET /api/auth/me}
 * (reconnexion/session administrateur), {@code POST /api/payments/ipn} et
 * {@code POST /api/payments/transfer-ipn} (webhooks paiement déjà en cours).
 * Seul {@code ROLE_ADMIN} contourne le blocage (pas {@code ROLE_COLLABORATOR}).
 * </p>
 */
// Point d'intégration : double authentification de l'administrateur (MFA) avant bascule du mode maintenance.
// Point d'intégration : vérification serveur du cadenas du Mode Maintenancier si une séparation serveur est souhaitée.
@Component
@Order(0)
@RequiredArgsConstructor
public class MaintenanceModeFilter extends OncePerRequestFilter {

    private final PlatformStatusService platformStatusService;
    private final ObjectMapper objectMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        PlatformStatusDto status = platformStatusService.getStatus();
        if (!status.isMaintenanceMode()) {
            filterChain.doFilter(request, response);
            return;
        }

        String method = request.getMethod();
        if ("OPTIONS".equalsIgnoreCase(method)) {
            filterChain.doFilter(request, response);
            return;
        }

        String normalizedPath = normalizeForMatching(request);
        if (isAlwaysAllowed(method, normalizedPath)) {
            filterChain.doFilter(request, response);
            return;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean isAuthenticated = auth != null
                && auth.isAuthenticated()
                && !(auth instanceof AnonymousAuthenticationToken);

        if (isAuthenticated && hasRoleAdmin(auth)) {
            filterChain.doFilter(request, response);
            return;
        }

        // Si un en-tête Authorization est présent mais que le jeton n'a pas pu authentifier
        // l'utilisateur (invalide/expiré), laisser la chaîne normale répondre 401.
        String authHeader = request.getHeader("Authorization");
        if (!isAuthenticated && authHeader != null && !authHeader.isBlank()) {
            filterChain.doFilter(request, response);
            return;
        }

        String message = (status.getMaintenanceMessage() != null && !status.getMaintenanceMessage().isBlank())
                ? status.getMaintenanceMessage()
                : PlatformStatusService.DEFAULT_MAINTENANCE_MESSAGE;

        response.setStatus(HttpStatus.SERVICE_UNAVAILABLE.value());
        response.setHeader("Retry-After", "60");
        response.setContentType("application/json;charset=UTF-8");

        ApiResponse<Map<String, Object>> payload = ApiResponse.<Map<String, Object>>builder()
                .success(false)
                .message(message)
                .data(Map.of(
                        "code", "MAINTENANCE_MODE",
                        "maintenanceMessage", message
                ))
                .build();

        response.getWriter().write(objectMapper.writeValueAsString(payload));
    }

    private boolean hasRoleAdmin(Authentication auth) {
        return auth.getAuthorities() != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    private boolean isAlwaysAllowed(String method, String path) {
        if ("GET".equalsIgnoreCase(method)) {
            return "/api/content/status".equals(path)
                    || "/actuator/health".equals(path)
                    || "/api/auth/me".equals(path);
        }
        if ("POST".equalsIgnoreCase(method)) {
            return "/api/auth/login".equals(path)
                    || "/api/auth/refresh".equals(path)
                    || "/api/auth/logout".equals(path)
                    || "/api/payments/ipn".equals(path)
                    || "/api/payments/transfer-ipn".equals(path);
        }
        return false;
    }

    private String normalizeForMatching(HttpServletRequest request) {
        String uri = request.getRequestURI();
        if (uri == null) {
            return "";
        }
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath)) {
            uri = uri.substring(contextPath.length());
        }
        String normalized = uri.replaceAll("/{2,}", "/");
        if (normalized.length() > 1 && normalized.endsWith("/")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        return normalized.toLowerCase(Locale.ROOT);
    }
}
