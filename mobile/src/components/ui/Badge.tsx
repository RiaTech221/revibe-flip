import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { designColors, designRadii, designTypography } from '../../theme/tokens';

export type BadgeVariant = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  dot?: boolean;
  style?: ViewStyle;
}

const BADGE_PALETTE: Record<BadgeVariant, { bg: string; text: string; dot: string; border: string }> = {
  primary: {
    bg: designColors.primaryLight,
    text: designColors.primaryDark,
    dot: designColors.primary,
    border: designColors.primaryBorder,
  },
  success: {
    bg: designColors.successLight,
    text: designColors.successText,
    dot: designColors.success,
    border: '#a7f3d0',
  },
  warning: {
    bg: designColors.warningLight,
    text: designColors.warningText,
    dot: designColors.warning,
    border: '#fde68a',
  },
  danger: {
    bg: designColors.dangerLight,
    text: designColors.dangerText,
    dot: designColors.danger,
    border: '#fecaca',
  },
  info: {
    bg: designColors.infoLight,
    text: designColors.infoText,
    dot: designColors.info,
    border: '#bfdbfe',
  },
  neutral: {
    bg: designColors.surfaceSubtle,
    text: designColors.textPrimary,
    dot: designColors.textMuted,
    border: designColors.border,
  },
};

/**
 * Badge de statut du Design System ReVibe FliP — Mobile (US-39).
 */
export const Badge: React.FC<BadgeProps> = ({
  label,
  variant = 'neutral',
  dot = false,
  style,
}) => {
  const palette = BADGE_PALETTE[variant];

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.bg, borderColor: palette.border },
        style,
      ]}
    >
      {dot && <View style={[styles.dot, { backgroundColor: palette.dot }]} />}
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: designRadii.full,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: designTypography.sizes.xs,
    fontWeight: designTypography.weights.bold,
  },
});
