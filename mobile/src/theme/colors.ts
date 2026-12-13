/**
 * Charte Graphique et Utilitaires Stylistiques Mobile ReVibe FliP (US-39)
 *
 * Aligné sur les tokens du Design System (`./tokens.ts`) tout en restant
 * compatible à la fois avec Metro/Expo et le runner Node (`node --test`).
 */

export const colors = {
  primary: '#7e22ce',
  primaryHover: '#6b21a8',
  primaryDark: '#581c87',
  primaryLight: '#f3e8ff',
  primaryBorder: '#e9d5ff',
  primaryAccent: '#9333ea',
  secondary: '#db2777',
  secondaryAccent: '#ec4899',
  discount: '#e11d48',
  background: '#f8fafc',
  card: '#ffffff',
  surface: '#ffffff',
  surfaceSubtle: '#f1f5f9',
  text: '#0f172a',
  textPrimary: '#0f172a',
  textSecondary: '#475569',
  textMuted: '#64748b',
  border: '#e2e8f0',
  borderLight: '#f1f5f9',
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
  white: '#ffffff',
  black: '#000000',
  shadow: 'rgba(15, 23, 42, 0.06)',
};

export const formatPrice = (price?: number | null) => {
  if (price === undefined || price === null) return '0 FCFA';
  return Math.round(price).toLocaleString('fr-FR') + ' FCFA';
};
