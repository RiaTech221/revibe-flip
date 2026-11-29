/**
 * ToastBanner — Bandeau de notification flottant ReVibe FliP Mobile
 *
 * Affiché HORS du ScrollView, ancré juste sous le Header, toujours visible
 * quelle que soit la position de scroll de l'écran.
 *
 * Usage :
 *   <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />
 *
 * Props :
 *   feedback   : { type: 'success' | 'error' | 'warning'; message: string } | null
 *   onDismiss  : callback appelé sur la croix ou après autoDismissMs
 *   autoDismissMs : délai de disparition automatique (défaut 4 s pour succès, jamais pour erreur)
 */

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react-native';
import { colors } from '../../theme/colors';

export type FeedbackState = {
  type: 'success' | 'error' | 'warning';
  message: string;
} | null;

interface ToastBannerProps {
  feedback: FeedbackState;
  onDismiss: () => void;
  /** ms avant fermeture auto pour les succès. 0 = pas d'auto-dismiss. Défaut 4000. */
  autoDismissMs?: number;
}

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: Info,
} as const;

const ICON_COLORS = {
  success: '#047857',
  error: colors.danger,
  warning: '#92400e',
} as const;

const BG_COLORS = {
  success: '#ecfdf5',
  error: '#fef2f2',
  warning: '#fffbeb',
} as const;

const BORDER_COLORS = {
  success: '#a7f3d0',
  error: '#fecaca',
  warning: '#fde68a',
} as const;

const TEXT_COLORS = {
  success: '#065f46',
  error: '#991b1b',
  warning: '#78350f',
} as const;

export const ToastBanner: React.FC<ToastBannerProps> = ({
  feedback,
  onDismiss,
  autoDismissMs = 4000,
}) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-8)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (feedback) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();

      const delay = autoDismissMs > 0 && feedback.type === 'success' ? autoDismissMs : 0;
      if (delay > 0) {
        timerRef.current = setTimeout(() => {
          Animated.parallel([
            Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }),
            Animated.timing(translateY, { toValue: -8, duration: 250, useNativeDriver: true }),
          ]).start(() => onDismiss());
        }, delay);
      }
    } else {
      opacity.setValue(0);
      translateY.setValue(-8);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [feedback, autoDismissMs]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!feedback) return null;

  const Icon = ICONS[feedback.type];

  return (
    <Animated.View
      style={[
        styles.banner,
        {
          backgroundColor: BG_COLORS[feedback.type],
          borderColor: BORDER_COLORS[feedback.type],
          opacity,
          transform: [{ translateY }],
        },
      ]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Icon size={16} color={ICON_COLORS[feedback.type]} style={styles.icon} />
      <Text
        style={[styles.message, { color: TEXT_COLORS[feedback.type] }]}
        numberOfLines={4}
      >
        {feedback.message}
      </Text>
      <TouchableOpacity
        onPress={onDismiss}
        accessibilityLabel="Fermer la notification"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.closeBtn}
      >
        <X size={14} color={ICON_COLORS[feedback.type]} />
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  banner: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  icon: { flexShrink: 0 },
  message: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  closeBtn: { flexShrink: 0, marginLeft: 2 },
});

export default ToastBanner;
