/**
 * Définitions des Types et Interfaces TypeScript ReVibe FliP
 * 
 * Modèle de données centralisé de l'application frontend :
 *  * - Entités métier : User, Product, Category, Order, EscrowTransaction, Review, Conversation
 *  * - Énumérations de statuts : OrderStatus, ProductStatus, EscrowStatus, PaymentProvider
 *  * - DTOs de pagination, requêtes et réponses de filtrage
 */

export interface PageResponse<T> {
  content: T[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  isFirst: boolean;
  isLast: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
}

export type AdminPermission =
  | 'DASHBOARD'
  | 'USERS'
  | 'PRODUCTS'
  | 'CATEGORIES'
  | 'ORDERS_PAYMENTS'
  | 'REPORTS';

export interface User {
  id: number;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  email?: string;
  role: 'ROLE_USER' | 'ROLE_ADMIN' | 'ROLE_COLLABORATOR' | 'ROLE_FINANCIAL_MANAGER';
  countryCode: string;
  countryName: string;
  flagEmoji: string;
  isVerified: boolean;
  profilePicture?: string;
  address?: string;
  city?: string;
  trustScore: number;
  rating: number;
  reviewCount: number;
  isSuspended: boolean;
  adminPermissions?: AdminPermission[];
  createdAt: string;
}

export interface Collaborator {
  id: number;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  email?: string;
  role: string;
  isSuspended: boolean;
  isVerified: boolean;
  permissions: AdminPermission[];
  initialPassword?: string;
  createdAt: string;
  updatedAt?: string;
}

/**
 * SEC-01 — Profil public d'un vendeur exposé sur les endpoints publics.
 * Ne contient aucune donnée PII (phone, email, address) ni métadonnée de sécurité.
 */
export interface PublicUser {
  id: number;
  fullName: string;
  profilePicture?: string;
  city?: string;
  countryCode?: string;
  flagEmoji?: string;
  isVerified: boolean;
  rating: number;
  reviewCount: number;
  trustScore: number;
}

export interface Country {
  id: number;
  code: string;
  name: string;
  phoneCode: string;
  currency: string;
  flagEmoji: string;
  active: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  icon?: string;
  description?: string;
  displayOrder: number;
  active: boolean;
}

export type ProductCondition = 'NEW_WITH_TAG' | 'VERY_GOOD' | 'GOOD' | 'SATISFACTORY';
export type ProductStatus = 'DRAFT' | 'ACTIVE' | 'RESERVED' | 'SOLD' | 'INACTIVE';
export type ReportReason = 'MISLEADING_LISTING' | 'COUNTERFEIT' | 'SCAM' | 'FAKE_PROFILE' | 'ABUSIVE_BEHAVIOR' | 'OTHER';
export type ReportStatus = 'PENDING' | 'RESOLVED' | 'DISMISSED';

export type OfferStatus = 'OFFER_SENT' | 'OFFER_ACCEPTED' | 'OFFER_DECLINED' | 'OFFER_EXPIRED' | 'OFFER_CANCELLED';
export type MessageType = 'TEXT' | 'IMAGE' | 'OFFER' | 'SYSTEM';

export interface ChatOffer {
  id: number;
  conversationId: number;
  sellerId: number;
  sellerName: string;
  buyerId: number;
  buyerName: string;
  productId: number;
  productTitle: string;
  productImageUrl?: string;
  productCondition?: string;
  initialPrice: number;
  agreedPrice: number;
  deliveryMode: DeliveryMode;
  deliveryModeLabel?: string;
  deliveryFee: number;
  validationFee: number;
  totalAmount: number;
  validityHours: number;
  expiresAt: string;
  status: OfferStatus;
  orderId?: number;
  orderNumber?: string;
  isExpired: boolean;
  secondsRemaining: number;
  createdAt: string;
}

export interface Product {
  id: number;
  title: string;
  description: string;
  price: number;
  originalPrice?: number;
  brand?: string;
  size?: string;
  color?: string;
  condition: ProductCondition;
  conditionLabel: string;
  defects?: string;
  measurements?: string;
  status: ProductStatus;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  locationCity: string;
  countryCode: string;
  countryName: string;
  currency: string;
  viewCount: number;
  seller: PublicUser;
  images: string[];
  primaryImage?: string;
  createdAt: string;
}

export type DeliveryMode = 'HOME_DELIVERY' | 'DIRECT_HANDOVER';
export type DeliveryStatus = 'PENDING' | 'PICKED_UP' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED';
export type OrderStatus = 'AWAITING_PAYMENT' | 'PENDING_PAYMENT' | 'PAID_ESCROW_LOCKED' | 'SHIPPED' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'DISPUTED' | 'EXPIRED';
export type PaymentMethod = 'WAVE' | 'ORANGE_MONEY' | 'FREE_MONEY';
export type EscrowStatus = 'LOCKED' | 'RELEASED_TO_SELLER' | 'REFUNDED_TO_BUYER';

export interface Delivery {
  id: number;
  orderId: number;
  trackingNumber: string;
  mode: DeliveryMode;
  modeLabel: string;
  status: DeliveryStatus;
  statusLabel: string;
  carrierName?: string;
  carrierPhone?: string;
  estimatedDelivery?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  notes?: string;
}

export interface Payment {
  id: number;
  orderId: number;
  paymentMethod: PaymentMethod;
  paymentMethodName: string;
  transactionReference: string;
  amount: number;
  validationFee: number;
  status: string;
  escrowStatus: EscrowStatus;
  escrowStatusDescription: string;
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
  productTitle: string;
  productImageUrl?: string;
  price: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  productId: number;
  productTitle: string;
  productImageUrl?: string;
  itemPrice: number;
  originalPrice?: number;
  agreedPrice?: number;
  validationFee: number;
  deliveryFee: number;
  totalAmount: number;
  platformCommission: number;
  commissionRateApplied?: number;
  validationFeeRateApplied?: number;
  sellerPayout: number;
  deliveryMode: DeliveryMode;
  deliveryModeLabel: string;
  deliveryAddress?: string;
  deliveryCity?: string;
  deliveryPhone?: string;
  deliveryNotes?: string;
  status: OrderStatus;
  deliveryStatus?: DeliveryStatus;
  deliveryStatusLabel?: string;
  buyer: User;
  seller: User;
  delivery?: Delivery;
  payment?: Payment;
  items?: OrderItem[];
  itemCount?: number;
  chatOfferId?: number;
  reservationExpiresAt?: string;
  createdAt: string;
}

export interface Message {
  id: number;
  conversationId: number;
  senderId: number;
  senderName: string;
  senderAvatar?: string;
  content: string;
  messageType?: MessageType;
  imageUrl?: string;
  productId?: number;
  productTitle?: string;
  productImageUrl?: string;
  offer?: ChatOffer;
  isRead: boolean;
  sentAt: string;
}

export interface Conversation {
  id: number;
  productId?: number;
  productTitle?: string;
  productImageUrl?: string;
  productPrice?: string;
  productCondition?: string;
  buyer: User;
  seller: User;
  sellerPhoneUnlocked?: boolean;
  sellerPhone?: string | null;
  phoneUnlockFee?: number;
  referencedProducts?: Product[];
  activeOffer?: ChatOffer;
  lastMessagePreview?: string;
  lastMessageAt?: string;
  unreadCount: number;
  createdAt: string;
}

export interface Review {
  id: number;
  orderId: number;
  reviewerId: number;
  reviewerName: string;
  reviewerAvatar?: string;
  targetUserId: number;
  rating: number;
  comment?: string;
  createdAt: string;
}

export interface PersonalDashboard {
  isSeller: boolean;
  purchasesCount: number;
  purchases: PageResponse<Order>;
  salesCount?: number;
  sales?: PageResponse<Order>;
  listingsCount?: number;
  listings?: PageResponse<Product>;
  averageRating?: number;
  reviewCount?: number;
  reviews?: PageResponse<Review>;
}

export interface Notification {
  id: number;
  title: string;
  message: string;
  type: string;
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface MetricWithChange {
  value: number;
  previousValue: number;
  changePercentage: number;
  sparkline?: number[];
}

export interface UserMetrics {
  total: number;
  active: number;
  suspended: number;
  newInPeriod: number;
  previousNewInPeriod: number;
  changePercentage: number;
  sparkline?: number[];
}

export interface ProductMetrics {
  total: number;
  active: number;
  sold: number;
  inactive: number;
  draft: number;
  newInPeriod: number;
  previousNewInPeriod: number;
  changePercentage: number;
  sparkline?: number[];
}

export interface ReportMetrics {
  pending: number;
  inProgress: number;
  resolved: number;
  totalInPeriod: number;
  previousTotalInPeriod: number;
  changePercentage: number;
}

export interface ActionItems {
  pendingReportsAndDisputes: number;
  pendingModerationProducts: number;
  disputedOrders: number;
  deliveredAwaitingConfirmationOrders: number;
  unreadContactMessages: number;
  totalToHandle: number;
  hasItemsToHandle: boolean;
}

export interface OrderFunnelStep {
  status: string;
  label: string;
  count: number;
  percentage: number;
}

export interface RecentOrderSummary {
  id: number;
  orderNumber: string;
  productTitle: string;
  buyerName: string;
  totalAmount: number;
  status: string;
  createdAt: string;
}

export interface RecentReportSummary {
  id: number;
  reason: string;
  reporterName: string;
  targetType: string;
  status: string;
  createdAt: string;
}

export interface RecentAuditLogSummary {
  id: number;
  actionType: string;
  adminName: string;
  targetType: string;
  details: string;
  createdAt: string;
}

export interface AdminDashboard {
  period?: string;
  startDate?: string;
  endDate?: string;
  lastUpdated?: string;
  currency?: string;
  commissionRate?: number;
  validationFeeRate?: number;

  actionItems?: ActionItems;

  revenue?: MetricWithChange;
  earnedCommissions?: MetricWithChange;
  escrowLockedFunds?: MetricWithChange;
  pendingCommissions?: MetricWithChange;
  validationFees?: MetricWithChange;
  orders?: MetricWithChange;
  transactions?: MetricWithChange;
  averageBasket?: MetricWithChange;
  users?: UserMetrics;
  products?: ProductMetrics;
  reports?: ReportMetrics;

  salesTrends?: { date?: string; label: string; amount: number; orderCount: number }[];
  userRegistrationTrends?: { date: string; label: string; count: number }[];
  topCategories?: { name: string; productCount: number; orderCount?: number; totalAmount?: number; percentage: number }[];
  topCategoriesBySales?: { name: string; productCount: number; orderCount?: number; totalAmount?: number; percentage: number }[];
  topCategoriesByProducts?: { name: string; productCount: number; orderCount?: number; totalAmount?: number; percentage: number }[];
  paymentDistributions?: { paymentMethod: string; count: number; totalAmount: number; percentage: number }[];
  orderFunnel?: OrderFunnelStep[];
  ordersByStatus?: Record<string, number>;

  recentOrders?: RecentOrderSummary[];
  recentReports?: RecentReportSummary[];
  recentAuditLogs?: RecentAuditLogSummary[];

  // Rétrocompatibilité widgets legacy
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  totalProducts: number;
  activeProducts: number;
  soldProducts: number;
  inactiveProducts: number;
  totalOrders: number;
  totalTransactions: number;
  totalTransactionsAmount: number;
  totalCommissions: number;
  totalValidationFees: number;
  pendingReports: number;
}

export interface AdminUserDetail {
  user: User;
  products: Product[];
  purchases: Order[];
  sales: Order[];
  reviews: Review[];
  totalSpent: number;
  totalEarned: number;
  averageRating: number;
  totalReviews: number;
}

export interface AdminPayment {
  id: number;
  transactionReference: string;
  orderId: number;
  orderNumber: string;
  productTitle: string;
  buyerName: string;
  buyerPhone: string;
  sellerName: string;
  sellerPhone: string;
  itemPrice: number;
  validationFee: number;
  deliveryFee: number;
  totalAmount: number;
  platformCommission: number;
  commissionRateApplied?: number;
  validationFeeRateApplied?: number;
  sellerPayout: number;
  paymentMethod: string;
  paymentMethodName: string;
  status: string;
  escrowStatus: string;
  escrowStatusDescription: string;
  payerPhoneNumber?: string;
  paymentDate?: string;
  createdAt: string;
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

export interface PlatformSettings {
  id: number;
  commissionRate: number;
  validationFeeRate: number;
  platformName: string;
  supportEmail: string;
  supportPhone: string;
  currency: string;
  offerValidityHours?: number;
  reservationDurationHours?: number;
  waveMerchantName?: string;
  waveMerchantPhone?: string;
  wavePaymentInstructions?: string;
  waveBusinessReportedBalance?: number | null;
  waveBalanceUpdatedAt?: string | null;
  waveBalanceUpdatedBy?: string | null;
  sellerPhoneUnlockFee?: number;
  contactMaskingBotEnabled?: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface WavePaymentConfig {
  providerMode: string;
  merchantName: string;
  merchantPhone: string;
  instructions: string;
  currency: string;
  paymentLink?: string | null;
  waveLinkAvailable?: boolean;
}

export interface FinanceDashboard {
  confirmedPaymentsTotal: number;
  totalTransactionsCount: number;
  pendingVerificationCount: number;
  pendingVerificationAmount: number;
  fundsVerifiedCount: number;
  fundsVerifiedAmount: number;
  infoRequestedCount: number;
  undeliveredOrdersFunds: number;
  undeliveredOrdersCount: number;
  deliveredPendingConfirmationFunds: number;
  dueToSellersAmount: number;
  pendingPayoutsCount: number;
  completedPayoutsAmount: number;
  completedPayoutsCount: number;
  generatedCommissionsAmount: number;
  realizedCommissionsAmount: number;
  disputedOrRefundedCommissionsAmount: number;
  refundedAmount: number;
  refundsCompletedCount: number;
  pendingRefundsCount: number;
  disputedAmount: number;
  openDisputesCount: number;
  openReconciliationAnomaliesCount: number;
  revibeTrackedNetPosition: number;
  waveBusinessReportedBalance?: number | null;
  waveBalanceUpdatedAt?: string | null;
  waveBalanceUpdatedBy?: string | null;
  balanceGap?: number | null;
  accountingNotice: string;
  currentCommissionRate: number;
  currentValidationFeeRate: number;
}

export interface OrderFundTracking {
  orderId: number;
  orderNumber: string;
  productTitle: string;
  orderStatus: string;
  paymentStatus: string;
  escrowStatus: string;
  payoutStatus: string;
  buyerName: string;
  buyerPhone: string;
  sellerName: string;
  sellerPhone: string;
  itemPrice: number;
  validationFee: number;
  deliveryFee: number;
  totalPaid: number;
  commissionRateApplied: number;
  platformCommission: number;
  sellerPayoutNet: number;
  refundedAmount: number;
  hasOpenDispute: boolean;
  fundStage: string;
  fundStageLabel: string;
  waveReference?: string;
  paymentVerifiedAt?: string;
  createdAt: string;
}

export interface CommissionItem {
  orderId: number;
  orderNumber: string;
  productTitle: string;
  sellerName: string;
  salePrice: number;
  commissionRateApplied: number;
  commissionAmount: number;
  sellerNetAmount: number;
  orderStatus: string;
  commissionStatus: 'GENERATED_LOCKED' | 'ACCOUNTED_REALIZED' | 'REFUNDED_OR_DISPUTED';
  createdAt: string;
}

export interface CommissionSummary {
  currentCommissionRate: number;
  totalGeneratedCommissions: number;
  totalAccountedCommissions: number;
  totalLockedPendingDeliveryCommissions: number;
  totalRefundedOrDisputedCommissions: number;
  totalPaidOrders: number;
  items: CommissionItem[];
}

export interface SellerPayoutItem {
  id: number;
  orderId: number;
  orderNumber: string;
  sellerId: number;
  sellerName: string;
  sellerPhone: string;
  productTitle: string;
  salePrice: number;
  platformCommission: number;
  commissionRateApplied?: number;
  netAmount: number;
  amountSent?: number;
  status: string;
  statusLabel: string;
  waveTransferReference?: string;
  transferDate?: string;
  beneficiaryName: string;
  beneficiaryPhone: string;
  proofImageUrl?: string;
  operatorUserId?: number;
  operatorName?: string;
  notes?: string;
  blockedByDispute: boolean;
  createdAt: string;
  completedAt?: string;
}

export type DisputeReason = 'NOT_RECEIVED' | 'DAMAGED' | 'NOT_AS_DESCRIBED' | 'INCOMPLETE' | 'OTHER';
export type DisputeDecisionType = 'AUTHORIZE_PAYOUT' | 'REQUEST_INFO' | 'AUTHORIZE_REFUND' | 'REJECT_CLAIM';

export interface DisputeHistoryItem {
  id: number;
  actionType: string;
  actionLabel: string;
  actorUserId?: number;
  actorName: string;
  actorRole: string;
  comment?: string;
  attachmentUrl?: string;
  previousStatus?: string;
  newStatus: string;
  createdAt: string;
}

export interface DisputeItem {
  id: number;
  orderId: number;
  orderNumber: string;
  productTitle: string;
  paymentId?: number;
  buyerId: number;
  buyerName: string;
  buyerPhone: string;
  sellerId: number;
  sellerName: string;
  sellerPhone: string;
  disputedAmount: number;
  reason: DisputeReason;
  reasonLabel: string;
  description: string;
  proofUrls: string[];
  status: string;
  statusLabel: string;
  requestedInfoMessage?: string;
  buyerAdditionalInfo?: string;
  buyerAdditionalProofUrls: string[];
  adminDecision?: DisputeDecisionType;
  decisionJustification?: string;
  decidedById?: number;
  decidedByName?: string;
  decidedAt?: string;
  createdAt: string;
  updatedAt: string;
  history: DisputeHistoryItem[];
}

export interface RefundItem {
  id: number;
  orderId: number;
  orderNumber: string;
  paymentId: number;
  disputeId?: number;
  buyerId: number;
  buyerName: string;
  buyerPhone: string;
  amount: number;
  status: string;
  statusLabel: string;
  reason: string;
  authorizedById: number;
  authorizedByName: string;
  authorizedAt: string;
  preparedById?: number;
  preparedByName?: string;
  preparedAt?: string;
  waveRefundReference?: string;
  refundDate?: string;
  proofImageUrl?: string;
  operatorUserId?: number;
  operatorName?: string;
  notes?: string;
  completedAt?: string;
  createdAt: string;
}

export interface FinancialOperationItem {
  id: number;
  operationReference: string;
  operationType: string;
  operationTypeLabel: string;
  amount: number;
  orderId?: number;
  orderNumber?: string;
  paymentId?: number;
  buyerId?: number;
  buyerName?: string;
  sellerId?: number;
  sellerName?: string;
  actorUserId?: number;
  actorName: string;
  actorRole?: string;
  status: string;
  waveReference?: string;
  correctsOperationId?: number;
  justification?: string;
  description?: string;
  createdAt: string;
}

export interface ReconciliationAnomalyItem {
  id: number;
  batchId: number;
  anomalyType: string;
  anomalyTypeLabel: string;
  status: 'OPEN' | 'RESOLVED' | 'IGNORED';
  direction?: 'INBOUND_PAYMENT' | 'OUTBOUND_PAYOUT' | 'REFUND_OUTBOUND';
  waveReference?: string;
  waveAmount?: number;
  waveCounterpartyPhone?: string;
  waveTransactionDate?: string;
  orderId?: number;
  orderNumber?: string;
  paymentId?: number;
  sellerPayoutId?: number;
  expectedAmount?: number;
  amountGap?: number;
  description: string;
  resolutionNotes?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface ReconciliationBatchItem {
  id: number;
  batchReference: string;
  createdByName: string;
  periodStart?: string;
  periodEnd?: string;
  waveReportedBalance?: number;
  appConfirmedPaymentsTotal?: number;
  totalWaveLines: number;
  matchedCount: number;
  anomalyCount: number;
  notes?: string;
  createdAt: string;
  anomalies: ReconciliationAnomalyItem[];
}

export interface AdminActionLog {
  id: number;
  adminName: string;
  adminPhone: string;
  actionType: string;
  space?: 'ADMIN' | 'MAINTAINER';
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

// --- CMS & Dynamic Content Types ---

export type PageStatus = 'DRAFT' | 'PUBLISHED';
export type FooterColumn = 'HELP' | 'LEGAL' | 'NONE';

export interface CmsPage {
  id: number;
  slug: string;
  title: string;
  content: string;
  status: PageStatus;
  showInFooter: boolean;
  footerColumn: FooterColumn;
  sortOrder: number;
  isSystemPage: boolean;
  pdfUrl?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
  currentVersion?: number;
}

export interface PageVersion {
  id: number;
  pageId: number;
  versionNumber: number;
  title: string;
  content: string;
  pdfUrl?: string;
  status: PageStatus;
  changeSummary?: string;
  createdByName?: string;
  createdAt: string;
}

export interface FaqItem {
  id: number;
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ContactMessageStatus = 'NEW' | 'READ' | 'RESOLVED' | 'ARCHIVED';

export interface ContactMessage {
  id: number;
  fullName: string;
  email?: string;
  phone?: string;
  subject: string;
  message: string;
  ipAddress?: string;
  status: ContactMessageStatus;
  adminNotes?: string;
  handledByName?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface FooterConfig {
  platformName: string;
  catchphrase: string;
  copyright: string;
  supportEmail: string;
  supportPhone: string;
  supportAddress: string;
  supportHours: string;
  logoDarkBgUrl?: string;
  logoLightBgUrl?: string;
  socialLinks: Record<string, string>;
  helpPages: CmsPage[];
  legalPages: CmsPage[];
}

export interface AnnouncementBanner {
  enabled: boolean;
  message: string;
  link?: string;
  startDate?: string;
  endDate?: string;
  isCurrentlyActive: boolean;
}

export interface MediaAsset {
  id: number;
  filename: string;
  originalFilename: string;
  fileType: string;
  fileSize: number;
  url: string;
  altText: string;
  uploadedByName: string;
  createdAt: string;
}

export interface BlockedPayoutItem {
  paymentId: number;
  orderId: number;
  orderNumber: string;
  orderStatus: string;
  payoutStatus: string;
  escrowStatus: string;
  paymentMethod: string;
  sellerPayout: number;
  sellerName: string;
  sellerPhone?: string;
  payoutReference?: string;
  retryable: boolean;
  createdAt: string;
}

export interface MaintenanceUserItem {
  id: number;
  fullName: string;
  phone: string;
  email?: string;
  role: string;
  isVerified: boolean;
  isSuspended: boolean;
  otpAttempts: number;
  resetOtpAttempts: number;
  failedLoginAttempts: number;
  lockedUntil?: string;
  rateLimited: boolean;
  otpBlocked: boolean;
  loginLocked: boolean;
  tokenVersion: number;
  activeSessionCount: number;
}

export interface RateLimitEntryItem {
  id: number;
  bucketKey: string;
  requestCount: number;
  windowStart: string;
  lastSentAt?: string;
  blockedUntil?: string;
  currentlyBlocked: boolean;
  updatedAt: string;
}

export interface SystemErrorItem {
  id: string;
  level: 'CRITICAL' | 'ERROR' | 'WARN' | string;
  category: string;
  source: string;
  message: string;
  trackingId?: string;
  occurredAt: string;
}

export interface MaintainerAlertConfig {
  enabled: boolean;
  alertEmail?: string;
  alertPhone?: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
  hasEmailWebhook: boolean;
  emailWebhookHost?: string;
  paymentFailureThreshold: number;
  paymentFailureWindowMinutes: number;
  cooldownMinutes: number;
  updatedByName?: string;
  updatedAt?: string;
}

export interface MaintainerAlertEvent {
  id?: number;
  alertType: string;
  severity: string;
  title: string;
  message: string;
  channel: string;
  recipient?: string;
  deliveryStatus: string;
  deliveryDetail?: string;
  trackingId?: string;
  createdAt: string;
}

export interface SystemHealthSummary {
  databaseOk: boolean;
  maintenanceMode: boolean;
  stalePendingPayments: number;
  blockedPayoutCount: number;
  blockedUsersCount: number;
  activeSessionsTotal: number;
  recentErrorsCount: number;
}

export interface MaintenanceOverview {
  health: SystemHealthSummary;
  blockedPayouts: BlockedPayoutItem[];
  blockedUsers: MaintenanceUserItem[];
  users: MaintenanceUserItem[];
  rateLimitEntries: RateLimitEntryItem[];
  recentErrors: SystemErrorItem[];
}

export interface PayoutRetryResult {
  orderId: number;
  orderNumber: string;
  payoutReference: string;
  accepted: boolean;
  payoutStatus: string;
  escrowStatus: string;
  message: string;
}

export interface ForceLogoutResult {
  userId: number;
  fullName: string;
  revokedRefreshTokens: number;
  newTokenVersion: number;
  message: string;
}

export type SmsProviderType = 'INTECH' | 'TWILIO';

export interface OtpSmsConfig {
  activeProvider: SmsProviderType;
  intechApiUrl?: string;
  intechSenderId?: string;
  hasIntechApiKey: boolean;
  intechConfigured: boolean;
  twilioFromNumber?: string;
  hasTwilioAccountSid: boolean;
  hasTwilioAuthToken: boolean;
  twilioConfigured: boolean;
  updatedByName?: string;
  updatedAt?: string;
}

export interface SendTestSmsResult {
  success: boolean;
  provider: SmsProviderType;
  maskedPhone: string;
  message: string;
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

export interface ContactMaskingEvent {
  id: number;
  conversationId?: number | null;
  messageId?: number | null;
  senderId?: number | null;
  senderName: string;
  senderPhone?: string | null;
  recipientId?: number | null;
  recipientName?: string | null;
  detectionType: string;
  matchCount: number;
  originalExcerpt?: string | null;
  maskedContent?: string | null;
  sourceChannel: string;
  createdAt: string;
}

export interface ContactBotOverview {
  enabled: boolean;
  totalEvents: number;
  eventsLast24h: number;
  uniqueSendersCount: number;
  recentEvents: ContactMaskingEvent[];
}

export type TextTemplateCategory = 'OTP_SMS' | 'NOTIFICATION' | 'HELP_PAGE';

export interface AppTextTemplate {
  id: number;
  templateKey: string;
  category: TextTemplateCategory;
  label: string;
  description?: string;
  title?: string | null;
  body: string;
  availableVariables: string[];
  currentVersion: number;
  updatedByName?: string;
  updatedAt?: string;
}

export interface AppTextTemplateVersion {
  id: number;
  versionNumber: number;
  title?: string | null;
  body: string;
  changeSummary?: string;
  createdByName?: string;
  createdAt: string;
}

export interface FaqItemVersion {
  id: number;
  versionNumber: number;
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
  isPublished: boolean;
  changeSummary?: string;
  createdByName?: string;
  createdAt: string;
}

export interface HelpTextEntry {
  title?: string | null;
  body: string;
}

export type HelpTextsMap = Record<string, HelpTextEntry>;

export interface MaintenanceBackup {
  id: number;
  backupCode: string;
  triggerType: string;
  status: string;
  fileName: string;
  sizeBytes: number;
  recordSummary?: string;
  errorMessage?: string;
  createdByName?: string;
  createdAt: string;
  lastRestoredAt?: string;
  lastRestoredByName?: string;
}

export interface RestoreBackupResult {
  backupId: number;
  backupCode: string;
  restoredAt: string;
  restoredCategories: number;
  restoredPages: number;
  restoredFaqs: number;
  restoredTemplates: number;
  settingsRestored: boolean;
  message: string;
}

export interface ScheduledTaskStatus {
  taskKey: string;
  label: string;
  description?: string;
  cronExpression: string;
  scheduleLabel: string;
  canRunManually: boolean;
  lastStatus: string;
  lastRunAt?: string;
  lastDurationMs?: number;
  lastResultMessage?: string;
  runCount: number;
}

export type ServiceHealthStatus = 'GREEN' | 'ORANGE' | 'RED';

export type PlatformServiceKey =
  | 'API'
  | 'DATABASE'
  | 'SMS'
  | 'PAYTECH'
  | 'CLOUDINARY'
  | 'WEBSOCKET';

export interface ServiceHealthItem {
  serviceKey: PlatformServiceKey;
  label: string;
  description: string;
  status: ServiceHealthStatus;
  statusLabel: string;
  configured: boolean;
  latencyMs?: number | null;
  summary: string;
  detail: string;
  lastCheckedAt: string;
  lastTestedAt?: string | null;
  testSupported: boolean;
}

export interface PlatformHealthDashboard {
  overallStatus: ServiceHealthStatus;
  overallLabel: string;
  deployedVersion: string;
  lastDeployedAt: string;
  serverStartedAt: string;
  uptimeSeconds: number;
  environment: string;
  commitSha?: string | null;
  checkedAt: string;
  services: ServiceHealthItem[];
}
