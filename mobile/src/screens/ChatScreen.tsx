/**
 * Écran de Chat et Négociation (ChatScreen) ReVibe FliP Mobile (US-14 / US-15)
 *
 * Aligné sur le comportement du Web (MessagesPage.tsx + ChatHeader.tsx) :
 * - En-tête avec nom de l'interlocuteur + carte produit épinglée (photo, nom, prix) en tête du fil unique
 * - Réception des messages et des accusés de lecture en temps réel via WebSocket / STOMP
 * - Coches de statut : ✓ grise à l'envoi, ✓✓ mauve dès lecture par le destinataire
 * - Marquage automatique comme lu à l'ouverture et à la réception, avec synchronisation du compteur global
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  StyleSheet,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { Conversation, Message, ChatOffer, Product } from '../types';
import { colors } from '../theme/colors';
import { Header } from '../components/common/Header';
import { ToastBanner } from '../components/common/ToastBanner';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { featureBlocked } from '../utils/platformStatus';
import {
  ChatMessageBubble,
  ChatOfferCard,
  ChatInputBar,
  ChatProductBanner,
  MakeOfferModal,
  SellerPhoneUnlockModal,
} from '../components/chat';
import { chatService, productService } from '../services';
import { Phone, Lock } from 'lucide-react-native';
import { createStompClient } from '../services/wsClient';
import { useAuth } from '../context/AuthContext';
import { useMessaging } from '../context/MessagingContext';
import { applyReadReceiptToMessages, appendUniqueMessage } from '../utils/messagingHelpers';

export const ChatScreen = ({ route, navigation }: any) => {
  const { user } = useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const messagingDisabled = featureBlocked(platformStatus, 'MESSAGING');
  const { setActiveConversationId, refreshUnreadCount, markConversationRead } = useMessaging();
  const {
    conversationId,
    productId: routeProductId,
    sellerId: routeSellerId,
    conversation: initialConversation,
  } = route.params || {};

  const [conversation, setConversation] = useState<Conversation | null>(initialConversation || null);
  const [fallbackProduct, setFallbackProduct] = useState<Product | null>(
    initialConversation?.product || null
  );
  const [activeConvId, setActiveConvId] = useState<number | null>(
    conversationId || initialConversation?.id || null
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeOffer, setActiveOffer] = useState<ChatOffer | null>(null);
  const [inputText, setInputText] = useState('');
  const [offerPriceInput, setOfferPriceInput] = useState('');
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [botMaskNotice, setBotMaskNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendingOffer, setSendingOffer] = useState(false);

  const flatListRef = useRef<FlatList<Message>>(null);
  const sendingMessageRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      try {
        let currentId: number | null = conversationId || initialConversation?.id || null;
        let resolvedConv: Conversation | null = initialConversation || null;

        if (!currentId && routeProductId) {
          const conv = await chatService.getOrCreateConversation(routeProductId);
          if (conv?.id) {
            currentId = conv.id;
            resolvedConv = conv;
            if (mounted) {
              setActiveConvId(currentId);
              setConversation(conv);
            }
          }
        } else if (currentId && !resolvedConv) {
          try {
            const allConvs = await chatService.getConversations();
            const match = allConvs.find((c) => c.id === currentId);
            if (match && mounted) {
              resolvedConv = match;
              setConversation(match);
            }
          } catch {
            // Continuer même si la récupération des métadonnées échoue
          }
        }

        const effectiveProductId =
          resolvedConv?.productId || resolvedConv?.product?.id || routeProductId;
        if (
          effectiveProductId &&
          !resolvedConv?.productTitle &&
          !resolvedConv?.product?.title
        ) {
          try {
            const prod = await productService.getProductById(effectiveProductId);
            if (prod && mounted) {
              setFallbackProduct(prod);
            }
          } catch {
            // Ignorer si la fiche produit n'est plus disponible
          }
        }

        if (currentId) {
          const [fetchedMessages, fetchedOffers] = await Promise.all([
            chatService.getMessages(currentId),
            chatService.getOffers(currentId),
          ]);
          if (mounted) {
            setMessages(fetchedMessages);
            // L'API trie les offres par createdAt DESC : la plus récente est en index 0
            // (aligné sur le web : conversationOffers[0]).
            if (fetchedOffers.length > 0) {
              setActiveOffer(fetchedOffers[0]);
            }
          }
          // Synchroniser le compteur global de non-lus (GET /messages/conversations/:id marque comme lu)
          await refreshUnreadCount();
        }
      } catch (err) {
        console.warn('Error loading chat session', err);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    init();

    return () => {
      mounted = false;
    };
  }, [conversationId, routeProductId, initialConversation, refreshUnreadCount]);

  // Suivre la conversation ouverte pour le compteur global + abonnements STOMP temps réel
  useEffect(() => {
    if (!activeConvId) return;

    setActiveConversationId(activeConvId);

    const client = createStompClient((stomp) => {
      stomp.subscribe(`/topic/conversations/${activeConvId}`, (frame) => {
        try {
          const incoming: Message = JSON.parse(frame.body);
          setMessages((prev) => appendUniqueMessage(prev, incoming));
          if (incoming.senderId !== user?.id) {
            markConversationRead(activeConvId);
          }
        } catch {
          // Ignorer les trames malformées
        }
      });

      stomp.subscribe(`/topic/conversations/${activeConvId}/read`, (frame) => {
        try {
          const payload = JSON.parse(frame.body) as {
            conversationId: number;
            readerId: number;
          };
          if (payload.readerId !== user?.id) {
            setMessages((prev) =>
              applyReadReceiptToMessages(prev, payload.readerId, user?.id)
            );
          }
        } catch {
          // Ignorer les trames malformées
        }
      });
    });

    return () => {
      setActiveConversationId(null);
      client?.deactivate();
    };
  }, [activeConvId, user?.id, setActiveConversationId, markConversationRead]);

  useEffect(() => {
    if (messages.length > 0) {
      const timer = setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [messages.length]);

  const effectiveProductId =
    conversation?.productId || conversation?.product?.id || fallbackProduct?.id || routeProductId;
  const effectiveSellerId =
    conversation?.seller?.id || fallbackProduct?.seller?.id || routeSellerId;
  const isSeller = Boolean(user?.id && effectiveSellerId && user.id === effectiveSellerId);

  const otherUser =
    conversation?.buyer?.id && conversation.buyer.id === user?.id
      ? conversation.seller
      : conversation?.buyer;
  const headerTitle =
    otherUser?.fullName || conversation?.otherUserName || 'Discussion & Négociation';

  const productTitle = conversation?.productTitle || conversation?.product?.title || fallbackProduct?.title;
  const productPrice =
    conversation?.productPrice ?? conversation?.product?.price ?? fallbackProduct?.price;
  const productImageUrl =
    conversation?.productImageUrl ||
    conversation?.product?.primaryImage ||
    conversation?.productImage ||
    fallbackProduct?.primaryImage;
  const productCondition =
    conversation?.productCondition ||
    conversation?.product?.conditionLabel ||
    fallbackProduct?.conditionLabel;

  const handleSendMessage = async () => {
    if (!inputText.trim() || !activeConvId || sendingMessageRef.current) return;
    const content = inputText.trim();
    sendingMessageRef.current = true;
    setInputText('');

    try {
      const newMsg = await chatService.sendMessage(activeConvId, content);
      if (newMsg) {
        setMessages((prev) => appendUniqueMessage(prev, newMsg));
        if (newMsg.content?.includes('numéro masqué') && !content.includes('numéro masqué')) {
          setBotMaskNotice('Par sécurité, les coordonnées ont été remplacées par « numéro masqué ».');
        }
      }
    } catch (err) {
      console.warn('Error sending message', err);
      setInputText(content);
    } finally {
      sendingMessageRef.current = false;
    }
  };

  const handleCreateOffer = async () => {
    const price = parseFloat(offerPriceInput);
    if (!price || price <= 0 || !activeConvId || !effectiveProductId) {
      Alert.alert('Prix invalide', 'Veuillez saisir un montant valide en FCFA.');
      return;
    }

    setSendingOffer(true);
    try {
      const offer = await chatService.createOffer({
        conversationId: activeConvId,
        productId: effectiveProductId,
        agreedPrice: price,
      });
      setActiveOffer(offer);
      setShowOfferModal(false);
      setOfferPriceInput('');
      Alert.alert('Succès', 'Votre offre a été soumise au vendeur.');
    } catch (err: any) {
      Alert.alert('Erreur', err.response?.data?.message || "Impossible d'envoyer l'offre.");
    } finally {
      setSendingOffer(false);
    }
  };

  const handleAcceptOffer = async (offer: ChatOffer) => {
    try {
      const accepted = await chatService.acceptOffer(offer.id);
      setActiveOffer(accepted);
      Alert.alert(
        'Offre acceptée !',
        'La commande est créée en attente de paiement. Vous pouvez régler sous séquestre.'
      );
    } catch (err: any) {
      Alert.alert('Erreur', err.response?.data?.message || "Impossible d'accepter l'offre.");
    }
  };

  const handleDeclineOffer = async (offerId: number) => {
    try {
      const declined = await chatService.rejectOffer(offerId);
      setActiveOffer(declined);
    } catch (err: any) {
      Alert.alert('Erreur', err.response?.data?.message || "Impossible de refuser l'offre.");
    }
  };

  const handleCancelOffer = async (offerId: number) => {
    try {
      const cancelled = await chatService.cancelOffer(offerId);
      setActiveOffer(cancelled);
    } catch (err: any) {
      Alert.alert('Erreur', err.response?.data?.message || "Impossible d'annuler l'offre.");
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        showBack
        onBack={() => navigation.goBack()}
        title={headerTitle}
      />
      <ToastBanner
        feedback={
          messagingDisabled
            ? {
                type: 'warning',
                message:
                  "L'envoi de messages est temporairement indisponible. Vous pouvez consulter l'historique.",
              }
            : botMaskNotice
              ? {
                  type: 'warning',
                  message: botMaskNotice,
                }
              : platformStatus.messageRetentionEnabled
                ? {
                    type: 'warning',
                    message: `Les messages sont supprimés automatiquement après ${platformStatus.messageRetentionDays} jours.`,
                  }
                : null
        }
        onDismiss={() => setBotMaskNotice(null)}
        autoDismissMs={botMaskNotice ? 4500 : 0}
      />

      {!isSeller && effectiveSellerId ? (
        <View style={styles.phoneBar}>
          {conversation?.sellerPhoneUnlocked && conversation?.sellerPhone ? (
            <TouchableOpacity
              style={styles.phoneUnlockedPill}
              onPress={() => Linking.openURL(`tel:${conversation.sellerPhone}`)}
            >
              <Phone size={13} color="#047857" />
              <Text style={styles.phoneUnlockedText}>
                Téléphone vendeur : {conversation.sellerPhone}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.phoneBarInner}>
              <View style={styles.phoneBarLeft}>
                <Lock size={13} color={colors.textSecondary} />
                <Text style={styles.phoneBarLabel}>Numéro du vendeur masqué</Text>
              </View>
              <TouchableOpacity
                style={styles.phoneBarBtn}
                onPress={() => setShowUnlockModal(true)}
              >
                <Phone size={12} color="#ffffff" />
                <Text style={styles.phoneBarBtnText}>
                  Voir ({Math.round(conversation?.phoneUnlockFee ?? platformStatus.sellerPhoneUnlockFee ?? 500).toLocaleString('fr-FR')} FCFA)
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : null}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardContainer}
      >
        {(productTitle || productImageUrl) && (
          <ChatProductBanner
            productId={effectiveProductId}
            title={productTitle}
            price={productPrice}
            imageUrl={productImageUrl}
            condition={productCondition}
            onPressProduct={
              effectiveProductId
                ? () =>
                    navigation.navigate('ProductDetail', {
                      id: effectiveProductId,
                      product: fallbackProduct || conversation?.product,
                    })
                : undefined
            }
          />
        )}

        {activeOffer && (
          <ChatOfferCard
            offer={activeOffer}
            isSeller={isSeller}
            onAccept={handleAcceptOffer}
            onDecline={handleDeclineOffer}
            onCancel={handleCancelOffer}
            onPay={(offer) =>
              navigation.navigate('Checkout', {
                product: fallbackProduct || conversation?.product,
                productId: effectiveProductId,
                agreedPrice: offer.agreedPrice,
                orderId: offer.orderId,
                offerTotal: offer.totalAmount,
              })
            }
          />
        )}

        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id.toString()}
            renderItem={({ item }) => (
              <ChatMessageBubble
                message={item}
                isMyMessage={item.senderId === user?.id}
              />
            )}
            contentContainerStyle={styles.messageList}
          />
        )}

        <ChatInputBar
          inputText={inputText}
          onChangeText={setInputText}
          onSend={handleSendMessage}
          onOpenOfferModal={() => setShowOfferModal(true)}
          canMakeOffer={isSeller && !!effectiveProductId && !messagingDisabled}
          disabled={messagingDisabled}
        />

        <MakeOfferModal
          visible={showOfferModal}
          onClose={() => setShowOfferModal(false)}
          priceInput={offerPriceInput}
          onChangePrice={setOfferPriceInput}
          onSubmit={handleCreateOffer}
          loading={sendingOffer}
        />

        {!isSeller && effectiveSellerId ? (
          <SellerPhoneUnlockModal
            visible={showUnlockModal}
            onClose={() => setShowUnlockModal(false)}
            sellerId={effectiveSellerId}
            sellerName={headerTitle}
            productId={effectiveProductId}
            conversationId={activeConvId ?? undefined}
            feeAmount={conversation?.phoneUnlockFee ?? platformStatus.sellerPhoneUnlockFee ?? 500}
            defaultPhone={user?.phone || user?.phoneNumber || ''}
            onUnlocked={(phone) => {
              setConversation((prev) =>
                prev ? { ...prev, sellerPhoneUnlocked: true, sellerPhone: phone } : prev
              );
            }}
          />
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardContainer: {
    flex: 1,
  },
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  messageList: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  phoneBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  phoneBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  phoneBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  phoneBarLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  phoneBarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  phoneBarBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  phoneUnlockedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  phoneUnlockedText: {
    color: '#065f46',
    fontSize: 12,
    fontWeight: '800',
  },
});

export default ChatScreen;
