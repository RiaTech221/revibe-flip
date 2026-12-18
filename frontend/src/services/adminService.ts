/**
 * Service API Administration et Modération ReVibe FliP
 * 
 * Expose l'ensemble des opérations réservées aux administrateurs :
 *  * - Métriques KPI globales de la plateforme (ventes, utilisateurs, séquestre)
 *  * - Modération des annonces et résolutions de signalements de produits/utilisateurs
 *  * - Gestion des catégories et configuration des frais de service et de livraison
 *  * - Audit des conversations et historique des transactions sous séquestre
 */

import api from './httpClient';
import {
  AdminDashboard,
  User,
  AdminUserDetail,
  Product,
  Category,
  Order,
  AdminPayment,
  PlatformSettings,
  AdminActionLog,
  Conversation,
  Message,
  PageResponse,
  CmsPage,
  PageVersion,
  FaqItem,
  FooterConfig,
  AnnouncementBanner,
  ContactMessage,
  MediaAsset,
  Collaborator,
  AdminPermission,
  MaintenanceOverview,
  MaintenanceUserItem,
  PayoutRetryResult,
  ForceLogoutResult,
  OtpSmsConfig,
  SendTestSmsResult,
  SmsProviderType,
  SystemErrorItem,
  MaintainerAlertConfig,
  MaintainerAlertEvent,
  AppTextTemplate,
  AppTextTemplateVersion,
  FaqItemVersion,
  TextTemplateCategory,
  MaintenanceBackup,
  RestoreBackupResult,
  ScheduledTaskStatus,
} from '../types';

/**
 * Service d'administration et modération globale de la plateforme (KPIs, Utilisateurs, Litiges, Paramètres).
 */
export const adminApi = {
  getDashboard: (params?: { period?: string; from?: string; to?: string }) =>
    api.get<{ success: boolean; data: AdminDashboard }>('/admin/dashboard', { params }),
  getUsers: (params?: { query?: string; role?: string; isSuspended?: boolean; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: PageResponse<User> }>('/admin/users', { params }),
  getUserDetails: (id: number) =>
    api.get<{ success: boolean; data: AdminUserDetail }>(`/admin/users/${id}`),
  toggleSuspend: (id: number, suspend: boolean) =>
    api.put(`/admin/users/${id}/suspend?suspend=${suspend}`),
  updateUserRole: (id: number, role: 'ROLE_USER' | 'ROLE_ADMIN' | 'ROLE_FINANCIAL_MANAGER') =>
    api.put(`/admin/users/${id}/role`, { role }),
  createUser: (data: {
    firstName: string;
    lastName: string;
    phone: string;
    email?: string;
    password: string;
    role?: 'ROLE_USER' | 'ROLE_ADMIN' | 'ROLE_FINANCIAL_MANAGER';
    city?: string;
    address?: string;
    countryCode?: string;
  }) => api.post<{ success: boolean; data: User }>('/admin/users', data),
  updateUser: (
    id: number,
    data: {
      firstName: string;
      lastName: string;
      phone: string;
      email?: string;
      password?: string;
      role?: 'ROLE_USER' | 'ROLE_ADMIN' | 'ROLE_FINANCIAL_MANAGER';
      city?: string;
      address?: string;
      countryCode?: string;
    }
  ) => api.put<{ success: boolean; data: User }>(`/admin/users/${id}`, data),
  deleteUser: (id: number) =>
    api.delete<{ success: boolean; data: null }>(`/admin/users/${id}`),
  getProducts: (params?: { query?: string; status?: string; categoryId?: number; sellerId?: number; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: PageResponse<Product> }>('/admin/products', { params }),
  setProductStatus: (id: number, status: string) =>
    api.put(`/admin/products/${id}/status?status=${status}`),
  deleteProduct: (id: number) => api.delete(`/admin/products/${id}`),
  createCategory: (data: { name: string; slug: string; icon?: string; description?: string; displayOrder?: number; active?: boolean }) =>
    api.post<{ success: boolean; data: Category }>('/admin/categories', data),
  updateCategory: (id: number, data: { name: string; slug: string; icon?: string; description?: string; displayOrder?: number; active?: boolean }) =>
    api.put<{ success: boolean; data: Category }>(`/admin/categories/${id}`, data),
  deleteCategory: (id: number) => api.delete(`/admin/categories/${id}`),
  getOrders: (params?: { query?: string; status?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: PageResponse<Order> }>('/admin/orders', { params }),
  getOrderDetails: (id: number) =>
    api.get<{ success: boolean; data: Order }>(`/admin/orders/${id}`),
  updateDeliveryStatus: (id: number, deliveryStatus: string, notes?: string) =>
    api.put(`/admin/orders/${id}/delivery-status?deliveryStatus=${deliveryStatus}${notes ? `&notes=${encodeURIComponent(notes)}` : ''}`),
  getPayments: (params?: { query?: string; method?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: PageResponse<AdminPayment> }>('/admin/payments', { params }),
  getReports: (params?: { status?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: PageResponse<any> }>('/admin/reports', { params }),
  resolveReport: (id: number, data: { status: string; action?: string; adminNotes?: string }) =>
    api.put(`/admin/reports/${id}/resolve`, data),
  getSettings: () =>
    api.get<{ success: boolean; data: PlatformSettings }>('/admin/settings'),
  updateSettings: (data: Partial<PlatformSettings>) =>
    api.put<{ success: boolean; data: PlatformSettings }>('/admin/settings', data),
  getPlatformStatus: () =>
    api.get<{ success: boolean; data: import('../utils/platformStatus').PlatformStatus }>('/admin/platform-status'),
  updatePlatformStatus: (
    data: Partial<import('../utils/platformStatus').PlatformStatus>
  ) =>
    api.put<{ success: boolean; data: import('../utils/platformStatus').PlatformStatus }>(
      '/admin/platform-status',
      data
    ),
  getWaveMode: () =>
    api.get<{
      success: boolean;
      data: {
        activeMode: 'WAVE_MANUAL' | 'WAVE_API';
        apiKeyConfigured: boolean;
        webhookSecretConfigured: boolean;
        apiCheckoutReady: boolean;
        manualLinkConfigured: boolean;
        webhookEndpointPath: string;
        successUrl: string;
        errorUrl: string;
        updatedBy: string;
        updatedAt: string | null;
      };
    }>('/admin/wave-mode'),
  updateWaveMode: (data: {
    wavePaymentMode: 'WAVE_MANUAL' | 'WAVE_API';
    successUrl?: string;
    errorUrl?: string;
  }) =>
    api.put<{
      success: boolean;
      data: {
        activeMode: 'WAVE_MANUAL' | 'WAVE_API';
        apiKeyConfigured: boolean;
        webhookSecretConfigured: boolean;
        apiCheckoutReady: boolean;
        manualLinkConfigured: boolean;
        webhookEndpointPath: string;
        successUrl: string;
        errorUrl: string;
        updatedBy: string;
        updatedAt: string | null;
      };
    }>('/admin/wave-mode', data),
  getMessageRetention: () =>
    api.get<{
      success: boolean;
      data: {
        enabled: boolean;
        retentionDays: number;
        minDays: number;
        maxDays: number;
        lastPurgeAt: string | null;
        lastPurgeDeletedCount: number | null;
      };
    }>('/admin/message-retention'),
  previewMessageRetention: (days: number) =>
    api.get<{
      success: boolean;
      data: {
        retentionDays: number;
        eligibleMessageCount: number;
        protectedConversationCount: number;
      };
    }>('/admin/message-retention/preview', { params: { days } }),
  updateMessageRetention: (data: { enabled?: boolean; retentionDays?: number }) =>
    api.put<{
      success: boolean;
      data: {
        enabled: boolean;
        retentionDays: number;
        minDays: number;
        maxDays: number;
        lastPurgeAt: string | null;
        lastPurgeDeletedCount: number | null;
      };
    }>('/admin/message-retention', data),
  getAuditLogs: (params?: { page?: number; size?: number; space?: string; query?: string }) =>
    api.get<{ success: boolean; data: PageResponse<AdminActionLog> }>('/admin/audit-logs', { params }),
  auditViewConversation: (id: number) =>
    api.get<{ success: boolean; data: { conversation: Conversation; messages: Message[] } }>(`/admin/conversations/${id}/audit-view`),

  // Collaborateurs (US-36)
  getCollaborators: (params?: { query?: string; isSuspended?: boolean; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: PageResponse<Collaborator> }>('/admin/collaborators', { params }),
  getCollaborator: (id: number) =>
    api.get<{ success: boolean; data: Collaborator }>(`/admin/collaborators/${id}`),
  createCollaborator: (data: {
    firstName: string;
    lastName: string;
    phone: string;
    email?: string;
    password?: string;
    permissions: AdminPermission[];
  }) => api.post<{ success: boolean; data: Collaborator }>('/admin/collaborators', data),
  updateCollaborator: (
    id: number,
    data: { firstName?: string; lastName?: string; email?: string; permissions: AdminPermission[] }
  ) => api.put<{ success: boolean; data: Collaborator }>(`/admin/collaborators/${id}`, data),
  toggleCollaboratorSuspension: (id: number, suspend: boolean) =>
    api.put<{ success: boolean; data: Collaborator }>(`/admin/collaborators/${id}/suspend?suspend=${suspend}`),
  deleteCollaborator: (id: number) => api.delete<{ success: boolean; data: null }>(`/admin/collaborators/${id}`),

  // Maintenance & Récupération d'incidents (Espace Mainteneur)
  getPlatformHealthDashboard: () =>
    api.get<{ success: boolean; data: import('../types').PlatformHealthDashboard }>(
      '/admin/maintenance/health'
    ),
  getServiceHealth: (serviceKey: import('../types').PlatformServiceKey) =>
    api.get<{ success: boolean; data: import('../types').ServiceHealthItem }>(
      `/admin/maintenance/health/services/${encodeURIComponent(serviceKey)}`
    ),
  testServiceHealth: (serviceKey: import('../types').PlatformServiceKey) =>
    api.post<{ success: boolean; data: import('../types').ServiceHealthItem; message?: string }>(
      `/admin/maintenance/health/services/${encodeURIComponent(serviceKey)}/test`
    ),
  testAllServicesHealth: () =>
    api.post<{ success: boolean; data: import('../types').PlatformHealthDashboard; message?: string }>(
      '/admin/maintenance/health/test-all'
    ),
  getMaintenanceOverview: (query?: string) =>
    api.get<{ success: boolean; data: MaintenanceOverview }>('/admin/maintenance/overview', {
      params: query ? { query } : undefined,
    }),
  retryBlockedPayout: (orderId: number) =>
    api.post<{ success: boolean; data: PayoutRetryResult }>(`/admin/maintenance/payouts/${orderId}/retry`),
  unblockUserOtpAndRateLimit: (userId: number, ipAddress?: string) =>
    api.post<{ success: boolean; data: MaintenanceUserItem; message?: string }>(
      `/admin/maintenance/users/${userId}/unblock`,
      ipAddress ? { ipAddress } : {}
    ),
  unblockRateLimitEntry: (entryId: number) =>
    api.delete<{ success: boolean; data: null }>(`/admin/maintenance/rate-limits/${entryId}`),
  forceLogoutUser: (userId: number) =>
    api.post<{ success: boolean; data: ForceLogoutResult }>(`/admin/maintenance/users/${userId}/force-logout`),
  reconcilePendingPayments: () =>
    api.post<{ success: boolean; data: null }>('/admin/maintenance/reconcile-payments'),
  clearMaintenanceErrors: () =>
    api.post<{ success: boolean; data: null }>('/admin/maintenance/errors/clear'),

  // Configuration OTP SMS (INTECH / TWILIO)
  getOtpSmsConfig: () =>
    api.get<{ success: boolean; data: OtpSmsConfig }>('/admin/maintenance/otp-sms'),
  updateOtpSmsConfig: (data: {
    activeProvider: SmsProviderType;
    intechApiUrl?: string;
    intechApiKey?: string;
    intechSenderId?: string;
    twilioAccountSid?: string;
    twilioAuthToken?: string;
    twilioFromNumber?: string;
  }) =>
    api.put<{ success: boolean; data: OtpSmsConfig; message?: string }>(
      '/admin/maintenance/otp-sms',
      data
    ),
  sendTestOtpSms: (data: {
    provider: SmsProviderType;
    phone: string;
    intechApiUrl?: string;
    intechApiKey?: string;
    intechSenderId?: string;
    twilioAccountSid?: string;
    twilioAuthToken?: string;
    twilioFromNumber?: string;
  }) =>
    api.post<{ success: boolean; data: SendTestSmsResult; message?: string }>(
      '/admin/maintenance/otp-sms/test',
      data
    ),

  // Journaux filtrables et Alertes Mainteneur
  getErrorLogs: (params?: { level?: string; category?: string; query?: string; from?: string; to?: string }) =>
    api.get<{ success: boolean; data: SystemErrorItem[] }>('/admin/maintenance/logs', { params }),
  getContactBotOverview: (params?: { type?: string; query?: string }) =>
    api.get<{ success: boolean; data: import('../types').ContactBotOverview }>(
      '/admin/maintenance/contact-bot',
      { params }
    ),
  toggleContactBot: (enabled: boolean) =>
    api.put<{ success: boolean; data: import('../types').ContactBotOverview; message?: string }>(
      '/admin/maintenance/contact-bot/toggle',
      { enabled }
    ),
  getMaintainerAlerts: () =>
    api.get<{ success: boolean; data: MaintainerAlertEvent[] }>('/admin/maintenance/alerts'),
  getMaintainerAlertConfig: () =>
    api.get<{ success: boolean; data: MaintainerAlertConfig }>('/admin/maintenance/alerts/config'),
  updateMaintainerAlertConfig: (data: {
    enabled?: boolean;
    alertEmail?: string;
    alertPhone?: string;
    emailEnabled?: boolean;
    smsEnabled?: boolean;
    emailWebhookUrl?: string;
    paymentFailureThreshold?: number;
    paymentFailureWindowMinutes?: number;
    cooldownMinutes?: number;
  }) =>
    api.put<{ success: boolean; data: MaintainerAlertConfig; message?: string }>(
      '/admin/maintenance/alerts/config',
      data
    ),
  sendTestMaintainerAlert: (data?: { channel?: string; recipient?: string }) =>
    api.post<{ success: boolean; data: MaintainerAlertEvent; message?: string }>(
      '/admin/maintenance/alerts/test',
      data || {}
    ),
  runMaintainerHealthCheck: () =>
    api.post<{ success: boolean; data: { databaseOk: boolean } }>('/admin/maintenance/alerts/health-check'),

  // Modèles de textes (SMS OTP, Notifications, Pages d'aide FAQ & Contact)
  getTextTemplates: (category?: TextTemplateCategory) =>
    api.get<{ success: boolean; data: AppTextTemplate[] }>('/admin/maintenance/templates', {
      params: category ? { category } : undefined,
    }),
  updateTextTemplate: (
    templateKey: string,
    data: { title?: string; body: string; changeSummary?: string }
  ) =>
    api.put<{ success: boolean; data: AppTextTemplate; message?: string }>(
      `/admin/maintenance/templates/${encodeURIComponent(templateKey)}`,
      data
    ),
  getTextTemplateVersions: (templateKey: string) =>
    api.get<{ success: boolean; data: AppTextTemplateVersion[] }>(
      `/admin/maintenance/templates/${encodeURIComponent(templateKey)}/versions`
    ),
  restoreTextTemplateVersion: (templateKey: string, versionNumber: number) =>
    api.post<{ success: boolean; data: AppTextTemplate; message?: string }>(
      `/admin/maintenance/templates/${encodeURIComponent(templateKey)}/versions/${versionNumber}/restore`
    ),
  getMaintenanceFaq: () =>
    api.get<{ success: boolean; data: FaqItem[] }>('/admin/maintenance/faq'),
  createMaintenanceFaq: (data: {
    question: string;
    answer: string;
    category: string;
    sortOrder?: number;
    isPublished?: boolean;
  }) =>
    api.post<{ success: boolean; data: FaqItem; message?: string }>('/admin/maintenance/faq', data),
  updateMaintenanceFaq: (
    id: number,
    data: {
      question: string;
      answer: string;
      category: string;
      sortOrder?: number;
      isPublished?: boolean;
    }
  ) =>
    api.put<{ success: boolean; data: FaqItem; message?: string }>(
      `/admin/maintenance/faq/${id}`,
      data
    ),
  getMaintenanceFaqVersions: (id: number) =>
    api.get<{ success: boolean; data: FaqItemVersion[] }>(`/admin/maintenance/faq/${id}/versions`),
  restoreMaintenanceFaqVersion: (id: number, versionNumber: number) =>
    api.post<{ success: boolean; data: FaqItem; message?: string }>(
      `/admin/maintenance/faq/${id}/versions/${versionNumber}/restore`
    ),

  // Sauvegardes, Restauration & Tâches planifiées
  getBackups: () =>
    api.get<{ success: boolean; data: MaintenanceBackup[] }>('/admin/maintenance/backups'),
  createBackupNow: () =>
    api.post<{ success: boolean; data: MaintenanceBackup; message?: string }>(
      '/admin/maintenance/backups'
    ),
  restoreBackup: (
    backupId: number,
    data: { confirmPrimary: boolean; confirmSecondary: boolean; confirmationText: string }
  ) =>
    api.post<{ success: boolean; data: RestoreBackupResult; message?: string }>(
      `/admin/maintenance/backups/${backupId}/restore`,
      data
    ),
  getScheduledTasks: () =>
    api.get<{ success: boolean; data: ScheduledTaskStatus[] }>(
      '/admin/maintenance/scheduled-tasks'
    ),
  runScheduledTaskNow: (taskKey: string) =>
    api.post<{ success: boolean; data: ScheduledTaskStatus; message?: string }>(
      `/admin/maintenance/scheduled-tasks/${encodeURIComponent(taskKey)}/run`
    ),
};

/**
 * Service de gestion de contenu CMS par les administrateurs (Pages, FAQ, Bannières, Médias).
 */
export const adminCmsApi = {
  // Pages
  getPages: (params?: { search?: string; status?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: PageResponse<CmsPage> }>('/admin/cms/pages', { params }),
  getPageById: (id: number) =>
    api.get<{ success: boolean; data: CmsPage }>(`/admin/cms/pages/${id}`),
  createPage: (data: any) =>
    api.post<{ success: boolean; data: CmsPage }>('/admin/cms/pages', data),
  updatePage: (id: number, data: any) =>
    api.put<{ success: boolean; data: CmsPage }>(`/admin/cms/pages/${id}`, data),
  deletePage: (id: number, force = false) =>
    api.delete(`/admin/cms/pages/${id}?force=${force}`),
  getPageVersions: (id: number) =>
    api.get<{ success: boolean; data: PageVersion[] }>(`/admin/cms/pages/${id}/versions`),
  restoreVersion: (id: number, versionNumber: number) =>
    api.post<{ success: boolean; data: CmsPage }>(`/admin/cms/pages/${id}/versions/${versionNumber}/restore`),

  // FAQ
  getFaq: () =>
    api.get<{ success: boolean; data: FaqItem[] }>('/admin/cms/faq'),
  createFaq: (data: any) =>
    api.post<{ success: boolean; data: FaqItem }>('/admin/cms/faq', data),
  updateFaq: (id: number, data: any) =>
    api.put<{ success: boolean; data: FaqItem }>(`/admin/cms/faq/${id}`, data),
  deleteFaq: (id: number) => api.delete(`/admin/cms/faq/${id}`),
  getFaqVersions: (id: number) =>
    api.get<{ success: boolean; data: FaqItemVersion[] }>(`/admin/cms/faq/${id}/versions`),
  restoreFaqVersion: (id: number, versionNumber: number) =>
    api.post<{ success: boolean; data: FaqItem }>(`/admin/cms/faq/${id}/versions/${versionNumber}/restore`),

  // Footer & Settings
  getFooter: () =>
    api.get<{ success: boolean; data: FooterConfig }>('/admin/cms/footer'),
  updateFooter: (data: any) =>
    api.put<{ success: boolean; data: FooterConfig }>('/admin/cms/footer', data),

  // Announcement
  getAnnouncement: () =>
    api.get<{ success: boolean; data: AnnouncementBanner }>('/admin/cms/announcement'),
  updateAnnouncement: (data: any) =>
    api.put<{ success: boolean; data: AnnouncementBanner }>('/admin/cms/announcement', data),

  // Contact Messages
  getContactMessages: (params?: { status?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: PageResponse<ContactMessage> }>('/admin/cms/contact-messages', { params }),
  updateContactMessage: (id: number, data: { status: string; adminNotes?: string }) =>
    api.put<{ success: boolean; data: ContactMessage }>(`/admin/cms/contact-messages/${id}`, data),

  // Media
  getMedia: (params?: { page?: number; size?: number }) =>
    api.get<{ success: boolean; data: PageResponse<MediaAsset> }>('/admin/cms/media', { params }),
  uploadMedia: (file: File, altText?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (altText) formData.append('altText', altText);
    return api.post<{ success: boolean; data: MediaAsset }>('/admin/cms/media', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  deleteMedia: (id: number) => api.delete(`/admin/cms/media/${id}`),
};
