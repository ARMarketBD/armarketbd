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
import { PaymentTaxView } from '../../components/admin/views/PaymentTaxView';
import { AnalyticsReportsView } from '../../components/admin/views/AnalyticsReportsView';
import { ManageProductsView } from '../../components/admin/views/ManageProductsView';
import { DeliverySettingsView } from '../../components/admin/views/DeliverySettingsView';
import { ManageCourierView } from '../../components/admin/views/ManageCourierView';
import { CategoryManagementView } from '../../components/admin/views/CategoryManagementView';
import { BrandManagementView } from '../../components/admin/views/BrandManagementView';
import { CommissionSettingsView } from '../../components/admin/views/CommissionSettingsView';
import { SpecialOffersView } from '../../components/admin/views/SpecialOffersView';
import { IpNumberApiView } from '../../components/admin/views/IpNumberApiView';
import { ConfirmationCallsView } from '../../components/admin/views/ConfirmationCallsView';
import { AdvancePaymentSettingsView } from '../../components/admin/views/AdvancePaymentSettingsView';
import { AdvancePaymentOrdersView } from '../../components/admin/views/AdvancePaymentOrdersView';
import { GeneralModuleView } from '../../components/admin/views/GeneralModuleView';
import { useAuth } from '../../context/AuthContext';
import { adminApi } from '../../services/adminApi';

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
  const { logout, setIsMailboxOpen } = useAuth();

  const [activeView, setActiveView] = useState<AdminViewKey>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      if (p.includes('/admin/category')) return 'category';
      if (p.includes('/admin/brand')) return 'brand';
      if (p.includes('/admin/commission')) return 'commission-settings';
    }
    return 'overview';
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isProfileSecurityOpen, setIsProfileSecurityOpen] = useState(false);

  // Notification & Real-Time Badge Counts
  const [newSellersCount, setNewSellersCount] = useState<number>(0);
  const [newCustomersCount, setNewCustomersCount] = useState<number>(0);
  const [pendingVerificationsCount, setPendingVerificationsCount] = useState<number>(0);
  const [liveCallsCount, setLiveCallsCount] = useState<number>(0);
  const [pendingAdvanceCount, setPendingAdvanceCount] = useState<number>(0);

  const fetchLiveCounts = useCallback(async () => {
    try {
      const res = await adminApi.getNotifications();
      if (res.success && res.notifications) {
        const notifs = res.notifications;
        const unreadSellers = notifs.filter(
          (n: any) =>
            (n.unread || !n.read) &&
            (n.targetView === 'manage-sellers' ||
              (n.title && n.title.toLowerCase().includes('seller registration')))
        ).length;

        const unreadCustomers = notifs.filter(
          (n: any) =>
            (n.unread || !n.read) &&
            (n.targetView === 'manage-customers' ||
              (n.title && n.title.toLowerCase().includes('customer account')))
        ).length;

        const unreadVerifications = notifs.filter(
          (n: any) =>
            (n.unread || !n.read) &&
            (n.targetView === 'seller-verification' || n.category === 'verification')
        ).length;

        setNewSellersCount(unreadSellers);
        setNewCustomersCount(unreadCustomers);
        setPendingVerificationsCount(unreadVerifications);
      }

      // Check active and queued calls for live sidebar badge
      const monitor = await adminApi.getLiveIvrMonitor();
      if (monitor && monitor.stats) {
        const activeAndQueued = (monitor.stats.activeCount || 0) + (monitor.stats.queuedCount || 0);
        setLiveCallsCount(activeAndQueued);
      }

      // Check pending advance payment orders
      const ordersRes = await adminApi.getOrders();
      if (ordersRes.success && ordersRes.orders) {
        const pendingAdv = ordersRes.orders.filter(
          (o) => o.payment_status === 'advance_pending'
        ).length;
        setPendingAdvanceCount(pendingAdv);
      }
    } catch {
      // Ignored in background poll
    }
  }, []);

  useEffect(() => {
    fetchLiveCounts();
    const interval = setInterval(fetchLiveCounts, 3500);
    return () => clearInterval(interval);
  }, [fetchLiveCounts]);

  const handleSelectView = (view: AdminViewKey) => {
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

    if (view === 'manage-sellers') {
      adminApi.markNotificationsRead(undefined, 'manage-sellers');
      setNewSellersCount(0);
    } else if (view === 'manage-customers') {
      adminApi.markNotificationsRead(undefined, 'manage-customers');
      setNewCustomersCount(0);
    } else if (view === 'seller-verification') {
      adminApi.markNotificationsRead(undefined, 'seller-verification');
      setPendingVerificationsCount(0);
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
          <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            <div className="max-w-7xl mx-auto">
              {activeView === 'overview' && (
                <DashboardOverviewView
                  onNavigateView={(view) => setActiveView(view)}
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

              {activeView === 'payment-tax' && (
                <PaymentTaxView onShowToast={onShowToast} />
              )}

              {activeView === 'ip-number-api' && (
                <IpNumberApiView onShowToast={onShowToast} />
              )}

              {activeView === 'manage-product' && (
                <ManageProductsView onShowToast={onShowToast} />
              )}

              {activeView === 'delivery-settings' && (
                <DeliverySettingsView onShowToast={onShowToast} />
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

              {/* All other modules handled smoothly with specialized controls */}
              {![
                'overview',
                'analytics-reports',
                'activity-logs',
                'seller-verification',
                'manage-sellers',
                'manage-customers',
                'order-management',
                'manage-product',
                'delivery-settings',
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
                'payment-tax',
                'ip-number-api',
              ].includes(activeView) && (
                <GeneralModuleView
                  viewKey={activeView}
                  onShowToast={onShowToast}
                  onNavigateView={(view) => setActiveView(view)}
                />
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
    </ProtectedRoute>
  );
};
