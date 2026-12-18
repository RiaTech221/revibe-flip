/**
 * Page d'Administration et Modération ReVibe FliP
 * 
 * Tableau de bord de gestion pour les administrateurs de la plateforme :
 *  * - Supervision globale de l'activité (KPIs en temps réel, volumes d'échanges)
 *  * - Modération des annonces signalées et gestion des comptes utilisateurs
 *  * - Gestion des catégories, paramètres de séquestre et litiges ouverts
 */

import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { adminApi, categoryApi } from '../services/api';
import {
  AdminDashboard,
  User,
  Product,
  Category,
  Order,
  AdminPayment,
  PlatformSettings,
  AdminActionLog,
  AdminUserDetail,
  DeliveryStatus,
  ReportStatus,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { AlertTriangle, LogOut, ChevronLeft, ChevronRight } from 'lucide-react';
import { AdminSidebar, AdminTabType } from '../components/admin/AdminSidebar';
import { AdminKpiSection } from '../components/admin/AdminKpiSection';
import { AdminProductsSection } from '../components/admin/AdminProductsSection';
import { AdminCategoriesSection } from '../components/admin/AdminCategoriesSection';
import { AdminUsersSection } from '../components/admin/AdminUsersSection';
import { AdminOrdersSection } from '../components/admin/AdminOrdersSection';
import { AdminPaymentsSection } from '../components/admin/AdminPaymentsSection';
import { AdminReportsSection } from '../components/admin/AdminReportsSection';
import { AdminSettingsSection } from '../components/admin/AdminSettingsSection';
import { AdminAuditSection } from '../components/admin/AdminAuditSection';
import { AdminContentManager } from '../components/admin/AdminContentManager';
import { AdminMaintenanceSection } from '../components/admin/AdminMaintenanceSection';
import { AdminModals } from '../components/admin/AdminModals';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { AdminEasyDashboard } from '../components/admin/easy/AdminEasyDashboard';
import { MemberFormData } from '../components/admin/easy/EasyUserFormModal';
import { lockAdminFinanceAccess } from '../utils/financeAccess';

const ADMIN_DEV_UNLOCK_KEY = 'revibe_admin_dev_unlocked';

export const AdminPage: React.FC = () => {
  const { user, isAdmin, isStaff, hasPermission, logout } = useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [isMaintainerMode, setIsMaintainerMode] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ADMIN_DEV_UNLOCK_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const handleUnlockMaintenanceMode = () => {
    try {
      sessionStorage.setItem(ADMIN_DEV_UNLOCK_KEY, 'true');
    } catch {
      // Ignore storage access errors
    }
    setIsMaintainerMode(true);
    setSearchParams({ tab: 'maintenance' });
  };

  const handleSwitchToSimplified = () => {
    try {
      sessionStorage.removeItem(ADMIN_DEV_UNLOCK_KEY);
    } catch {
      // Ignore storage access errors
    }
    setIsMaintainerMode(false);
  };

  const defaultTab: AdminTabType = isAdmin ? 'maintenance' : 'kpi';
  const rawTab = (searchParams.get('tab') as AdminTabType) || defaultTab;
  const activeTab: AdminTabType =
    isAdmin && isMaintainerMode && rawTab === 'kpi' ? 'maintenance' : rawTab;
  const setActiveTab = (tab: AdminTabType) => {
    setSearchParams({ tab });
  };

  // Rediriger l'ancien onglet Tableau de bord (kpi) vers Maintenance & Incidents en mode Mainteneur
  useEffect(() => {
    if (isAdmin && isMaintainerMode && searchParams.get('tab') === 'kpi') {
      setSearchParams({ tab: 'maintenance' }, { replace: true });
    }
  }, [isAdmin, isMaintainerMode, searchParams, setSearchParams]);

  // Redirection automatique pour les collaborateurs vers leur premier onglet autorisé
  useEffect(() => {
    if (!isAdmin && user?.role === 'ROLE_COLLABORATOR') {
      const perms = user.adminPermissions || [];
      const allowed: AdminTabType[] = [];
      if (perms.includes('DASHBOARD')) allowed.push('kpi');
      if (perms.includes('USERS')) allowed.push('users');
      if (perms.includes('PRODUCTS')) allowed.push('products');
      if (perms.includes('CATEGORIES')) allowed.push('categories');
      if (perms.includes('ORDERS_PAYMENTS')) {
        allowed.push('orders');
        allowed.push('payments');
      }
      if (perms.includes('REPORTS')) allowed.push('reports');

      if (allowed.length > 0 && !allowed.includes(activeTab)) {
        setActiveTab(allowed[0]);
      }
    }
  }, [isAdmin, user, activeTab]);

  // State: Dashboard
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);

  // State: Users
  const [users, setUsers] = useState<User[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED' | 'ADMIN' | 'SELLER'>('ALL');
  const [userPage, setUserPage] = useState(0);
  const [userTotalPages, setUserTotalPages] = useState(1);
  const [userTotalElements, setUserTotalElements] = useState(0);
  const [selectedUserDetail, setSelectedUserDetail] = useState<AdminUserDetail | null>(null);

  // State: Products
  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState<string>('ALL');
  const [selectedProductDetail, setSelectedProductDetail] = useState<Product | null>(null);

  // State: Categories
  const [categories, setCategories] = useState<Category[]>([]);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // State: Orders & Deliveries
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');
  const [orderPage, setOrderPage] = useState(0);
  const [orderTotalPages, setOrderTotalPages] = useState(1);
  const [orderTotalElements, setOrderTotalElements] = useState(0);
  const [selectedOrderForDelivery, setSelectedOrderForDelivery] = useState<Order | null>(null);
  const [newDeliveryStatus, setNewDeliveryStatus] = useState<DeliveryStatus>('PENDING');
  const [deliveryNote, setDeliveryNote] = useState('');

  // State: Payments & Escrow
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('ALL');
  const [paymentPage, setPaymentPage] = useState(0);
  const [paymentTotalPages, setPaymentTotalPages] = useState(1);
  const [paymentTotalElements, setPaymentTotalElements] = useState(0);

  // State: Reports & Disputes
  const [reports, setReports] = useState<any[]>([]);
  const [reportFilter, setReportFilter] = useState<'ALL' | 'PENDING' | 'RESOLVED' | 'DISMISSED'>('ALL');
  const [reportPage, setReportPage] = useState(0);
  const [reportTotalPages, setReportTotalPages] = useState(1);
  const [reportTotalElements, setReportTotalElements] = useState(0);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [reportAction, setReportAction] = useState<string>('NONE');
  const [reportStatusChoice, setReportStatusChoice] = useState<ReportStatus>('RESOLVED');
  const [reportAdminNotes, setReportAdminNotes] = useState('');

  // State: Platform Settings & Audit
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings | null>(null);
  const [commissionRate, setCommissionRate] = useState<number>(20);
  const [validationFeeRate, setValidationFeeRate] = useState<number>(1);
  const [offerValidityHours, setOfferValidityHours] = useState<number>(24);
  const [reservationDurationHours, setReservationDurationHours] = useState<number>(24);
  const [platformName, setPlatformName] = useState('ReVibe FliP');
  const [supportEmail, setSupportEmail] = useState('contact@revibeflip.com');
  const [supportPhone, setSupportPhone] = useState('+221 77 123 45 67');
  const [currency, setCurrency] = useState('FCFA');
  const [waveMerchantName, setWaveMerchantName] = useState('ReVibe FliP Wave Business');
  const [waveMerchantPhone, setWaveMerchantPhone] = useState('');
  const [wavePaymentInstructions, setWavePaymentInstructions] = useState('');
  const [settingsSavedMessage, setSettingsSavedMessage] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AdminActionLog[]>([]);
  const [auditPage, setAuditPage] = useState(0);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditTotalElements, setAuditTotalElements] = useState(0);
  const [auditSpaceFilter, setAuditSpaceFilter] = useState<'ALL' | 'ADMIN' | 'MAINTAINER'>('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  // Modal Consultation Discussion en lecture seule
  const [auditConversationModal, setAuditConversationModal] = useState<{
    isOpen: boolean;
    data: any | null;
    loading: boolean;
  }>({
    isOpen: false,
    data: null,
    loading: false,
  });

  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!adminFeedback) return;
    const timer = setTimeout(() => setAdminFeedback(null), 5000);
    return () => clearTimeout(timer);
  }, [adminFeedback]);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: 'danger' | 'warning' | 'primary';
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // State: Dashboard période & auto-refresh
  const [period, setPeriod] = useState<string>('30d');
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Fetch functions
  const fetchDashboard = async (p = period, from = customFrom, to = customTo) => {
    setDashboardError(null);
    setRefreshing(true);
    try {
      const res = await adminApi.getDashboard({
        period: p,
        from: p === 'custom' && from ? from : undefined,
        to: p === 'custom' && to ? to : undefined,
      });
      if (res.data?.data) {
        setDashboard(res.data.data);
      }
    } catch (e: any) {
      console.error('Error fetching dashboard', e);
      setDashboardError(e.response?.data?.message || 'Impossible de charger les indicateurs du tableau de bord.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleNavigateTab = (tab: string, filter?: string) => {
    setActiveTab(tab as AdminTabType);
    if (filter) {
      if (tab === 'users') {
        setUserFilter(filter as any);
      } else if (tab === 'products') {
        setProductStatusFilter(filter);
      } else if (tab === 'orders') {
        setOrderStatusFilter(filter);
      } else if (tab === 'reports') {
        setReportFilter(filter as any);
      } else if (tab === 'payments') {
        setPaymentMethodFilter(filter);
      }
    }
  };

  // Auto-refresh toutes les 2 minutes (désactivable)
  useEffect(() => {
    if (!autoRefresh || !hasPermission('DASHBOARD')) return;
    const timer = setInterval(() => {
      fetchDashboard(period, customFrom, customTo);
    }, 120_000);
    return () => clearInterval(timer);
  }, [autoRefresh, period, customFrom, customTo, isStaff, user]);

  const fetchUsers = async () => {
    try {
      const isEasyMode = isAdmin && !isMaintainerMode;
      let roleParam: string | undefined;
      let isSuspendedParam: boolean | undefined;
      if (userFilter === 'ACTIVE') {
        isSuspendedParam = false;
      } else if (userFilter === 'SUSPENDED') {
        isSuspendedParam = true;
      } else if (userFilter === 'ADMIN') {
        roleParam = 'ROLE_ADMIN';
      }
      const res = await adminApi.getUsers({
        page: isEasyMode ? 0 : userPage,
        size: isEasyMode ? 100 : 15,
        role: roleParam,
        isSuspended: isSuspendedParam,
        query: userSearch || undefined,
      });
      if (res.data?.data) {
        setUsers(res.data.data.content || []);
        setUserTotalPages(res.data.data.totalPages || 1);
        setUserTotalElements(res.data.data.totalElements || 0);
      }
    } catch (e) {
      console.error('Error fetching users', e);
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await adminApi.getProducts({ page: 0, size: 100 });
      if (res.data?.data) {
        setProducts(res.data.data.content || []);
      }
    } catch (e) {
      console.error('Error fetching products', e);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await categoryApi.getAll();
      if (res.data?.data) setCategories(res.data.data);
    } catch (e) {
      console.error('Error fetching categories', e);
    }
  };

  const fetchOrders = async () => {
    try {
      const res = await adminApi.getOrders({
        page: orderPage,
        size: 15,
        status: orderStatusFilter === 'ALL' ? undefined : orderStatusFilter,
        query: orderSearch || undefined,
      });
      if (res.data?.data) {
        setOrders(res.data.data.content || []);
        setOrderTotalPages(res.data.data.totalPages || 1);
        setOrderTotalElements(res.data.data.totalElements || 0);
      }
    } catch (e) {
      console.error('Error fetching orders', e);
    }
  };

  const fetchPayments = async () => {
    try {
      const res = await adminApi.getPayments({
        page: paymentPage,
        size: 15,
        method: paymentMethodFilter === 'ALL' ? undefined : paymentMethodFilter,
        query: paymentSearch || undefined,
      });
      if (res.data?.data) {
        setPayments(res.data.data.content || []);
        setPaymentTotalPages(res.data.data.totalPages || 1);
        setPaymentTotalElements(res.data.data.totalElements || 0);
      }
    } catch (e) {
      console.error('Error fetching payments', e);
    }
  };

  const fetchReports = async () => {
    try {
      const res = await adminApi.getReports({
        page: reportPage,
        size: 15,
        status: reportFilter === 'ALL' ? undefined : reportFilter,
      });
      if (res.data?.data) {
        setReports(res.data.data.content || []);
        setReportTotalPages(res.data.data.totalPages || 1);
        setReportTotalElements(res.data.data.totalElements || 0);
      }
    } catch (e) {
      console.error('Error fetching reports', e);
    }
  };

  const fetchSettingsAndAudit = async () => {
    try {
      const [settingsRes, auditRes] = await Promise.all([
        adminApi.getSettings(),
        adminApi.getAuditLogs({
          page: auditPage,
          size: 15,
          space: auditSpaceFilter !== 'ALL' ? auditSpaceFilter : undefined,
          query: auditSearch.trim() || undefined,
        }),
      ]);
      if (settingsRes.data?.data) {
        const s = settingsRes.data.data;
        setPlatformSettings(s);
        setCommissionRate(s.commissionRate);
        setValidationFeeRate(s.validationFeeRate);
        setOfferValidityHours(s.offerValidityHours || 24);
        setReservationDurationHours(s.reservationDurationHours || 24);
        setPlatformName(s.platformName || 'ReVibe FliP');
        setSupportEmail(s.supportEmail || 'contact@revibeflip.com');
        setSupportPhone(s.supportPhone || '+221 77 123 45 67');
        setCurrency(s.currency || 'FCFA');
        setWaveMerchantName(s.waveMerchantName || 'ReVibe FliP Wave Business');
        setWaveMerchantPhone(
          s.waveMerchantPhone && s.waveMerchantPhone.trim() !== '+221 77 000 00 00'
            ? s.waveMerchantPhone
            : ''
        );
        setWavePaymentInstructions(s.wavePaymentInstructions || '');
      }
      if (auditRes.data?.data) {
        setAuditLogs(auditRes.data.data.content || []);
        setAuditTotalPages(auditRes.data.data.totalPages || 1);
        setAuditTotalElements(auditRes.data.data.totalElements || 0);
      }
    } catch (e) {
      console.error('Error fetching settings/audit', e);
    }
  };

  // Initial load selon les permissions de l'utilisateur
  useEffect(() => {
    if (!isStaff) return;
    if (hasPermission('DASHBOARD')) fetchDashboard();
    if (hasPermission('USERS')) fetchUsers();
    if (hasPermission('PRODUCTS')) fetchProducts();
    if (hasPermission('CATEGORIES')) fetchCategories();
    if (hasPermission('ORDERS_PAYMENTS')) {
      fetchOrders();
      fetchPayments();
    }
    if (hasPermission('REPORTS')) fetchReports();
    if (isAdmin) fetchSettingsAndAudit();
  }, [isStaff, isAdmin, user]);

  // Tab-specific pagination & filters
  useEffect(() => {
    if (activeTab === 'users' && hasPermission('USERS')) fetchUsers();
  }, [userPage, userFilter, userSearch]);

  useEffect(() => {
    if (activeTab === 'orders' && hasPermission('ORDERS_PAYMENTS')) fetchOrders();
  }, [orderPage, orderStatusFilter, orderSearch]);

  useEffect(() => {
    if (activeTab === 'payments' && hasPermission('ORDERS_PAYMENTS')) fetchPayments();
  }, [paymentPage, paymentMethodFilter, paymentSearch]);

  useEffect(() => {
    if (activeTab === 'reports' && hasPermission('REPORTS')) fetchReports();
  }, [reportPage, reportFilter]);

  useEffect(() => {
    if ((activeTab === 'audit' || activeTab === 'settings') && isAdmin) fetchSettingsAndAudit();
  }, [auditPage, activeTab, auditSpaceFilter, auditSearch]);

  const handleRefreshAll = async () => {
    setRefreshing(true);
    const tasks: Promise<void>[] = [];
    if (hasPermission('DASHBOARD')) tasks.push(fetchDashboard());
    if (hasPermission('USERS')) tasks.push(fetchUsers());
    if (hasPermission('PRODUCTS')) tasks.push(fetchProducts());
    if (hasPermission('CATEGORIES')) tasks.push(fetchCategories());
    if (hasPermission('ORDERS_PAYMENTS')) {
      tasks.push(fetchOrders());
      tasks.push(fetchPayments());
    }
    if (hasPermission('REPORTS')) tasks.push(fetchReports());
    if (isAdmin) tasks.push(fetchSettingsAndAudit());
    await Promise.all(tasks);
    setRefreshing(false);
  };

  // Action handlers
  const handleToggleSuspendUser = (userId: number, currentSuspended: boolean) => {
    const target = users.find((u) => u.id === userId);
    const targetLabel = target?.fullName || target?.phone || 'ce membre';
    const nextSuspended = !currentSuspended;
    setConfirmDialog({
      title: nextSuspended ? 'Bloquer ce membre ?' : 'Débloquer ce membre ?',
      message: nextSuspended
        ? `Voulez-vous bloquer le compte de ${targetLabel} ? Ses sessions actives seront immédiatement révoquées.`
        : `Voulez-vous réactiver le compte de ${targetLabel} ?`,
      confirmLabel: nextSuspended ? 'Bloquer' : 'Débloquer',
      variant: nextSuspended ? 'warning' : 'primary',
      onConfirm: async () => {
        try {
          const res = await adminApi.toggleSuspend(userId, nextSuspended);
          const updatedUser = res.data?.data;
          setUsers((prev) =>
            prev.map((u) =>
              u.id === userId
                ? { ...(updatedUser || u), isSuspended: nextSuspended }
                : u
            )
          );
          setAdminFeedback({
            type: 'success',
            message: nextSuspended
              ? 'Membre bloqué avec succès.'
              : 'Compte membre réactivé avec succès.',
          });
          await Promise.all([fetchUsers(), fetchDashboard()]);
          if (isAdmin) fetchSettingsAndAudit();
        } catch (e: any) {
          console.error('Error toggling suspend user', e);
          setAdminFeedback({
            type: 'error',
            message:
              e?.response?.data?.message ||
              'Impossible de modifier le statut de ce membre.',
          });
        }
      },
    });
  };

  const handleUpdateUserRole = (
    userId: number,
    nextRole: 'ROLE_USER' | 'ROLE_ADMIN' | 'ROLE_FINANCIAL_MANAGER'
  ) => {
    const label =
      nextRole === 'ROLE_ADMIN'
        ? 'Administrateur'
        : nextRole === 'ROLE_FINANCIAL_MANAGER'
        ? 'Gestionnaire Financier'
        : 'Utilisateur';
    setConfirmDialog({
      title: 'Modifier le rôle utilisateur',
      message: `Voulez-vous attribuer le rôle ${label} à cet utilisateur ?`,
      confirmLabel: 'Confirmer le changement',
      variant: 'primary',
      onConfirm: async () => {
        try {
          await adminApi.updateUserRole(userId, nextRole);
          setAdminFeedback({ type: 'success', message: 'Rôle utilisateur mis à jour avec succès.' });
          fetchUsers();
          if (isAdmin) fetchSettingsAndAudit();
        } catch (e: any) {
          setAdminFeedback({
            type: 'error',
            message: e?.response?.data?.message || 'Erreur lors de la modification du rôle.',
          });
        }
      },
    });
  };

  const handleViewUserDetail = async (userId: number) => {
    try {
      const res = await adminApi.getUserDetails(userId);
      if (res.data?.data) {
        setSelectedUserDetail(res.data.data);
      } else {
        setAdminFeedback({
          type: 'error',
          message: 'Impossible de charger les détails de ce membre.',
        });
      }
    } catch (e: any) {
      console.error('Error fetching user detail', e);
      setAdminFeedback({
        type: 'error',
        message:
          e?.response?.data?.message ||
          'Impossible de charger les détails de ce membre.',
      });
    }
  };

  const handleCreateUser = async (data: MemberFormData) => {
    await adminApi.createUser({
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone,
      email: data.email || undefined,
      password: data.password,
      role: data.role,
      city: data.city || undefined,
      address: data.address || undefined,
    });
    setAdminFeedback({ type: 'success', message: 'Membre ajouté avec succès.' });
    await Promise.all([fetchUsers(), fetchDashboard()]);
    if (isAdmin) fetchSettingsAndAudit();
  };

  const handleUpdateUser = async (userId: number, data: MemberFormData) => {
    await adminApi.updateUser(userId, {
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone,
      email: data.email || undefined,
      password: data.password || undefined,
      role: data.role,
      city: data.city || undefined,
      address: data.address || undefined,
    });
    setAdminFeedback({ type: 'success', message: 'Membre modifié avec succès.' });
    await fetchUsers();
    if (isAdmin) fetchSettingsAndAudit();
  };

  const handleDeleteUser = (targetUser: User) => {
    setConfirmDialog({
      title: 'Supprimer ce membre ?',
      message: `Voulez-vous supprimer définitivement ${targetUser.fullName || targetUser.phone} ? Cette action est irréversible.`,
      confirmLabel: 'Supprimer',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await adminApi.deleteUser(targetUser.id);
          setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
          setAdminFeedback({ type: 'success', message: 'Membre supprimé avec succès.' });
          await Promise.all([fetchUsers(), fetchDashboard()]);
          if (isAdmin) fetchSettingsAndAudit();
        } catch (e: any) {
          setAdminFeedback({
            type: 'error',
            message: e?.response?.data?.message || 'Impossible de supprimer ce membre.',
          });
        }
      },
    });
  };

  const handleProductStatus = async (productId: number, status: string) => {
    try {
      await adminApi.setProductStatus(productId, status);
      fetchProducts();
      fetchDashboard();
      if (selectedProductDetail) setSelectedProductDetail(null);
    } catch (e) {
      console.error('Error updating product status', e);
    }
  };

  const handleDeleteProduct = (productId: number) => {
    setConfirmDialog({
      title: "Supprimer définitivement l'annonce ?",
      message: 'Cette action est irréversible. L’annonce et ses photos seront supprimées de la plateforme et journalisées dans l’audit.',
      confirmLabel: 'Supprimer',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await adminApi.deleteProduct(productId);
          setAdminFeedback({ type: 'success', message: 'Annonce supprimée définitivement avec succès.' });
          fetchProducts();
          if (hasPermission('DASHBOARD')) fetchDashboard();
          if (isAdmin) fetchSettingsAndAudit();
          if (selectedProductDetail) setSelectedProductDetail(null);
        } catch (e: any) {
          setAdminFeedback({
            type: 'error',
            message: e?.response?.data?.message || 'Impossible de supprimer cette annonce.',
          });
        }
      },
    });
  };

  const handleOpenCategoryModal = (cat?: Category) => {
    if (cat) {
      setEditingCategory(cat);
      setCatName(cat.name);
      setCatSlug(cat.slug);
      setCatDesc(cat.description || '');
    } else {
      setEditingCategory(null);
      setCatName('');
      setCatSlug('');
      setCatDesc('');
    }
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      if (editingCategory) {
        await adminApi.updateCategory(editingCategory.id, {
          name: catName,
          slug: catSlug,
          description: catDesc,
        });
      } else {
        await adminApi.createCategory({
          name: catName,
          slug: catSlug,
          description: catDesc,
        });
      }
      setIsCategoryModalOpen(false);
      fetchCategories();
    } catch (err) {
      console.error('Error saving category', err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteCategory = (catId: number) => {
    setConfirmDialog({
      title: 'Supprimer ce rayon / catégorie ?',
      message: 'Cette action supprimera définitivement le rayon s’il ne contient aucune annonce associée, et sera enregistrée dans le journal d’audit.',
      confirmLabel: 'Supprimer',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await adminApi.deleteCategory(catId);
          setAdminFeedback({ type: 'success', message: 'Rayon supprimé avec succès.' });
          fetchCategories();
          if (isAdmin) fetchSettingsAndAudit();
        } catch (err: any) {
          setAdminFeedback({
            type: 'error',
            message: err?.response?.data?.message || 'Impossible de supprimer ce rayon.',
          });
        }
      },
    });
  };

  const handleOpenDeliveryModal = (order: Order) => {
    setSelectedOrderForDelivery(order);
    setNewDeliveryStatus(
      (order.delivery?.status || (order as any).deliveryStatus || 'PENDING') as DeliveryStatus
    );
    setDeliveryNote(order.delivery?.notes || '');
  };

  const handleSaveDeliveryStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderForDelivery) return;
    setActionLoading(true);
    try {
      await adminApi.updateDeliveryStatus(selectedOrderForDelivery.id, newDeliveryStatus, deliveryNote);
      setSelectedOrderForDelivery(null);
      fetchOrders();
    } catch (err) {
      console.error('Error updating delivery status', err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenReportModal = (report: any) => {
    setSelectedReport(report);
    setReportAction('NONE');
    setReportStatusChoice('RESOLVED');
    setReportAdminNotes('');
  };

  const handleSaveReportResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setActionLoading(true);
    try {
      await adminApi.resolveReport(selectedReport.id, {
        action: reportAction,
        status: reportStatusChoice,
        adminNotes: reportAdminNotes,
      });
      setSelectedReport(null);
      fetchReports();
      fetchDashboard();
    } catch (err) {
      console.error('Error resolving report', err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      await adminApi.updateSettings({
        commissionRate,
        validationFeeRate,
        offerValidityHours,
        reservationDurationHours,
        platformName,
        supportEmail,
        supportPhone,
        currency,
        waveMerchantName,
        waveMerchantPhone,
        wavePaymentInstructions,
      });
      setSettingsSavedMessage(true);
      setTimeout(() => setSettingsSavedMessage(false), 4000);
      fetchSettingsAndAudit();
    } catch (err) {
      console.error('Error saving settings', err);
    } finally {
      setActionLoading(false);
    }
  };

  const formatPrice = (price?: number | null) => {
    if (price === undefined || price === null) return '0 FCFA';
    return `${Math.round(price).toLocaleString('fr-FR')} FCFA`;
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const renderPagination = (
    currentPage: number,
    totalPages: number,
    totalElements: number,
    onPageChange: (page: number) => void
  ) => {
    if (totalPages <= 1) return null;
    return (
      <div className="flex items-center justify-between pt-4 border-t border-gray-100 text-xs">
        <span className="text-gray-500 font-medium">
          Total : <strong className="text-gray-900">{totalElements}</strong> élément(s) • Page{' '}
          {currentPage + 1} sur {totalPages}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onPageChange(Math.max(0, currentPage - 1))}
            disabled={currentPage === 0}
            className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-3 py-1 font-bold text-purple-700 bg-purple-50 rounded-lg">
            {currentPage + 1}
          </span>
          <button
            onClick={() => onPageChange(Math.min(totalPages - 1, currentPage + 1))}
            disabled={currentPage >= totalPages - 1}
            className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  if (!isStaff) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4 bg-gray-50">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-gray-150 shadow-lg text-center space-y-4">
          <div className="w-14 h-14 bg-purple-50 text-purple-700 rounded-2xl flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-gray-900">Accès Administrateur Restreint</h2>
          <p className="text-xs text-gray-500 leading-relaxed">
            Cette interface de gestion back-office est réservée aux administrateurs et collaborateurs autorisés.
          </p>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-purple-700 text-white rounded-xl text-xs font-bold hover:bg-purple-800 transition-colors shadow-sm cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Se connecter avec un compte admin</span>
          </button>
        </div>
      </div>
    );
  }

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(ADMIN_DEV_UNLOCK_KEY);
    } catch {
      // Ignore storage access errors
    }
    lockAdminFinanceAccess();
    logout();
    navigate('/login', { replace: true });
  };

  const showEasyDashboard = isAdmin && !isMaintainerMode;

  return (
    <>
      {platformStatus.maintenanceMode && (
        <div
          role="alert"
          className="sticky top-0 z-40 w-full bg-amber-500 text-slate-950 px-4 py-2.5 text-center text-xs sm:text-sm font-black shadow-sm flex flex-wrap items-center justify-center gap-3"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Mode maintenance de la plateforme actif : seuls les administrateurs ont accès</span>
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-1 rounded-lg bg-white/90 hover:bg-white text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Se déconnecter</span>
          </button>
        </div>
      )}

      {adminFeedback && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md animate-fadeIn">
          <div
            className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border shadow-xl text-xs font-semibold ${
              adminFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{adminFeedback.message}</span>
            <button
              type="button"
              onClick={() => setAdminFeedback(null)}
              className="px-2 py-1 rounded-lg hover:bg-black/5 font-bold cursor-pointer shrink-0"
              aria-label="Fermer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {showEasyDashboard ? (
        <AdminEasyDashboard
          dashboard={dashboard}
          products={products}
          onSetProductStatus={handleProductStatus}
          onDeleteProduct={handleDeleteProduct}
          onViewProductDetail={(product) => setSelectedProductDetail(product)}
          orders={orders}
          onOpenDeliveryModal={handleOpenDeliveryModal}
          payments={payments}
          reports={reports}
          onOpenReportModal={handleOpenReportModal}
          users={users}
          onToggleSuspendUser={handleToggleSuspendUser}
          onViewUserDetail={handleViewUserDetail}
          onCreateUser={handleCreateUser}
          onUpdateUser={handleUpdateUser}
          onDeleteUser={handleDeleteUser}
          currentUser={user}
          isAdmin={isAdmin}
          formatPrice={formatPrice}
          formatDate={formatDate}
          onUnlockMaintenanceMode={handleUnlockMaintenanceMode}
          onRefresh={handleRefreshAll}
          refreshing={refreshing}
          onLogout={handleLogout}
        />
      ) : (
        <div className="min-h-screen bg-[#f8fafc] text-gray-800 flex flex-col lg:block">
          {/* 1. SIDEBAR ADMINISTRATEUR */}
          <AdminSidebar
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            dashboard={dashboard}
            currentUser={user}
            onSwitchToSimplified={isAdmin ? handleSwitchToSimplified : undefined}
            onLogout={handleLogout}
          />

          {/* 2. ZONE DE CONTENU PRINCIPAL */}
          <div className="lg:pl-72 min-w-0">
            <main className="px-3 py-3 sm:px-5 sm:py-4 lg:px-6 lg:py-4 w-full max-w-[1440px] mx-auto space-y-4">
              {!isAdmin && (!user?.adminPermissions || user.adminPermissions.length === 0) && (
                <div className="bg-white rounded-3xl p-8 border border-gray-150 shadow-xs text-center space-y-3">
                  <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
                  <h2 className="text-lg font-black text-gray-900">Aucune permission attribuée</h2>
                  <p className="text-xs text-gray-500 max-w-md mx-auto">
                    Votre compte collaborateur est actif, mais aucun module du Back-Office ne vous a encore été autorisé. Veuillez contacter un administrateur.
                  </p>
                </div>
              )}

              {activeTab === 'kpi' && hasPermission('DASHBOARD') && (
                <AdminKpiSection
                  dashboard={dashboard}
                  currentUser={user}
                  refreshing={refreshing}
                  error={dashboardError}
                  onRefresh={() => fetchDashboard(period, customFrom, customTo)}
                  period={period}
                  onPeriodChange={(newP) => {
                    setPeriod(newP);
                    fetchDashboard(newP, customFrom, customTo);
                  }}
                  customFrom={customFrom}
                  customTo={customTo}
                  onCustomFromChange={setCustomFrom}
                  onCustomToChange={setCustomTo}
                  onApplyCustomDates={() => fetchDashboard('custom', customFrom, customTo)}
                  autoRefresh={autoRefresh}
                  onToggleAutoRefresh={() => setAutoRefresh(!autoRefresh)}
                  onNavigateTab={handleNavigateTab}
                  formatPrice={formatPrice}
                />
              )}

              {activeTab === 'products' && hasPermission('PRODUCTS') && (
                <AdminProductsSection
                  products={products}
                  productSearch={productSearch}
                  setProductSearch={setProductSearch}
                  productStatusFilter={productStatusFilter}
                  setProductStatusFilter={setProductStatusFilter}
                  onSetProductStatus={handleProductStatus}
                  onDeleteProduct={handleDeleteProduct}
                  formatPrice={(amt) => formatPrice(amt)}
                />
              )}

              {activeTab === 'categories' && hasPermission('CATEGORIES') && (
                <AdminCategoriesSection
                  categories={categories}
                  onOpenModal={handleOpenCategoryModal}
                  onDeleteCategory={handleDeleteCategory}
                />
              )}

              {(activeTab === 'users' || (activeTab === 'team' && isAdmin)) && hasPermission('USERS') && (
                <AdminUsersSection
                  users={users}
                  userSearch={userSearch}
                  setUserSearch={setUserSearch}
                  userFilter={userFilter}
                  setUserFilter={setUserFilter}
                  onToggleSuspend={handleToggleSuspendUser}
                  onUpdateRole={handleUpdateUserRole}
                  onViewDetail={handleViewUserDetail}
                  initialSubTab={activeTab === 'team' ? 'collaborators' : 'marketplace'}
                />
              )}

              {activeTab === 'orders' && hasPermission('ORDERS_PAYMENTS') && (
                <AdminOrdersSection
                  orders={orders}
                  orderStatusFilter={orderStatusFilter}
                  setOrderStatusFilter={setOrderStatusFilter}
                  orderSearch={orderSearch}
                  setOrderSearch={setOrderSearch}
                  orderPage={orderPage}
                  orderTotalPages={orderTotalPages}
                  orderTotalElements={orderTotalElements}
                  setOrderPage={setOrderPage}
                  onOpenDeliveryModal={handleOpenDeliveryModal}
                  formatPrice={formatPrice}
                  renderPagination={renderPagination}
                />
              )}

              {activeTab === 'payments' && hasPermission('ORDERS_PAYMENTS') && (
                <AdminPaymentsSection
                  payments={payments}
                  paymentMethodFilter={paymentMethodFilter}
                  setPaymentMethodFilter={setPaymentMethodFilter}
                  paymentSearch={paymentSearch}
                  setPaymentSearch={setPaymentSearch}
                  paymentPage={paymentPage}
                  paymentTotalPages={paymentTotalPages}
                  paymentTotalElements={paymentTotalElements}
                  setPaymentPage={setPaymentPage}
                  formatPrice={formatPrice}
                  formatDate={formatDate}
                  renderPagination={renderPagination}
                />
              )}

              {activeTab === 'reports' && hasPermission('REPORTS') && (
                <AdminReportsSection
                  reports={reports}
                  reportFilter={reportFilter}
                  setReportFilter={setReportFilter}
                  reportPage={reportPage}
                  reportTotalPages={reportTotalPages}
                  reportTotalElements={reportTotalElements}
                  setReportPage={setReportPage}
                  onOpenReportModal={handleOpenReportModal}
                  renderPagination={renderPagination}
                />
              )}

              {activeTab === 'audit' && isAdmin && (
                <AdminAuditSection
                  auditLogs={auditLogs}
                  auditPage={auditPage}
                  auditTotalPages={auditTotalPages}
                  auditTotalElements={auditTotalElements}
                  auditSpaceFilter={auditSpaceFilter}
                  setAuditSpaceFilter={setAuditSpaceFilter}
                  auditSearch={auditSearch}
                  setAuditSearch={setAuditSearch}
                  setAuditPage={setAuditPage}
                  formatDate={formatDate}
                  renderPagination={renderPagination}
                />
              )}

              {activeTab === 'settings' && isAdmin && (
                <AdminSettingsSection
                  platformSettings={platformSettings}
                  commissionRate={commissionRate}
                  setCommissionRate={setCommissionRate}
                  validationFeeRate={validationFeeRate}
                  setValidationFeeRate={setValidationFeeRate}
                  offerValidityHours={offerValidityHours}
                  setOfferValidityHours={setOfferValidityHours}
                  reservationDurationHours={reservationDurationHours}
                  setReservationDurationHours={setReservationDurationHours}
                  platformName={platformName}
                  setPlatformName={setPlatformName}
                  currency={currency}
                  setCurrency={setCurrency}
                  supportEmail={supportEmail}
                  setSupportEmail={setSupportEmail}
                  supportPhone={supportPhone}
                  setSupportPhone={setSupportPhone}
                  waveMerchantName={waveMerchantName}
                  setWaveMerchantName={setWaveMerchantName}
                  waveMerchantPhone={waveMerchantPhone}
                  setWaveMerchantPhone={setWaveMerchantPhone}
                  wavePaymentInstructions={wavePaymentInstructions}
                  setWavePaymentInstructions={setWavePaymentInstructions}
                  settingsSavedMessage={settingsSavedMessage}
                  actionLoading={actionLoading}
                  onSaveSettings={handleSaveSettings}
                />
              )}

              {activeTab === 'content' && isAdmin && <AdminContentManager />}

              {activeTab === 'maintenance' && isAdmin && (
                <AdminMaintenanceSection
                  currentUser={user}
                  formatPrice={formatPrice}
                  formatDate={formatDate}
                  onActionCompleted={() => {
                    fetchDashboard(period, customFrom, customTo);
                    fetchUsers();
                    fetchPayments();
                    fetchOrders();
                    fetchSettingsAndAudit();
                  }}
                  onOpenSettings={() => setActiveTab('settings')}
                />
              )}
            </main>
          </div>
        </div>
      )}

      {/* 3. MODALES CENTRALISÉES */}
      <AdminModals
        selectedUserDetail={selectedUserDetail}
        onCloseUserDetail={() => setSelectedUserDetail(null)}
        selectedProductDetail={selectedProductDetail}
        onCloseProductDetail={() => setSelectedProductDetail(null)}
        onDeleteProduct={handleDeleteProduct}
        onProductStatus={handleProductStatus}
        isCategoryModalOpen={isCategoryModalOpen}
        editingCategory={editingCategory}
        catName={catName}
        setCatName={setCatName}
        catSlug={catSlug}
        setCatSlug={setCatSlug}
        catDesc={catDesc}
        setCatDesc={setCatDesc}
        actionLoading={actionLoading}
        onCloseCategoryModal={() => setIsCategoryModalOpen(false)}
        onSaveCategory={handleSaveCategory}
        selectedOrderForDelivery={selectedOrderForDelivery}
        newDeliveryStatus={newDeliveryStatus}
        setNewDeliveryStatus={setNewDeliveryStatus}
        deliveryNote={deliveryNote}
        setDeliveryNote={setDeliveryNote}
        onCloseDeliveryModal={() => setSelectedOrderForDelivery(null)}
        onSaveDeliveryStatus={handleSaveDeliveryStatus}
        selectedReport={selectedReport}
        reportAction={reportAction}
        setReportAction={setReportAction}
        reportStatusChoice={reportStatusChoice}
        setReportStatusChoice={setReportStatusChoice}
        reportAdminNotes={reportAdminNotes}
        setReportAdminNotes={setReportAdminNotes}
        onCloseReportModal={() => setSelectedReport(null)}
        onSaveReportResolution={handleSaveReportResolution}
        auditConversationModal={auditConversationModal}
        onCloseAuditConversationModal={() =>
          setAuditConversationModal({ isOpen: false, data: null, loading: false })
        }
        formatPrice={formatPrice}
      />

      <ConfirmModal
        isOpen={!!confirmDialog}
        title={confirmDialog?.title || ''}
        message={confirmDialog?.message || ''}
        confirmLabel={confirmDialog?.confirmLabel}
        variant={confirmDialog?.variant}
        loading={confirmLoading}
        onCancel={() => {
          if (!confirmLoading) setConfirmDialog(null);
        }}
        onConfirm={async () => {
          if (!confirmDialog) return;
          setConfirmLoading(true);
          try {
            await confirmDialog.onConfirm();
          } finally {
            setConfirmLoading(false);
            setConfirmDialog(null);
          }
        }}
      />
    </>
  );
};
