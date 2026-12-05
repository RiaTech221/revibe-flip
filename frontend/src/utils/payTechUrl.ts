const ALLOWED_PAYMENT_HOSTS = ['paytech.sn', 'www.paytech.sn'] as const;

/**
 * Valide strictement une URL de redirection PayTech côté web.
 * Règle : protocole HTTPS obligatoire, nom d'hôte exactement paytech.sn ou se terminant par .paytech.sn,
 * sans identifiants intégrés dans l'URL.
 * Pourquoi : bloque toute redirection ouverte ou schéma dangereux avant window.location.href.
 */
export function isAllowedPayTechUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    return ALLOWED_PAYMENT_HOSTS.some(
      (host) => hostname === host || hostname.endsWith(`.${host}`)
    );
  } catch {
    return false;
  }
}
