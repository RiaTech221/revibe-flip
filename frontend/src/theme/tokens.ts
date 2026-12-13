/**
 * Tokens du Design System ReVibe FliP — Web (US-39)
 * Alignés strictement avec `mobile/src/theme/tokens.ts` et `frontend/src/styles/tokens.css`.
 */

export const designColors = {
  // Marque
  primary: '#7e22ce',
  primaryHover: '#6b21a8',
  primaryDark: '#581c87',
  primaryLight: '#f3e8ff',
  primaryBorder: '#e9d5ff',
  primaryAccent: '#9333ea',

  secondary: '#db2777',
  secondaryAccent: '#ec4899',
  discount: '#e11d48',

  // Neutres & surfaces
  background: '#f8fafc',
  surface: '#ffffff',
  surfaceSubtle: '#f1f5f9',
  textPrimary: '#0f172a',
  textSecondary: '#475569',
  textMuted: '#64748b',
  border: '#e2e8f0',
  borderLight: '#f1f5f9',
  white: '#ffffff',
  black: '#000000',

  // Sémantique (contrastes WCAG AA vérifiés)
  success: '#047857',
  successAccent: '#10b981',
  successLight: '#ecfdf5',
  successText: '#065f46',

  warning: '#b45309',
  warningAccent: '#f59e0b',
  warningLight: '#fffbeb',
  warningText: '#92400e',

  danger: '#dc2626',
  dangerAccent: '#ef4444',
  dangerLight: '#fef2f2',
  dangerText: '#991b1b',

  info: '#1d4ed8',
  infoLight: '#eff6ff',
  infoText: '#1e40af',
} as const;

export const designTypography = {
  fontFamilySans: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  sizes: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
  },
  weights: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
  },
} as const;

export const designSpacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export const designRadii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
} as const;

export const designBreakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1440,
} as const;

export const designIconSizes = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
} as const;

/**
 * Calcule le ratio de contraste WCAG 2.1 entre deux couleurs hexadécimales (#RRGGBB).
 */
export function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const lum1 = getRelativeLuminance(foregroundHex);
  const lum2 = getRelativeLuminance(backgroundHex);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}
