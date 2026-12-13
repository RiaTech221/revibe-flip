/**
 * Utilitaires purs pour Cloudflare Turnstile Mobile (US-01, US-02, SEC-08)
 *
 * - Lecture de la clé publique `EXPO_PUBLIC_TURNSTILE_SITE_KEY`
 * - Construction de l'en-tête HTTP `X-Turnstile-Token`
 * - Génération du HTML embarqué WebView et parsing des événements du widget
 * - Messages d'erreur explicites en cas de refus anti-bot (403) ou d'échec
 */

export type TurnstileWebViewEvent =
  | { type: 'token'; token: string }
  | { type: 'expired' }
  | { type: 'error'; code?: string };

export const TURNSTILE_DEFAULT_BASE_URL = 'https://revibeflip.tech';

export function getTurnstileSiteKey(
  rawKey: string | undefined = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY
): string {
  return (rawKey || '').trim();
}

export function isTurnstileActive(
  siteKey: string | undefined = getTurnstileSiteKey()
): boolean {
  return Boolean((siteKey || '').trim());
}

export function getTurnstileBaseUrl(
  rawBaseUrl: string | undefined = process.env.EXPO_PUBLIC_TURNSTILE_BASE_URL
): string {
  const cleaned = (rawBaseUrl || '').trim().replace(/\/+$/, '');
  if (cleaned && /^https?:\/\//i.test(cleaned)) {
    return cleaned;
  }
  return TURNSTILE_DEFAULT_BASE_URL;
}

export function buildTurnstileConfig(
  token?: string | null
): { headers: { 'X-Turnstile-Token': string } } | undefined {
  const trimmed = (token || '').trim();
  if (!trimmed) return undefined;
  return {
    headers: {
      'X-Turnstile-Token': trimmed,
    },
  };
}

export function canSubmitWithTurnstile(
  turnstileEnabled: boolean,
  token?: string | null
): boolean {
  if (!turnstileEnabled) return true;
  return Boolean((token || '').trim());
}

export function parseTurnstileWebViewMessage(raw: string): TurnstileWebViewEvent | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.type === 'token' && typeof parsed.token === 'string' && parsed.token.trim()) {
      return { type: 'token', token: parsed.token.trim() };
    }
    if (parsed.type === 'expired') {
      return { type: 'expired' };
    }
    if (parsed.type === 'error') {
      return {
        type: 'error',
        code: typeof parsed.code === 'string' ? parsed.code : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function buildTurnstileWebViewHtml(siteKey: string): string {
  const safeKey = JSON.stringify(siteKey.trim());
  return `<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        background: transparent;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 70px;
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      }
      #cf-turnstile-container {
        display: flex;
        justify-content: center;
        align-items: center;
      }
    </style>
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>
  </head>
  <body>
    <div id="cf-turnstile-container"></div>
    <script>
      (function () {
        var siteKey = ${safeKey};
        function post(payload) {
          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.ReactNativeWebView.postMessage(JSON.stringify(payload));
          }
        }
        function mountWidget() {
          if (!window.turnstile || !window.turnstile.render) {
            setTimeout(mountWidget, 150);
            return;
          }
          try {
            window.turnstile.render('#cf-turnstile-container', {
              sitekey: siteKey,
              theme: 'light',
              callback: function (token) {
                post({ type: 'token', token: token });
              },
              'expired-callback': function () {
                post({ type: 'expired' });
              },
              'error-callback': function (code) {
                post({ type: 'error', code: code ? String(code) : 'widget_error' });
              }
            });
          } catch (e) {
            post({ type: 'error', code: 'render_failed' });
          }
        }
        window.addEventListener('error', function () {
          post({ type: 'error', code: 'script_load_failed' });
        });
        mountWidget();
      })();
    </script>
  </body>
</html>`;
}

export function extractTurnstileErrorMessage(err: any, fallback: string): string {
  const status = err?.response?.status;
  const backendMessage = err?.response?.data?.message;
  if (typeof backendMessage === 'string' && backendMessage.trim()) {
    return backendMessage.trim();
  }
  if (status === 403) {
    return 'Vérification anti-bot requise ou invalide. Veuillez revalider la vérification de sécurité.';
  }
  return fallback;
}
