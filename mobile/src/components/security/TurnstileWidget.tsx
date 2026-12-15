/**
 * Widget Anti-Bot Cloudflare Turnstile Mobile (US-01, US-02, SEC-08)
 *
 * - Inactif et invisible si `EXPO_PUBLIC_TURNSTILE_SITE_KEY` n'est pas configurée
 * - Sur iOS / Android : utilise une vue web intégrée (`react-native-webview`)
 * - Sur Expo Web : charge directement le script officiel Cloudflare Turnstile
 * - Remonte le jeton via `onToken`, gère l'expiration, les erreurs et le bouton Réessayer
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { RefreshCw, ShieldAlert } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import {
  buildTurnstileWebViewHtml,
  getTurnstileBaseUrl,
  getTurnstileSiteKey,
  isTurnstileActive,
  parseTurnstileWebViewMessage,
} from '../../utils/turnstileHelpers';

export const TURNSTILE_SITE_KEY = getTurnstileSiteKey();
export const isTurnstileEnabled = isTurnstileActive(TURNSTILE_SITE_KEY);

// User-agent Chrome mobile : le WebView Android annonce "; wv" et Cloudflare
// fait alors boucler la challenge sans jamais émettre de token ni d'erreur.
const TURNSTILE_WEBVIEW_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

interface TurnstileWidgetProps {
  onToken: (token: string) => void;
  onError?: (message: string) => void;
  resetSignal?: number;
  siteKey?: string;
}

const TURNSTILE_WEB_SCRIPT_ID = 'cf-turnstile-mobile-web-script';

function loadWebTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('DOM indisponible'));
  }
  const win = window as any;
  if (win.turnstile) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.getElementById(TURNSTILE_WEB_SCRIPT_ID);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Turnstile load failed')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.id = TURNSTILE_WEB_SCRIPT_ID;
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Turnstile load failed'));
    document.head.appendChild(script);
  });
}

export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({
  onToken,
  onError,
  resetSignal = 0,
  siteKey: propSiteKey,
}) => {
  const effectiveSiteKey = (propSiteKey ?? TURNSTILE_SITE_KEY).trim();
  const enabled = isTurnstileActive(effectiveSiteKey);

  const [reloadNonce, setReloadNonce] = useState(0);
  const [loading, setLoading] = useState(true);
  const [widgetError, setWidgetError] = useState<string | null>(null);

  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);
  onTokenRef.current = onToken;
  onErrorRef.current = onError;

  const webContainerRef = useRef<any>(null);
  const webWidgetIdRef = useRef<string | null>(null);

  const htmlSource = useMemo(
    () => (enabled ? buildTurnstileWebViewHtml(effectiveSiteKey) : ''),
    [enabled, effectiveSiteKey]
  );
  const baseUrl = useMemo(() => getTurnstileBaseUrl(), []);

  // Réinitialisation demandée par le parent (ex. après soumission ou erreur 403)
  useEffect(() => {
    if (!enabled || resetSignal === 0) return;
    setWidgetError(null);
    onTokenRef.current('');

    if (Platform.OS === 'web') {
      const win = typeof window !== 'undefined' ? (window as any) : null;
      if (win?.turnstile && webWidgetIdRef.current) {
        try {
          win.turnstile.reset(webWidgetIdRef.current);
          return;
        } catch {
          // Fallback sur rechargement complet
        }
      }
    }

    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, [enabled, resetSignal]);

  // Montage du widget sur Expo Web
  useEffect(() => {
    if (!enabled || Platform.OS !== 'web') return;
    let cancelled = false;
    setLoading(true);
    setWidgetError(null);

    loadWebTurnstileScript()
      .then(() => {
        if (cancelled) return;
        const win = window as any;
        const container = webContainerRef.current;
        if (!container || !win?.turnstile) {
          throw new Error('Conteneur Turnstile indisponible');
        }
        container.innerHTML = '';
        webWidgetIdRef.current = win.turnstile.render(container, {
          sitekey: effectiveSiteKey,
          theme: 'light',
          callback: (token: string) => {
            setWidgetError(null);
            onTokenRef.current(token);
          },
          'expired-callback': () => {
            onTokenRef.current('');
            const msg = 'La vérification anti-bot a expiré. Veuillez la renouveler.';
            setWidgetError(msg);
            onErrorRef.current?.(msg);
          },
          'error-callback': () => {
            onTokenRef.current('');
            const msg = 'Impossible de charger la vérification anti-bot. Réessayez.';
            setWidgetError(msg);
            onErrorRef.current?.(msg);
          },
        });
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
        const msg = 'Échec du chargement de la vérification de sécurité Cloudflare Turnstile.';
        setWidgetError(msg);
        onErrorRef.current?.(msg);
      });

    return () => {
      cancelled = true;
      const win = typeof window !== 'undefined' ? (window as any) : null;
      if (win?.turnstile && webWidgetIdRef.current) {
        try {
          win.turnstile.remove(webWidgetIdRef.current);
        } catch {
          // Ignorer
        }
        webWidgetIdRef.current = null;
      }
    };
  }, [enabled, effectiveSiteKey, reloadNonce]);

  if (!enabled) {
    return null;
  }

  const handleRetry = () => {
    setWidgetError(null);
    setLoading(true);
    onTokenRef.current('');
    setReloadNonce((n) => n + 1);
  };

  const handleWebViewMessage = (event: WebViewMessageEvent) => {
    const parsed = parseTurnstileWebViewMessage(event.nativeEvent.data);
    if (!parsed) return;

    if (parsed.type === 'token') {
      setLoading(false);
      setWidgetError(null);
      onTokenRef.current(parsed.token);
      return;
    }

    if (parsed.type === 'expired') {
      setLoading(false);
      onTokenRef.current('');
      const msg = 'La vérification anti-bot a expiré. Veuillez la renouveler.';
      setWidgetError(msg);
      onErrorRef.current?.(msg);
      return;
    }

    if (parsed.type === 'error') {
      setLoading(false);
      onTokenRef.current('');
      const msg = 'Échec de la vérification anti-bot. Vérifiez votre connexion et réessayez.';
      setWidgetError(msg);
      onErrorRef.current?.(msg);
    }
  };

  return (
    <View style={styles.container}>
      {Platform.OS === 'web' ? (
        <View style={styles.webHost}>
          {loading && <ActivityIndicator size="small" color={colors.primary} />}
          <div ref={webContainerRef} style={{ display: 'flex', justifyContent: 'center' }} />
        </View>
      ) : (
        <View style={styles.webViewWrap}>
          {loading && (
            <View style={styles.loaderOverlay}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          )}
          <WebView
            key={`turnstile-${reloadNonce}`}
            originWhitelist={['https://*', 'http://*']}
            source={{ html: htmlSource, baseUrl }}
            onMessage={handleWebViewMessage}
            onLoadEnd={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              onTokenRef.current('');
              const msg = 'Impossible de charger la vérification anti-bot. Réessayez.';
              setWidgetError(msg);
              onErrorRef.current?.(msg);
            }}
            javaScriptEnabled
            domStorageEnabled
            userAgent={
              Platform.OS === 'android' ? TURNSTILE_WEBVIEW_USER_AGENT : undefined
            }
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            setSupportMultipleWindows={false}
            scrollEnabled={false}
            style={styles.webView}
          />
        </View>
      )}

      {widgetError ? (
        <View style={styles.errorRow}>
          <ShieldAlert size={15} color={colors.danger} />
          <Text style={styles.errorText}>{widgetError}</Text>
          <TouchableOpacity
            onPress={handleRetry}
            style={styles.retryBtn}
            activeOpacity={0.8}
          >
            <RefreshCw size={12} color={colors.primary} />
            <Text style={styles.retryText}>Réessayer</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 10,
    width: '100%',
  },
  webHost: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 70,
  },
  webViewWrap: {
    alignSelf: 'center',
    backgroundColor: 'transparent',
    height: 76,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  webView: {
    backgroundColor: 'transparent',
    flex: 1,
  },
  loaderOverlay: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 1,
  },
  errorRow: {
    alignItems: 'center',
    backgroundColor: colors.dangerLight,
    borderColor: '#FECACA',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  errorText: {
    color: colors.danger,
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  retryBtn: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  retryText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
});

export default TurnstileWidget;
