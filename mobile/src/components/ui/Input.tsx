import React, { useState } from 'react';
import { View, Text, TextInput, TextInputProps, StyleSheet } from 'react-native';
import { designColors, designRadii, designSpacing, designTypography } from '../../theme/tokens';

export interface InputProps extends TextInputProps {
  label?: string;
  helperText?: string;
  error?: string | null;
}

/**
 * Champ de saisie standard du Design System ReVibe FliP — Mobile (US-39).
 */
export const Input: React.FC<InputProps> = ({
  label,
  helperText,
  error,
  style,
  editable = true,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.container}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TextInput
        editable={editable}
        placeholderTextColor={designColors.textMuted}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          focused && styles.inputFocused,
          Boolean(error) && styles.inputError,
          !editable && styles.inputDisabled,
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  label: {
    fontSize: designTypography.sizes.xs,
    fontWeight: designTypography.weights.bold,
    color: designColors.textPrimary,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: designSpacing[3],
    borderRadius: designRadii.lg,
    backgroundColor: designColors.background,
    borderWidth: 1,
    borderColor: designColors.border,
    fontSize: designTypography.sizes.sm,
    color: designColors.textPrimary,
  },
  inputFocused: {
    borderColor: designColors.primary,
    backgroundColor: designColors.surface,
  },
  inputError: {
    borderColor: designColors.danger,
  },
  inputDisabled: {
    opacity: 0.6,
  },
  errorText: {
    fontSize: designTypography.sizes.xs,
    fontWeight: designTypography.weights.semibold,
    color: designColors.dangerText,
  },
  helperText: {
    fontSize: 11,
    color: designColors.textSecondary,
  },
});
