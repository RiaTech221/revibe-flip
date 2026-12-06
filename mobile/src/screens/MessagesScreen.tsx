/**
 * Écran Liste des Discussions (MessagesScreen) ReVibe FliP Mobile
 *
 * Boîte de réception des messages de l'utilisateur alignée sur le Web :
 *  - Liste des fils uniques par vendeur/acheteur avec aperçu du dernier message et horodatage
 *  - Miniatures de l'article négocié et nom de l'interlocuteur
 *  - Pastilles numériques en temps réel indiquant le nombre de messages non lus
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  SafeAreaView,
  RefreshControl,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Conversation } from '../types';
import { colors, formatPrice } from '../theme/colors';
import { Header } from '../components/common/Header';
import { ToastBanner } from '../components/common/ToastBanner';
import { MessageCircle, Search, Tag, X } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { featureBlocked } from '../utils/platformStatus';
import { useMessaging } from '../context/MessagingContext';
import { chatService } from '../services';
import { formatImageUrl } from '../utils/imageUrl';
import { formatNotificationRelativeTime } from '../utils/notificationHelpers';

export const MessagesScreen = ({ navigation }: any) => {
  const { user, isAuthenticated } = useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const messagingDisabled = featureBlocked(platformStatus, 'MESSAGING');
  const { lastIncomingMessageAt, refreshUnreadCount } = useMessaging();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const fetchConversations = useCallback(async (silent = false) => {
    if (!isAuthenticated) {
      setConversations([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      if (!silent) setLoading(true);
      const data = await chatService.getConversations();
      setConversations(data);
    } catch (err) {
      console.warn('Error loading conversations', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      fetchConversations(conversations.length > 0);
      refreshUnreadCount();
    }, [fetchConversations, refreshUnreadCount, conversations.length])
  );

  useEffect(() => {
    if (lastIncomingMessageAt > 0) {
      fetchConversations(true);
    }
  }, [lastIncomingMessageAt, fetchConversations]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchConversations(true);
    refreshUnreadCount();
  };

  const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  const filteredConversations = conversations.filter((c) => {
    if (unreadOnly && !(c.unreadCount > 0)) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const other =
      c.buyer?.id === user?.id ? c.seller : c.buyer;
    return (
      (other?.fullName || c.otherUserName || '').toLowerCase().includes(q) ||
      (c.productTitle || c.product?.title || '').toLowerCase().includes(q) ||
      (c.lastMessagePreview || c.lastMessage || c.lastMessageContent || '')
        .toLowerCase()
        .includes(q)
    );
  });

  const renderItem = ({ item }: { item: Conversation }) => {
    const hasOffer = !!item.activeOffer;
    const otherUser =
      item.buyer?.id && item.buyer.id === user?.id ? item.seller : item.buyer;
    const otherUserName = otherUser?.fullName || item.otherUserName || 'Utilisateur';
    const productTitle = item.productTitle || item.product?.title;
    const rawThumb =
      item.productImageUrl ||
      item.product?.primaryImage ||
      item.productImage ||
      otherUser?.profilePicture ||
      otherUser?.avatarUrl;
    const resolvedThumb = formatImageUrl(rawThumb);
    const preview =
      item.lastMessagePreview ||
      item.lastMessage ||
      item.lastMessageContent ||
      'Nouvelle conversation';
    const timestamp = item.lastMessageAt || item.lastMessageTime || item.lastMessageDate;
    const unread = item.unreadCount || 0;

    return (
      <TouchableOpacity
        style={[styles.conversationItem, unread > 0 && styles.unreadConversationItem]}
        onPress={() => {
          if (unread > 0) {
            setConversations((prev) =>
              prev.map((c) => (c.id === item.id ? { ...c, unreadCount: 0 } : c))
            );
          }
          navigation.navigate('Chat', {
            conversationId: item.id,
            productId: item.productId || item.product?.id,
            sellerId: item.seller?.id,
            conversation: item,
          });
        }}
      >
        <Image
          source={
            resolvedThumb
              ? { uri: resolvedThumb }
              : require('../../assets/logo.png')
          }
          style={styles.thumbnail}
        />

        <View style={styles.convDetails}>
          <View style={styles.topRow}>
            <Text style={styles.convTitle} numberOfLines={1}>
              {otherUserName}
            </Text>
            <View style={styles.topRightMeta}>
              <Text style={styles.convTime}>
                {timestamp ? formatNotificationRelativeTime(timestamp) : ''}
              </Text>
              {unread > 0 && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>
                    {unread > 99 ? '99+' : unread}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {productTitle ? (
            <Text style={styles.productLabel} numberOfLines={1}>
              🛍️ {productTitle}
            </Text>
          ) : null}

          <Text
            style={[styles.lastMsg, unread > 0 && styles.lastMsgUnread]}
            numberOfLines={1}
          >
            {preview}
          </Text>

          {hasOffer && (
            <View style={styles.offerBadge}>
              <Tag size={12} color={colors.primary} />
              <Text style={styles.offerText}>
                Offre : {formatPrice(item.activeOffer?.agreedPrice ?? item.activeOffer?.offeredPrice ?? 0)}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title="Discussions & Offres" />
      <ToastBanner
        feedback={
          messagingDisabled
            ? {
                type: 'warning',
                message:
                  "L'envoi de messages est temporairement indisponible. Vous pouvez consulter vos discussions existantes.",
              }
            : platformStatus.messageRetentionEnabled
              ? {
                  type: 'warning',
                  message: `Les messages sont supprimés automatiquement après ${platformStatus.messageRetentionDays} jours.`,
                }
              : null
        }
        onDismiss={() => {}}
        autoDismissMs={0}
      />

      {!isAuthenticated ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <MessageCircle size={36} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Connectez-vous pour voir vos messages</Text>
          <Text style={styles.emptySubtitle}>
            Retrouvez vos discussions avec les vendeurs et suivez vos offres sous séquestre.
          </Text>
          <TouchableOpacity
            style={styles.loginButton}
            onPress={() => navigation.navigate('Login')}
          >
            <Text style={styles.loginButtonText}>Se connecter</Text>
          </TouchableOpacity>
        </View>
      ) : loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <>
          <View style={styles.toolbar}>
            <View style={styles.searchBox}>
              <Search size={16} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Rechercher une discussion…"
                placeholderTextColor={colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
                  <X size={16} color={colors.textMuted} />
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity
              onPress={() => setUnreadOnly((prev) => !prev)}
              style={[styles.unreadFilterChip, unreadOnly && styles.unreadFilterChipActive]}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.unreadFilterText,
                  unreadOnly && styles.unreadFilterTextActive,
                ]}
                numberOfLines={1}
              >
                Non lus{totalUnread > 0 ? ` (${totalUnread > 99 ? '99+' : totalUnread})` : ''}
              </Text>
            </TouchableOpacity>
          </View>

          {filteredConversations.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <MessageCircle size={36} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>
                {searchQuery.trim() || unreadOnly
                  ? 'Aucune discussion ne correspond'
                  : 'Aucune conversation en cours'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery.trim() || unreadOnly
                  ? 'Essayez une autre recherche ou désactivez le filtre « Non lus ».'
                  : 'Discutez avec les vendeurs et négociez vos articles avec le séquestre Garanti ReVibe.'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredConversations}
              keyExtractor={(item) => item.id.toString()}
              renderItem={renderItem}
              contentContainerStyle={styles.listContent}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            />
          )}
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingVertical: 8,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  unreadFilterChip: {
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    height: 40,
    justifyContent: 'center',
  },
  unreadFilterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  unreadFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  unreadFilterTextActive: {
    color: colors.white,
  },
  conversationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 12,
  },
  unreadConversationItem: {
    backgroundColor: colors.primaryLight,
  },
  thumbnail: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: colors.border,
  },
  convDetails: {
    flex: 1,
    minWidth: 0,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
    gap: 8,
  },
  topRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  convTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    flex: 1,
  },
  convTime: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.white,
  },
  productLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
    marginBottom: 2,
  },
  lastMsg: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  lastMsgUnread: {
    color: colors.textPrimary,
    fontWeight: '600',
  },
  offerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
    gap: 4,
  },
  offerText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  loginButton: {
    marginTop: 18,
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  loginButtonText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
});

export default MessagesScreen;
