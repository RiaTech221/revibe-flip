import React from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { designColors, designRadii, designSpacing, designTypography } from '../../theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  accessibilityLabel?: string;
}

const VARIANT_BG: Record<ButtonVariant, string> = {
  primary: designColors.primary,
  secondary: designColors.primaryLight,
  outline: designColors.surface,
  ghost: 'transparent',
  danger: designColors.danger,
};

const VARIANT_TEXT: Record<ButtonVariant, string> = {
  primary: designColors.white,
  secondary: designColors.primaryDark,
  outline: designColors.textPrimary,
  ghost: designColors.textSecondary,
  danger: designColors.white,
};

const VARIANT_BORDER: Record<ButtonVariant, string> = {
  primary: 'transparent',
  secondary: designColors.primaryBorder,
  outline: designColors.border,
  ghost: 'transparent',
  danger: 'transparent',
};

const SIZE_HEIGHT: Record<ButtonSize, number> = {
  sm: 36,
  md: 44,
  lg: 48,
};

/**
 * Bouton standard du Design System ReVibe FliP — Mobile (US-39).
 */
export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
  textStyle,
  accessibilityLabel,
}) => {
  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.base,
        {
          height: SIZE_HEIGHT[size],
          backgroundColor: VARIANT_BG[variant],
          borderColor: VARIANT_BORDER[variant],
          borderWidth: variant === 'outline' || variant === 'secondary' ? 1 : 0,
        },
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading && (
        <ActivityIndicator
          size="small"
          color={VARIANT_TEXT[variant]}
          style={styles.spinner}
        />
      )}
      <Text
        style={[
          styles.label,
          {
            color: VARIANT_TEXT[variant],
            fontSize: size === 'sm' ? designTypography.sizes.xs : designTypography.sizes.sm,
          },
          textStyle,
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: designSpacing[4],
    borderRadius: designRadii.lg,
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.6,
  },
  spinner: {
    marginRight: designSpacing[2],
  },
  label: {
    fontWeight: designTypography.weights.bold,
  },
});
