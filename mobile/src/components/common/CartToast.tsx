/**
 * Toast global du panier (CartToast) ReVibe FliP Mobile
 *
 * Affiche les retours du CartContext (ajout réussi, doublon, erreurs)
 * en haut de l'écran, auto-masqué après quelques secondes.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { useCart } from '../../context/CartContext';

const TOAST_STYLES = {
  success: { bg: colors.successLight, border: '#A7F3D0', text: colors.successText, Icon: CheckCircle2 },
  info: { bg: colors.primaryLight, border: colors.primaryBorder, text: colors.primaryDark, Icon: Info },
  warning: { bg: colors.warningLight, border: '#FDE68A', text: colors.warningText, Icon: AlertTriangle },
  danger: { bg: colors.dangerLight, border: '#FECACA', text: colors.dangerText, Icon: XCircle },
} as const;

export const CartToast: React.FC = () => {
  const { toast, hideToast } = useCart();
  const insets = useSafeAreaInsets();

  if (!toast) return null;
  const { bg, border, text, Icon } = TOAST_STYLES[toast.type];

  return (
    <View style={[styles.wrapper, { top: insets.top + 8 }]} pointerEvents="box-none">
      <View style={[styles.toast, { backgroundColor: bg, borderColor: border }]}>
        <Icon size={18} color={text} />
        <View style={styles.textWrap}>
          {toast.title ? <Text style={[styles.title, { color: text }]}>{toast.title}</Text> : null}
          <Text style={[styles.message, { color: text }]} numberOfLines={2}>
            {toast.message}
          </Text>
        </View>
        <TouchableOpacity onPress={hideToast} hitSlop={8}>
          <X size={16} color={text} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 999,
    elevation: 999,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 6,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 1,
  },
  message: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
  },
});
