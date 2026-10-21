import React, { useState, useEffect, useMemo } from 'react';
import {
  Lock,
  Unlock,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Bell,
  LogOut,
  User,
  Building2,
  ShoppingBag,
  Globe,
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  MessageSquare,
  Store,
  DollarSign,
  Star,
  Settings,
  BadgeCheck,
  Upload,
  ChevronRight,
  Sparkles,
  ArrowRight,
  AlertTriangle,
  AlertCircle,
  FileText,
  MapPin,
  Camera,
  Image as ImageIcon,
  Menu,
  X,
  Eye,
  EyeOff,
  Key,
  Mail,
  RefreshCw,
  Truck,
  CheckSquare,
  Square,
  Printer,
  Download,
  Layers,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { KycFileUpload } from '../components/KycFileUpload';
import { adminApi } from '../services/adminApi';
import { InvoiceView } from '../components/InvoiceView';

export interface SellerDashboardPageProps {
  onNavigateHome: () => void;
  onShowToast: (msg: string) => void;
  onNavigatePage?: (pageId: string, urlPath?: string) => void;
}

export const SellerDashboardPage: React.FC<SellerDashboardPageProps> = ({
  onNavigateHome,
  onShowToast,
  onNavigatePage,
}) => {
  const { user, setUser, logout, setIsMailboxOpen } = useAuth();

  // Determine Seller Status: 'unverified' | 'pending' | 'approved' | 'rejected' | 'suspended' | 'need_docs'
  const [sellerStatus, setSellerStatus] = useState<
    'unverified' | 'pending' | 'approved' | 'rejected' | 'suspended' | 'need_docs'
  >(
    (user?.seller_status as any) || 'unverified'
  );

  // Business Type / Role: 'Retailer' | 'Wholesaler' | 'Importer'
  const [businessType, setBusinessType] = useState<string>(
    user?.business_type || 'Retailer'
  );

  const isApproved = sellerStatus === 'approved';

  // Account Locked by Authority State
  const isAccountLocked = Boolean(user?.is_locked);
  const [isLockModalOpen, setIsLockModalOpen] = useState<boolean>(Boolean(user?.is_locked));

  useEffect(() => {
    if (user?.is_locked) {
      setIsLockModalOpen(true);
    }
  }, [user?.is_locked]);

  // Active Tab State (Default to 'kyc' if locked, or 'dashboard' if approved)
  const [activeTab, setActiveTab] = useState<string>(
    isApproved ? 'dashboard' : 'kyc'
  );

  const [sellerProducts, setSellerProducts] = useState<any[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState<boolean>(false);

  const fetchSellerProducts = async () => {
    setIsLoadingProducts(true);
    try {
      const res = await fetch('/api/seller/products');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.products)) {
          setSellerProducts(data.products);
        }
      }
    } catch (err) {
      console.error('Error fetching seller products:', err);
    } finally {
      setIsLoadingProducts(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'products' && isApproved) {
      fetchSellerProducts();
    }
  }, [activeTab, isApproved]);

  // Dropdown & Header States
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // Shop Profile Settings Form States
  const [shopName, setShopName] = useState<string>(user?.store_name || user?.name || '');
  const [shopLogo, setShopLogo] = useState<string>(user?.avatar || '');
  const [shopCover, setShopCover] = useState<string>(user?.cover_photo || '');
  const [shopBio, setShopBio] = useState<string>(user?.bio || user?.store_description || '');
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);

  // Sync shop profile data when user object updates
  useEffect(() => {
    if (user) {
      if (user.store_name) setShopName(user.store_name);
      if (user.avatar) setShopLogo(user.avatar);
      if (user.cover_photo) setShopCover(user.cover_photo);
      if (user.bio || user.store_description) setShopBio(user.bio || user.store_description || '');
    }
  }, [user]);

  // Handle Shop Logo File Upload Preview
  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        onShowToast('Logo image size must be less than 5MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setShopLogo(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Handle Shop Cover Banner File Upload Preview
  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        onShowToast('Cover photo image size must be less than 10MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setShopCover(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Save Shop Profile Changes
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) {
      onShowToast('Shop Name cannot be empty.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await adminApi.updateProfile({
        store_name: shopName.trim(),
        avatar: shopLogo,
        cover_photo: shopCover,
        bio: shopBio.trim(),
        store_description: shopBio.trim(),
      });

      if (res.success && res.user) {
        if (setUser) setUser(res.user);
        onShowToast(res.message || 'Shop Profile Updated Successfully!');
      } else {
        onShowToast(res.error || 'Failed to update shop profile.');
      }
    } catch {
      onShowToast('An error occurred while saving profile changes.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Real-time Header Notifications
  const [notifications, setNotifications] = useState<
    Array<{ id: string; title: string; message: string; time: string; read: boolean }>
  >([
    {
      id: '1',
      title: 'Welcome to AR Market BD Seller Portal',
      message: 'Please complete your KYC Verification to unlock full merchant tools.',
      time: 'Just now',
      read: false,
    },
  ]);

  const seenNotificationIdsRef = React.useRef<Set<string>>(new Set());
  const isInitialNotifLoadRef = React.useRef<boolean>(true);

  const fetchSellerNotifications = async () => {
    try {
      const res = await fetch('/api/seller/notifications', {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.notifications)) {
        const formatted = data.notifications.map((n: any) => {
          const rawTitle = n.title;
          let derivedTitle = rawTitle;
          if (!derivedTitle) {
            const msg = n.message || '';
            const msgLower = msg.toLowerCase();
            if (msg.includes('KYC') || msgLower.includes('kyc') || msgLower.includes('verification') || msgLower.includes('documents')) {
              if (msgLower.includes('approved') || msgLower.includes('verified')) {
                derivedTitle = 'KYC Approved';
              } else if (msgLower.includes('rejected')) {
                derivedTitle = 'KYC Rejected';
              } else if (msgLower.includes('additional documents') || msgLower.includes('documents are required') || msgLower.includes('need_docs')) {
                derivedTitle = 'KYC Documents Required';
              } else if (msgLower.includes('suspended')) {
                derivedTitle = 'Account Suspended';
              } else {
                derivedTitle = 'KYC Under Review';
              }
            } else if (msg.includes('Retail')) {
              derivedTitle = 'New Retail Order Confirmed!';
            } else if (msg.includes('Wholesale')) {
              derivedTitle = 'New Wholesale Order Confirmed!';
            } else if (msg.includes('Import')) {
              derivedTitle = 'New Import Order Confirmed!';
            } else if (msgLower.includes('order')) {
              derivedTitle = 'Order Notification';
            } else {
              derivedTitle = 'Seller Notification';
            }
          }
          return {
            id: n.id,
            title: derivedTitle,
            message: n.message,
            time: n.created_at
              ? new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'Just now',
            read: Boolean(n.read),
          };
        });

        // Trigger real-time alert and auto-sync orders if new notification arrives
        if (!isInitialNotifLoadRef.current) {
          formatted.forEach((notif: any) => {
            if (!seenNotificationIdsRef.current.has(notif.id)) {
              seenNotificationIdsRef.current.add(notif.id);
              onShowToast(`🔔 ${notif.title}: ${notif.message}`);
              // Real-time synchronization: refresh seller orders list immediately
              fetchSellerOrders(false);
            }
          });
        } else {
          formatted.forEach((notif: any) => seenNotificationIdsRef.current.add(notif.id));
          isInitialNotifLoadRef.current = false;
        }

        setNotifications(formatted);
      }
    } catch {
      // Ignored
    }
  };

  useEffect(() => {
    fetchSellerNotifications();
    const notifInterval = setInterval(fetchSellerNotifications, 3000);
    return () => clearInterval(notifInterval);
  }, []);

  // Real-Time Database Sales & Revenue Overview State
  const [overviewStats, setOverviewStats] = useState<{
    totalSales: number;
    totalOrders: number;
    netRevenue: number;
    confirmedOrdersCount: number;
    deliveredOrdersCount: number;
    recentOrders: any[];
    isLoading: boolean;
  }>({
    totalSales: 0,
    totalOrders: 0,
    netRevenue: 0,
    confirmedOrdersCount: 0,
    deliveredOrdersCount: 0,
    recentOrders: [],
    isLoading: true,
  });

  const fetchOverviewStats = async (showSpinner = false) => {
    if (showSpinner) {
      setOverviewStats((prev) => ({ ...prev, isLoading: true }));
    }
    try {
      const res = await fetch('/api/seller/overview-stats', {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOverviewStats({
          totalSales: Number(data.totalSales ?? data.totalEarnings ?? 0),
          totalOrders: Number(data.totalOrders ?? 0),
          netRevenue: Number(data.netRevenue ?? data.totalSales ?? data.totalEarnings ?? 0),
          confirmedOrdersCount: Number(data.confirmedOrdersCount ?? 0),
          deliveredOrdersCount: Number(data.deliveredOrdersCount ?? 0),
          recentOrders: Array.isArray(data.recentOrders) ? data.recentOrders : [],
          isLoading: false,
        });
      }
    } catch (err) {
      console.error('Error fetching seller overview stats:', err);
    } finally {
      if (showSpinner) {
        setOverviewStats((prev) => ({ ...prev, isLoading: false }));
      }
    }
  };

  // Seller Orders State & Handlers
  const [sellerOrders, setSellerOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false);
  const [orderFilterTab, setOrderFilterTab] = useState<'all' | 'processing' | 'delivered' | 'cancel'>('all');

  const totalOrdersCount = sellerOrders.length;
  const deliveredOrdersCount = sellerOrders.filter(
    (o) => o.status === 'delivered' || o.status === 'completed'
  ).length;
  const cancelledOrdersCount = sellerOrders.filter(
    (o) => o.status === 'cancelled' || o.status === 'canceled' || o.ivr_status === 'cancelled'
  ).length;
  const processingOrdersCount = sellerOrders.filter(
    (o) => !['delivered', 'completed', 'cancelled', 'canceled'].includes(o.status)
  ).length;

  const displayedOrders = useMemo(() => {
    if (orderFilterTab === 'delivered') {
      return sellerOrders.filter((o) => o.status === 'delivered' || o.status === 'completed');
    }
    if (orderFilterTab === 'cancel') {
      return sellerOrders.filter(
        (o) => o.status === 'cancelled' || o.status === 'canceled' || o.ivr_status === 'cancelled'
      );
    }
    if (orderFilterTab === 'processing') {
      return sellerOrders.filter(
        (o) => !['delivered', 'completed', 'cancelled', 'canceled'].includes(o.status)
      );
    }
    return sellerOrders;
  }, [sellerOrders, orderFilterTab]);

  const fetchSellerOrders = async (showSpinner = false) => {
    if (showSpinner) setLoadingOrders(true);
    try {
      const res = await fetch('/api/seller/orders', {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSellerOrders(data.orders || []);
      }
    } catch {
      // Fallback
    } finally {
      if (showSpinner) setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (!isApproved) return;

    fetchOverviewStats(true);
    fetchSellerOrders(activeTab === 'orders');

    // Real-time synchronization: Poll every 3 seconds so IVR order confirmations & dispatch changes reflect live
    const pollInterval = setInterval(() => {
      fetchOverviewStats(false);
      fetchSellerOrders(false);
    }, 3000);

    const handleSync = () => {
      fetchOverviewStats(false);
      fetchSellerOrders(false);
    };

    window.addEventListener('order-status-updated', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener('order-status-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [isApproved, activeTab]);

  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const handleUpdateOrderStatus = async (orderId: string, nextStatus: string) => {
    if (updatingOrderId) return;
    setUpdatingOrderId(orderId);

    // Save previous state for rollback on error
    const previousOrders = [...sellerOrders];

    // Optimistic UI update: immediately update status so step flow transitions instantly
    setSellerOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );

    try {
      // Safely encode orderId so '#' never breaks the URL pathname
      const encodedId = encodeURIComponent(orderId);
      const res = await fetch(`/api/seller/orders/${encodedId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status: nextStatus, orderId }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast(data.message || `Order status updated to ${nextStatus.toUpperCase()}`);
        fetchSellerOrders(false);
        fetchOverviewStats(false);

        // Real-time sync event: broadcast to Admin and Customer dashboards
        window.dispatchEvent(
          new CustomEvent('order-status-updated', {
            detail: { orderId, nextStatus, timestamp: Date.now() },
          })
        );
        try {
          localStorage.setItem(
            'ar_last_order_sync',
            JSON.stringify({ orderId, nextStatus, timestamp: Date.now() })
          );
        } catch {}
      } else {
        // Rollback optimistic update
        setSellerOrders(previousOrders);
        onShowToast(data.error || 'Failed to update order status');
      }
    } catch (err) {
      console.error('Error updating order status:', err);
      // Rollback optimistic update
      setSellerOrders(previousOrders);
      onShowToast('Network error updating order status. Please check your connection.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Multi-Select Orders & Invoice Modal States
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<any | null>(null);
  const [isBulkUpdating, setIsBulkUpdating] = useState<boolean>(false);

  const handleToggleSelectOrder = (orderId: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  const handleSelectAllOrders = () => {
    const isAllCurrentlySelected =
      displayedOrders.length > 0 && displayedOrders.every((o) => selectedOrderIds.includes(o.id));
    if (isAllCurrentlySelected) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(displayedOrders.map((o) => o.id));
    }
  };

  const handleBulkUpdateOrderStatus = async (nextStatus: string) => {
    if (isBulkUpdating || selectedOrderIds.length === 0) return;
    setIsBulkUpdating(true);
    const targetIds = [...selectedOrderIds];
    const previousOrders = [...sellerOrders];

    // Optimistic UI update
    setSellerOrders((prev) =>
      prev.map((o) => (targetIds.includes(o.id) ? { ...o, status: nextStatus } : o))
    );

    try {
      const res = await fetch('/api/seller/orders/bulk-status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          orderIds: targetIds,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast(data.message || `Bulk updated ${targetIds.length} order(s) to ${nextStatus.toUpperCase()}!`);
        setSelectedOrderIds([]);
        fetchSellerOrders(false);
        fetchOverviewStats(false);

        window.dispatchEvent(
          new CustomEvent('order-status-updated', {
            detail: { orderIds: targetIds, nextStatus, timestamp: Date.now() },
          })
        );
        try {
          localStorage.setItem(
            'ar_last_order_sync',
            JSON.stringify({ orderIds: targetIds, nextStatus, timestamp: Date.now() })
          );
        } catch {}
      } else {
        setSellerOrders(previousOrders);
        onShowToast(data.error || 'Failed to update orders in bulk');
      }
    } catch (err) {
      console.error('Error during bulk status update:', err);
      setSellerOrders(previousOrders);
      onShowToast('Network error during bulk update. Please check your connection.');
    } finally {
      setIsBulkUpdating(false);
    }
  };

  const getProductImage = (productId: string) => {
    if (!productId) return '';
    const prod = sellerProducts.find((p) => p.id === productId);
    return prod?.image_url || (prod?.images && prod.images[0]) || prod?.image || '';
  };

  // KYC Form State
  const [nidFront, setNidFront] = useState<string>(
    user?.kyc_data?.nid_front_url || ''
  );
  const [nidBack, setNidBack] = useState<string>(
    user?.kyc_data?.nid_back_url || ''
  );
  const [tradeLicense, setTradeLicense] = useState<string>(
    user?.kyc_data?.trade_license_url || ''
  );
  const [ownPhoto, setOwnPhoto] = useState<string>(
    user?.kyc_data?.photo_url || ''
  );
  const [presentAddress, setPresentAddress] = useState<string>(
    user?.kyc_data?.present_address || user?.address || ''
  );
  const [permanentAddress, setPermanentAddress] = useState<string>(
    user?.kyc_data?.permanent_address || user?.address || ''
  );
  const [shopId, setShopId] = useState<string>(
    user?.shop_id ||
    (businessType.toLowerCase().includes('wholesal')
      ? 'WHS-10085'
      : businessType.toLowerCase().includes('import')
      ? 'IMP-10012'
      : 'RTL-10024')
  );
  const [isSubmittingKyc, setIsSubmittingKyc] = useState(false);

  // Security Settings Form States
  const [securityEmail, setSecurityEmail] = useState<string>(user?.email || '');
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [showCurrentPassword, setShowCurrentPassword] = useState<boolean>(false);
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [isUpdatingSecurity, setIsUpdatingSecurity] = useState<boolean>(false);

  // Sync user email update
  useEffect(() => {
    if (user?.email) {
      setSecurityEmail(user.email);
    }
  }, [user?.email]);

  // Handle Security Settings Submit
  const handleUpdateSecurity = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentPassword) {
      onShowToast('Current Password is required to update security credentials.');
      return;
    }

    if (newPassword) {
      if (newPassword.length < 8) {
        onShowToast('New Password must be at least 8 characters long.');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        onShowToast('New Password and Confirm New Password do not match.');
        return;
      }
    }

    setIsUpdatingSecurity(true);
    try {
      const res = await adminApi.updateSecurity({
        email: securityEmail,
        current_password: currentPassword,
        new_password: newPassword || undefined,
      });

      if (res.success) {
        onShowToast(res.message || 'Password and Email updated successfully');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      } else {
        onShowToast(res.error || 'Failed to update security credentials.');
      }
    } catch {
      onShowToast('An error occurred while updating security credentials.');
    } finally {
      setIsUpdatingSecurity(false);
    }
  };

  const handleCancelSecurity = () => {
    setSecurityEmail(user?.email || '');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
  };

  // Sync user shop_id prop updates
  useEffect(() => {
    if (user?.shop_id) {
      setShopId(user.shop_id);
    }
  }, [user?.shop_id]);

  // Fetch initial KYC details from backend
  useEffect(() => {
    const fetchKycInfo = async () => {
      try {
        const res = await fetch('/api/seller/kyc', {
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            setSellerStatus(data.sellerStatus || 'unverified');
            if (data.businessType) setBusinessType(data.businessType);
            if (data.shopId) setShopId(data.shopId);
            if (data.kycData) {
              setNidFront(data.kycData.nid_front_url || '');
              setNidBack(data.kycData.nid_back_url || '');
              setTradeLicense(data.kycData.trade_license_url || '');
              setOwnPhoto(data.kycData.photo_url || '');
              setPresentAddress(data.kycData.present_address || '');
              setPermanentAddress(data.kycData.permanent_address || '');
            }
          }
        }
      } catch {
        // Fallback to local props
      }
    };
    fetchKycInfo();
  }, []);

  // Handle Tab Navigation with Lock Enforcement
  const handleTabClick = (tabKey: string, isLocked: boolean) => {
    if (isAccountLocked) {
      onShowToast('Your seller profile is locked by the AR Market BD authority.');
      setIsLockModalOpen(true);
      return;
    }
    if (isLocked) {
      onShowToast('Please complete your KYC verification to access this feature.');
      // Keep view on KYC verification or current tab
      return;
    }
    setActiveTab(tabKey);
  };

  // Handle KYC Submit
  const handleKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!nidFront.trim() || !nidBack.trim()) {
      onShowToast('NID Front Image & NID Back Image are mandatory.');
      return;
    }

    // Role check: Wholesaler / Importer requires Trade License
    const isWholesalerOrImporter =
      businessType.toLowerCase().includes('wholesale') ||
      businessType.toLowerCase().includes('importer');

    if (isWholesalerOrImporter && !tradeLicense.trim()) {
      onShowToast('Trade License Upload is mandatory for Wholesalers & Importers.');
      return;
    }

    if (!ownPhoto.trim()) {
      onShowToast('Own Photo Upload is mandatory.');
      return;
    }

    if (!presentAddress.trim() || !permanentAddress.trim()) {
      onShowToast('Present Address and Permanent Address are required.');
      return;
    }

    setIsSubmittingKyc(true);
    try {
      const res = await fetch('/api/seller/kyc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nid_front_url: nidFront,
          nid_back_url: nidBack,
          trade_license_url: isWholesalerOrImporter ? tradeLicense : undefined,
          photo_url: ownPhoto,
          present_address: presentAddress,
          permanent_address: permanentAddress,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSellerStatus('pending');
        onShowToast('Your KYC has been submitted successfully. Our authority will review your documents and approve your seller account after verification.');

        // Add real-time notification
        setNotifications((prev) => [
          {
            id: Date.now().toString(),
            title: 'KYC Application Submitted',
            message: 'Your documents are currently undergoing verification review.',
            time: 'Just now',
            read: false,
          },
          ...prev,
        ]);
      } else {
        onShowToast(data.error || 'Failed to submit KYC application.');
      }
    } catch {
      // Local fallback for offline/preview robustness
      setSellerStatus('pending');
      onShowToast('Your KYC has been submitted successfully. Our authority will review your documents and approve your seller account after verification.');
    } finally {
      setIsSubmittingKyc(false);
    }
  };

  // Demo toggle for instant Admin Approval testing
  const handleSimulateAdminApproval = () => {
    const nextStatus = sellerStatus === 'approved' ? 'pending' : 'approved';
    setSellerStatus(nextStatus);

    if (nextStatus === 'approved') {
      onShowToast('Simulated Admin Approval: All Seller Dashboard features are now UNLOCKED!');
      setActiveTab('dashboard');
      setNotifications((prev) => [
        {
          id: Date.now().toString(),
          title: 'KYC Verified & Unlocked 🎉',
          message: 'Super Admin has approved your KYC verification. All tools are unlocked.',
          time: 'Just now',
          read: false,
        },
        ...prev,
      ]);
    } else {
      onShowToast('Simulated Status reset to Pending Verification.');
    }
  };

  // Handle Sign Out
  const handleLogout = async () => {
    try {
      await logout();
      onShowToast('Logged out of Seller Dashboard.');
    } catch {
      // Ignored
    }
    onNavigateHome();
  };

  // Check if Trade License should be shown (Wholeseller / Importer vs Retailer)
  const showTradeLicenseField =
    businessType.toLowerCase().includes('wholesale') ||
    businessType.toLowerCase().includes('importer');

  // Exact 12 Sidebar Navigation Items
  const navigationItems = [
    {
      key: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      subItems: ['Sales Overview', 'Orders', 'Revenue'],
      locked: !isApproved,
    },
    {
      key: 'products',
      label: 'Product Management',
      icon: Package,
      subItems: ['Add Product', 'Edit Product', 'Delete Product', 'Stock Management'],
      locked: !isApproved,
    },
    {
      key: 'orders',
      label: 'Order Management',
      icon: ShoppingCart,
      subItems: ['New Orders', 'Processing', 'Delivered', 'Cancelled'],
      locked: !isApproved,
    },
    {
      key: 'market-feed',
      label: 'Market Feed Management',
      icon: Users,
      subItems: ['Create Market Post', 'Market Channels', 'Feed Posts'],
      locked: !isApproved,
    },
    {
      key: 'messages',
      label: 'Customer Messages',
      icon: MessageSquare,
      subItems: ['Buyer Chat', 'Customer Inquiries'],
      locked: !isApproved,
    },
    {
      key: 'shop',
      label: 'Shop Settings',
      icon: Store,
      subItems: ['Shop Name', 'Shop Logo', 'Banner', 'Business Info'],
      locked: !isApproved,
    },
    {
      key: 'earnings',
      label: 'Earnings & Withdraw',
      icon: DollarSign,
      subItems: ['Total Earnings', 'Withdraw Request', 'Transaction History'],
      locked: !isApproved,
    },
    {
      key: 'reviews',
      label: 'Reviews & Ratings',
      icon: Star,
      subItems: ['Customer Reviews', 'Seller Rating'],
      locked: !isApproved,
    },
    {
      key: 'notifications_tab',
      label: 'Notifications',
      icon: Bell,
      subItems: ['New Orders', 'New Comments', 'Market Feed Activity'],
      locked: !isApproved,
    },
    {
      key: 'profile',
      label: 'Shop Profile Settings',
      icon: User,
      subItems: ['Shop Info', 'Logo & Cover Banner'],
      locked: false,
    },
    {
      key: 'security',
      label: 'Security Settings',
      icon: Settings,
      subItems: ['Change Password', 'Login Security'],
      locked: false,
    },
    {
      key: 'kyc',
      label: 'KYC Verification',
      icon: BadgeCheck,
      subItems: [
        'NID Upload',
        showTradeLicenseField ? 'Trade License Upload' : null,
        'Own Photo Upload',
        'Address Info',
        'Status Indicator',
      ].filter(Boolean) as string[],
      locked: false, // ALWAYS ACCESSIBLE
    },
    {
      key: 'logout',
      label: 'Logout',
      icon: LogOut,
      locked: false, // ALWAYS ACCESSIBLE
      isAction: true,
    },
  ];

  return (
    <div className={`h-screen overflow-hidden bg-[#F8FAFA] font-sans text-slate-800 flex flex-col ${selectedInvoiceOrder ? 'print:hidden' : ''}`}>
      
      {/* Suspended Account Blocking Modal */}
      {sellerStatus === 'suspended' && (
        <div className="fixed inset-0 z-50 bg-slate-900/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-rose-200 text-center space-y-4 animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto shadow-2xs">
              <Lock className="w-8 h-8 text-rose-600" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 uppercase tracking-widest">
                Security Lockout
              </span>
              <h3 className="text-xl font-black text-slate-900 mt-2 font-display">
                Seller Account Suspended
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your seller account has been suspended by the AR Market BD authority due to a policy or verification issue. Please contact support or wait until your account is reviewed and reactivated.
            </p>
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  onShowToast('Support email: support@armarketbd.com | Helpline: +8809612345678');
                }}
                className="w-full py-3 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-md transition-colors cursor-pointer"
              >
                Contact Support
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Logout Seller Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Seller Profile Locked Popup Modal */}
      {isAccountLocked && isLockModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-rose-200 text-center space-y-4 animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto shadow-2xs">
              <Lock className="w-8 h-8 text-rose-600" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 uppercase tracking-widest">
                Authority Restricted
              </span>
              <h3 className="text-xl font-black text-slate-900 mt-2 font-display">
                Seller Profile Locked
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your seller profile is currently locked by the AR Market BD authority. You cannot access seller features until your profile is unlocked. Please contact support or wait for the review to be completed.
            </p>
            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onShowToast('Support email: support@armarketbd.com | Helpline: +880 1711-000000');
                }}
                className="flex-1 py-3 bg-[#008080] hover:bg-[#006666] text-white text-xs font-extrabold rounded-xl shadow-md transition-colors cursor-pointer"
              >
                Contact Support
              </button>
              <button
                type="button"
                onClick={() => setIsLockModalOpen(false)}
                className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= TOP HEADER BAR ================= */}
      <header className="bg-white border-b border-slate-200 shrink-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          
          {/* Left: Branding & Breadcrumb & Mobile Drawer Trigger */}
          <div className="flex items-center gap-2 sm:gap-4">
            {/* Mobile Menu Hamburger Button */}
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              className="p-2 -ml-1 rounded-xl text-slate-700 hover:text-[#008080] hover:bg-slate-100 lg:hidden cursor-pointer flex items-center justify-center"
              title="Open Navigation Menu"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5 text-slate-800" />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#008080] flex items-center justify-center text-white font-extrabold text-sm shadow-md shadow-[#008080]/20">
                AR
              </div>
              <div>
                <h2 className="font-extrabold text-xs sm:text-sm text-slate-900 leading-tight">
                  AR Market BD
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <span className="text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-[#008080]/10 text-[#008080] border border-[#008080]/20 uppercase tracking-wider">
                    {businessType} Portal
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-slate-900 text-teal-300 border border-teal-500/30 flex items-center gap-1 shadow-2xs">
                    <Store className="w-2.5 h-2.5 text-teal-400" />
                    <span>ID: {shopId}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 font-medium pl-4 border-l border-slate-200">
              <span>Seller Portal</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
              <span className="text-slate-800 font-semibold capitalize">
                {navigationItems.find((m) => m.key === activeTab)?.label || 'KYC Verification'}
              </span>
            </div>
          </div>

          {/* Center: Status Indicator Banner */}
          <div className="hidden sm:flex items-center gap-2">
            {sellerStatus === 'unverified' && (
              <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs">
                <Lock className="w-3.5 h-3.5 text-rose-600" />
                <span>Status: Unverified (KYC Required)</span>
              </div>
            )}
            {sellerStatus === 'pending' && (
              <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1.5 shadow-2xs animate-pulse">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>Status: Pending Verification</span>
              </div>
            )}
            {sellerStatus === 'rejected' && (
              <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs">
                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                <span>Status: KYC Rejected</span>
              </div>
            )}
          </div>

          {/* Right: Notification Icon & User Profile Dropdown */}
          <div className="flex items-center gap-3">
            
            {/* 2. Header Notification Icon (ALWAYS ACCESSIBLE) */}
            <div className="relative">
              <button
                onClick={() => setIsNotificationsOpen((prev) => !prev)}
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 relative transition-colors cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4 text-[#008080]" />
                {notifications.some((n) => !n.read) && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </button>

              {/* Notifications Popover */}
              {isNotificationsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsNotificationsOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <h4 className="font-extrabold text-xs text-slate-900">Notifications</h4>
                      <span className="text-[10px] font-bold text-[#008080] bg-[#008080]/10 px-2 py-0.5 rounded-md">
                        Real-time Updates
                      </span>
                    </div>
                    <div className="py-2 space-y-2 max-h-64 overflow-y-auto">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between font-bold text-slate-800">
                            <span>{n.title}</span>
                            <span className="text-[9px] font-normal text-slate-400">{n.time}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 leading-snug">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* 1. Header Profile Dropdown (ALWAYS ACCESSIBLE) */}
            <div className="relative">
              <button
                onClick={() => setIsProfileDropdownOpen((prev) => !prev)}
                className="flex items-center gap-2 p-1.5 pr-2.5 rounded-xl border border-slate-200 hover:border-[#008080]/40 bg-slate-50 hover:bg-slate-100 transition-all cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-[#008080]/10 flex items-center justify-center text-[#008080] font-extrabold text-xs overflow-hidden shrink-0 shadow-2xs">
                  {user?.avatar && user.avatar.trim() ? (
                    <img
                      src={user.avatar}
                      alt={user.store_name || user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{user?.name?.charAt(0) || 'S'}</span>
                  )}
                </div>
                <div className="text-left hidden md:block">
                  <p className="text-xs font-bold text-slate-800 leading-tight">
                    {user?.store_name || user?.name || 'Seller Store'}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate max-w-[100px]">
                    {user?.email}
                  </p>
                </div>
              </button>

              {/* User Dropdown */}
              {isProfileDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsProfileDropdownOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#008080]/10 flex items-center justify-center text-[#008080] font-extrabold text-sm overflow-hidden shrink-0 border border-slate-100 shadow-2xs">
                        {user?.avatar && user.avatar.trim() ? (
                          <img
                            src={user.avatar}
                            alt={user.store_name || user.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{user?.name?.charAt(0) || 'S'}</span>
                        )}
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-slate-900 leading-tight truncate">
                          {user?.store_name || user?.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{user?.email}</p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="inline-block px-1.5 py-0.5 rounded-md text-[8px] font-bold bg-[#008080]/10 text-[#008080]">
                            {businessType}
                          </span>
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[8px] font-mono font-bold bg-slate-900 text-teal-300">
                            <span>ID: {shopId}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="py-1">
                      {isAccountLocked ? (
                        <div className="px-4 py-2.5 text-xs font-bold text-rose-600 bg-rose-50/70 border-b border-rose-100 flex items-center gap-2">
                          <Lock className="w-3.5 h-3.5 text-rose-500" />
                          <span>Features Locked by Authority</span>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              setIsProfileDropdownOpen(false);
                              setActiveTab('my_profile');
                            }}
                            className="w-full text-left px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-[#008080]/5 hover:text-[#008080] flex items-center gap-2.5 transition-colors cursor-pointer"
                          >
                            <User className="w-4 h-4 text-[#008080]" />
                            <span>My Profile</span>
                          </button>

                          <button
                            onClick={() => {
                              setIsProfileDropdownOpen(false);
                              onNavigateHome();
                            }}
                            className="w-full text-left px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-[#008080]/5 hover:text-[#008080] flex items-center gap-2.5 transition-colors cursor-pointer"
                          >
                            <ShoppingBag className="w-4 h-4 text-[#008080]" />
                            <span>Visit Marketplace Storefront</span>
                          </button>
                        </>
                      )}
                    </div>

                    <div className="pt-1 border-t border-slate-100">
                      <button
                        onClick={() => {
                          setIsProfileDropdownOpen(false);
                          handleLogout();
                        }}
                        className="w-full text-left px-4 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-rose-500" />
                        <span>Logout Seller Account</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

          </div>

        </div>
      </header>

      {/* Mobile Active Tab Quick Bar */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2 shadow-2xs">
        <button
          type="button"
          onClick={() => setIsMobileDrawerOpen(true)}
          className="flex items-center gap-2 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl cursor-pointer"
        >
          <Menu className="w-4 h-4 text-[#008080]" />
          <span>Tab: <span className="text-[#008080]">{navigationItems.find((m) => m.key === activeTab)?.label}</span></span>
        </button>
        
        <div className="flex items-center gap-1.5">
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${sellerStatus === 'approved' ? 'bg-emerald-100 text-emerald-800' : sellerStatus === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'}`}>
            {sellerStatus.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Mobile Off-Canvas Drawer */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
          {/* Sliding Drawer Container */}
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between z-50 animate-in slide-in-from-left duration-200 overflow-y-auto">
            <div>
              {/* Drawer Header: 1. Teal Accent Header */}
              <div className="p-4 bg-[#008080] text-white flex items-center justify-between shadow-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white text-[#008080] flex items-center justify-center font-extrabold text-xs shadow-xs">
                    AR
                  </div>
                  <div>
                    <h3 className="font-extrabold text-xs text-white">AR Market BD</h3>
                    <span className="text-[10px] font-semibold text-teal-100 uppercase">{businessType} Portal</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 12 Navigation Items */}
              <div className="p-3 space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-black text-[#008080] uppercase tracking-wider">
                  Seller Navigation (12 Options)
                </div>
                {navigationItems.map((item) => {
                  const IconComp = item.icon;
                  const isActive = activeTab === item.key;
                  const isLocked = item.locked;

                  if (item.isAction) {
                    return (
                      <button
                        key={item.key}
                        onClick={() => {
                          setIsMobileDrawerOpen(false);
                          handleLogout();
                        }}
                        className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer mt-3 border-t border-slate-100"
                      >
                        <div className="flex items-center gap-2.5">
                          <IconComp className="w-4 h-4 text-rose-500" />
                          <span>{item.label}</span>
                        </div>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={item.key}
                      onClick={() => {
                        setIsMobileDrawerOpen(false);
                        handleTabClick(item.key, isLocked);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'border-l-4 border-[#008080] bg-[#008080]/10 text-[#008080] font-bold shadow-2xs rounded-r-lg'
                          : isLocked
                          ? 'border-l-4 border-transparent text-slate-400 bg-slate-50/50 cursor-not-allowed rounded-r-lg'
                          : 'border-l-4 border-transparent text-slate-700 hover:text-[#008080] hover:bg-slate-50 rounded-r-lg'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <IconComp
                          className={`w-4 h-4 ${
                            isActive ? 'text-[#008080]' : isLocked ? 'text-slate-400' : 'text-slate-400 group-hover:text-[#008080]'
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>
                      {isLocked ? (
                        <Lock className="w-3 h-3 text-amber-500" />
                      ) : item.key === 'kyc' ? (
                        <span className="text-[9px] px-1.5 py-0.5 rounded font-extrabold bg-teal-100 text-teal-800 uppercase">
                          {sellerStatus}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Drawer Footer Storefront Link */}
            <div className="p-3 border-t border-slate-100 bg-slate-50">
              <button
                type="button"
                onClick={() => {
                  setIsMobileDrawerOpen(false);
                  onNavigateHome();
                }}
                className="w-full py-2 px-3 text-xs font-bold text-[#008080] bg-[#008080]/10 hover:bg-[#008080]/20 rounded-xl border border-[#008080]/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Visit Storefront</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Container Layout */}
      <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 py-3 sm:py-4 flex-1 flex flex-col lg:flex-row gap-4 sm:gap-6 min-h-0 overflow-hidden">
        
        {/* ================= SIDEBAR NAVIGATION (12 Items) Desktop ================= */}
        <aside className="hidden lg:flex w-72 shrink-0 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden flex-col h-full">
          {/* 1. Teal Accent Header */}
          <div className="p-4 bg-[#008080] text-white flex items-center gap-2.5 shadow-xs shrink-0">
            <div className="w-8 h-8 rounded-lg bg-white text-[#008080] flex items-center justify-center font-black text-xs shadow-xs">
              AR
            </div>
            <div>
              <h3 className="font-extrabold text-xs text-white leading-tight font-display">AR Market BD</h3>
              <span className="text-[10px] font-semibold text-teal-100 uppercase">{businessType} Portal</span>
            </div>
          </div>

          <div className="p-3 space-y-1 flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
            <div className="px-2.5 py-1 text-[10px] font-black text-[#008080] uppercase tracking-wider">
              Seller Navigation (12 Options)
            </div>

            {navigationItems.map((item) => {
              const IconComp = item.icon;
              const isActive = activeTab === item.key;
              const isLocked = item.locked;

              if (item.isAction) {
                return (
                  <button
                    key={item.key}
                    onClick={handleLogout}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer mt-4 border-t border-slate-100"
                  >
                    <div className="flex items-center gap-2.5">
                      <IconComp className="w-4 h-4 text-rose-500" />
                      <span>{item.label}</span>
                    </div>
                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                      Always Open
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={item.key}
                  onClick={() => handleTabClick(item.key, isLocked)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'border-l-4 border-[#008080] bg-[#008080]/10 text-[#008080] font-bold shadow-2xs rounded-r-lg'
                      : isLocked
                      ? 'border-l-4 border-transparent text-slate-400 bg-slate-50/50 hover:bg-slate-100/80 cursor-not-allowed rounded-r-lg'
                      : 'border-l-4 border-transparent text-slate-700 hover:text-[#008080] hover:bg-slate-50 rounded-r-lg'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <IconComp
                      className={`w-4 h-4 ${
                        isActive ? 'text-[#008080]' : isLocked ? 'text-slate-400' : 'text-slate-400 group-hover:text-[#008080]'
                      }`}
                    />
                    <span className={isLocked ? 'opacity-70' : ''}>{item.label}</span>
                  </div>

                  {isLocked ? (
                    <span className="p-1 rounded-md bg-amber-100/80 text-amber-800 text-[9px] font-bold flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-600" />
                      <span>Locked</span>
                    </span>
                  ) : item.key === 'kyc' ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
                        sellerStatus === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : sellerStatus === 'pending'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {sellerStatus.toUpperCase()}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Sidebar Footer Lock Notice */}
          {!isApproved && (
            <div className="p-4 m-3 bg-amber-50/80 rounded-xl border border-amber-200 text-xs space-y-2 shrink-0">
              <div className="flex items-center gap-1.5 font-bold text-amber-900">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>KYC Verification Lock</span>
              </div>
              <p className="text-[11px] text-amber-800 leading-snug">
                Complete your KYC Verification to unlock full product management, orders, and withdraw tools.
              </p>
            </div>
          )}

        </aside>

        {/* ================= MAIN DYNAMIC CONTENT AREA ================= */}
        <main className="flex-1 min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 lg:p-8 shadow-xs overflow-y-auto h-full scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
          
          {/* Seller Profile Locked Alert Banner */}
          {isAccountLocked && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs animate-in fade-in">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-rose-100 text-rose-600 shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-black text-sm">Seller Profile Locked</h4>
                  <p className="text-xs text-rose-700 mt-0.5">
                    Your seller profile is currently locked by the AR Market BD authority. You cannot access seller features until your profile is unlocked. Please contact support or wait for the review to be completed.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => setIsLockModalOpen(true)}
                  className="px-3.5 py-1.5 text-xs font-bold bg-white hover:bg-rose-100/50 text-rose-700 border border-rose-300 rounded-xl cursor-pointer"
                >
                  View Details
                </button>
                <button
                  type="button"
                  onClick={() => onShowToast('Support email: support@armarketbd.com | Helpline: +880 1711-000000')}
                  className="px-3.5 py-1.5 text-xs font-extrabold bg-[#008080] hover:bg-[#006666] text-white rounded-xl shadow-xs cursor-pointer"
                >
                  Contact Support
                </button>
              </div>
            </div>
          )}

          {/* 11. KYC Verification View (ALWAYS ACCESSIBLE) */}
          {activeTab === 'kyc' && (
            <div className="space-y-8">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#008080]/10 text-[#008080] border border-[#008080]/20 uppercase tracking-wider">
                      <BadgeCheck className="w-3.5 h-3.5 text-[#008080]" />
                      <span>Merchant Verification Portal</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold bg-slate-900 text-teal-300 border border-teal-500/30 shadow-2xs">
                      <Store className="w-3 h-3 text-teal-400" />
                      <span>Shop ID: {shopId}</span>
                    </div>
                  </div>
                  <h1 className="text-2xl font-bold text-slate-900 font-display">
                    KYC Verification Center
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Upload official government identity documents to activate your {businessType} seller account (Shop ID: <strong className="font-mono text-slate-800">{shopId}</strong>).
                  </p>
                </div>

                {/* Status Indicator Card */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 shrink-0 text-center min-w-[200px]">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Verification Status
                  </span>
                  {sellerStatus === 'unverified' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-800">
                      <Lock className="w-3.5 h-3.5 text-rose-600" />
                      <span>UNVERIFIED</span>
                    </div>
                  )}
                  {sellerStatus === 'pending' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-800">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>PENDING VERIFICATION</span>
                    </div>
                  )}
                  {sellerStatus === 'approved' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>APPROVED & UNLOCKED</span>
                    </div>
                  )}
                  {sellerStatus === 'rejected' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-800">
                      <XCircle className="w-3.5 h-3.5 text-rose-600" />
                      <span>REJECTED</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Status Banners & Conditional Form Visibility */}
              {sellerStatus === 'pending' && (
                <div className="bg-amber-50 border border-amber-200 rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-sm my-4">
                  <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto shadow-2xs">
                    <Clock className="w-8 h-8 text-amber-600 animate-pulse" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-amber-200/80 text-amber-900 uppercase tracking-widest">
                      Pending Verification
                    </span>
                    <h3 className="text-lg font-black text-slate-900 mt-2 font-display">
                      Under Authority Review
                    </h3>
                  </div>
                  <p className="text-xs text-amber-900 leading-relaxed max-w-lg mx-auto font-medium">
                    Your KYC has been submitted successfully. Our authority will review your documents and approve your seller account after verification.
                  </p>
                </div>
              )}

              {sellerStatus === 'need_docs' && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1 flex items-start gap-3 my-4">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold">Additional Documents Required</h4>
                    <p className="text-amber-800 text-[11px] mt-0.5">
                      The authority requested additional documents or corrections. Please update your KYC submission below and re-submit.
                    </p>
                  </div>
                </div>
              )}

              {sellerStatus === 'rejected' && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1 flex items-start gap-3 my-4">
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold">KYC Verification Rejected</h4>
                    <p className="text-rose-800 text-[11px] mt-0.5">
                      Your previous submission was not approved. Please review your documents, make corrections, and submit again.
                    </p>
                  </div>
                </div>
              )}

              {sellerStatus === 'approved' && (
                <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 text-teal-900 text-xs space-y-1 flex items-start gap-3 my-4">
                  <CheckCircle2 className="w-5 h-5 text-[#008080] shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold">Account Unlocked & Verified</h4>
                    <p className="text-teal-800 text-[11px] mt-0.5">
                      Your KYC has been verified successfully. All seller tools and dashboard features are fully active.
                    </p>
                  </div>
                </div>
              )}

              {/* KYC Form (Visible only for unverified, need_docs, or rejected) */}
              {(sellerStatus === 'unverified' || sellerStatus === 'need_docs' || sellerStatus === 'rejected') && (
                <form onSubmit={handleKycSubmit} className="space-y-6 pt-4">
                
                {/* Section 1: NID Upload */}
                <div className="space-y-4 pt-2">
                  <h3 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#008080]" />
                    <span>1. National ID (NID) Upload (Mandatory)</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <KycFileUpload
                      label="NID Front Image"
                      required
                      value={nidFront}
                      onChange={setNidFront}
                      helperText="Clear photo or scan of NID front side"
                      aspectHint="JPG, PNG, JPEG (Max 5MB)"
                    />
                    <KycFileUpload
                      label="NID Back Image"
                      required
                      value={nidBack}
                      onChange={setNidBack}
                      helperText="Clear photo or scan of NID back side"
                      aspectHint="JPG, PNG, JPEG (Max 5MB)"
                    />
                  </div>
                </div>

                {/* Section 2: Trade License (Visible ONLY for Wholeseller & Importer) */}
                {showTradeLicenseField && (
                  <div className="space-y-4 pt-2">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#008080]" />
                        <span>2. Trade License Upload (Required for {businessType})</span>
                      </h3>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        Wholesaler / Importer Mandatory
                      </span>
                    </div>

                    <div>
                      <KycFileUpload
                        label="Government Trade License Document"
                        required
                        value={tradeLicense}
                        onChange={setTradeLicense}
                        helperText="Official Trade License or Incorporation Certificate"
                        aspectHint="JPG, PNG, JPEG (Max 5MB)"
                      />
                    </div>
                  </div>
                )}

                {/* Section: Own Photo Upload */}
                <div className="space-y-4 pt-2">
                  <h3 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2 flex items-center gap-2">
                    <Camera className="w-4 h-4 text-[#008080]" />
                    <span>{showTradeLicenseField ? '3' : '2'}. Own Photo Upload (Mandatory)</span>
                  </h3>

                  <div>
                    <KycFileUpload
                      label="Applicant Photograph (Selfie / Passport Size Photo)"
                      required
                      value={ownPhoto}
                      onChange={setOwnPhoto}
                      helperText="Recent clear front-facing photograph of the merchant"
                      aspectHint="JPG, PNG, JPEG (Max 5MB)"
                    />
                  </div>
                </div>

                {/* Section: Address Verification */}
                <div className="space-y-4 pt-2">
                  <h3 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#008080]" />
                    <span>{showTradeLicenseField ? '4' : '3'}. Present & Permanent Address</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Present Address <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        required
                        rows={3}
                        value={presentAddress}
                        onChange={(e) => setPresentAddress(e.target.value)}
                        placeholder="House / Road / Thana / District"
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Permanent Address <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        required
                        rows={3}
                        value={permanentAddress}
                        onChange={(e) => setPermanentAddress(e.target.value)}
                        placeholder="House / Road / Thana / District"
                        className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Action Submit Button */}
                <div className="pt-4 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={isSubmittingKyc}
                    className="w-full py-3.5 px-6 bg-[#008080] hover:bg-[#006666] text-white font-extrabold text-sm rounded-xl shadow-md shadow-[#008080]/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingKyc ? (
                      <span>Submitting KYC Verification Documents...</span>
                    ) : (
                      <>
                        <span>Submit KYC Verification</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>

              </form>
              )}

            </div>
          )}

          {/* My Profile View Page (Always Accessible) */}
          {activeTab === 'my_profile' && (
            <div className="space-y-6">
              {/* Header */}
              <div className="border-b border-slate-200 pb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 font-display flex items-center gap-2">
                    <User className="w-5 h-5 text-[#008080]" />
                    <span>My Profile</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Public seller storefront profile preview and account details.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="px-3.5 py-2 text-xs font-bold text-[#008080] bg-[#008080]/10 hover:bg-[#008080]/20 border border-[#008080]/30 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Edit Shop Profile</span>
                </button>
              </div>

              {/* Profile Card Container */}
              <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-2xs">
                {/* 1. Cover Photo Banner */}
                <div className="h-44 sm:h-56 w-full bg-linear-to-r from-[#008080] via-teal-700 to-slate-900 relative overflow-hidden">
                  {user?.cover_photo && user.cover_photo.trim() ? (
                    <img
                      src={user.cover_photo}
                      alt="Shop Cover Banner"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-linear-to-r from-[#008080]/90 to-slate-900/90 flex items-center justify-center">
                      <div className="text-center text-white/30 p-4">
                        <Store className="w-12 h-12 mx-auto" />
                        <span className="text-xs font-bold block mt-1">AR Market BD Verified Storefront</span>
                      </div>
                    </div>
                  )}
                  {/* Status Overlay Badge */}
                  <div className="absolute top-4 right-4">
                    <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-white/90 backdrop-blur-xs text-[#008080] shadow-sm flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-[#008080]" />
                      <span>{businessType} Merchant</span>
                    </span>
                  </div>
                </div>

                {/* Profile Header Content (Avatar Overlap & Basic Info) */}
                <div className="px-6 sm:px-8 pb-6 pt-0 relative">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-16 sm:-mt-20 mb-6">
                    {/* 2. Shop/Seller Profile Picture */}
                    <div className="relative shrink-0">
                      <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl border-4 border-white bg-slate-100 shadow-xl overflow-hidden flex items-center justify-center text-[#008080] font-black text-3xl">
                        {user?.avatar && user.avatar.trim() ? (
                          <img
                            src={user.avatar}
                            alt={user.store_name || user.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{(user?.store_name || user?.name || 'S').charAt(0)}</span>
                        )}
                      </div>
                      <div className="absolute bottom-2 right-2 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white shadow-2xs" title="Online & Active Seller" />
                    </div>

                    {/* Followers & Following Counters */}
                    <div className="flex items-center gap-6 bg-slate-50 border border-slate-200 px-5 py-3 rounded-2xl self-start sm:self-auto">
                      <div className="text-center">
                        <p className="text-base sm:text-lg font-black text-slate-900 font-mono">1.2k</p>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Followers</p>
                      </div>
                      <div className="w-px h-8 bg-slate-200" />
                      <div className="text-center">
                        <p className="text-base sm:text-lg font-black text-slate-900 font-mono">45</p>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Following</p>
                      </div>
                    </div>
                  </div>

                  {/* Title & Email & ID */}
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-2xl font-black text-slate-900 font-display flex items-center gap-2">
                        <span>{user?.store_name || user?.name || 'Seller Store'}</span>
                        <BadgeCheck className="w-5 h-5 text-[#008080]" />
                      </h3>
                      <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-500 flex-wrap">
                        <span className="flex items-center gap-1 font-medium">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          <span>{user?.email}</span>
                        </span>
                        <span>•</span>
                        <span className="font-mono font-bold text-[#008080] bg-[#008080]/10 px-2 py-0.5 rounded-md">
                          Shop ID: {shopId}
                        </span>
                        <span>•</span>
                        <span className="capitalize font-semibold text-slate-600">
                          {businessType} Portal
                        </span>
                      </div>
                    </div>

                    {/* 3. Profile Bio (Seller Summary / Description) */}
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Seller Bio & Description
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {user?.bio || user?.store_description || `Official verified ${businessType} seller on AR Market BD platform. Delivering high quality wholesale & retail items with fast dispatch across Bangladesh.`}
                      </p>
                    </div>

                    {/* Store Quick Metadata */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                      <div className="p-3.5 rounded-2xl bg-teal-50/60 border border-teal-100 flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-[#008080]/10 text-[#008080]">
                          <Store className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-500 uppercase">Verification</p>
                          <p className="text-xs font-bold text-[#008080]">KYC Verified Merchant</p>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-100 flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-amber-500/10 text-amber-700">
                          <Star className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-500 uppercase">Seller Rating</p>
                          <p className="text-xs font-bold text-amber-800">4.9 / 5.0 (280+ Reviews)</p>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-100 flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-blue-500/10 text-blue-700">
                          <ShoppingBag className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-500 uppercase">Active Catalog</p>
                          <p className="text-xs font-bold text-blue-800">18 Listed Products</p>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Shop Profile Settings View (Always Accessible) */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              {/* Clean Header */}
              <div className="border-b border-slate-200 pb-4">
                <h2 className="text-xl font-bold text-slate-900 font-display flex items-center gap-2">
                  <User className="w-5 h-5 text-[#008080]" />
                  <span>Shop Profile Settings</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Manage your store identity, logo icon, and shop cover banner visible to buyers.
                </p>
              </div>

              {/* Shop Profile Card Form */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-6">
                <form onSubmit={handleSaveProfile} className="space-y-6">
                  {/* 1. Shop Name Input */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Shop Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Store className="w-4 h-4 text-[#008080]" />
                      </div>
                      <input
                        type="text"
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        placeholder="Enter your official shop/store name"
                        className="w-full pl-10 pr-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-900 font-semibold"
                      />
                    </div>
                  </div>

                  {/* 2. Shop Logo / Avatar Upload */}
                  <div className="pt-2 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Shop Profile Picture / Logo
                    </label>
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      {/* Logo Preview */}
                      <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs relative group">
                        {shopLogo && shopLogo.trim() ? (
                          <img
                            src={shopLogo}
                            alt="Shop Logo"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-center p-2">
                            <Store className="w-7 h-7 text-[#008080]/60 mx-auto" />
                            <span className="text-[9px] font-bold text-slate-400 block mt-0.5">No Logo</span>
                          </div>
                        )}
                      </div>

                      {/* Upload File Control */}
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <label className="px-4 py-2 bg-[#008080]/10 hover:bg-[#008080]/20 text-[#008080] border border-[#008080]/30 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5">
                            <Camera className="w-3.5 h-3.5 text-[#008080]" />
                            <span>Upload Logo Image</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleLogoFileChange}
                              className="hidden"
                            />
                          </label>
                          {shopLogo && (
                            <button
                              type="button"
                              onClick={() => setShopLogo('')}
                              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Recommended: Square image 400x400px (PNG, JPG, WebP max 5MB).
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 3. Shop Cover Photo / Banner Upload */}
                  <div className="pt-4 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Shop Cover Photo / Banner
                    </label>
                    <div className="space-y-3">
                      {/* Banner Preview */}
                      <div className="w-full h-32 sm:h-40 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shadow-2xs relative group">
                        {shopCover && shopCover.trim() ? (
                          <img
                            src={shopCover}
                            alt="Shop Cover Banner"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-center p-4">
                            <ImageIcon className="w-8 h-8 text-[#008080]/60 mx-auto" />
                            <span className="text-xs font-bold text-slate-400 block mt-1">
                              No Cover Banner Uploaded
                            </span>
                            <span className="text-[10px] text-slate-400 block">
                              Add a banner to personalize your shop page
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Cover Photo Upload Button */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="px-4 py-2 bg-[#008080]/10 hover:bg-[#008080]/20 text-[#008080] border border-[#008080]/30 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-[#008080]" />
                          <span>Upload Cover Banner</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleCoverFileChange}
                            className="hidden"
                          />
                        </label>

                        {shopCover && (
                          <button
                            type="button"
                            onClick={() => setShopCover('')}
                            className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Remove Cover Banner</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Recommended: High-resolution landscape banner 1200x400px (PNG, JPG, WebP max 10MB).
                      </p>
                    </div>
                  </div>

                  {/* 4. Shop Bio / Store Description */}
                  <div className="pt-4 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Shop Bio / Description
                    </label>
                    <textarea
                      rows={3}
                      value={shopBio}
                      onChange={(e) => setShopBio(e.target.value)}
                      placeholder="Write a short bio or store description for your buyers..."
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-800 font-medium leading-relaxed resize-y"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Brief summary about your store identity, specialties, or brand description shown on your profile.
                    </p>
                  </div>

                  {/* 5. Action Buttons */}
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                    <button
                      type="submit"
                      disabled={isSavingProfile}
                      className="px-6 py-2.5 text-xs font-extrabold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md shadow-[#008080]/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {isSavingProfile ? (
                        <span>Saving Profile Changes...</span>
                      ) : (
                        <span>Save Profile Changes</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Security Settings View (Always Accessible) */}
          {activeTab === 'security' && (
            <div className="space-y-6">
              {/* Clean Header */}
              <div className="border-b border-slate-200 pb-4">
                <h2 className="text-xl font-bold text-slate-900 font-display flex items-center gap-2">
                  <Settings className="w-5 h-5 text-[#008080]" />
                  <span>Security Settings</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Manage your seller account login credentials, password, and email address safely.
                </p>
              </div>

              {/* Note Alert Box */}
              <div className="p-4 rounded-2xl bg-teal-50/80 border border-teal-200/80 flex items-start gap-3 shadow-2xs">
                <div className="p-2 rounded-xl bg-[#008080]/10 text-[#008080] shrink-0 mt-0.5">
                  <Key className="w-4 h-4" />
                </div>
                <div className="text-xs text-slate-700 leading-relaxed">
                  <p className="font-bold text-slate-900 mb-0.5">Seller Credentials Note:</p>
                  <p>You can update your account email and password at any time.</p>
                </div>
              </div>

              {/* Password & Security Form Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-5">
                <form onSubmit={handleUpdateSecurity} className="space-y-5">
                  {/* Seller Email Input */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Seller Email Address <span className="text-slate-400 font-normal">(Can be changed anytime)</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        type="email"
                        required
                        value={securityEmail}
                        onChange={(e) => setSecurityEmail(e.target.value)}
                        placeholder="Enter seller email address"
                        className="w-full pl-10 pr-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-800 font-medium"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                    {/* Current Password */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Current Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showCurrentPassword ? 'text' : 'password'}
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="Enter current password"
                          className="w-full pl-3.5 pr-10 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-800 font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* New Password */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        New Password <span className="text-slate-400 font-normal">(Optional)</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Min. 8 characters"
                          className="w-full pl-3.5 pr-10 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-800 font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Confirm New Password */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="Confirm new password"
                          className="w-full pl-3.5 pr-10 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-800 font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Form Action Buttons */}
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={handleCancelSecurity}
                      className="px-5 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isUpdatingSecurity}
                      className="px-6 py-2.5 text-xs font-extrabold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md shadow-[#008080]/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {isUpdatingSecurity ? (
                        <span>Updating Credentials...</span>
                      ) : (
                        <span>Update Password & Email</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* 1. Dashboard View (Unlocked) */}
          {activeTab === 'dashboard' && isApproved && (
            <div className="space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 font-display">Sales & Revenue Overview</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live database statistics calculated exclusively from confirmed and delivered orders.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    fetchOverviewStats(true);
                    fetchSellerOrders(false);
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${overviewStats.isLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh Stats</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl bg-teal-50 border border-teal-100 transition-all">
                  <span className="text-xs text-teal-700 font-bold">Total Sales</span>
                  <p className="text-2xl font-extrabold text-[#008080] mt-1 font-mono">
                    ৳ {overviewStats.totalSales.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-[11px] text-teal-700/80 mt-1 font-medium">
                    {overviewStats.totalOrders > 0
                      ? `From ${overviewStats.totalOrders} active order${overviewStats.totalOrders > 1 ? 's' : ''}`
                      : '৳ 0 Total Sales'}
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 transition-all">
                  <span className="text-xs text-slate-600 font-bold">Total Orders</span>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1 font-mono">
                    {overviewStats.totalOrders} {overviewStats.totalOrders === 1 ? 'Order' : 'Orders'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    {overviewStats.totalOrders > 0
                      ? `${overviewStats.deliveredOrdersCount || 0} Delivered, ${overviewStats.confirmedOrdersCount || 0} In Pipeline`
                      : '0 Orders in Database'}
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-100 transition-all">
                  <span className="text-xs text-emerald-700 font-bold">Net Revenue</span>
                  <p className="text-2xl font-extrabold text-emerald-800 mt-1 font-mono">
                    ৳ {overviewStats.netRevenue.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 mt-1 font-medium">
                    {overviewStats.totalOrders > 0
                      ? 'Net seller earnings after platform fee'
                      : '৳ 0 Net Revenue'}
                  </p>
                </div>
              </div>

              {/* Real-time Order Summary / Activity */}
              {overviewStats.totalOrders === 0 ? (
                <div className="bg-white p-8 rounded-2xl border border-dashed border-slate-200 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
                    <ShoppingBag className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">No Confirmed Orders Yet</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    When customers place orders and confirm them via IVR call, your live sales and revenue will update here automatically.
                  </p>
                </div>
              ) : (
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-[#008080]" />
                      <span>Recent Confirmed & Delivered Activity</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-bold text-[#008080] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <span>Manage All Orders ({overviewStats.totalOrders})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {(overviewStats.recentOrders.length > 0 ? overviewStats.recentOrders : sellerOrders.slice(0, 5)).map((ro: any) => (
                      <div key={ro.orderId || ro.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold text-[#008080] bg-[#008080]/10 px-2 py-0.5 rounded text-[11px]">
                            {ro.orderId || ro.id}
                          </span>
                          <span className="font-medium text-slate-800">
                            {ro.buyerName || ro.buyer_name || 'Customer'}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {ro.date || ro.created_at ? new Date(ro.date || ro.created_at).toLocaleDateString() : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold text-slate-900">
                            ৳{Number(ro.amount || ro.total_amount || 0).toLocaleString()}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            (ro.status === 'delivered' || ro.status === 'completed')
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}>
                            {(ro.status || 'confirmed').replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. Product Management View (Unlocked) */}
          {activeTab === 'products' && isApproved && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 font-display">Product Catalog</h2>
                  <p className="text-xs text-slate-500">Manage your product catalog, stock counts, and list new products.</p>
                </div>
                <button
                  onClick={() => {
                    if (onNavigatePage) {
                      const bType = (businessType || '').toLowerCase();
                      const path = bType.includes('wholesal') 
                        ? '/wholesaler/products/add-new' 
                        : bType.includes('import') 
                        ? '/importer/products/add-new' 
                        : '/retailer/products/add-new';
                      onNavigatePage('seller-add-product', path);
                    } else {
                      onShowToast('Routing system not fully linked.');
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4.5 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer select-none"
                >
                  <span className="text-sm">+</span>
                  <span>Add New Product</span>
                </button>
              </div>

              {isLoadingProducts ? (
                <div className="space-y-3 py-6">
                  <div className="h-10 bg-slate-100 animate-pulse rounded-lg w-full"></div>
                  <div className="h-16 bg-slate-50 animate-pulse rounded-xl w-full"></div>
                  <div className="h-16 bg-slate-50 animate-pulse rounded-xl w-full"></div>
                </div>
              ) : sellerProducts.length === 0 ? (
                <div className="text-center py-12 px-4 border border-dashed border-slate-200 rounded-2xl bg-white space-y-4">
                  <div className="w-12 h-12 bg-teal-50 text-[#008080] flex items-center justify-center rounded-2xl mx-auto">
                    <Package className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-bold text-slate-950 text-sm">No products found</h3>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto">You haven't listed any retail products yet. Click the button above to add your first product.</p>
                  </div>
                  <button
                    onClick={() => onNavigatePage?.('seller-add-product', '/retailer/products/add-new')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#008080] hover:underline"
                  >
                    Add your first product &rarr;
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="py-3 px-4">Product Details</th>
                          <th className="py-3 px-4">SKU / Code</th>
                          <th className="py-3 px-4">Category</th>
                          <th className="py-3 px-4 text-right">Price</th>
                          <th className="py-3 px-4 text-center">Stock</th>
                          <th className="py-3 px-4 text-center">Weight</th>
                          <th className="py-3 px-4 text-center">Badges</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                        {sellerProducts.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-3.5 px-4 flex items-center gap-3">
                              <img
                                src={p.image_url || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=80&q=80'}
                                alt={p.title}
                                className="w-10 h-10 rounded-lg object-cover bg-slate-100 border border-slate-200"
                              />
                              <div className="min-w-0">
                                <h4 className="font-bold text-slate-900 truncate max-w-[200px]" title={p.title}>
                                  {p.title}
                                </h4>
                                <span className="text-[10px] text-slate-400 capitalize">{p.status || 'active'}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500">
                              {p.sku || `SKU-${p.id.slice(-6).toUpperCase()}`}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">
                              {p.category}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="font-mono tabular-nums text-slate-900">৳{p.price}</div>
                              {p.old_price && (
                                <div className="font-mono tabular-nums text-[10px] text-slate-400 line-through">৳{p.old_price}</div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  p.stock <= 5
                                    ? 'bg-rose-50 text-rose-600 border border-rose-100'
                                    : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                                }`}
                              >
                                {p.stock} units
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center text-slate-500">
                              {p.weight_kg ? `${p.weight_kg} kg` : '0.5 kg'}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <div className="flex flex-wrap justify-center gap-1">
                                {p.badge && (
                                  <span className="inline-flex px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-[#008080] text-white shadow-2xs">
                                    {p.badge}
                                  </span>
                                )}
                                {p.is_featured && (
                                  <span className="inline-flex px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-amber-500 text-white shadow-2xs">
                                    FEATURED
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="p-3 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-400 font-bold text-center">
                    Displaying {sellerProducts.length} premium products listed in your seller account.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. Order Management View (Unlocked) */}
          {activeTab === 'orders' && isApproved && (
            <div className="space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2">
                    <ShoppingBag className="w-5 h-5 text-[#008080]" />
                    Confirmed Customer Orders
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Retail orders appear here automatically once confirmed via IVR call. Manage step-by-step dispatch below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fetchSellerOrders(true)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loadingOrders ? 'animate-spin' : ''}`} />
                  <span>Refresh Orders</span>
                </button>
              </div>

              {/* 1. Stat Cards: Total Orders, Delivered, Cancel */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* a) Total Orders Card */}
                <div
                  onClick={() => setOrderFilterTab('all')}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-xs hover:shadow-sm ${
                    orderFilterTab === 'all'
                      ? 'bg-teal-50/50 border-[#008080] ring-2 ring-[#008080]/15'
                      : 'bg-white border-slate-200 hover:border-teal-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">Total Orders</p>
                      <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display mt-1">
                        {totalOrdersCount}
                      </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-[#008080]/10 text-[#008080] flex items-center justify-center shadow-2xs">
                      <ShoppingBag className="w-6 h-6" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-3 text-[11px] font-medium text-slate-500">
                    <span>All shop customer orders</span>
                    {orderFilterTab === 'all' && (
                      <span className="text-[#008080] font-bold">Active filter</span>
                    )}
                  </div>
                </div>

                {/* b) Delivered Card */}
                <div
                  onClick={() => setOrderFilterTab(orderFilterTab === 'delivered' ? 'all' : 'delivered')}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-xs hover:shadow-sm ${
                    orderFilterTab === 'delivered'
                      ? 'bg-emerald-50/50 border-emerald-500 ring-2 ring-emerald-500/15'
                      : 'bg-white border-slate-200 hover:border-emerald-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">Delivered</p>
                      <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 font-display mt-1">
                        {deliveredOrdersCount}
                      </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-2xs border border-emerald-100">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-3 text-[11px] font-medium text-emerald-700/80">
                    <span>Successfully fulfilled</span>
                    {orderFilterTab === 'delivered' && (
                      <span className="font-bold">Active filter (click to reset)</span>
                    )}
                  </div>
                </div>

                {/* c) Cancel Card */}
                <div
                  onClick={() => setOrderFilterTab(orderFilterTab === 'cancel' ? 'all' : 'cancel')}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-xs hover:shadow-sm ${
                    orderFilterTab === 'cancel'
                      ? 'bg-rose-50/50 border-rose-500 ring-2 ring-rose-500/15'
                      : 'bg-white border-slate-200 hover:border-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">Cancel</p>
                      <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 font-display mt-1">
                        {cancelledOrdersCount}
                      </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shadow-2xs border border-rose-100">
                      <XCircle className="w-6 h-6" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-3 text-[11px] font-medium text-rose-600/80">
                    <span>Cancelled customer orders</span>
                    {orderFilterTab === 'cancel' && (
                      <span className="font-bold">Active filter (click to reset)</span>
                    )}
                  </div>
                </div>
              </div>

              {orderFilterTab !== 'all' && (
                <div className="flex items-center justify-between bg-teal-50/60 border border-teal-200/80 px-4 py-2.5 rounded-xl text-xs">
                  <span className="text-slate-700 font-medium">
                    Filtered by: <span className="font-extrabold text-[#008080] uppercase">{orderFilterTab}</span> ({displayedOrders.length} orders)
                  </span>
                  <button
                    type="button"
                    onClick={() => setOrderFilterTab('all')}
                    className="text-[#008080] font-bold hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                </div>
              )}

              {loadingOrders ? (
                <div className="py-16 text-center">
                  <div className="w-8 h-8 border-3 border-[#008080] border-t-transparent rounded-full animate-spin mx-auto"></div>
                  <p className="text-xs text-slate-500 mt-2">Loading orders...</p>
                </div>
              ) : sellerOrders.length === 0 ? (
                <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                    <Clock className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">No Confirmed Orders Yet</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Pending retail orders are held in the IVR Confirmation queue. Once customers confirm via phone call, they will appear here instantly.
                  </p>
                </div>
              ) : displayedOrders.length === 0 ? (
                <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
                      orderFilterTab === 'cancel'
                        ? 'bg-rose-50 text-rose-600'
                        : orderFilterTab === 'delivered'
                        ? 'bg-emerald-50 text-emerald-600'
                        : 'bg-slate-50 text-slate-500'
                    }`}
                  >
                    {orderFilterTab === 'cancel' ? (
                      <XCircle className="w-6 h-6" />
                    ) : orderFilterTab === 'delivered' ? (
                      <CheckCircle2 className="w-6 h-6" />
                    ) : (
                      <Clock className="w-6 h-6" />
                    )}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    {orderFilterTab === 'cancel'
                      ? 'No Cancelled Orders'
                      : orderFilterTab === 'delivered'
                      ? 'No Delivered Orders'
                      : 'No Orders Found'}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {orderFilterTab === 'cancel'
                      ? 'There are currently no cancelled orders for your seller account. All orders are active or fulfilled.'
                      : orderFilterTab === 'delivered'
                      ? 'Fulfilled customer orders will appear here once marked as delivered.'
                      : 'No orders match the selected filter.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Bulk Action & Multi-Select Controller Bar */}
                  {(() => {
                    const selectedOrders = displayedOrders.filter((o) => selectedOrderIds.includes(o.id));
                    const uniqueStatuses = Array.from(new Set(selectedOrders.map((o) => o.status)));
                    const hasMixedStatuses = uniqueStatuses.length > 1;
                    const commonStatus = uniqueStatuses.length === 1 ? uniqueStatuses[0] : null;

                    let bulkNextStep: { status: string; label: string; colorClass: string; icon: any } | null = null;
                    if (commonStatus && selectedOrders.length > 0) {
                      const allImport = selectedOrders.every(
                        (o) =>
                          o.order_segment === 'import' ||
                          o.items?.some((i: any) => i.segment === 'import' || i.originCountry || i.import_cost)
                      );
                      const anyImport = selectedOrders.some(
                        (o) =>
                          o.order_segment === 'import' ||
                          o.items?.some((i: any) => i.segment === 'import' || i.originCountry || i.import_cost)
                      );

                      if (allImport) {
                        if (commonStatus === 'confirmed' || commonStatus === 'processing') {
                          bulkNextStep = { status: 'import_processing', label: '1. Start Import Processing', colorClass: 'bg-sky-600 hover:bg-sky-700', icon: Globe };
                        } else if (commonStatus === 'import_processing') {
                          bulkNextStep = { status: 'packing', label: '2. Mark as Packing', colorClass: 'bg-amber-600 hover:bg-amber-700', icon: Package };
                        } else if (commonStatus === 'packing') {
                          bulkNextStep = { status: 'awaiting_bangladesh_shipment', label: '3. Awaiting BD Shipment', colorClass: 'bg-indigo-600 hover:bg-indigo-700', icon: Truck };
                        } else if (commonStatus === 'awaiting_bangladesh_shipment') {
                          bulkNextStep = { status: 'ready_for_bangladesh_delivery', label: '4. Ready for BD Delivery', colorClass: 'bg-[#008080] hover:bg-[#006666]', icon: Truck };
                        } else if (commonStatus === 'ready_for_bangladesh_delivery') {
                          bulkNextStep = { status: 'shipped', label: '5. Mark as Shipped', colorClass: 'bg-purple-600 hover:bg-purple-700', icon: CheckCircle2 };
                        }
                      } else if (!anyImport) {
                        if (commonStatus === 'confirmed' || commonStatus === 'processing') {
                          bulkNextStep = { status: 'packing', label: 'Mark as Packing', colorClass: 'bg-amber-600 hover:bg-amber-700', icon: Package };
                        } else if (commonStatus === 'packing') {
                          bulkNextStep = { status: 'ready_for_shipment', label: 'Ready For Shipment', colorClass: 'bg-indigo-600 hover:bg-indigo-700', icon: Truck };
                        } else if (commonStatus === 'ready_for_shipment') {
                          bulkNextStep = { status: 'shipped', label: 'Mark as Shipped', colorClass: 'bg-[#008080] hover:bg-[#006666]', icon: CheckCircle2 };
                        }
                      }
                    }

                    const allSelected = displayedOrders.length > 0 && displayedOrders.every((o) => selectedOrderIds.includes(o.id));

                    return (
                      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between flex-wrap gap-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={handleSelectAllOrders}
                            className="flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-[#008080] transition-colors cursor-pointer"
                          >
                            {allSelected ? (
                              <CheckSquare className="w-5 h-5 text-[#008080]" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-400" />
                            )}
                            <span>
                              {selectedOrderIds.length === 0
                                ? `Select All (${displayedOrders.length})`
                                : allSelected
                                ? 'Deselect All'
                                : `Selected ${selectedOrderIds.length} of ${displayedOrders.length}`}
                            </span>
                          </button>
                          {selectedOrderIds.length > 0 && (
                            <span className="text-[11px] font-semibold bg-teal-50 text-[#008080] border border-teal-200 px-2.5 py-0.5 rounded-full">
                              {selectedOrderIds.length} selected
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {selectedOrderIds.length > 0 && (
                            <>
                              {hasMixedStatuses ? (
                                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl text-xs font-semibold">
                                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                                  <span>
                                    Mixed status selection ({uniqueStatuses.map((s) => s.replace(/_/g, ' ')).join(', ')}). Select identical status orders for bulk update.
                                  </span>
                                </div>
                              ) : bulkNextStep ? (
                                <button
                                  type="button"
                                  disabled={isBulkUpdating}
                                  onClick={() => handleBulkUpdateOrderStatus(bulkNextStep!.status)}
                                  className={`px-4 py-2 ${bulkNextStep.colorClass} disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95`}
                                >
                                  {isBulkUpdating ? (
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <bulkNextStep.icon className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {bulkNextStep.label} ({selectedOrderIds.length})
                                  </span>
                                </button>
                              ) : (
                                <div className="text-xs text-slate-500 italic bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                                  Selected orders are at final status or cannot be updated further.
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => setSelectedOrderIds([])}
                                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl font-medium transition-colors cursor-pointer"
                              >
                                Clear Selection
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {displayedOrders.map((order) => {
                    const status = order.status;
                    const isImportOrder =
                      order.order_segment === 'import' ||
                      order.items?.some((i: any) => i.segment === 'import' || i.originCountry || i.import_cost);
                    const isWholesaleOrder =
                      !isImportOrder &&
                      (order.order_segment === 'wholesale' || order.items?.some((i: any) => i.segment === 'wholesale'));
                    const isShippedOrBeyond = ['shipped', 'delivered', 'completed', 'cancelled'].includes(status);
                    const isSelected = selectedOrderIds.includes(order.id);

                    // Import step flags
                    const isImportConfirmed = isImportOrder && (status === 'confirmed' || status === 'processing');
                    const isImportProcessing = isImportOrder && status === 'import_processing';
                    const isImportPacking = isImportOrder && status === 'packing';
                    const isImportAwaitingShipment = isImportOrder && status === 'awaiting_bangladesh_shipment';
                    const isImportReadyDelivery = isImportOrder && status === 'ready_for_bangladesh_delivery';

                    // Retail / Wholesale step flags
                    const isConfirmed = !isImportOrder && (status === 'confirmed' || status === 'processing');
                    const isPacking = !isImportOrder && status === 'packing';
                    const isReady = !isImportOrder && status === 'ready_for_shipment';
                    const isUpdatingThis = updatingOrderId === order.id;

                    return (
                      <div
                        key={order.id}
                        className={`bg-white p-5 rounded-2xl border transition-all shadow-xs space-y-4 ${
                          isSelected ? 'border-[#008080] ring-2 ring-[#008080]/10 bg-teal-50/10' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
                          <div className="flex items-center gap-2.5">
                            {/* Multi-Select Checkbox */}
                            <button
                              type="button"
                              onClick={() => handleToggleSelectOrder(order.id)}
                              className="p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                              title={isSelected ? 'Deselect order' : 'Select order'}
                            >
                              {isSelected ? (
                                <CheckSquare className="w-5 h-5 text-[#008080]" />
                              ) : (
                                <Square className="w-5 h-5 text-slate-400 hover:text-slate-600" />
                              )}
                            </button>

                            <span className="font-mono font-bold text-sm text-[#008080] bg-[#008080]/10 px-2.5 py-1 rounded-lg">
                              {order.id}
                            </span>
                            {isImportOrder && (
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1">
                                <Globe className="w-3 h-3" />
                                <span>Import Order</span>
                              </span>
                            )}
                            {isWholesaleOrder && (
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                                <Store className="w-3 h-3" />
                                <span>Wholesale Order</span>
                              </span>
                            )}
                            <span className="text-xs text-slate-500 flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {new Date(order.created_at).toLocaleString()}
                            </span>
                          </div>

                          <div className="flex items-center gap-2.5">
                            {/* View Invoice Button */}
                            <button
                              type="button"
                              onClick={() => setSelectedInvoiceOrder(order)}
                              className="px-3 py-1.5 bg-[#008080]/10 hover:bg-[#008080]/20 text-[#008080] font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1.5 border border-[#008080]/30 hover:border-[#008080]/50 active:scale-95 shadow-2xs"
                              title="View, Print & Download Invoice"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#008080]" />
                              <span>View Invoice</span>
                            </button>

                            <span
                              className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${
                                status === 'confirmed'
                                  ? 'bg-blue-100 text-blue-700'
                                  : status === 'import_processing'
                                  ? 'bg-sky-100 text-sky-800 border border-sky-300'
                                  : status === 'packing'
                                  ? 'bg-amber-100 text-amber-800'
                                  : status === 'awaiting_bangladesh_shipment'
                                  ? 'bg-indigo-100 text-indigo-700'
                                  : status === 'ready_for_bangladesh_delivery' || status === 'ready_for_shipment'
                                  ? 'bg-teal-100 text-[#008080] border border-teal-300 font-black animate-pulse'
                                  : status === 'shipped'
                                  ? 'bg-purple-100 text-purple-700'
                                  : status === 'delivered' || status === 'completed'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {status.replace(/_/g, ' ')}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div>
                            <p className="text-slate-400 font-semibold mb-0.5">Customer Details</p>
                            <p className="font-bold text-slate-800 text-sm">{order.buyer_name}</p>
                            <p className="text-slate-600">{order.buyer_phone}</p>
                            <p className="text-slate-500 mt-1">{order.buyer_address}, {order.buyer_district}</p>
                          </div>
                          <div>
                            <p className="text-slate-400 font-semibold mb-0.5">Order Items & Total</p>
                            <div className="flex items-start gap-3 mt-1">
                              {/* Product Image(s) side-by-side with Order Items & Total */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                {(order.items || []).slice(0, 3).map((item: any, idx: number) => {
                                  const itemImg = item.image || item.image_url || getProductImage(item.product_id);
                                  return (
                                    <div
                                      key={idx}
                                      className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 shrink-0 overflow-hidden flex items-center justify-center relative shadow-2xs group"
                                      title={`${item.title || 'Product'} (Qty: ${item.quantity || item.qty || 1})`}
                                    >
                                      <Package className="w-5 h-5 text-slate-300 absolute inset-auto" />
                                      {itemImg ? (
                                        <img
                                          src={itemImg}
                                          alt={item.title || 'Product'}
                                          className="w-full h-full object-cover relative z-1"
                                          onError={(e) => {
                                            (e.target as HTMLElement).style.display = 'none';
                                          }}
                                        />
                                      ) : null}
                                      {(item.quantity > 1 || item.qty > 1) && (
                                        <span className="absolute bottom-0 right-0 bg-[#008080] text-white text-[9px] font-extrabold px-1 rounded-tl z-2 leading-none py-0.5">
                                          x{item.quantity || item.qty}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                                {(order.items?.length || 0) > 3 && (
                                  <div className="w-12 h-12 rounded-lg bg-teal-50 border border-teal-200 shrink-0 flex items-center justify-center text-[11px] font-bold text-[#008080]">
                                    +{(order.items?.length || 0) - 3}
                                  </div>
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-slate-900 text-sm">৳{Number(order.total_amount).toLocaleString()}</p>
                                <p className="text-slate-500 mt-0.5">{order.payment_method}</p>
                                <p className="text-xs font-semibold text-slate-600 mt-1 line-clamp-1" title={(order.items || []).map((i: any) => i.title).filter(Boolean).join(', ')}>
                                  Items: {order.items?.length || 0} product(s)
                                  {(order.items || []).length > 0 && ` (${(order.items || []).map((i: any) => i.title).filter(Boolean).join(', ')})`}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Order Action Buttons */}
                        <div className="pt-3 border-t border-slate-100 flex items-center justify-end flex-wrap gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            {/* IMPORT ORDERS STEP-BY-STEP PROGRESSION */}
                            {isImportConfirmed && (
                              <button
                                type="button"
                                disabled={isUpdatingThis}
                                onClick={() => handleUpdateOrderStatus(order.id, 'import_processing')}
                                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                {isUpdatingThis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                                <span>1. Start Import Processing</span>
                              </button>
                            )}

                            {isImportProcessing && (
                              <button
                                type="button"
                                disabled={isUpdatingThis}
                                onClick={() => handleUpdateOrderStatus(order.id, 'packing')}
                                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                {isUpdatingThis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Package className="w-3.5 h-3.5" />}
                                <span>2. Mark as Packing</span>
                              </button>
                            )}

                            {isImportPacking && (
                              <button
                                type="button"
                                disabled={isUpdatingThis}
                                onClick={() => handleUpdateOrderStatus(order.id, 'awaiting_bangladesh_shipment')}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                {isUpdatingThis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Truck className="w-3.5 h-3.5" />}
                                <span>3. Awaiting Bangladesh Shipment</span>
                              </button>
                            )}

                            {isImportAwaitingShipment && (
                              <button
                                type="button"
                                disabled={isUpdatingThis}
                                onClick={() => handleUpdateOrderStatus(order.id, 'ready_for_bangladesh_delivery')}
                                className="px-4 py-2 bg-[#008080] hover:bg-[#006666] disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                {isUpdatingThis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Truck className="w-3.5 h-3.5" />}
                                <span>4. Ready for BD Delivery</span>
                              </button>
                            )}

                            {isImportReadyDelivery && (
                              <button
                                type="button"
                                disabled={isUpdatingThis}
                                onClick={() => handleUpdateOrderStatus(order.id, 'shipped')}
                                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                {isUpdatingThis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                                <span>5. Mark as Shipped</span>
                              </button>
                            )}

                            {/* RETAIL & WHOLESALE STEP-BY-STEP PROGRESSION */}
                            {isConfirmed && (
                              <button
                                type="button"
                                disabled={isUpdatingThis}
                                onClick={() => handleUpdateOrderStatus(order.id, 'packing')}
                                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                {isUpdatingThis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Package className="w-3.5 h-3.5" />}
                                <span>1. Mark as Packing</span>
                              </button>
                            )}

                            {isPacking && (
                              <button
                                type="button"
                                disabled={isUpdatingThis}
                                onClick={() => handleUpdateOrderStatus(order.id, 'ready_for_shipment')}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                {isUpdatingThis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Truck className="w-3.5 h-3.5" />}
                                <span>2. Ready For Shipment</span>
                              </button>
                            )}

                            {isReady && (
                              <button
                                type="button"
                                disabled={isUpdatingThis}
                                onClick={() => handleUpdateOrderStatus(order.id, 'shipped')}
                                className="px-4 py-2 bg-[#008080] hover:bg-[#006666] disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                {isUpdatingThis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                                <span>3. Mark as Shipped</span>
                              </button>
                            )}

                            {/* FINAL STATUSES & SELLER PERMISSION LOCK */}
                            {status === 'delivered' || status === 'completed' ? (
                              <span className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-xs rounded-xl flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Delivered: Order fulfilled & closed</span>
                              </span>
                            ) : status === 'cancelled' ? (
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-xs rounded-xl flex items-center gap-1.5">
                                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                                  <span>Cancelled: Order voided</span>
                                </span>
                                {order.cancellation_reason && (
                                  <span className="text-[11px] text-rose-600 bg-rose-50/50 px-2.5 py-1 rounded-lg border border-rose-100 font-medium">
                                    Reason: {order.cancellation_reason}
                                  </span>
                                )}
                              </div>
                            ) : isShippedOrBeyond ? (
                              <span className="px-3 py-1.5 bg-slate-100 text-slate-600 font-semibold text-xs rounded-xl flex items-center gap-1.5">
                                <Lock className="w-3.5 h-3.5 text-slate-500" />
                                <span>Locked: Managed by Admin after shipment</span>
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. Notifications View */}
          {activeTab === 'notifications_tab' && isApproved && (
            <div className="space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2">
                    <Bell className="w-5 h-5 text-[#008080]" />
                    Real-time Notifications & Alerts
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live notifications for verified retail orders, customer confirmations, and store activity.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchSellerNotifications}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Refresh</span>
                </button>
              </div>

              {notifications.length === 0 ? (
                <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
                    <Bell className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">No Notifications</h3>
                  <p className="text-xs text-slate-500">You are all caught up with your latest store notifications.</p>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100 shadow-xs">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="p-4 hover:bg-slate-50/80 transition-colors flex items-start justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="p-2.5 rounded-xl bg-teal-50 text-[#008080] mt-0.5 shrink-0">
                          <Bell className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-slate-900">{n.title}</h4>
                            {!n.read && (
                              <span className="text-[10px] bg-rose-100 text-rose-700 font-bold px-1.5 py-0.2 rounded-full">
                                New
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">{n.time}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. Earnings & Withdraw View */}
          {activeTab === 'earnings' && isApproved && (
            <div className="space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2">
                    <DollarSign className="w-5 h-5 text-[#008080]" />
                    Earnings & Payout Overview
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Real-time database financial balance based on confirmed and delivered customer orders.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    fetchOverviewStats(true);
                  }}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${overviewStats.isLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl bg-teal-50 border border-teal-100">
                  <span className="text-xs text-teal-700 font-bold">Total Sales</span>
                  <p className="text-2xl font-extrabold text-[#008080] mt-1 font-mono">
                    ৳ {overviewStats.totalSales.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-[11px] text-teal-700/80 mt-1 font-medium">
                    Gross order volume
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-100">
                  <span className="text-xs text-emerald-700 font-bold">Net Revenue</span>
                  <p className="text-2xl font-extrabold text-emerald-800 mt-1 font-mono">
                    ৳ {overviewStats.netRevenue.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 mt-1 font-medium">
                    Net seller earnings
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-xs text-slate-600 font-bold">Delivered Orders</span>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1 font-mono">
                    {overviewStats.deliveredOrdersCount || 0} Delivered
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    {overviewStats.confirmedOrdersCount || 0} in active transit
                  </p>
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">Withdrawal Request</h3>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-50 text-[#008080]">
                    Real-time Balance: ৳ {overviewStats.netRevenue.toLocaleString()}
                  </span>
                </div>
                {overviewStats.netRevenue <= 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    No completed order balance available for withdrawal yet. Once orders are delivered to customers, your balance will unlock for payout.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600">
                      Your store has an available net balance of <span className="font-bold text-[#008080]">৳ {overviewStats.netRevenue.toLocaleString()}</span>. Automatic bi-weekly disbursements are transferred directly to your verified bank or mobile financial services (MFS) account.
                    </p>
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Auto-Payout Status:</span>
                      <span className="font-bold text-emerald-600">Eligible on next settlement cycle</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Fallback view for other unlocked tabs */}
          {activeTab !== 'kyc' && activeTab !== 'security' && activeTab !== 'profile' && activeTab !== 'my_profile' && activeTab !== 'dashboard' && activeTab !== 'products' && activeTab !== 'orders' && activeTab !== 'notifications_tab' && activeTab !== 'earnings' && isApproved && (
            <div className="space-y-4 py-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#008080]/10 text-[#008080] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 font-display capitalize">
                {activeTab.replace('_', ' ')}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Module fully active and unlocked for verified {businessType} merchant account.
              </p>
            </div>
          )}

        </main>

      </div>

      {/* 100% EXACT REPLICA INVOICE MODAL (PRINT & PDF DOWNLOAD) */}
      {selectedInvoiceOrder && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 z-50 overflow-y-auto print:static print:inset-auto print:p-0 print:m-0 print:bg-transparent print:overflow-visible print:block">
          <div className="relative max-w-4xl w-full my-auto print:max-w-none print:w-full print:m-0 print:p-0">
            <button
              onClick={() => setSelectedInvoiceOrder(null)}
              className="absolute -top-10 right-0 sm:right-2 text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer print-hide z-50 flex items-center gap-1"
            >
              <span>✕ Close Invoice</span>
            </button>
            <InvoiceView
              order={{
                ...selectedInvoiceOrder,
                id: selectedInvoiceOrder.id,
                created_at: selectedInvoiceOrder.created_at || selectedInvoiceOrder.date,
                buyer_name: selectedInvoiceOrder.buyer_name || 'Valued Customer',
                buyer_phone: selectedInvoiceOrder.buyer_phone || '01XXXXXXXXX',
                buyer_email: selectedInvoiceOrder.buyer_email || '',
                delivery_address:
                  selectedInvoiceOrder.buyer_address ||
                  selectedInvoiceOrder.delivery_address ||
                  'Customer Delivery Address',
                district:
                  selectedInvoiceOrder.buyer_district ||
                  selectedInvoiceOrder.district ||
                  'Dhaka',
                payment_method:
                  selectedInvoiceOrder.payment_method ||
                  selectedInvoiceOrder.paymentMethod ||
                  selectedInvoiceOrder.payment_gateway ||
                  'Cash on Delivery',
                payment_gateway:
                  selectedInvoiceOrder.payment_gateway ||
                  selectedInvoiceOrder.paymentGateway ||
                  selectedInvoiceOrder.payment_method ||
                  selectedInvoiceOrder.paymentMethod,
                transaction_id:
                  selectedInvoiceOrder.transaction_id ||
                  selectedInvoiceOrder.transactionId ||
                  selectedInvoiceOrder.trx_id,
                sender_number:
                  selectedInvoiceOrder.sender_number ||
                  selectedInvoiceOrder.senderNumber,
                grand_total:
                  selectedInvoiceOrder.total_amount ||
                  selectedInvoiceOrder.grand_total,
                subtotal:
                  selectedInvoiceOrder.subtotal ||
                  selectedInvoiceOrder.items?.reduce(
                    (s: number, it: any) =>
                      s + ((it.quantity || it.qty || 1) * (it.price || 0)),
                    0
                  ) ||
                  selectedInvoiceOrder.total_amount,
                paid_amount:
                  selectedInvoiceOrder.paid_amount ||
                  selectedInvoiceOrder.advance_amount ||
                  0,
                due_amount:
                  selectedInvoiceOrder.due_amount !== undefined
                    ? selectedInvoiceOrder.due_amount
                    : (selectedInvoiceOrder.total_amount || 0) -
                      (selectedInvoiceOrder.paid_amount || 0),
                items: selectedInvoiceOrder.items?.map((it: any) => ({
                  ...it,
                  title: it.title || it.name,
                  quantity: it.quantity || it.qty || 1,
                  price: it.price || 0,
                  product_id: it.product_id || it.id,
                  image: it.image || it.image_url || getProductImage(it.product_id),
                })),
                status: selectedInvoiceOrder.status,
                payment_status:
                  selectedInvoiceOrder.payment_status ||
                  (selectedInvoiceOrder.status === 'processing' ||
                  selectedInvoiceOrder.status === 'completed' ||
                  selectedInvoiceOrder.is_advance_paid
                    ? 'paid'
                    : 'pending'),
              }}
              onNavigatePage={(pageId, urlPath) => {
                setSelectedInvoiceOrder(null);
                if (onNavigatePage) {
                  onNavigatePage(pageId, urlPath);
                }
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
