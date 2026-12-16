package com.revibeflip.security;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

/**
 * Tests unitaires du filtre et du service anti-bot Cloudflare Turnstile :
 * - Rejet HTTP 403 si le jeton est absent, invalide ou expiré lorsque Turnstile est activé.
 * - Passage normal si le jeton est validé.
 * - Désactivation propre si enabled=false ou clé secrète absente.
 */
class TurnstileSecurityTest {

    @Test
    @DisplayName("TurnstileService est inactif tant que enabled=false ou secretKey vide")
    void serviceDisabledWithoutFlagOrSecret() {
        assertThat(new TurnstileService(false, "").isEnabled()).isFalse();
        assertThat(new TurnstileService(true, "   ").isEnabled()).isFalse();
        assertThat(new TurnstileService(false, "secret-key-value").isEnabled()).isFalse();
        assertThat(new TurnstileService(true, "secret-key-value").isEnabled()).isTrue();
    }

    @Test
    @DisplayName("TurnstileService rejette un jeton absent ou vide lorsqu'il est activé")
    void serviceRejectsBlankTokenWhenEnabled() {
        TurnstileService service = new TurnstileService(true, "secret-key-value");
        assertThat(service.verifyToken(null, "203.0.113.10")).isFalse();
        assertThat(service.verifyToken("   ", "203.0.113.10")).isFalse();
    }

    @Test
    @DisplayName("TurnstileFilter renvoie HTTP 403 sur POST /api/auth/login si le jeton est absent ou invalide")
    void filterRejectsInvalidOrMissingTokenOnLogin() throws Exception {
        TurnstileService turnstileService = mock(TurnstileService.class);
        RateLimitFilter rateLimitFilter = mock(RateLimitFilter.class);
        when(turnstileService.isEnabled()).thenReturn(true);
        when(rateLimitFilter.extractClientIp(any())).thenReturn("203.0.113.10");
        when(turnstileService.verifyToken("invalid-token", "203.0.113.10")).thenReturn(false);

        TurnstileFilter filter = new TurnstileFilter(turnstileService, rateLimitFilter);
        FilterChain chain = mock(FilterChain.class);

        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
        req.addHeader("Origin", "https://revibeflip.tech");
        req.addHeader("X-Turnstile-Token", "invalid-token");
        MockHttpServletResponse res = new MockHttpServletResponse();

        filter.doFilter(req, res, chain);

        assertThat(res.getStatus()).isEqualTo(403);
        assertThat(res.getContentAsString()).contains("Vérification anti-bot requise ou invalide");
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    @DisplayName("TurnstileFilter renvoie HTTP 403 sur POST /api/auth/register et /api/contact sans jeton")
    void filterRejectsMissingTokenOnRegisterAndContact() throws Exception {
        TurnstileService turnstileService = mock(TurnstileService.class);
        RateLimitFilter rateLimitFilter = mock(RateLimitFilter.class);
        when(turnstileService.isEnabled()).thenReturn(true);
        when(rateLimitFilter.extractClientIp(any())).thenReturn("203.0.113.10");
        when(turnstileService.verifyToken(null, "203.0.113.10")).thenReturn(false);

        TurnstileFilter filter = new TurnstileFilter(turnstileService, rateLimitFilter);
        FilterChain chain = mock(FilterChain.class);

        for (String path : new String[]{"/api/auth/register", "/api/auth/forgot-password", "/api/contact"}) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", path);
            req.addHeader("Origin", "https://revibeflip.tech");
            MockHttpServletResponse res = new MockHttpServletResponse();

            filter.doFilter(req, res, chain);

            assertThat(res.getStatus()).as("Chemin %s doit renvoyer 403", path).isEqualTo(403);
        }
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    @DisplayName("TurnstileFilter laisse passer POST /api/auth/login lorsque Cloudflare valide le jeton")
    void filterAllowsValidToken() throws Exception {
        TurnstileService turnstileService = mock(TurnstileService.class);
        RateLimitFilter rateLimitFilter = mock(RateLimitFilter.class);
        when(turnstileService.isEnabled()).thenReturn(true);
        when(rateLimitFilter.extractClientIp(any())).thenReturn("203.0.113.10");
        when(turnstileService.verifyToken("valid-cf-token", "203.0.113.10")).thenReturn(true);

        TurnstileFilter filter = new TurnstileFilter(turnstileService, rateLimitFilter);
        FilterChain chain = mock(FilterChain.class);

        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
        req.addHeader("Origin", "https://revibeflip.tech");
        req.addHeader("X-Turnstile-Token", "valid-cf-token");
        MockHttpServletResponse res = new MockHttpServletResponse();

        filter.doFilter(req, res, chain);

        assertThat(res.getStatus()).isEqualTo(200);
        verify(chain, times(1)).doFilter(req, res);
    }

    @Test
    @DisplayName("TurnstileFilter ne bloque pas les requêtes GET publiques")
    void filterIgnoresPublicGetRoutes() throws Exception {
        TurnstileService turnstileService = mock(TurnstileService.class);
        RateLimitFilter rateLimitFilter = mock(RateLimitFilter.class);
        when(turnstileService.isEnabled()).thenReturn(true);

        TurnstileFilter filter = new TurnstileFilter(turnstileService, rateLimitFilter);
        FilterChain chain = mock(FilterChain.class);

        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/products");
        MockHttpServletResponse res = new MockHttpServletResponse();

        filter.doFilter(req, res, chain);

        verify(turnstileService, never()).verifyToken(any(), any());
        verify(chain, times(1)).doFilter(req, res);
    }

    @Test
    @DisplayName("TurnstileFilter exempte les clients mobiles natifs (POST sans en-tête Origin)")
    void filterBypassesNativeMobileClientsWithoutOrigin() throws Exception {
        TurnstileService turnstileService = mock(TurnstileService.class);
        RateLimitFilter rateLimitFilter = mock(RateLimitFilter.class);
        when(turnstileService.isEnabled()).thenReturn(true);

        TurnstileFilter filter = new TurnstileFilter(turnstileService, rateLimitFilter);
        FilterChain chain = mock(FilterChain.class);

        // React Native / Expo n'envoie pas d'Origin sur ses requêtes POST
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/register");
        MockHttpServletResponse res = new MockHttpServletResponse();

        filter.doFilter(req, res, chain);

        verify(turnstileService, never()).verifyToken(any(), any());
        verify(chain, times(1)).doFilter(req, res);
    }
}
