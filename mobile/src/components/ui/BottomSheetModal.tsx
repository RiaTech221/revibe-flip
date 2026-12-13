import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { X } from 'lucide-react-native';
import { designColors, designRadii, designSpacing, designTypography } from '../../theme/tokens';

export interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  closeOnBackdropPress?: boolean;
}

/**
 * Modale standard du Design System ReVibe FliP — Mobile (panneau du bas, US-39).
 * Ferme avec la croix, le tap à l'extérieur et le bouton retour Android (`onRequestClose`).
 */
export const BottomSheetModal: React.FC<BottomSheetModalProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  closeOnBackdropPress = true,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (closeOnBackdropPress) {
              onClose();
            }
          }}
        />

        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.titleBlock}>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              {subtitle && (
                <Text style={styles.subtitle} numberOfLines={2}>
                  {subtitle}
                </Text>
              )}
            </View>

            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fermer"
              style={styles.closeBtn}
            >
              <X size={20} color={designColors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>

          {footer && <View style={styles.footer}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: designColors.surface,
    borderTopLeftRadius: designRadii['2xl'],
    borderTopRightRadius: designRadii['2xl'],
    maxHeight: '88%',
    paddingBottom: Platform.OS === 'ios' ? designSpacing[6] : designSpacing[4],
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: designRadii.full,
    backgroundColor: designColors.border,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: designSpacing[5],
    paddingVertical: designSpacing[3],
    borderBottomWidth: 1,
    borderBottomColor: designColors.borderLight,
    gap: designSpacing[3],
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: designTypography.sizes.base,
    fontWeight: designTypography.weights.extrabold,
    color: designColors.textPrimary,
  },
  subtitle: {
    fontSize: designTypography.sizes.xs,
    color: designColors.textSecondary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: designRadii.md,
    backgroundColor: designColors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: designSpacing[5],
  },
  footer: {
    paddingHorizontal: designSpacing[5],
    paddingTop: designSpacing[3],
    borderTopWidth: 1,
    borderTopColor: designColors.borderLight,
  },
});
