/**
 * Bouton Cloche de Notifications avec Badge Temps Réel (US-26)
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Bell } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';

export const NotificationBellButton: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const { unreadCount, openPanel } = useNotifications();

  if (!isAuthenticated) {
    return null;
  }

  return (
    <TouchableOpacity
      onPress={openPanel}
      accessibilityRole="button"
      accessibilityLabel={
        unreadCount > 0
          ? `Notifications (${unreadCount} non lues)`
          : 'Notifications'
      }
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={styles.button}
      activeOpacity={0.75}
    >
      <Bell size={21} color={colors.textPrimary} />
      {unreadCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.borderLight,
    borderRadius: 12,
    borderWidth: 1,
    height: 38,
    justifyContent: 'center',
    position: 'relative',
    width: 38,
  },
  badge: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderColor: colors.white,
    borderRadius: 999,
    borderWidth: 1.5,
    height: 18,
    justifyContent: 'center',
    minWidth: 18,
    paddingHorizontal: 4,
    position: 'absolute',
    right: -4,
    top: -4,
  },
  badgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '800',
  },
});

export default NotificationBellButton;
