/**
 * Modèles de Données et Types TypeScript Mobile ReVibe FliP
 * 
 * Définit les interfaces et énumérations du modèle de données mobile :
 *  * - Entités : User, Product, Category, Order, EscrowTransaction, Review, Conversation, Message, Offer
 *  * - Énumérations de statuts : ProductCondition, ProductStatus, OrderStatus, EscrowStatus, OfferStatus, PaymentProvider
 *  * - DTOs de réponse et de pagination
 */

export interface User {
  id: number;
  phone: string;
  phoneNumber?: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  email?: string;
  role: 'ROLE_USER' | 'ROLE_ADMIN' | 'ROLE_COLLABORATOR' | 'ROLE_FINANCIAL_MANAGER';
  countryCode?: string;
  city?: string;
  address?: string;
  isSuspended?: boolean;
  avatarUrl?: string;
  profilePicture?: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  icon?: string;
  description?: string;
  displayOrder?: number;
}

export type PaymentMethod = 'WAVE' | 'ORANGE_MONEY' | 'FREE_MONEY' | 'CARD';

export type ProductCondition =
  | 'NEW_WITH_TAG'
  | 'NEW_WITHOUT_TAG'
  | 'VERY_GOOD'
  | 'GOOD'
  | 'FAIR'
  | 'SATISFACTORY';

export interface Product {
  id: number;
  title: string;
  description: string;
  price: number;
  originalPrice?: number;
  status: 'ACTIVE' | 'INACTIVE' | 'SOLD' | 'RESERVED' | 'PENDING_APPROVAL' | 'DRAFT';
  condition: ProductCondition;
  conditionLabel?: string;
  brand?: string;
  size?: string;
  color?: string;
  defects?: string;
  measurements?: string;
  primaryImage?: string;
  images?: string[];
  categoryId?: number;
  locationCity?: string;
  city?: string;
  category?: Category;
  seller?: {
    id: number;
    fullName: string;
    phone?: string;
    city?: string;
    avatarUrl?: string;
  };
  createdAt?: string;
}

export type DeliveryMode = 'HOME_DELIVERY' | 'DIRECT_HANDOVER';

export type DeliveryStatus =
  | 'PENDING'
  | 'PICKED_UP'
  | 'DISPATCHED'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED';

export type EscrowStatus = 'LOCKED' | 'RELEASED_TO_SELLER' | 'REFUNDED_TO_BUYER';

export interface Delivery {
  id: number;
  orderId?: number;
  trackingNumber: string;
  mode?: DeliveryMode;
  modeLabel?: string;
  status: DeliveryStatus;
  statusLabel?: string;
  carrierName?: string;
  carrierPhone?: string;
  deliveryAddress: string;
  recipientPhone: string;
  estimatedDeliveryDate?: string;
  estimatedDelivery?: string;
  updatedAt?: string;
}

export interface Payment {
  id: number;
  orderId?: number;
  paymentMethod: PaymentMethod | string;
  paymentMethodName?: string;
  transactionReference: string;
  amount: number;
  validationFee?: number;
  status: string;
  escrowStatus?: EscrowStatus | string;
  escrowStatusDescription?: string;
  payerPhoneNumber?: string;
  paymentDate?: string;
  escrowReleasedDate?: string;
  payoutStatus?: string;
  providerMode?: string;
  waveTransactionReference?: string;
  proofImageUrl?: string;
  proofSubmittedAt?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  collectedAmount?: number;
  fundsCollectedByName?: string;
  fundsCollectedAt?: string;
  validatedByName?: string;
  validatedAt?: string;
  verificationNotes?: string;
  rejectionReason?: string;
  infoRequestMessage?: string;
}

export interface OrderItem {
  id: number;
  productId: number;
  productTitle?: string;
  title?: string;
  productImageUrl?: string;
  imageUrl?: string;
  price: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  productId?: number;
  productTitle: string;
  productImageUrl?: string;
  itemPrice: number;
  agreedPrice?: number;
  originalPrice?: number;
  validationFee: number;
  deliveryFee: number;
  platformCommission: number;
  totalAmount: number;
  sellerPayout: number;
  status: string;
  paymentMethod?: string;
  paymentStatus?: string;
  escrowStatus?: string;
  deliveryMode?: DeliveryMode | string;
  deliveryModeLabel?: string;
  deliveryStatusLabel?: string;
  buyer?: User;
  seller?: User;
  product?: Product;
  delivery?: Delivery;
  payment?: Payment;
  items?: OrderItem[];
  itemCount?: number;
  deliveryStatus?: DeliveryStatus;
  deliveryAddress?: string;
  deliveryCity?: string;
  deliveryPhone?: string;
  deliveryNotes?: string;
  commissionRateApplied?: number;
  createdAt: string;
}

export type DisputeReason = 'NOT_RECEIVED' | 'DAMAGED' | 'NOT_AS_DESCRIBED' | 'INCOMPLETE' | 'OTHER';

export interface MobileDisputeItem {
  id: number;
  orderId: number;
  orderNumber: string;
  disputedAmount: number;
  reason: DisputeReason;
  reasonLabel: string;
  description: string;
  proofUrls?: string[];
  status: string;
  statusLabel: string;
  requestedInfoMessage?: string;
  buyerAdditionalInfo?: string;
  decisionJustification?: string;
  createdAt: string;
}

export interface Message {
  id: number;
  conversationId?: number;
  senderId: number;
  senderName: string;
  senderAvatar?: string;
  content: string;
  messageType?: string;
  imageUrl?: string;
  productId?: number;
  productTitle?: string;
  productImageUrl?: string;
  offer?: ChatOffer;
  sentAt: string;
  createdAt?: string;
  isRead?: boolean;
  read?: boolean;
}

export type ChatOfferStatus =
  | 'OFFER_SENT'
  | 'OFFER_ACCEPTED'
  | 'OFFER_DECLINED'
  | 'OFFER_CANCELLED'
  | 'OFFER_EXPIRED'
  | 'PAID_ESCROW'
  | 'PENDING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'PAID'
  | 'EXPIRED';

export interface ChatOffer {
  id: number;
  conversationId: number;
  sellerId?: number;
  sellerName?: string;
  buyerId?: number;
  buyerName?: string;
  productId?: number;
  productTitle?: string;
  productImageUrl?: string;
  productCondition?: string;
  initialPrice?: number;
  agreedPrice: number;
  offeredPrice?: number;
  deliveryMode: string;
  deliveryModeLabel?: string;
  deliveryFee: number;
  validationFee: number;
  totalAmount?: number;
  validityHours?: number;
  status: ChatOfferStatus;
  orderId?: number;
  orderNumber?: string;
  isExpired?: boolean;
  secondsRemaining?: number;
  expiresAt: string;
  createdAt: string;
}

export interface Conversation {
  id: number;
  productId?: number;
  productTitle?: string;
  productPrice?: string | number;
  productImage?: string;
  productImageUrl?: string;
  productCondition?: string;
  product?: Product;
  referencedProducts?: Product[];
  buyer?: User;
  seller?: User;
  sellerPhoneUnlocked?: boolean;
  sellerPhone?: string | null;
  phoneUnlockFee?: number;
  otherUserId?: number;
  otherUserName?: string;
  lastMessagePreview?: string;
  lastMessageContent?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  lastMessageDate?: string;
  lastMessageTime?: string;
  createdAt?: string;
  unreadCount?: number;
  activeOffer?: ChatOffer;
}

export type NotificationType =
  | 'OTP'
  | 'NEW_MESSAGE'
  | 'NEW_OFFER'
  | 'OFFER_ACCEPTED'
  | 'OFFER_DECLINED'
  | 'OFFER_EXPIRING'
  | 'ORDER_CREATED'
  | 'ORDER_EXPIRED'
  | 'PAYMENT_CONFIRMED'
  | 'DELIVERY_STATUS_CHANGED'
  | 'ORDER_DELIVERED'
  | 'NEW_REVIEW'
  | 'SYSTEM';

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  type: NotificationType | string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ContactUnlockStatus {
  sellerId: number;
  sellerName?: string;
  unlocked: boolean;
  sellerPhone?: string | null;
  feeAmount: number;
  currency: string;
  pendingReference?: string | null;
  status?: 'INITIATED' | 'UNLOCKED' | 'FAILED' | null;
  unlockedAt?: string | null;
}

export interface ContactUnlockInitiation {
  alreadyUnlocked: boolean;
  unlocked: boolean;
  sellerId: number;
  sellerPhone?: string | null;
  unlockId?: number;
  reference?: string;
  token?: string;
  redirectUrl?: string;
  amount: number;
  currency: string;
}

export interface AnnouncementBanner {
  enabled: boolean;
  message: string;
  link?: string;
  startDate?: string;
  endDate?: string;
  isCurrentlyActive: boolean;
}
