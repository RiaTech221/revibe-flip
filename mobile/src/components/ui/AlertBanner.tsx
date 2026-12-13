import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { designColors, designRadii, designSpacing, designTypography } from '../../theme/tokens';

export type AlertBannerVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertBannerProps {
  variant?: AlertBannerVariant;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
}

const PALETTE: Record<AlertBannerVariant, { bg: string; border: string; text: string }> = {
  info: { bg: designColors.infoLight, border: '#bfdbfe', text: designColors.infoText },
  success: { bg: designColors.successLight, border: '#a7f3d0', text: designColors.successText },
  warning: { bg: designColors.warningLight, border: '#fde68a', text: designColors.warningText },
  danger: { bg: designColors.dangerLight, border: '#fecaca', text: designColors.dangerText },
};

/**
 * Bandeau de message système du Design System ReVibe FliP — Mobile (US-39).
 */
export const AlertBanner: React.FC<AlertBannerProps> = ({
  variant = 'info',
  title,
  message,
  actionLabel,
  onAction,
  style,
}) => {
  const colors = PALETTE[variant];

  return (
    <View
      accessibilityRole={variant === 'danger' || variant === 'warning' ? 'alert' : 'text'}
      style={[
        styles.container,
        { backgroundColor: colors.bg, borderColor: colors.border },
        style,
      ]}
    >
      <View style={styles.textCol}>
        {title && <Text style={[styles.title, { color: colors.text }]}>{title}</Text>}
        <Text style={[styles.message, { color: colors.text }]}>{message}</Text>
      </View>
      {actionLabel && onAction && (
        <TouchableOpacity
          onPress={onAction}
          accessibilityRole="button"
          style={styles.actionBtn}
        >
          <Text style={[styles.actionText, { color: colors.text }]}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: designRadii.lg,
    padding: designSpacing[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: designSpacing[3],
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: designTypography.sizes.xs,
    fontWeight: designTypography.weights.extrabold,
  },
  message: {
    fontSize: designTypography.sizes.xs,
    fontWeight: designTypography.weights.semibold,
    lineHeight: 18,
  },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: designRadii.md,
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  actionText: {
    fontSize: designTypography.sizes.xs,
    fontWeight: designTypography.weights.bold,
  },
});
