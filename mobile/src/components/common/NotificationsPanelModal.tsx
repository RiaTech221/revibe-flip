/**
 * Panneau / Modale du Centre de Notifications In-App Mobile ReVibe FliP (US-26)
 *
 * - Affiche les alertes récentes de l'utilisateur connecté
 * - Remet le compteur à zéro à l'ouverture (via NotificationContext)
 * - Permet de marquer individuellement ou globalement comme lu
 * - Redirige directement vers OrderDetailScreen ou ChatScreen selon le lien de l'alerte
 */

import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  Bell,
  CheckCheck,
  ChevronRight,
  MessageCircle,
  Package,
  Star,
  Tag,
  X,
} from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { useNotifications } from '../../context/NotificationContext';
import {
  formatNotificationRelativeTime,
  resolveNotificationTarget,
} from '../../utils/notificationHelpers';
import type { AppNotification } from '../../types';

function renderNotificationIcon(type?: string) {
  const normalized = (type || '').toUpperCase();
  if (normalized === 'NEW_MESSAGE') {
    return <MessageCircle size={18} color={colors.primary} />;
  }
  if (normalized.includes('OFFER')) {
    return <Tag size={18} color="#B45309" />;
  }
  if (normalized.includes('ORDER') || normalized.includes('PAYMENT') || normalized.includes('DELIVERY')) {
    return <Package size={18} color="#047857" />;
  }
  if (normalized === 'NEW_REVIEW') {
    return <Star size={18} color="#D97706" />;
  }
  return <Bell size={18} color={colors.primary} />;
}

export const NotificationsPanelModal: React.FC = () => {
  const navigation = useNavigation<any>();
  const {
    notifications,
    loading,
    isPanelOpen,
    closePanel,
    refreshNotifications,
    markNotificationRead,
    markAllAsRead,
  } = useNotifications();

  const handlePressNotification = (notif: AppNotification) => {
    if (!notif.isRead) {
      markNotificationRead(notif.id);
    }
    closePanel();
    const target = resolveNotificationTarget(notif);
    navigation.navigate(target.screen, target.params);
  };

  return (
    <Modal
      visible={isPanelOpen}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={closePanel}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <Bell size={20} color={colors.primary} />
            <Text style={styles.headerTitle}>Notifications</Text>
          </View>
          <View style={styles.headerActions}>
            {notifications.some((n) => !n.isRead) && (
              <TouchableOpacity
                onPress={markAllAsRead}
                style={styles.markAllBtn}
                activeOpacity={0.75}
              >
                <CheckCheck size={15} color={colors.primary} />
                <Text style={styles.markAllText}>Tout lire</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={closePanel}
              accessibilityRole="button"
              accessibilityLabel="Fermer les notifications"
              style={styles.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={20} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {loading && notifications.length === 0 ? (
          <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
        ) : notifications.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconCircle}>
              <Bell size={32} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>Aucune notification</Text>
            <Text style={styles.emptySubtitle}>
              Vos alertes de commandes, paiements sécurisés, offres et messages apparaîtront ici en temps réel.
            </Text>
          </View>
        ) : (
          <FlatList
            data={notifications}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl refreshing={loading} onRefresh={refreshNotifications} />
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handlePressNotification(item)}
                style={[styles.itemRow, !item.isRead && styles.itemRowUnread]}
              >
                <View style={styles.iconCircle}>
                  {renderNotificationIcon(item.type)}
                </View>

                <View style={styles.itemCopy}>
                  <View style={styles.itemTopRow}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.itemTime}>
                      {formatNotificationRelativeTime(item.createdAt)}
                    </Text>
                  </View>
                  <Text style={styles.itemMessage} numberOfLines={2}>
                    {item.message}
                  </Text>
                </View>

                <View style={styles.itemRight}>
                  {!item.isRead && <View style={styles.unreadDot} />}
                  <ChevronRight size={16} color={colors.textMuted} />
                </View>
              </TouchableOpacity>
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  markAllBtn: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  markAllText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: 10,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 32,
  },
  emptyIconCircle: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 32,
    height: 64,
    justifyContent: 'center',
    marginBottom: 16,
    width: 64,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  listContent: {
    paddingVertical: 8,
  },
  itemRow: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderBottomColor: colors.borderLight,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  itemRowUnread: {
    backgroundColor: colors.primaryLight,
  },
  iconCircle: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: 12,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  itemCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  itemTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    color: colors.textPrimary,
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  itemTime: {
    color: colors.textMuted,
    fontSize: 11,
  },
  itemMessage: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  itemRight: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  unreadDot: {
    backgroundColor: colors.primary,
    borderRadius: 4,
    height: 8,
    width: 8,
  },
});

export default NotificationsPanelModal;
