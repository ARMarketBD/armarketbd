import React, { useState, useEffect, useCallback } from 'react';
import { ProtectedRoute } from '../../components/ProtectedRoute';
import { AdminSidebar, AdminViewKey } from '../../components/admin/AdminSidebar';
import { AdminHeader } from '../../components/admin/AdminHeader';
import { AdminProfileSecurityModal } from '../../components/admin/AdminProfileSecurityModal';
import { DashboardOverviewView } from '../../components/admin/views/DashboardOverviewView';
import { WebsiteSeoView } from '../../components/admin/views/WebsiteSeoView';
import { SellerVerificationView } from '../../components/admin/views/SellerVerificationView';
import { ManageSellersView } from '../../components/admin/views/ManageSellersView';
import { ManageCustomersView } from '../../components/admin/views/ManageCustomersView';
import { OrderManagementView } from '../../components/admin/views/OrderManagementView';
import { ActivityLogsView } from '../../components/admin/views/ActivityLogsView';
import { AnalyticsReportsView } from '../../components/admin/views/AnalyticsReportsView';
import { ManageProductsView } from '../../components/admin/views/ManageProductsView';
import { LowStockProductsView } from '../../components/admin/views/LowStockProductsView';
import { DeliverySettingsView } from '../../components/admin/views/DeliverySettingsView';
import { LocationManagementView } from '../../components/admin/views/LocationManagementView';
import { ManageCourierView } from '../../components/admin/views/ManageCourierView';
import { CategoryManagementView } from '../../components/admin/views/CategoryManagementView';
import { BrandManagementView } from '../../components/admin/views/BrandManagementView';
import { CommissionSettingsView } from '../../components/admin/views/CommissionSettingsView';
import { SpecialOffersView } from '../../components/admin/views/SpecialOffersView';
import { IpNumberApiView } from '../../components/admin/views/IpNumberApiView';
import { ConfirmationCallsView } from '../../components/admin/views/ConfirmationCallsView';
import { AdvancePaymentSettingsView } from '../../components/admin/views/AdvancePaymentSettingsView';
import { AdvancePaymentOrdersView } from '../../components/admin/views/AdvancePaymentOrdersView';
import { CouponManagementView } from '../../components/admin/views/CouponManagementView';
import { SupportTicketsView } from '../../components/admin/views/SupportTicketsView';
import { ReviewManagementView } from '../../components/admin/views/ReviewManagementView';
import { SellerWithdrawalsView } from '../../components/admin/views/SellerWithdrawalsView';
import { FeedPostManagementView } from '../../components/admin/views/FeedPostManagementView';
import { ManageMarketFeedView } from '../../components/admin/views/ManageMarketFeedView';
import { BlogManagementView } from '../../components/admin/views/BlogManagementView';
import { LevelManagementView } from '../../components/admin/views/LevelManagementView';
import { RolesPermissionsView } from '../../components/admin/views/RolesPermissionsView';
import { StaffManagementView } from '../../components/admin/views/StaffManagementView';
import { LiveChatView } from '../../components/admin/views/LiveChatView';
import { ChatSettingsView } from '../../components/admin/views/ChatSettingsView';
import { CommunicationSettingsView } from '../../components/admin/views/CommunicationSettingsView';
import { DeductionDashboardView } from '../../components/admin/views/deductions/DeductionDashboardView';
import { AutomaticDeductionSettingsView } from '../../components/admin/views/deductions/AutomaticDeductionSettingsView';
import { ManualPenaltySettingsView } from '../../components/admin/views/deductions/ManualPenaltySettingsView';
import { SellerDeductionRecordsView } from '../../components/admin/views/deductions/SellerDeductionRecordsView';
import { DeductionHistoryView } from '../../components/admin/views/deductions/DeductionHistoryView';
import { DeductionInvoicesView } from '../../components/admin/views/deductions/DeductionInvoicesView';
import { GeneralModuleView } from '../../components/admin/views/GeneralModuleView';
import { useAuth } from '../../context/AuthContext';
import { adminApi } from '../../services/adminApi';
import { marketFeedReportApi } from '../../services/marketFeedReportService';
import { liveChatApi, buildChatWsUrl, ChatWsEvent } from '../../services/liveChatApi';
import {
  RBAC_MODULES,
  canSeeSidebarModule,
  hasDeductionPermission,
  hasModuleActionPermission,
  isFullAdminSubject,
  isProtectedSuperAdminSubject,
  mapViewKeyToModule,
  resolveEffectivePermissions,
} from '../../utils/rbacCatalog';
import { ShieldAlert } from 'lucide-react';

interface AdminDashboardPageProps {
  onNavigateHome: () => void;
  onOpenAuth: () => void;
  onShowToast: (msg: string) => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  onNavigateHome,
  onOpenAuth,
  onShowToast,
}) => {
  const { user, logout } = useAuth();

  const [activeView, setActiveView] = useState<AdminViewKey>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      if (p.includes('/admin/category')) return 'category';
      if (p.includes('/admin/brand')) return 'brand';
      if (p.includes('/admin/commission')) return 'commission-settings';
      if (p.includes('/admin/blog')) return 'blog-management';
      if (p.includes('/admin/levels/seller')) return 'level-management-seller';
      if (p.includes('/admin/levels/customer')) return 'level-management-customer';
      if (p.includes('/admin/levels/settings')) return 'level-management-settings';
      if (p.includes('/admin/levels')) return 'level-management';
      if (p.includes('/admin/locations/districts')) return 'location-management-districts';
      if (p.includes('/admin/locations/thanas')) return 'location-management-thanas';
      if (p.includes('/admin/locations/display')) return 'location-management-display';
      if (p.includes('/admin/locations')) return 'location-management-countries';
      if (p.includes('/admin/low-stock')) return 'low-stock-products';
      if (p.includes('/admin/deductions/auto')) return 'seller-deduction-auto';
      if (p.includes('/admin/deductions/manual')) return 'seller-deduction-manual';
      if (p.includes('/admin/deductions/records')) return 'seller-deduction-records';
      if (p.includes('/admin/deductions/history')) return 'seller-deduction-history';
      if (p.includes('/admin/deductions/invoices')) return 'seller-deduction-invoices';
      if (p.includes('/admin/deductions')) return 'seller-deduction-dashboard';
    }
    return 'overview';
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isProfileSecurityOpen, setIsProfileSecurityOpen] = useState(false);

  // Notification & Real-Time Badge Counts (Zero Dummy Data - 100% Real Dynamic Data)
  const [newSellersCount, setNewSellersCount] = useState<number>(0);
  const [newCustomersCount, setNewCustomersCount] = useState<number>(0);
  const [pendingVerificationsCount, setPendingVerificationsCount] = useState<number>(0);
  const [liveCallsCount, setLiveCallsCount] = useState<number>(0);
  const [pendingAdvanceCount, setPendingAdvanceCount] = useState<number>(0);
  const [pendingWithdrawalsCount, setPendingWithdrawalsCount] = useState<number>(0);
  const [pendingFeedReportsCount, setPendingFeedReportsCount] = useState<number>(0);
  const [lowStockProductsCount, setLowStockProductsCount] = useState<number>(0);
  const [liveChatUnreadCount, setLiveChatUnreadCount] = useState<number>(0);
  const [pendingLiveChatSessionId, setPendingLiveChatSessionId] = useState<string | null>(null);

  // Tracking sets for seen/reviewed records in current browser session
  const seenVerificationsRef = React.useRef<Set<string>>(new Set());
  const seenAdvanceOrdersRef = React.useRef<Set<string>>(new Set());
  const seenCallsRef = React.useRef<Set<string>>(new Set());
  const isInitialLoadRef = React.useRef<boolean>(true);

  // Initialize seen sets from localStorage
  useEffect(() => {
    try {
      const v = localStorage.getItem('ar_admin_seen_verifications');
      if (v) seenVerificationsRef.current = new Set(JSON.parse(v));

      const a = localStorage.getItem('ar_admin_seen_advance_orders');
      if (a) seenAdvanceOrdersRef.current = new Set(JSON.parse(a));

      const c = localStorage.getItem('ar_admin_seen_calls');
      if (c) seenCallsRef.current = new Set(JSON.parse(c));
    } catch {}
  }, []);

  const saveSeenState = (key: string, set: Set<string>) => {
    try {
      localStorage.setItem(key, JSON.stringify(Array.from(set)));
    } catch {}
  };

  const isSpecificViewPermitted = React.useCallback(
    (view: AdminViewKey): boolean => {
      if (!user || user.role !== 'admin') return false;
      const modKey = mapViewKeyToModule(view);
      if (!modKey || !canSeeSidebarModule(user, modKey)) return false;

      if (modKey === 'seller-deduction-management') {
        const perms = resolveEffectivePermissions(user);
        if (isFullAdminSubject(user) || perms.includes('seller-deduction-management')) {
          return true;
        }
        if (view === 'seller-deduction-dashboard' || view === 'seller-deduction-management') {
          return hasDeductionPermission(user, 'deduction:dashboard:view');
        }
        if (view === 'seller-deduction-auto') {
          return (
            hasDeductionPermission(user, 'deduction:auto_settings:view') ||
            hasDeductionPermission(user, 'deduction:auto_settings:create') ||
            hasDeductionPermission(user, 'deduction:auto_settings:edit') ||
            hasDeductionPermission(user, 'deduction:auto_settings:toggle')
          );
        }
        if (view === 'seller-deduction-manual') {
          return (
            hasDeductionPermission(user, 'deduction:manual:view') ||
            hasDeductionPermission(user, 'deduction:manual:create')
          );
        }
        if (view === 'seller-deduction-records') {
          return (
            hasDeductionPermission(user, 'deduction:records:view') ||
            hasDeductionPermission(user, 'deduction:financial_details:view') ||
            hasDeductionPermission(user, 'deduction:outstanding:view') ||
            hasDeductionPermission(user, 'deduction:outstanding:manage') ||
            hasDeductionPermission(user, 'deduction:reverse')
          );
        }
        if (view === 'seller-deduction-history') {
          return hasDeductionPermission(user, 'deduction:history:view');
        }
        if (view === 'seller-deduction-invoices') {
          return (
            hasDeductionPermission(user, 'deduction:invoices:view') ||
            hasDeductionPermission(user, 'deduction:invoices:download')
          );
        }
      }
      return true;
    },
    [user]
  );

  const firstPermittedView = React.useMemo<AdminViewKey | null>(() => {
    if (!user || user.role !== 'admin') return null;
    for (const mod of RBAC_MODULES) {
      if (canSeeSidebarModule(user, mod.key)) {
        if (mod.key === 'location-management') return 'location-management-countries';
        if (mod.key === 'website-seo') return 'seo-general-identity';
        if (mod.key === 'social-footer') return 'slider-settings';
        if (mod.key === 'communication-settings') return 'communication-sms';
        if (mod.key === 'seller-deduction-management') {
          const candidates: AdminViewKey[] = [
            'seller-deduction-dashboard',
            'seller-deduction-auto',
            'seller-deduction-manual',
            'seller-deduction-records',
            'seller-deduction-history',
            'seller-deduction-invoices',
          ];
          return candidates.find((c) => isSpecificViewPermitted(c)) || 'seller-deduction-dashboard';
        }
        return mod.key as AdminViewKey;
      }
    }
    return null;
  }, [user, isSpecificViewPermitted]);

  const isActiveViewAllowed = React.useMemo(() => {
    return isSpecificViewPermitted(activeView);
  }, [isSpecificViewPermitted, activeView]);

  useEffect(() => {
    if (user && user.role === 'admin' && !isActiveViewAllowed && firstPermittedView && firstPermittedView !== activeView) {
      setActiveView(firstPermittedView);
    }
  }, [user, isActiveViewAllowed, firstPermittedView, activeView]);

  const isEmployeeLocked = Boolean(
    user &&
      !isProtectedSuperAdminSubject(user) &&
      (user.is_banned || (user.role === 'admin' && user.admin_type === 'employee' && user.is_suspended))
  );

  const fetchLiveCounts = useCallback(async () => {
    if (!user || user.role !== 'admin' || isEmployeeLocked) return;
    try {
      // 1. Real Notifications from Server
      const notifsRes = await adminApi.getNotifications();
      const notifs = notifsRes.success && Array.isArray(notifsRes.notifications) ? notifsRes.notifications : [];

      const isNotifUnread = (n: any) =>
        n.unread !== undefined ? Boolean(n.unread) && !Boolean(n.read) : !Boolean(n.read);

      const unreadSellers = notifs.filter(
        (n: any) =>
          isNotifUnread(n) &&
          (n.targetView === 'manage-sellers' ||
            (n.title && n.title.toLowerCase().includes('seller registration')))
      ).length;

      const unreadCustomers = notifs.filter(
        (n: any) =>
          isNotifUnread(n) &&
          (n.targetView === 'manage-customers' ||
            (n.title && n.title.toLowerCase().includes('customer account')))
      ).length;

      setNewSellersCount(activeView === 'manage-sellers' ? 0 : unreadSellers);
      setNewCustomersCount(activeView === 'manage-customers' ? 0 : unreadCustomers);

      // 2. Real-Time Dynamic Seller Verification Badge Count
      if (hasModuleActionPermission(user, 'seller-verification', 'view') || hasModuleActionPermission(user, 'manage-sellers', 'view')) {
        const sellersRes = await adminApi.getSellers();
        if (sellersRes.success && sellersRes.sellers) {
          const pendingSellers = sellersRes.sellers.filter(
            (s) => s.seller_status === 'pending'
          );

          if (isInitialLoadRef.current && seenVerificationsRef.current.size === 0) {
            pendingSellers.forEach((s) => seenVerificationsRef.current.add(s.id));
            saveSeenState('ar_admin_seen_verifications', seenVerificationsRef.current);
          }

          if (activeView === 'seller-verification') {
            pendingSellers.forEach((s) => seenVerificationsRef.current.add(s.id));
            saveSeenState('ar_admin_seen_verifications', seenVerificationsRef.current);
            setPendingVerificationsCount(0);
          } else {
            const newPendingCount = pendingSellers.filter(
              (s) => !seenVerificationsRef.current.has(s.id)
            ).length;
            setPendingVerificationsCount(newPendingCount);
          }
        }
      }

      // 3. Real-Time Dynamic Advance Payment Orders Badge Count
      if (hasModuleActionPermission(user, 'advance-payment-orders', 'view') || hasModuleActionPermission(user, 'order-management', 'view')) {
        const ordersRes = await adminApi.getOrders();
        if (ordersRes.success && ordersRes.orders) {
          const pendingAdvOrders = ordersRes.orders.filter(
            (o) =>
              o.payment_status === 'advance_pending' &&
              o.order_segment !== 'retail' &&
              o.status !== 'cancelled' &&
              o.status !== 'rejected'
          );

          if (isInitialLoadRef.current && seenAdvanceOrdersRef.current.size === 0) {
            pendingAdvOrders.forEach((o) => seenAdvanceOrdersRef.current.add(o.id));
            saveSeenState('ar_admin_seen_advance_orders', seenAdvanceOrdersRef.current);
          }

          if (activeView === 'advance-payment-orders') {
            pendingAdvOrders.forEach((o) => seenAdvanceOrdersRef.current.add(o.id));
            saveSeenState('ar_admin_seen_advance_orders', seenAdvanceOrdersRef.current);
            setPendingAdvanceCount(0);
          } else {
            const newAdvCount = pendingAdvOrders.filter(
              (o) => !seenAdvanceOrdersRef.current.has(o.id)
            ).length;
            setPendingAdvanceCount(newAdvCount);
          }
        }
      }

      // 4. Real-Time Dynamic Confirmation Calls Badge Count
      if (hasModuleActionPermission(user, 'confirmation-calls', 'view')) {
        const monitor = await adminApi.getLiveIvrMonitor();
        if (monitor) {
          const activeList = monitor.activeCalls || [];
          const queuedList = monitor.queuedCalls || [];
          const currentCallIds = [
            ...activeList.map((c: any) => c.orderId),
            ...queuedList.map((c: any) => c.orderId),
          ];

          if (isInitialLoadRef.current && seenCallsRef.current.size === 0) {
            currentCallIds.forEach((id) => seenCallsRef.current.add(id));
            saveSeenState('ar_admin_seen_calls', seenCallsRef.current);
          }

          if (activeView === 'confirmation-calls') {
            currentCallIds.forEach((id) => seenCallsRef.current.add(id));
            saveSeenState('ar_admin_seen_calls', seenCallsRef.current);
            setLiveCallsCount(0);
          } else {
            const newCallsCount = currentCallIds.filter(
              (id) => !seenCallsRef.current.has(id)
            ).length;
            setLiveCallsCount(newCallsCount);
          }
        }
      }

      // 5. Real-Time Dynamic Pending Seller Withdrawals Badge Count
      if (hasModuleActionPermission(user, 'payment-requests', 'view')) {
        const withdrawalsRes = await adminApi.getSellerWithdrawals();
        if (withdrawalsRes.success && typeof withdrawalsRes.pendingCount === 'number') {
          setPendingWithdrawalsCount(withdrawalsRes.pendingCount);
        }
      }

      // 6. Real-Time Pending Market Feed Reports Count
      if (hasModuleActionPermission(user, 'manage-market-feed', 'view')) {
        const reportsRes = await marketFeedReportApi.listAdminReports({
          report_type: 'all',
          status: 'pending',
        });
        if (reportsRes.success && reportsRes.counts) {
          setPendingFeedReportsCount(
            reportsRes.counts.postPending + reportsRes.counts.commentPending
          );
        }
      }

      // 7. Real-Time Low Stock Products Count (1..10 units)
      if (hasModuleActionPermission(user, 'low-stock-products', 'view')) {
        const lowStockRes = await adminApi.getLowStockProducts();
        if (lowStockRes.success && Array.isArray(lowStockRes.products)) {
          setLowStockProductsCount(lowStockRes.products.length);
        }
      }

      // 8. Real-Time Live Chat Unread Count
      if (hasModuleActionPermission(user, 'live-chat', 'view')) {
        const chatRes = await liveChatApi.getAdminSessions({ status: 'active' });
        if (chatRes.success && typeof chatRes.totalUnread === 'number') {
          setLiveChatUnreadCount(chatRes.totalUnread);
        }
      }

      if (isInitialLoadRef.current) {
        isInitialLoadRef.current = false;
      }
    } catch {
      // Ignored in background poll
    }
  }, [activeView, user]);

  // Real-Time WebSocket Staff Notification Listener for Instant Live Chat Alerts
  useEffect(() => {
    if (isEmployeeLocked || !hasModuleActionPermission(user, 'live-chat', 'view')) return;
    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const connectStaffWs = async () => {
      const wsToken = await liveChatApi.getWsToken('staff');
      if (cancelled || !wsToken) return;
      ws = new WebSocket(buildChatWsUrl(wsToken));

      ws.onmessage = (ev) => {
        try {
          const data: ChatWsEvent = JSON.parse(String(ev.data || '{}'));
          if (data.type === 'notification' && data.notification) {
            window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
            onShowToast(
              `${data.notification.title}: ${data.notification.description || data.notification.message || ''}`
            );
            fetchLiveCounts();
          } else if (data.type === 'new_message' || data.type === 'session_updated') {
            fetchLiveCounts();
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connectStaffWs, 3000);
        }
      };
    };

    connectStaffWs();

    const onOpenChatSession = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.sessionId) {
        setPendingLiveChatSessionId(detail.sessionId);
        setActiveView('live-chat');
      }
    };
    window.addEventListener('open-live-chat-session', onOpenChatSession);

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
      window.removeEventListener('open-live-chat-session', onOpenChatSession);
    };
  }, [fetchLiveCounts, onShowToast]);

  useEffect(() => {
    if (isEmployeeLocked) return;
    fetchLiveCounts();
    const interval = setInterval(fetchLiveCounts, 3000);

    // Real-Time Event Handlers: Auto-Decrement & Zero State
    const handleReadAll = () => {
      setPendingVerificationsCount(0);
      setPendingAdvanceCount(0);
      setLiveCallsCount(0);
      setNewSellersCount(0);
      setNewCustomersCount(0);
    };

    const handleReadSingle = (e: any) => {
      const { targetView, category } = e.detail || {};
      if (targetView === 'seller-verification' || category === 'verification') {
        setPendingVerificationsCount((prev) => Math.max(0, prev - 1));
      } else if (targetView === 'advance-payment-orders' || category === 'payment') {
        setPendingAdvanceCount((prev) => Math.max(0, prev - 1));
      } else if (targetView === 'confirmation-calls' || category === 'alert') {
        setLiveCallsCount((prev) => Math.max(0, prev - 1));
      } else if (targetView === 'manage-sellers') {
        setNewSellersCount((prev) => Math.max(0, prev - 1));
      } else if (targetView === 'manage-customers') {
        setNewCustomersCount((prev) => Math.max(0, prev - 1));
      }
    };

    const handleSyncEvent = () => {
      fetchLiveCounts();
    };

    window.addEventListener('admin-notifications-read-all', handleReadAll);
    window.addEventListener('admin-notification-read-single', handleReadSingle);
    window.addEventListener('order-status-updated', handleSyncEvent);
    window.addEventListener('admin-verification-updated', handleSyncEvent);
    window.addEventListener('products-updated', handleSyncEvent);

    return () => {
      clearInterval(interval);
      window.removeEventListener('admin-notifications-read-all', handleReadAll);
      window.removeEventListener('admin-notification-read-single', handleReadSingle);
      window.removeEventListener('order-status-updated', handleSyncEvent);
      window.removeEventListener('admin-verification-updated', handleSyncEvent);
      window.removeEventListener('products-updated', handleSyncEvent);
    };
  }, [fetchLiveCounts]);

  const handleSelectView = (view: AdminViewKey) => {
    if (isEmployeeLocked) return;
    if (user && !isSpecificViewPermitted(view)) {
      onShowToast('Access Denied: You do not have permission to view this module.');
      return;
    }
    setActiveView(view);
    if (view === 'brand') {
      try {
        window.history.pushState({}, '', '/admin/brands');
      } catch (_) {}
    } else if (view === 'category') {
      try {
        window.history.pushState({}, '', '/admin/category');
      } catch (_) {}
    } else if (view === 'commission-settings') {
      try {
        window.history.pushState({}, '', '/admin/commission');
      } catch (_) {}
    }

    // Auto-Zero on Direct Page Visit / Click
    if (view === 'seller-verification') {
      setPendingVerificationsCount(0);
      adminApi.getSellers().then((res) => {
        if (res.success && res.sellers) {
          res.sellers.forEach((s) => seenVerificationsRef.current.add(s.id));
          saveSeenState('ar_admin_seen_verifications', seenVerificationsRef.current);
        }
      });
      adminApi.markNotificationsRead(undefined, 'seller-verification');
      window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
    } else if (view === 'advance-payment-orders') {
      setPendingAdvanceCount(0);
      adminApi.getOrders().then((res) => {
        if (res.success && res.orders) {
          res.orders.forEach((o) => seenAdvanceOrdersRef.current.add(o.id));
          saveSeenState('ar_admin_seen_advance_orders', seenAdvanceOrdersRef.current);
        }
      });
      adminApi.markNotificationsRead(undefined, 'advance-payment-orders');
      window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
    } else if (view === 'confirmation-calls') {
      setLiveCallsCount(0);
      adminApi.getLiveIvrMonitor().then((monitor) => {
        if (monitor) {
          const ids = [
            ...(monitor.activeCalls || []).map((c: any) => c.orderId),
            ...(monitor.queuedCalls || []).map((c: any) => c.orderId),
          ];
          ids.forEach((id) => seenCallsRef.current.add(id));
          saveSeenState('ar_admin_seen_calls', seenCallsRef.current);
        }
      });
      adminApi.markNotificationsRead(undefined, 'confirmation-calls');
      window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
    } else if (view === 'manage-sellers') {
      setNewSellersCount(0);
      adminApi.markNotificationsRead(undefined, 'manage-sellers');
      window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
    } else if (view === 'manage-customers') {
      setNewCustomersCount(0);
      adminApi.markNotificationsRead(undefined, 'manage-customers');
      window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
    } else if (view === 'order-management') {
      adminApi.markNotificationsRead(undefined, 'order-management');
      window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
    } else if (view === 'payment-requests' || view === 'seller-withdrawals') {
      adminApi.markNotificationsRead(undefined, 'payment-requests');
      adminApi.markNotificationsRead(undefined, 'seller-withdrawals');
      window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
    } else if (view === 'live-chat') {
      adminApi.markNotificationsRead(undefined, 'live-chat');
      window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
    }
  };

  // Exit Dashboard handler: Clears HTTP-only cookies and redirects to Home Page
  const handleExitDashboard = async () => {
    try {
      await logout();
      onShowToast('Logged out of Super Admin Dashboard. Session cleared.');
    } catch {
      // Ignored
    }
    onNavigateHome();
  };

  return (
    <ProtectedRoute
      allowedRoles={['admin']}
      onNavigateHome={onNavigateHome}
      onOpenAuth={onOpenAuth}
    >
      {isEmployeeLocked ? (
        <div
          data-testid="admin-dashboard-locked-backdrop"
          className="h-screen w-screen bg-slate-950/95"
        />
      ) : (
      <div className="h-screen overflow-hidden bg-[#F8FAFA] flex antialiased font-sans text-slate-800">
        {/* Sidebar Navigation */}
        <AdminSidebar
          activeView={activeView}
          onSelectView={handleSelectView}
          onExitDashboard={handleExitDashboard}
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          pendingVerificationsCount={pendingVerificationsCount}
          newSellersCount={newSellersCount}
          newCustomersCount={newCustomersCount}
          liveCallsCount={liveCallsCount}
          pendingAdvanceCount={pendingAdvanceCount}
          pendingWithdrawalsCount={pendingWithdrawalsCount}
          pendingFeedReportsCount={pendingFeedReportsCount}
          lowStockProductsCount={lowStockProductsCount}
          liveChatUnreadCount={liveChatUnreadCount}
        />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
          {/* Header */}
          <AdminHeader
            activeView={activeView}
            onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
            onOpenProfileSecurity={() => setIsProfileSecurityOpen(true)}
            onExitDashboard={handleExitDashboard}
            onNavigateHome={onNavigateHome}
            onNavigateView={handleSelectView}
          />

          {/* Dynamic View Body */}
          <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8">
            <div className="w-full max-w-full">
              {!isActiveViewAllowed ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center max-w-lg mx-auto my-8 space-y-3 shadow-xs">
                  <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <h2 className="text-base font-extrabold text-slate-900">Access Restricted</h2>
                  <p className="text-xs text-slate-600">
                    Your account does not have permission to view this module. Contact your Super Admin if you need access.
                  </p>
                  {firstPermittedView && (
                    <button
                      type="button"
                      onClick={() => handleSelectView(firstPermittedView)}
                      className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer"
                    >
                      Go to Permitted Workspace
                    </button>
                  )}
                </div>
              ) : (
                <>
              {activeView === 'overview' && (
                <DashboardOverviewView
                  onNavigateView={handleSelectView}
                  onOpenProfileSecurity={() => setIsProfileSecurityOpen(true)}
                  onShowToast={onShowToast}
                />
              )}

              {activeView === 'analytics-reports' && (
                <AnalyticsReportsView onShowToast={onShowToast} />
              )}

              {activeView === 'activity-logs' && (
                <ActivityLogsView onShowToast={onShowToast} />
              )}

              {activeView === 'seller-verification' && (
                <SellerVerificationView onShowToast={onShowToast} />
              )}

              {activeView === 'manage-sellers' && (
                <ManageSellersView onShowToast={onShowToast} />
              )}

              {activeView === 'manage-customers' && (
                <ManageCustomersView onShowToast={onShowToast} />
              )}

              {activeView === 'order-management' && (
                <OrderManagementView onShowToast={onShowToast} />
              )}

              {(activeView === 'website-seo' || activeView === 'seo-general-identity') && (
                <WebsiteSeoView initialSubTab="general-identity" onShowToast={onShowToast} />
              )}

              {activeView === 'seo-xml-sitemap' && (
                <WebsiteSeoView initialSubTab="xml-sitemap" onShowToast={onShowToast} />
              )}

              {activeView === 'seo-robots-txt' && (
                <WebsiteSeoView initialSubTab="robots-txt" onShowToast={onShowToast} />
              )}

              {activeView === 'ip-number-api' && (
                <IpNumberApiView onShowToast={onShowToast} />
              )}

              {activeView === 'manage-product' && (
                <ManageProductsView onShowToast={onShowToast} />
              )}

              {activeView === 'low-stock-products' && (
                <LowStockProductsView
                  onShowToast={onShowToast}
                  onCountChange={setLowStockProductsCount}
                />
              )}

              {activeView === 'delivery-settings' && (
                <DeliverySettingsView onShowToast={onShowToast} />
              )}

              {(activeView === 'location-management' ||
                activeView === 'location-management-countries' ||
                activeView === 'location-management-districts' ||
                activeView === 'location-management-thanas' ||
                activeView === 'location-management-display') && (
                <LocationManagementView
                  mode={
                    activeView === 'location-management-districts'
                      ? 'districts'
                      : activeView === 'location-management-thanas'
                      ? 'thanas'
                      : activeView === 'location-management-display'
                      ? 'display-settings'
                      : 'countries'
                  }
                  onNavigateView={(view) => setActiveView(view)}
                  onShowToast={onShowToast}
                />
              )}

              {activeView === 'manage-courier' && (
                <ManageCourierView onShowToast={onShowToast} />
              )}

              {activeView === 'category' && (
                <CategoryManagementView onShowToast={onShowToast} />
              )}

              {activeView === 'brand' && (
                <BrandManagementView onShowToast={onShowToast} />
              )}

              {activeView === 'commission-settings' && (
                <CommissionSettingsView onShowToast={onShowToast} />
              )}

              {activeView === 'special-offers' && (
                <SpecialOffersView onShowToast={onShowToast} />
              )}

              {activeView === 'confirmation-calls' && (
                <ConfirmationCallsView onShowToast={onShowToast} />
              )}

              {(activeView === 'advance-payment-settings' || activeView === 'advance-payment') && (
                <AdvancePaymentSettingsView onShowToast={onShowToast} />
              )}

              {activeView === 'advance-payment-orders' && (
                <AdvancePaymentOrdersView onShowToast={onShowToast} />
              )}

              {activeView === 'coupon' && (
                <CouponManagementView onShowToast={onShowToast} />
              )}

              {activeView === 'support-tickets' && (
                <SupportTicketsView />
              )}

              {activeView === 'review-rating' && (
                <ReviewManagementView onShowToast={onShowToast} />
              )}

              {activeView === 'manage-feed-post' && (
                <FeedPostManagementView onShowToast={onShowToast} />
              )}

              {activeView === 'manage-market-feed' && (
                <ManageMarketFeedView
                  onShowToast={onShowToast}
                  onPendingCountChange={setPendingFeedReportsCount}
                />
              )}

              {activeView === 'blog-management' && (
                <BlogManagementView onShowToast={onShowToast} />
              )}

              {(activeView === 'payment-requests' || activeView === 'seller-withdrawals') && (
                <SellerWithdrawalsView onShowToast={onShowToast} />
              )}

              {(activeView === 'level-management' ||
                activeView === 'level-management-seller' ||
                activeView === 'level-management-customer' ||
                activeView === 'level-management-settings') && (
                <LevelManagementView
                  mode={
                    activeView === 'level-management-seller'
                      ? 'seller'
                      : activeView === 'level-management-customer'
                      ? 'customer'
                      : activeView === 'level-management-settings'
                      ? 'settings'
                      : 'overview'
                  }
                  onNavigateView={(view) => setActiveView(view)}
                  onShowToast={onShowToast}
                />
              )}

              {activeView === 'role-permission' && (
                <RolesPermissionsView onShowToast={onShowToast} />
              )}

              {activeView === 'admin-management' && (
                <StaffManagementView onShowToast={onShowToast} />
              )}

              {activeView === 'live-chat' && (
                <LiveChatView
                  onShowToast={onShowToast}
                  initialSessionId={pendingLiveChatSessionId}
                  onUnreadCountChange={setLiveChatUnreadCount}
                />
              )}

              {activeView === 'chat-settings' && (
                <ChatSettingsView onShowToast={onShowToast} />
              )}

              {(activeView === 'communication-settings' ||
                activeView === 'communication-sms' ||
                activeView === 'communication-email' ||
                activeView === 'communication-logs') && (
                <CommunicationSettingsView
                  mode={
                    activeView === 'communication-email'
                      ? 'email'
                      : activeView === 'communication-logs'
                      ? 'logs'
                      : 'sms'
                  }
                  onNavigateView={handleSelectView}
                  onShowToast={onShowToast}
                />
              )}

              {(activeView === 'seller-deduction-management' ||
                activeView === 'seller-deduction-dashboard') && (
                <DeductionDashboardView
                  onShowToast={onShowToast}
                  onNavigateView={handleSelectView}
                />
              )}

              {activeView === 'seller-deduction-auto' && (
                <AutomaticDeductionSettingsView onShowToast={onShowToast} />
              )}

              {activeView === 'seller-deduction-manual' && (
                <ManualPenaltySettingsView onShowToast={onShowToast} />
              )}

              {activeView === 'seller-deduction-records' && (
                <SellerDeductionRecordsView onShowToast={onShowToast} />
              )}

              {activeView === 'seller-deduction-history' && (
                <DeductionHistoryView onShowToast={onShowToast} />
              )}

              {activeView === 'seller-deduction-invoices' && (
                <DeductionInvoicesView onShowToast={onShowToast} />
              )}

              {/* All other modules handled smoothly with specialized controls */}
              {![
                'overview',
                'analytics-reports',
                'activity-logs',
                'seller-verification',
                'payment-requests',
                'seller-withdrawals',
                'manage-sellers',
                'manage-customers',
                'order-management',
                'manage-product',
                'low-stock-products',
                'delivery-settings',
                'location-management',
                'location-management-countries',
                'location-management-districts',
                'location-management-thanas',
                'location-management-display',
                'manage-courier',
                'confirmation-calls',
                'advance-payment',
                'advance-payment-settings',
                'advance-payment-orders',
                'category',
                'brand',
                'commission-settings',
                'special-offers',
                'website-seo',
                'seo-general-identity',
                'seo-xml-sitemap',
                'seo-robots-txt',
                'ip-number-api',
                'coupon',
                'support-tickets',
                'review-rating',
                'manage-feed-post',
                'manage-market-feed',
                'blog-management',
                'level-management',
                'level-management-seller',
                'level-management-customer',
                'level-management-settings',
                'role-permission',
                'admin-management',
                'live-chat',
                'chat-settings',
                'communication-settings',
                'communication-sms',
                'communication-email',
                'communication-logs',
                'seller-deduction-management',
                'seller-deduction-dashboard',
                'seller-deduction-auto',
                'seller-deduction-manual',
                'seller-deduction-records',
                'seller-deduction-history',
                'seller-deduction-invoices',
              ].includes(activeView) && (
                <GeneralModuleView
                  viewKey={activeView}
                  onShowToast={onShowToast}
                  onNavigateView={handleSelectView}
                />
              )}
                </>
              )}
            </div>
          </main>
        </div>

        {/* Edit Profile / Security Settings Modal (Requirement 2) */}
        <AdminProfileSecurityModal
          isOpen={isProfileSecurityOpen}
          onClose={() => setIsProfileSecurityOpen(false)}
          onShowToast={onShowToast}
        />
      </div>
      )}
    </ProtectedRoute>
  );
};
