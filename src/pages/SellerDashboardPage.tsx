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
  Copy,
  Upload,
  ChevronRight,
  ChevronDown,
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
  Search,
  Heart,
  TrendingUp,
  Crown,
  Home,
  MoreHorizontal,
  Briefcase,
  LifeBuoy,
  Trash2,
  Edit2,
  Wallet,
  Boxes,
  CreditCard,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { secureFetch } from '../services/authApi';
import { CommissionFreeStatus, getCommissionFreeStatus } from '../utils/commissionFree';
import { KycFileUpload } from '../components/KycFileUpload';
import { adminApi } from '../services/adminApi';
import { uploadOptimizedImage, isSupportedImageFile } from '../services/imageUploadService';
import { OptimizedImage } from '../components/OptimizedImage';
import { InvoiceView } from '../components/InvoiceView';
import { SellerReviewsView } from '../components/seller/SellerReviewsView';
import { PickupReminder, SellerPickupView } from '../components/seller/SellerPickupView';
import {
  SellerPaymentMethodsView,
  SellerPayoutMethod,
} from '../components/seller/SellerPaymentMethodsView';
import {
  SellerWithdrawalModal,
  SellerWithdrawalRecord,
} from '../components/seller/SellerWithdrawalModal';
import { SellerDeductionsView } from '../components/seller/SellerDeductionsView';
import { CustomerGroupsView } from '../components/customer/CustomerGroupsView';
import { categoryService } from '../services/categoryService';
import { brandService } from '../services/brandService';
import { specialOfferService } from '../services/specialOfferService';
import { AddProductPage } from './AddProductPage';
import welcomeBannerImg from '../assets/images/seller_welcome_3d_1793354534831.jpg';
import { HelpSupportPortal, SupportCategoryOption } from '../components/HelpSupportPortal';
import { levelApi, SellerLevelProgress } from '../services/levelApi';
import { SellerLevelBadge } from '../components/SellerLevelBadge';
import { usePagination } from '../hooks/usePagination';
import PaginationControl from '../components/PaginationControl';
import { useSiteBranding } from '../hooks/useSiteBranding';
import {
  LOW_STOCK_THRESHOLD,
  isProductLowStock,
  isProductOutOfStock,
  isProductPubliclyLive,
} from '../utils/inventory';

const SELLER_SUPPORT_CATEGORIES: SupportCategoryOption[] = [
  { value: 'Logistics', label: 'Logistics & Delivery Delay' },
  { value: 'Damaged', label: 'Damaged / Defective Product Dispute' },
  { value: 'Payout', label: 'Seller Payout & Earnings Settlement' },
  { value: 'Account', label: 'Merchant Account & KYC Inquiries' },
  { value: 'Inventory', label: 'Inventory & Product Catalog Verification' },
  { value: 'General', label: 'General Merchant Support' },
];
import promoBoxImg from '../assets/images/seller_promo_box_1793354552593.jpg';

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
  const { user, setUser, updateUserSession, logout, setIsMailboxOpen } = useAuth();
  const { dashboardLogoUrl } = useSiteBranding();
  const [dashboardLogoError, setDashboardLogoError] = useState(false);
  useEffect(() => {
    setDashboardLogoError(false);
  }, [dashboardLogoUrl]);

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
  const isAccountLocked = Boolean(user?.is_locked && !user?.is_banned);
  const [isLockModalOpen, setIsLockModalOpen] = useState<boolean>(isAccountLocked);

  useEffect(() => {
    setIsLockModalOpen(Boolean(user?.is_locked && !user?.is_banned));
  }, [user?.is_locked, user?.is_banned]);

  // Active Tab State (Supports ?tab=profile navigation from View Profile, defaults to 'dashboard' if approved or 'kyc' otherwise)
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const urlTab = new URLSearchParams(window.location.search).get('tab');
      if (urlTab === 'profile') return 'profile';
      if (urlTab && isApproved) return urlTab;
    }
    return isApproved ? 'dashboard' : 'kyc';
  });

  const [sellerProducts, setSellerProducts] = useState<any[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState<boolean>(false);
  const [sellerLevelProgress, setSellerLevelProgress] = useState<SellerLevelProgress | null>(null);

  // Product Catalog Table Filter & Dynamic Stock Metrics
  const [productCatalogFilter, setProductCatalogFilter] = useState<'all' | 'live' | 'low_stock' | 'stock_out'>('all');

  const liveProductCount = useMemo(() => {
    return sellerProducts.filter((p) => isProductPubliclyLive(p)).length;
  }, [sellerProducts]);

  const lowStockCatalogProducts = useMemo(() => {
    return sellerProducts.filter((p) => isProductLowStock(p));
  }, [sellerProducts]);

  const lowStockCount = lowStockCatalogProducts.length;

  const totalStockCount = useMemo(() => {
    return sellerProducts.reduce((sum, p) => sum + (parseInt(String(p.stock), 10) || 0), 0);
  }, [sellerProducts]);

  const stockOutCount = useMemo(() => {
    return sellerProducts.filter((p) => isProductOutOfStock(p)).length;
  }, [sellerProducts]);

  const displayedCatalogProducts = useMemo(() => {
    if (productCatalogFilter === 'live') {
      return sellerProducts.filter((p) => isProductPubliclyLive(p));
    }
    if (productCatalogFilter === 'low_stock') {
      return sellerProducts.filter((p) => isProductLowStock(p));
    }
    if (productCatalogFilter === 'stock_out') {
      return sellerProducts.filter((p) => isProductOutOfStock(p));
    }
    return sellerProducts;
  }, [sellerProducts, productCatalogFilter]);

  const productsPagination = usePagination({
    totalItems: displayedCatalogProducts.length,
    resetKey: [productCatalogFilter],
  });
  const paginatedCatalogProducts = productsPagination.paginateItems(displayedCatalogProducts);

  // Edit & Delete Product Management Modal States
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [focusEditStock, setFocusEditStock] = useState(false);

  // Delete Product Confirmation State
  const [productToDelete, setProductToDelete] = useState<any | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);
  const [togglingFeaturedProductId, setTogglingFeaturedProductId] = useState<string | null>(null);

  // Product Table Actions Dropdown State (Floating Fixed Popover)
  const [activeProductDropdownId, setActiveProductDropdownId] = useState<string | null>(null);
  const [productDropdownPosition, setProductDropdownPosition] = useState<{
    top?: number;
    bottom?: number;
    right: number;
    openUpward: boolean;
  } | null>(null);

  const handleToggleProductDropdown = (e: React.MouseEvent, productId: string) => {
    e.stopPropagation();
    if (activeProductDropdownId === productId) {
      setActiveProductDropdownId(null);
      setProductDropdownPosition(null);
      return;
    }

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const shouldOpenUpward = spaceBelow < 150 && rect.top > 150;

    const rightOffset = Math.max(8, window.innerWidth - rect.right);

    setProductDropdownPosition({
      top: shouldOpenUpward ? undefined : rect.bottom + 6,
      bottom: shouldOpenUpward ? window.innerHeight - rect.top + 6 : undefined,
      right: rightOffset,
      openUpward: shouldOpenUpward,
    });
    setActiveProductDropdownId(productId);
  };

  useEffect(() => {
    if (!activeProductDropdownId) return;
    const handleDismiss = () => {
      setActiveProductDropdownId(null);
      setProductDropdownPosition(null);
    };
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [activeProductDropdownId]);

  // Open Edit Product Modal
  const handleOpenEditProduct = (prod: any, focusStock = false) => {
    setEditingProduct(prod);
    setFocusEditStock(focusStock);
    setIsEditModalOpen(true);
  };

  const handleOpenProductStockEditor = async (productId?: string, notificationId?: string) => {
    if (notificationId) {
      handleMarkSellerNotificationsRead(notificationId);
    }
    setIsNotificationsOpen(false);
    setActiveTab('products');

    if (!productId) return;
    let targetProd = sellerProducts.find((p) => p.id === productId);
    if (!targetProd) {
      try {
        const res = await fetch('/api/seller/products', {
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          credentials: 'include',
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.products)) {
            setSellerProducts(data.products);
            targetProd = data.products.find((p: any) => p.id === productId);
          }
        }
      } catch {
        // Ignored
      }
    }

    if (targetProd) {
      handleOpenEditProduct(targetProd, true);
    } else {
      onShowToast('Switched to Product Management. Locate the product to update its stock.');
    }
  };

  // Delete Product Handler
  const handleConfirmDeleteProduct = async () => {
    if (!productToDelete) return;
    setIsDeletingProduct(true);
    try {
      const res = await fetch(`/api/seller/products/${productToDelete.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast('Product deleted successfully from catalog.');
        setSellerProducts((prev) => prev.filter((p) => p.id !== productToDelete.id));
        setProductToDelete(null);
      } else {
        onShowToast(data.error || 'Failed to delete product.');
      }
    } catch {
      onShowToast('Network error deleting product.');
    } finally {
      setIsDeletingProduct(false);
    }
  };

  const handleToggleSellerFeatured = async (prod: any) => {
    if (!prod?.id || togglingFeaturedProductId) return;
    const nextFeatured = !Boolean(prod.is_featured);
    setTogglingFeaturedProductId(prod.id);
    try {
      const res = await fetch(`/api/seller/products/${prod.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ is_featured: nextFeatured }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSellerProducts((prev) =>
          prev.map((item) =>
            item.id === prod.id ? { ...item, ...(data.product || {}), is_featured: nextFeatured } : item
          )
        );
        window.dispatchEvent(new CustomEvent('products-updated'));
        onShowToast(
          nextFeatured
            ? `"${prod.title}" enabled in Featured Product Listing.`
            : `"${prod.title}" removed from Featured Product Listing.`
        );
      } else {
        onShowToast(data.error || 'Failed to update Featured Product Listing status.');
      }
    } catch {
      onShowToast('Network error updating Featured Product Listing status.');
    } finally {
      setTogglingFeaturedProductId(null);
    }
  };

  const fetchSellerProducts = async (signal?: AbortSignal, attempt = 0): Promise<void> => {
    if (attempt === 0) {
      setIsLoadingProducts(true);
    }
    try {
      const res = await fetch('/api/seller/products', {
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        credentials: 'include',
        signal,
      });
      if (signal?.aborted) return;
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (!signal?.aborted && data.success && Array.isArray(data.products)) {
          setSellerProducts(data.products);
        }
      }
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') return;
      const isHttpEnv =
        typeof window !== 'undefined' &&
        typeof window.location?.origin === 'string' &&
        window.location.origin.startsWith('http');
      if (isHttpEnv && attempt === 0 && err instanceof TypeError) {
        await new Promise((r) => setTimeout(r, 350));
        if (!signal?.aborted) {
          return fetchSellerProducts(signal, 1);
        }
        return;
      }
      console.error('Error fetching seller products:', err);
    } finally {
      if (!signal?.aborted) {
        setIsLoadingProducts(false);
      }
    }
  };

  useEffect(() => {
    if (activeTab === 'products' && isApproved) {
      const controller = new AbortController();
      fetchSellerProducts(controller.signal);
      return () => controller.abort();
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

  // Groups and Support State for Seller Dashboard (Identical to Customer Dashboard)
  const [joinedGroups, setJoinedGroups] = useState<any[]>([]);
  const [groupsPosts, setGroupsPosts] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [newTicketTitle, setNewTicketTitle] = useState('');
  const [newTicketCategory, setNewTicketCategory] = useState('');
  const [newTicketDesc, setNewTicketDesc] = useState('');
  const [ticketAttachment, setTicketAttachment] = useState<File | null>(null);
  const [ticketPreviewUrl, setTicketPreviewUrl] = useState<string | null>(null);
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  // Fetch groups and support tickets for seller
  const fetchSellerCommunityAndSupport = async () => {
    try {
      const authHeaders: Record<string, string> = { Accept: 'application/json' };
      if (user?.id) authHeaders['x-user-id'] = user.id;

      const [groupRes, postRes, ticketRes] = await Promise.all([
        fetch('/api/user/groups', { headers: authHeaders, credentials: 'include' }).catch(() => null),
        fetch('/api/user/posts', { headers: authHeaders, credentials: 'include' }).catch(() => null),
        fetch('/api/user/support-tickets', { headers: authHeaders, credentials: 'include' }).catch(() => null),
      ]);

      if (groupRes && groupRes.ok) {
        const d = await groupRes.json();
        if (d.success && Array.isArray(d.groups)) setJoinedGroups(d.groups);
      }
      if (postRes && postRes.ok) {
        const d = await postRes.json();
        if (d.success && Array.isArray(d.posts)) setGroupsPosts(d.posts);
      }
      if (ticketRes && ticketRes.ok) {
        const d = await ticketRes.json();
        if (d.success && Array.isArray(d.tickets)) setTickets(d.tickets);
      }
    } catch (err) {
      console.error('Error fetching seller groups or support tickets:', err);
    }
  };

  // Seller Payout / Payment Methods & Withdrawals State
  const [sellerPaymentMethods, setSellerPaymentMethods] = useState<SellerPayoutMethod[]>(
    () => (Array.isArray((user as any)?.payment_methods) ? (user as any).payment_methods : [])
  );
  const [isLoadingPaymentMethods, setIsLoadingPaymentMethods] = useState<boolean>(false);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState<boolean>(false);
  const [withdrawalHistory, setWithdrawalHistory] = useState<SellerWithdrawalRecord[]>([]);
  const [isLoadingWithdrawals, setIsLoadingWithdrawals] = useState<boolean>(false);
  const [withdrawalHistoryFilter, setWithdrawalHistoryFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const withdrawalHistorySectionRef = React.useRef<HTMLDivElement | null>(null);

  const fetchSellerPaymentMethods = async () => {
    if (!user?.id) return;
    setIsLoadingPaymentMethods(true);
    try {
      const res = await secureFetch('/api/seller/payment-methods', {
        headers: { 'x-user-id': user.id },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.paymentMethods)) {
          setSellerPaymentMethods(data.paymentMethods);
        }
      }
    } catch {
      // Non-blocking background load
    } finally {
      setIsLoadingPaymentMethods(false);
    }
  };

  const fetchSellerWithdrawals = async (showSpinner = false) => {
    if (!user?.id) return;
    if (showSpinner) setIsLoadingWithdrawals(true);
    try {
      const res = await secureFetch('/api/seller/withdrawals', {
        headers: { 'x-user-id': user.id },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.withdrawals)) {
          setWithdrawalHistory(data.withdrawals);
          setOverviewStats((prev) => ({
            ...prev,
            netRevenue: data.netRevenue !== undefined ? Number(data.netRevenue) : prev.netRevenue,
            escrowLockedAmount: data.escrowLockedAmount !== undefined ? Number(data.escrowLockedAmount) : prev.escrowLockedAmount,
            escrowOrdersCount: data.escrowOrdersCount !== undefined ? Number(data.escrowOrdersCount) : prev.escrowOrdersCount,
            pendingAmount: data.pendingAmount !== undefined ? Number(data.pendingAmount) : prev.pendingAmount,
            pendingCount: data.pendingCount !== undefined ? Number(data.pendingCount) : prev.pendingCount,
            paidAmount: data.paidAmount !== undefined ? Number(data.paidAmount) : prev.paidAmount,
            paidCount: data.paidCount !== undefined ? Number(data.paidCount) : prev.paidCount,
            currentAmount: data.currentAmount !== undefined ? Number(data.currentAmount) : prev.currentAmount,
            withdrawnAmount: data.withdrawnAmount !== undefined ? Number(data.withdrawnAmount) : prev.withdrawnAmount,
          }));
        }
      }
    } catch {
      // Non-blocking background load
    } finally {
      if (showSpinner) setIsLoadingWithdrawals(false);
    }
  };

  const withdrawalAggregates = useMemo(() => {
    let pendingAmount = 0;
    let pendingCount = 0;
    let paidAmount = 0;
    let paidCount = 0;

    for (const w of withdrawalHistory) {
      const st = String(w.status || 'pending').toLowerCase();
      const amt = Number(w.amount || 0);
      if (st === 'pending' || st === 'ready') {
        pendingAmount += amt;
        pendingCount++;
      } else if (st === 'completed' || st === 'approved' || st === 'paid') {
        paidAmount += amt;
        paidCount++;
      }
    }

    return {
      pendingAmount: Math.round(pendingAmount * 100) / 100,
      pendingCount,
      paidAmount: Math.round(paidAmount * 100) / 100,
      paidCount,
    };
  }, [withdrawalHistory]);

  const filteredWithdrawalHistory = useMemo(() => {
    if (withdrawalHistoryFilter === 'pending') {
      return withdrawalHistory.filter((w) => {
        const st = String(w.status || 'pending').toLowerCase();
        return st === 'pending' || st === 'ready';
      });
    }
    if (withdrawalHistoryFilter === 'paid') {
      return withdrawalHistory.filter((w) => {
        const st = String(w.status || '').toLowerCase();
        return st === 'completed' || st === 'approved' || st === 'paid';
      });
    }
    return withdrawalHistory;
  }, [withdrawalHistory, withdrawalHistoryFilter]);

  const withdrawalPagination = usePagination({
    totalItems: filteredWithdrawalHistory.length,
    resetKey: [withdrawalHistoryFilter],
  });
  const paginatedWithdrawalHistory = withdrawalPagination.paginateItems(filteredWithdrawalHistory);

  const handleToggleWithdrawalFilter = (target: 'pending' | 'paid') => {
    setWithdrawalHistoryFilter((prev) => (prev === target ? 'all' : target));
    setTimeout(() => {
      withdrawalHistorySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  useEffect(() => {
    fetchSellerCommunityAndSupport();
    fetchSellerPaymentMethods();
    fetchSellerWithdrawals(false);
  }, [user?.id]);

  const handleTicketFileSelect = (file: File) => {
    if (ticketPreviewUrl) URL.revokeObjectURL(ticketPreviewUrl);
    setTicketAttachment(file);
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    setTicketPreviewUrl(isPdf ? null : URL.createObjectURL(file));
  };

  const removeTicketAttachment = () => {
    if (ticketPreviewUrl) URL.revokeObjectURL(ticketPreviewUrl);
    setTicketAttachment(null);
    setTicketPreviewUrl(null);
    const fileInput = document.getElementById('seller-ticket-attachment') as HTMLInputElement;
    if (fileInput) fileInput.value = '';
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const ticketTitle = newTicketTitle.trim();
    const ticketMessage = newTicketDesc.trim();

    if (!newTicketCategory) {
      onShowToast('⚠️ Please select an issue category.');
      return;
    }
    if (!ticketTitle) {
      onShowToast('⚠️ Ticket title is required.');
      return;
    }
    if (!ticketMessage) {
      onShowToast('⚠️ Ticket description is required.');
      return;
    }

    const formData = new FormData();
    formData.append('title', ticketTitle);
    formData.append('subject', ticketTitle);
    formData.append('category', newTicketCategory);
    formData.append('message', ticketMessage);
    formData.append('description', ticketMessage);
    if (ticketAttachment) {
      formData.append('attachment', ticketAttachment);
    }

    setIsSubmittingTicket(true);
    try {
      const res = await secureFetch('/api/user/support-tickets', {
        method: 'POST',
        headers: { 'x-user-id': user?.id || '' },
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTickets(data.tickets || [data.ticket, ...tickets]);
        setNewTicketCategory('');
        setNewTicketTitle('');
        setNewTicketDesc('');
        removeTicketAttachment();
        onShowToast('Support ticket dispatched to system administrator.');
      } else {
        onShowToast(`Failed: ${data.error || 'Could not create ticket'}`);
      }
    } catch {
      onShowToast('Network error submitting ticket.');
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  // Sync shop profile data when user object updates
  useEffect(() => {
    if (user) {
      setShopName(user.store_name || user.name || '');
      setShopLogo(user.avatar || '');
      setShopCover(user.cover_photo || '');
      setShopBio(user.bio || user.store_description || '');
      if (user.business_type) setBusinessType(user.business_type);
      if (user.seller_status) setSellerStatus(user.seller_status as any);
    }
  }, [user]);

  // Handle Shop Logo File Upload (Server Sharp Queue)
  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      onShowToast('Please select a valid image file (PNG, JPG, WebP, AVIF, SVG).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onShowToast('Logo image size must be less than 5MB.');
      return;
    }
    try {
      const res = await uploadOptimizedImage(file, 'profiles');
      setShopLogo(res.url);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to upload shop logo.');
    }
  };

  // Handle Shop Cover Banner File Upload (Server Sharp Queue)
  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      onShowToast('Please select a valid image file (PNG, JPG, WebP, AVIF, SVG).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onShowToast('Cover photo image size must be less than 10MB.');
      return;
    }
    try {
      const res = await uploadOptimizedImage(file, 'profiles');
      setShopCover(res.url);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to upload cover photo.');
    }
  };

  // Save Shop Profile Changes
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedShopName = shopName.trim();
    if (!trimmedShopName) {
      onShowToast('Shop Name cannot be empty.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await adminApi.updateProfile({
        name: trimmedShopName,
        store_name: trimmedShopName,
        avatar: shopLogo || '',
        cover_photo: shopCover || '',
        bio: shopBio.trim(),
        store_description: shopBio.trim(),
      });

      if (res.success && res.user) {
        if (updateUserSession) {
          updateUserSession(res.user);
        } else if (setUser) {
          setUser(res.user);
        }
        try {
          sessionStorage.setItem('armarket_auth_user', JSON.stringify(res.user));
          localStorage.setItem('armarket_auth_user', JSON.stringify(res.user));
        } catch {}
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('armarket_user_updated', { detail: res.user }));
        }
        setShopName(res.user.store_name || res.user.name || '');
        setShopLogo(res.user.avatar || '');
        setShopCover(res.user.cover_photo || '');
        setShopBio(res.user.bio || res.user.store_description || '');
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

  const [pendingDeductionInvoiceNumber, setPendingDeductionInvoiceNumber] = useState<string | null>(null);

  // Real-time Header Notifications (strictly database-backed; zero hardcoded dummy entries)
  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      title: string;
      message: string;
      time: string;
      read: boolean;
      category?: string;
      product_id?: string;
      product_title?: string;
      current_stock?: number;
      invoice_number?: string;
      transaction_id?: string;
      target_tab?: string;
      source?: string;
    }>
  >([]);

  const seenNotificationIdsRef = React.useRef<Set<string>>(new Set());
  const isInitialNotifLoadRef = React.useRef<boolean>(true);

  const fetchSellerNotifications = async () => {
    try {
      const res = await fetch('/api/seller/notifications', {
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        credentials: 'include',
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (data.success && Array.isArray(data.notifications)) {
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
            category: n.category,
            product_id: n.product_id,
            product_title: n.product_title,
            current_stock: n.current_stock,
            invoice_number: n.invoice_number,
            transaction_id: n.transaction_id,
            target_tab: n.target_tab,
            source: n.source,
          };
        });

        // Trigger real-time alert and auto-sync orders & payouts if new notification arrives
        if (!isInitialNotifLoadRef.current) {
          let hasNew = false;
          formatted.forEach((notif: any) => {
            if (!seenNotificationIdsRef.current.has(notif.id)) {
              seenNotificationIdsRef.current.add(notif.id);
              hasNew = true;
              onShowToast(`🔔 ${notif.title}: ${notif.message}`);
            }
          });
          if (hasNew) {
            // Real-time synchronization: refresh orders, withdrawal history, products, and stats immediately
            fetchSellerOrders(false);
            fetchSellerWithdrawals(false);
            fetchSellerProducts();
            fetchOverviewStats(false);
          }
        } else {
          formatted.forEach((notif: any) => seenNotificationIdsRef.current.add(notif.id));
          isInitialNotifLoadRef.current = false;
        }

        setNotifications(formatted);
        }
      }
    } catch {
      // Ignored
    }
  };

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleMarkSellerNotificationsRead = async (id?: string) => {
    setNotifications((prev) =>
      prev.map((n) => (!id || n.id === id ? { ...n, read: true } : n))
    );
    try {
      await fetch('/api/seller/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(id ? { id } : {}),
      });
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
    currentAmount: number;
    escrowLockedAmount: number;
    escrowOrdersCount: number;
    totalLiveProducts: number;
    totalStockProducts: number;
    stockOutProducts: number;
    withdrawnAmount: number;
    pendingAmount: number;
    pendingCount: number;
    paidAmount: number;
    paidCount: number;
    totalDeductionsPaid?: number;
    totalOutstandingDeduction?: number;
    totalAdjustedDeduction?: number;
    totalCustomers: number;
    confirmedOrdersCount: number;
    deliveredOrdersCount: number;
    orderStatusCounts: Record<string, number>;
    topProducts: any[];
    recentOrders: any[];
    commissionFreeStatus?: CommissionFreeStatus | null;
    isLoading: boolean;
  }>({
    totalSales: 0,
    totalOrders: 0,
    netRevenue: 0,
    currentAmount: 0,
    escrowLockedAmount: 0,
    escrowOrdersCount: 0,
    totalLiveProducts: 0,
    totalStockProducts: 0,
    stockOutProducts: 0,
    withdrawnAmount: 0,
    pendingAmount: 0,
    pendingCount: 0,
    paidAmount: 0,
    paidCount: 0,
    totalCustomers: 0,
    confirmedOrdersCount: 0,
    deliveredOrdersCount: 0,
    orderStatusCounts: {
      confirmed: 0,
      processing: 0,
      packing: 0,
      ready_for_shipment: 0,
      shipped: 0,
      delivered: 0,
      canceled: 0,
    },
    topProducts: [],
    recentOrders: [],
    commissionFreeStatus: null,
    isLoading: true,
  });

  const fetchOverviewStats = async (
    showSpinner = false,
    signal?: AbortSignal,
    attempt = 0
  ): Promise<void> => {
    if (showSpinner && attempt === 0) {
      setOverviewStats((prev) => ({ ...prev, isLoading: true }));
    }
    try {
      const res = await fetch('/api/seller/overview-stats', {
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        credentials: 'include',
        signal,
      });
      if (signal?.aborted) return;
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (signal?.aborted) return;
        if (data.success) {
          // Strict Escrow Guardrail: Never fall back netRevenue/currentAmount to gross or pre-delivery sales
          const deliveredCount = Number(data.deliveredOrdersCount ?? data.orderStatusCounts?.delivered ?? 0);
          const calcSales = deliveredCount > 0 ? Number(data.totalSales ?? 0) : 0;
          const calcNet = deliveredCount > 0 ? Number(data.netRevenue ?? 0) : 0;
          const calcWithdrawn = Number(data.withdrawnAmount ?? 0);
          const calcCurrent =
            deliveredCount > 0
              ? Number(data.currentAmount !== undefined ? data.currentAmount : Math.max(0, calcNet - calcWithdrawn))
              : 0;

          setOverviewStats({
            totalSales: calcSales,
            totalOrders: Number(data.totalOrders ?? 0),
            netRevenue: calcNet,
            currentAmount: calcCurrent,
            escrowLockedAmount: Number(data.escrowLockedAmount ?? 0),
            escrowOrdersCount: Number(data.escrowOrdersCount ?? 0),
            totalLiveProducts: Number(data.totalLiveProducts ?? 0),
            totalStockProducts: Number(data.totalStockProducts ?? 0),
            stockOutProducts: Number(data.stockOutProducts ?? 0),
            withdrawnAmount: calcWithdrawn,
            pendingAmount: Number(data.pendingAmount ?? 0),
            pendingCount: Number(data.pendingCount ?? 0),
            paidAmount: Number(data.paidAmount ?? 0),
            paidCount: Number(data.paidCount ?? 0),
            totalDeductionsPaid: Number(data.totalDeductionsPaid ?? 0),
            totalOutstandingDeduction: Number(data.totalOutstandingDeduction ?? 0),
            totalAdjustedDeduction: Number(data.totalAdjustedDeduction ?? 0),
            totalCustomers: Number(data.totalCustomers ?? 0),
            confirmedOrdersCount: Number(data.orderStatusCounts?.confirmed ?? 0),
            deliveredOrdersCount: deliveredCount,
            orderStatusCounts: data.orderStatusCounts || {
              confirmed: 0,
              processing: 0,
              import_processing: 0,
              packing: 0,
              ready_for_shipment: 0,
              awaiting_bangladesh_shipment: 0,
              ready_for_bangladesh_delivery: 0,
              shipped: 0,
              delivered: 0,
              canceled: 0,
            },
            topProducts: Array.isArray(data.topProducts) ? data.topProducts : [],
            recentOrders: Array.isArray(data.recentOrders) ? data.recentOrders : [],
            commissionFreeStatus: data.commissionFreeStatus || null,
            isLoading: false,
          });
        }
      }
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') return;
      const isHttpEnv =
        typeof window !== 'undefined' &&
        typeof window.location?.origin === 'string' &&
        window.location.origin.startsWith('http');
      if (isHttpEnv && attempt === 0 && err instanceof TypeError) {
        await new Promise((r) => setTimeout(r, 350));
        if (!signal?.aborted) {
          return fetchOverviewStats(showSpinner, signal, 1);
        }
        return;
      }
      console.error('Error fetching seller overview stats:', err);
    } finally {
      if (showSpinner && !signal?.aborted) {
        setOverviewStats((prev) => ({ ...prev, isLoading: false }));
      }
    }
  };

  const activeCommissionFreeStatus = useMemo(() => {
    if (overviewStats.commissionFreeStatus) return overviewStats.commissionFreeStatus;
    if (user?.commission_free_status) return user.commission_free_status;
    if (user) return getCommissionFreeStatus(user);
    return null;
  }, [overviewStats.commissionFreeStatus, user]);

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

  const ordersPagination = usePagination({
    totalItems: displayedOrders.length,
    resetKey: [orderFilterTab],
  });
  const paginatedDisplayedOrders = ordersPagination.paginateItems(displayedOrders);

  // Role-Based Order Status List for the Seller Dashboard Breakdown
  const isImporterRole = useMemo(() => {
    return (businessType || user?.business_type || '').toLowerCase().includes('import');
  }, [businessType, user?.business_type]);

  const roleOrderStatusList = useMemo(() => {
    const getCount = (key: string): number => {
      if (sellerOrders && sellerOrders.length > 0) {
        if (key === 'canceled') {
          return sellerOrders.filter(
            (o) => o.status === 'cancelled' || o.status === 'canceled' || o.ivr_status === 'cancelled'
          ).length;
        }
        if (key === 'delivered') {
          return sellerOrders.filter((o) => o.status === 'delivered' || o.status === 'completed').length;
        }
        if (key === 'ready_for_shipment') {
          return sellerOrders.filter((o) => ['ready_for_shipment', 'ready for shipment'].includes((o.status || '').toLowerCase())).length;
        }
        if (key === 'import_processing') {
          return sellerOrders.filter((o) => ['import_processing', 'import processing'].includes((o.status || '').toLowerCase())).length;
        }
        if (key === 'awaiting_bangladesh_shipment') {
          return sellerOrders.filter((o) => ['awaiting_bangladesh_shipment', 'awaiting bangladesh shipment'].includes((o.status || '').toLowerCase())).length;
        }
        if (key === 'ready_for_bangladesh_delivery') {
          return sellerOrders.filter((o) => ['ready_for_bangladesh_delivery', 'ready for bangladesh delivery'].includes((o.status || '').toLowerCase())).length;
        }
        return sellerOrders.filter((o) => (o.status || '').toLowerCase() === key).length;
      }
      return overviewStats.orderStatusCounts?.[key] || 0;
    };

    if (isImporterRole) {
      return [
        { key: 'confirmed', label: 'Confirmed', color: '#008080', dotClass: 'bg-[#008080]', count: getCount('confirmed') },
        { key: 'import_processing', label: 'Import Processing', color: '#0284C7', dotClass: 'bg-sky-600', count: getCount('import_processing') },
        { key: 'packing', label: 'Packing', color: '#F59E0B', dotClass: 'bg-amber-500', count: getCount('packing') },
        { key: 'awaiting_bangladesh_shipment', label: 'Awaiting Bangladesh Shipment', color: '#F97316', dotClass: 'bg-orange-500', count: getCount('awaiting_bangladesh_shipment') },
        { key: 'ready_for_bangladesh_delivery', label: 'Ready for Bangladesh Delivery', color: '#0D9488', dotClass: 'bg-teal-600', count: getCount('ready_for_bangladesh_delivery') },
        { key: 'shipped', label: 'Shipped', color: '#8B5CF6', dotClass: 'bg-purple-500', count: getCount('shipped') },
        { key: 'delivered', label: 'Delivered', color: '#10B981', dotClass: 'bg-emerald-500', count: getCount('delivered') },
        { key: 'canceled', label: 'Canceled', color: '#EF4444', dotClass: 'bg-rose-500', count: getCount('canceled') },
      ];
    }

    // Retailer & Wholesaler (7 items)
    return [
      { key: 'confirmed', label: 'Confirmed', color: '#008080', dotClass: 'bg-[#008080]', count: getCount('confirmed') },
      { key: 'processing', label: 'Processing', color: '#0284C7', dotClass: 'bg-sky-600', count: getCount('processing') },
      { key: 'packing', label: 'Packing', color: '#F59E0B', dotClass: 'bg-amber-500', count: getCount('packing') },
      { key: 'ready_for_shipment', label: 'Ready For Shipment', color: '#0D9488', dotClass: 'bg-teal-600', count: getCount('ready_for_shipment') },
      { key: 'shipped', label: 'Shipped', color: '#8B5CF6', dotClass: 'bg-purple-500', count: getCount('shipped') },
      { key: 'delivered', label: 'Delivered', color: '#10B981', dotClass: 'bg-emerald-500', count: getCount('delivered') },
      { key: 'canceled', label: 'Canceled', color: '#EF4444', dotClass: 'bg-rose-500', count: getCount('canceled') },
    ];
  }, [isImporterRole, sellerOrders, overviewStats.orderStatusCounts]);

  const totalBreakdownOrders = useMemo(() => {
    const sum = roleOrderStatusList.reduce((acc, curr) => acc + curr.count, 0);
    return sum > 0 ? sum : (overviewStats.totalOrders || 0);
  }, [roleOrderStatusList, overviewStats.totalOrders]);

  // Dynamic Role-Based Portal Subtitle Mapping
  const portalTitle = useMemo(() => {
    const type = (businessType || user?.business_type || '').toLowerCase();
    if (type.includes('import')) return 'Importer Portal';
    if (type.includes('whole')) return 'Wholesaler Portal';
    return 'Retailer Portal';
  }, [businessType, user?.business_type]);

  // Dynamic Seller Shop ID
  const effectiveShopId = useMemo(() => {
    if (user?.shop_id && String(user.shop_id).trim()) {
      return String(user.shop_id).trim();
    }
    const type = (businessType || user?.business_type || '').toLowerCase();
    if (type.includes('import')) return 'IMP-10042';
    if (type.includes('whole')) return 'WHS-10085';
    return 'RTL-10024';
  }, [user?.shop_id, businessType, user?.business_type]);

  const handleCopyShopId = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(effectiveShopId);
        onShowToast(`Shop ID (${effectiveShopId}) copied to clipboard!`);
      } else {
        onShowToast(`Shop ID: ${effectiveShopId}`);
      }
    } catch {
      onShowToast(`Shop ID: ${effectiveShopId}`);
    }
  };

  const fetchSellerOrders = async (showSpinner = false) => {
    if (showSpinner) setLoadingOrders(true);
    try {
      const res = await fetch('/api/seller/orders', {
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        credentials: 'include',
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (data.success) {
          setSellerOrders(data.orders || []);
        }
      }
    } catch {
      // Fallback
    } finally {
      if (showSpinner) setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (!isApproved) return;

    const fetchSellerLevel = async () => {
      try {
        const res = await levelApi.getSellerProgress();
        if (res.success && res.progress) {
          setSellerLevelProgress(res.progress);
        }
      } catch {
        // Non-blocking background load
      }
    };

    const controller = new AbortController();

    fetchOverviewStats(true, controller.signal);
    fetchSellerLevel();
    fetchSellerOrders(activeTab === 'orders');
    if (activeTab === 'earnings') {
      fetchSellerWithdrawals(false);
    }

    // Real-time synchronization: Poll every 3 seconds so IVR order confirmations & payout updates reflect live
    const pollInterval = setInterval(() => {
      fetchOverviewStats(false, controller.signal);
      fetchSellerOrders(false);
      if (activeTab === 'earnings') {
        fetchSellerWithdrawals(false);
      }
    }, 3000);

    const handleSync = () => {
      fetchOverviewStats(false, controller.signal);
      fetchSellerLevel();
      fetchSellerOrders(false);
      fetchSellerWithdrawals(false);
    };

    window.addEventListener('order-status-updated', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      controller.abort();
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
      paginatedDisplayedOrders.length > 0 &&
      paginatedDisplayedOrders.every((o) => selectedOrderIds.includes(o.id));
    if (isAllCurrentlySelected) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(paginatedDisplayedOrders.map((o) => o.id));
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
  const [kycUploadingCount, setKycUploadingCount] = useState(0);

  const handleKycUploadingChange = (uploading: boolean) => {
    setKycUploadingCount((prev) => Math.max(0, prev + (uploading ? 1 : -1)));
  };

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

    if (kycUploadingCount > 0) {
      onShowToast('Please wait until all KYC images finish converting to AVIF.');
      return;
    }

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
        credentials: 'include',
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
        await fetchSellerNotifications();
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
      icon: Home,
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
      key: 'groups',
      label: 'Groups',
      icon: Users,
      subItems: ['My Groups', 'Discover Groups', 'Group Posts'],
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
      key: 'pickup',
      label: 'Pickup Details',
      icon: Truck,
      subItems: ['Contact', 'Pickup Address'],
      locked: false,
    },
    {
      key: 'payment_methods',
      label: 'Payment Methods',
      icon: CreditCard,
      subItems: ['bKash', 'Nagad', 'Rocket', 'Bank Account'],
      locked: false,
    },
    {
      key: 'earnings',
      label: 'Earnings & Withdraw',
      icon: DollarSign,
      subItems: ['Total Earnings', 'Withdraw Request', 'Transaction History'],
      locked: !isApproved,
    },
    {
      key: 'deductions',
      label: 'Deductions & Penalties',
      icon: AlertTriangle,
      subItems: ['Deduction Ledger', 'Outstanding Balance', 'Official Invoices'],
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
      icon: ShieldCheck,
      subItems: ['Change Password', 'Login Security'],
      locked: false,
    },
    {
      key: 'support',
      label: 'Help & Support',
      icon: LifeBuoy,
      subItems: ['File Ticket', 'Support History', 'Dispute Resolution'],
      locked: false, // ALWAYS ACCESSIBLE FOR VENDOR SUPPORT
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

      {/* Mobile Off-Canvas Navigation Drawer */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
          {/* Sliding Drawer Container */}
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between z-50 animate-in slide-in-from-left duration-200 overflow-y-auto p-4">
            <div>
              {/* Drawer Brand Header */}
              {dashboardLogoUrl && !dashboardLogoError && (
                <div className="pb-3 mb-3 border-b border-slate-100 flex items-center justify-between gap-2">
                  <img
                    src={dashboardLogoUrl}
                    alt="Platform Dashboard Logo"
                    referrerPolicy="no-referrer"
                    onError={() => setDashboardLogoError(true)}
                    className="h-8 w-auto max-w-[175px] object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#005B5B] to-[#008080] flex items-center justify-center text-white font-extrabold text-sm shadow-md shadow-[#008080]/20 shrink-0 mt-0.5 overflow-hidden">
                    {user?.avatar && user.avatar.trim() ? (
                      <OptimizedImage src={user.avatar} alt={user?.store_name || 'Logo'} className="w-full h-full object-cover" />
                    ) : (
                      <span className="italic font-serif font-black text-base tracking-tighter">
                        {(user?.store_name || 'AR').slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex flex-col">
                    <h3 className="font-extrabold text-xs text-slate-900 leading-tight truncate">
                      {user?.store_name || 'AR Market BD'}
                    </h3>
                    <span className="text-[10px] font-semibold text-teal-800 mt-0.5 leading-tight">{portalTitle}</span>
                    <div className="mt-1">
                      <button
                        type="button"
                        onClick={handleCopyShopId}
                        title="Click to copy Shop ID"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold text-black bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer group shadow-2xs"
                      >
                        <span className="text-black font-bold tracking-tight">{effectiveShopId}</span>
                        <Copy className="w-2.5 h-2.5 text-slate-700 group-hover:text-black shrink-0" />
                      </button>
                    </div>
                  </div>
                </div>
                {!(dashboardLogoUrl && !dashboardLogoError) && (
                  <button
                    type="button"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* 12 Navigation Items */}
              <div className="py-3 space-y-1">
                <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Menu Navigation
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
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#008080] text-white shadow-sm font-bold'
                          : isLocked
                          ? 'text-slate-400 bg-slate-50/50 cursor-not-allowed'
                          : 'text-slate-700 hover:text-[#008080] hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <IconComp
                          className={`w-4 h-4 ${
                            isActive ? 'text-white' : isLocked ? 'text-slate-400' : 'text-slate-400'
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>
                      {item.key === 'notifications_tab' ? (
                        unreadNotificationsCount > 0 ? (
                          <span className={`min-w-5 h-5 px-1 rounded-full text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 ${isActive ? 'bg-white/30 text-white' : 'bg-rose-500'}`}>
                            {unreadNotificationsCount}
                          </span>
                        ) : null
                      ) : isLocked ? (
                        <Lock className="w-3 h-3 text-amber-500" />
                      ) : item.key === 'kyc' ? (
                        <span className="text-[9px] px-1.5 py-0.5 rounded font-extrabold bg-teal-100 text-teal-800 uppercase">
                          {sellerStatus === 'approved' ? 'APPROVED' : sellerStatus}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Drawer Footer Storefront Link */}
            <div className="pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsMobileDrawerOpen(false);
                  onNavigateHome();
                }}
                className="w-full py-2.5 px-3 text-xs font-bold text-[#008080] bg-[#008080]/10 hover:bg-[#008080]/20 rounded-xl border border-[#008080]/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Visit Storefront</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Container Layout */}
      <div className="flex-1 w-full max-w-full px-4 sm:px-6 lg:px-8 py-3 sm:py-4 lg:py-5 flex flex-col lg:flex-row gap-4 sm:gap-6 h-full min-h-0 overflow-hidden">
        
        {/* ================= LEFT SIDEBAR (12 Items) Desktop ================= */}
        <aside className="hidden lg:flex w-72 shrink-0 bg-white border border-slate-200/90 rounded-3xl shadow-xs overflow-hidden flex-col h-full p-4">
          
          {/* Top Platform Brand Logo (when custom Dashboard Logo is configured) */}
          {dashboardLogoUrl && !dashboardLogoError && (
            <div className="px-2 pb-3 mb-2 border-b border-slate-100 flex items-center shrink-0">
              <img
                src={dashboardLogoUrl}
                alt="Platform Dashboard Logo"
                referrerPolicy="no-referrer"
                onError={() => setDashboardLogoError(true)}
                className="h-9 w-auto max-w-[195px] object-contain"
              />
            </div>
          )}

          {/* Top Brand Monogram & Name */}
          <div className="flex items-start gap-3 px-2 py-2 mb-3 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#005B5B] to-[#008080] flex items-center justify-center text-white font-extrabold text-sm shadow-md shadow-[#008080]/20 shrink-0 mt-0.5 overflow-hidden">
              {user?.avatar && user.avatar.trim() ? (
                <OptimizedImage src={user.avatar} alt={user?.store_name || 'Logo'} className="w-full h-full object-cover" />
              ) : (
                <span className="italic font-serif font-black text-base tracking-tighter">
                  {(user?.store_name || 'AR').slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 flex flex-col">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="font-extrabold text-sm text-slate-900 tracking-tight leading-tight truncate">
                  {user?.store_name || 'AR Market BD'}
                </h1>
                <SellerLevelBadge
                  sellerId={user?.id}
                  level={sellerLevelProgress?.current_level}
                  label={sellerLevelProgress?.current_level_label}
                  badgeUrl={sellerLevelProgress?.badge_url}
                  size="sm"
                />
              </div>
              <span className="text-[10px] text-teal-800 font-semibold mt-0.5 leading-tight">
                {portalTitle}
              </span>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyShopId}
                  title="Click to copy Shop ID"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold text-black bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer group shadow-2xs"
                >
                  <span className="text-black font-bold tracking-tight">{effectiveShopId}</span>
                  <Copy className="w-2.5 h-2.5 text-slate-700 group-hover:text-black shrink-0" />
                </button>
                {(user?.is_verified || sellerLevelProgress?.kyc_verified) && (
                  <span
                    data-testid="seller-private-kyc-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                    title="KYC Verification is strictly private to your Seller Dashboard and Admin Panel"
                  >
                    <BadgeCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>KYC Verified</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 12 Navigation Items */}
          <div className="p-1 space-y-1 flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
            {navigationItems.map((item) => {
              const IconComp = item.icon;
              const isActive = activeTab === item.key;
              const isLocked = item.locked;

              if (item.isAction) {
                return (
                  <button
                    key={item.key}
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-xs font-semibold text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer mt-1"
                  >
                    <IconComp className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              }

              return (
                <button
                  key={item.key}
                  onClick={() => handleTabClick(item.key, isLocked)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer group ${
                    isActive
                      ? 'bg-[#008080] text-white shadow-sm shadow-[#008080]/30 font-bold'
                      : isLocked
                      ? 'text-slate-400 bg-slate-50/50 hover:bg-slate-100/80 cursor-not-allowed'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <IconComp
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-white' : isLocked ? 'text-slate-400' : 'text-slate-400 group-hover:text-slate-700'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.key === 'notifications_tab' ? (
                    unreadNotificationsCount > 0 ? (
                      <span className={`min-w-5 h-5 px-1 rounded-full text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 ${isActive ? 'bg-white/30 text-white' : 'bg-rose-500'}`}>
                        {unreadNotificationsCount}
                      </span>
                    ) : null
                  ) : isLocked ? (
                    <span className="p-1 rounded-md bg-amber-100/80 text-amber-800 text-[9px] font-bold flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-600" />
                      <span>Locked</span>
                    </span>
                  ) : item.key === 'kyc' ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black shrink-0 uppercase tracking-wider ${
                        sellerStatus === 'approved'
                          ? (isActive ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700')
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {sellerStatus === 'approved' ? 'APPROVED' : sellerStatus.toUpperCase()}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Bottom Card: "Grow Together" with Organic Waves */}
          <div className="relative mt-3 overflow-hidden rounded-2xl bg-gradient-to-b from-[#F2FBF9] to-[#E4F5F1] border border-teal-100/60 p-4 shrink-0">
            <h4 className="font-serif italic font-bold text-base text-slate-800">
              Grow Together”
            </h4>
            {dashboardLogoUrl && !dashboardLogoError ? (
              <div className="mt-1.5">
                <img
                  src={dashboardLogoUrl}
                  alt="Platform Dashboard Logo"
                  referrerPolicy="no-referrer"
                  onError={() => setDashboardLogoError(true)}
                  className="h-6 w-auto max-w-[140px] object-contain"
                />
              </div>
            ) : (
              <p className="text-xs font-bold text-slate-700 mt-1">AR Market BD</p>
            )}
            <p className="text-[10px] text-slate-500 leading-tight mt-0.5">Your Success, Our Priority</p>

            {/* Organic Teal Waves Graphic */}
            <div className="mt-2 -mx-4 -mb-4">
              <svg viewBox="0 0 200 60" className="w-full h-12 block" preserveAspectRatio="none">
                <path
                  d="M0 35 Q 50 15, 100 30 T 200 20 L 200 60 L 0 60 Z"
                  fill="#0D9488"
                  opacity="0.85"
                />
                <path
                  d="M0 45 Q 60 25, 120 40 T 200 30 L 200 60 L 0 60 Z"
                  fill="#005656"
                />
              </svg>
            </div>
          </div>

        </aside>

        {/* ================= RIGHT MAIN AREA (Header + Dynamic Content) ================= */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          
          {/* Top Header Bar */}
          <header className="bg-white rounded-3xl border border-slate-200/90 px-4 sm:px-6 py-2.5 mb-3 sm:mb-4 flex items-center justify-between gap-4 shadow-xs shrink-0">
            {/* Mobile Hamburger Menu & Logo */}
            <div className="flex items-center gap-3 lg:hidden">
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                className="p-2 rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Open Navigation Menu"
              >
                <Menu className="w-5 h-5 text-slate-800" />
              </button>
              <div className="flex items-center gap-2 min-w-0">
                {dashboardLogoUrl && !dashboardLogoError && (
                  <img
                    src={dashboardLogoUrl}
                    alt="Platform Dashboard Logo"
                    referrerPolicy="no-referrer"
                    onError={() => setDashboardLogoError(true)}
                    className="h-7 w-auto max-w-[115px] object-contain shrink-0"
                  />
                )}
                <div className="w-8 h-8 rounded-lg bg-[#008080] flex items-center justify-center text-white font-extrabold text-xs shrink-0 overflow-hidden">
                  {user?.avatar && user.avatar.trim() ? (
                    <OptimizedImage src={user.avatar} alt="Logo" className="w-full h-full object-cover" />
                  ) : (
                    (user?.store_name || 'AR').slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="leading-tight min-w-0 flex flex-col">
                  <span className="font-extrabold text-xs text-slate-900 block truncate">{user?.store_name || 'AR Market BD'}</span>
                  <span className="text-[9px] text-teal-800 font-semibold leading-tight">{portalTitle}</span>
                  <div className="mt-0.5">
                    <button
                      type="button"
                      onClick={handleCopyShopId}
                      title="Click to copy Shop ID"
                      className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[8.5px] font-mono font-bold text-black bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer group shadow-2xs"
                    >
                      <span className="text-black font-bold tracking-tight">{effectiveShopId}</span>
                      <Copy className="w-2 h-2 text-slate-700 group-hover:text-black shrink-0" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Desktop Left Spacer */}
            <div className="hidden lg:block" />

            {/* Right Controls: Notifications & Profile Pill */}
            <div className="flex items-center gap-2 sm:gap-3 ml-auto">
              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsNotificationsOpen((prev) => !prev)}
                  className="p-2.5 rounded-full hover:bg-slate-100 text-slate-600 relative transition-colors cursor-pointer"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4 text-slate-600" />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center ring-2 ring-white">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </button>

                {/* Popover */}
                {isNotificationsOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsNotificationsOpen(false)} />
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-50 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <h4 className="font-extrabold text-xs text-slate-900">Notifications</h4>
                        <div className="flex items-center gap-2">
                          {unreadNotificationsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => handleMarkSellerNotificationsRead()}
                              className="text-[10px] font-bold text-[#008080] hover:underline cursor-pointer"
                            >
                              Mark all read
                            </button>
                          )}
                          <span className="text-[10px] font-bold text-[#008080] bg-[#008080]/10 px-2 py-0.5 rounded-md">
                            Real-time
                          </span>
                        </div>
                      </div>
                      <div className="py-2 space-y-2 max-h-64 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <div className="py-6 text-center text-xs text-slate-400">
                            No notifications at this time.
                          </div>
                        ) : (
                          notifications.map((n) => {
                            const isStockAlert =
                              (n.category === 'low_stock' || n.category === 'out_of_stock') && Boolean(n.product_id);
                            const isDeductionAlert =
                              n.category === 'deduction' || n.target_tab === 'deductions';
                            return (
                              <div
                                key={n.id}
                                onClick={() => {
                                  if (isStockAlert && n.product_id) {
                                    handleOpenProductStockEditor(n.product_id, n.id);
                                  } else if (isDeductionAlert) {
                                    if (!n.read) handleMarkSellerNotificationsRead(n.id);
                                    if (n.invoice_number) {
                                      setPendingDeductionInvoiceNumber(n.invoice_number);
                                    }
                                    setIsNotificationsOpen(false);
                                    setActiveTab('deductions');
                                  } else if (!n.read) {
                                    handleMarkSellerNotificationsRead(n.id);
                                  }
                                }}
                                className={`p-2.5 rounded-xl border text-xs space-y-1 cursor-pointer transition-colors ${
                                  isStockAlert
                                    ? n.category === 'out_of_stock'
                                      ? 'bg-rose-50/70 border-rose-200 hover:bg-rose-50'
                                      : 'bg-amber-50/80 border-amber-200 hover:bg-amber-50'
                                    : isDeductionAlert
                                    ? 'bg-amber-50/60 border-amber-200 hover:bg-amber-50'
                                    : n.read
                                    ? 'bg-slate-50 border-slate-100'
                                    : 'bg-teal-50/60 border-teal-200/80'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 font-bold text-slate-800">
                                  <span className="truncate">{n.title}</span>
                                  <span className="text-[9px] font-normal text-slate-400 shrink-0">{n.time}</span>
                                </div>
                                <p className="text-[11px] text-slate-600 leading-snug">{n.message}</p>
                                {isStockAlert && n.product_id && (
                                  <div className="pt-1 flex items-center justify-between">
                                    <span className="text-[10px] font-bold text-amber-800">
                                      Click to update stock
                                    </span>
                                    <span className="text-[10px] font-extrabold text-[#008080]">
                                      Update Stock &rarr;
                                    </span>
                                  </div>
                                )}
                                {isDeductionAlert && (
                                  <div className="pt-1 flex items-center justify-between">
                                    <span className="text-[10px] font-bold text-amber-800">
                                      {n.invoice_number ? `Invoice ${n.invoice_number}` : 'Deduction Ledger'}
                                    </span>
                                    <span className="text-[10px] font-extrabold text-[#008080]">
                                      View / Download Invoice &rarr;
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* User Profile Pill ("Elena Rostova / Retailer") */}
              <div className="relative">
                <button
                  type="button"
                  aria-label="Open profile menu"
                  onClick={() => setIsProfileDropdownOpen((prev) => !prev)}
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border border-slate-200 hover:border-[#008080]/40 bg-slate-50/80 hover:bg-slate-100 transition-all cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-full bg-[#008080] text-white flex items-center justify-center font-bold text-xs overflow-hidden shrink-0 border border-teal-600/30">
                    {user?.avatar && user.avatar.trim() ? (
                      <OptimizedImage src={user.avatar} alt={user?.store_name || user?.name || 'Avatar'} className="w-full h-full object-cover" />
                    ) : (
                      (user?.store_name || user?.name || 'S').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="text-left hidden sm:block">
                    <p className="text-xs font-bold text-slate-800 leading-none">
                      {user?.store_name || user?.name || 'Elena Rostova'}
                    </p>
                    <p className="text-[10px] text-slate-400 font-medium leading-tight mt-0.5">
                      {businessType || 'Retailer'}
                    </p>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
                </button>

                {/* Dropdown */}
                {isProfileDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsProfileDropdownOpen(false)} />
                    <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in duration-150">
                      <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#008080] text-white flex items-center justify-center font-bold text-xs overflow-hidden shrink-0 border border-teal-600/30">
                          {user?.avatar && user.avatar.trim() ? (
                            <OptimizedImage src={user.avatar} alt="Avatar" className="w-full h-full object-cover" />
                          ) : (
                            (user?.store_name || user?.name || 'S').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">{user?.store_name || user?.name || 'Elena Rostova'}</p>
                          <p className="text-[10px] text-slate-400 truncate">{user?.email || 'elena.rostova@armarketbd.com'}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileDropdownOpen(false);
                          const targetPath = `/profile/${user?.id || 'me'}`;
                          if (onNavigatePage) {
                            onNavigatePage('user-profile', targetPath);
                          } else {
                            window.history.pushState({ pageId: 'user-profile' }, '', targetPath);
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-[#008080] hover:bg-teal-50/70 flex items-center gap-2 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#008080]" />
                        <span>View Profile</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileDropdownOpen(false);
                          setActiveTab('profile');
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                      >
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <span>Shop Profile Settings</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileDropdownOpen(false);
                          onNavigateHome();
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                      >
                        <Store className="w-3.5 h-3.5 text-slate-400" />
                        <span>Visit Marketplace Store</span>
                      </button>
                      <div className="border-t border-slate-100 mt-1 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileDropdownOpen(false);
                            handleLogout();
                          }}
                          className="w-full text-left px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5 text-rose-500" />
                          <span>Logout</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Main Scrollable Content */}
          <main className="flex-1 min-w-0 overflow-y-auto pb-20 lg:pb-6 pr-1 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
          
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
                      fieldType="nid_front"
                      value={nidFront}
                      onChange={setNidFront}
                      onUploadingChange={handleKycUploadingChange}
                      helperText="Clear photo or scan of NID front side"
                      aspectHint="JPG, PNG, WebP, AVIF · Max 15MB"
                    />
                    <KycFileUpload
                      label="NID Back Image"
                      required
                      fieldType="nid_back"
                      value={nidBack}
                      onChange={setNidBack}
                      onUploadingChange={handleKycUploadingChange}
                      helperText="Clear photo or scan of NID back side"
                      aspectHint="JPG, PNG, WebP, AVIF · Max 15MB"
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
                        fieldType="trade_license"
                        value={tradeLicense}
                        onChange={setTradeLicense}
                        onUploadingChange={handleKycUploadingChange}
                        helperText="Official Trade License or Incorporation Certificate"
                        aspectHint="JPG, PNG, WebP, AVIF · Max 15MB"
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
                      fieldType="photo"
                      value={ownPhoto}
                      onChange={setOwnPhoto}
                      onUploadingChange={handleKycUploadingChange}
                      helperText="Recent clear front-facing photograph of the merchant"
                      aspectHint="JPG, PNG, WebP, AVIF · Max 15MB"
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
                    <OptimizedImage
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
                          <OptimizedImage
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
                          <OptimizedImage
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
                          <label className="px-4 py-2 bg-[#008080]/10 hover:bg-[#008080]/20 text-[#008080] border border-[#008080]/30 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs">
                            <Camera className="w-3.5 h-3.5 text-[#008080]" />
                            <span>Upload Logo Image</span>
                            <input
                              id="seller-shop-logo-file-input"
                              type="file"
                              accept="image/*"
                              onChange={handleLogoFileChange}
                              className="hidden"
                            />
                          </label>
                          {shopLogo && shopLogo.trim() !== '' && (
                            <button
                              type="button"
                              onClick={() => {
                                setShopLogo('');
                                const el = document.getElementById('seller-shop-logo-file-input') as HTMLInputElement;
                                if (el) el.value = '';
                              }}
                              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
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
                          <OptimizedImage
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
                        <label className="px-4 py-2 bg-[#008080]/10 hover:bg-[#008080]/20 text-[#008080] border border-[#008080]/30 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs">
                          <ImageIcon className="w-3.5 h-3.5 text-[#008080]" />
                          <span>Upload Cover Banner</span>
                          <input
                            id="seller-shop-cover-file-input"
                            type="file"
                            accept="image/*"
                            onChange={handleCoverFileChange}
                            className="hidden"
                          />
                        </label>

                        {shopCover && shopCover.trim() !== '' && (
                          <button
                            type="button"
                            onClick={() => {
                              setShopCover('');
                              const el = document.getElementById('seller-shop-cover-file-input') as HTMLInputElement;
                              if (el) el.value = '';
                            }}
                            className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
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

          {/* 1. Dashboard View (Unlocked & Mockup Synchronized) */}
          {activeTab === 'dashboard' && isApproved && (
            <div className="space-y-4 sm:space-y-5">
              <PickupReminder onOpen={() => setActiveTab('pickup')} />
              {/* ================= HERO WELCOME BANNER ================= */}
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#005252] via-[#008080] to-[#0A9E9E] p-5 sm:p-7 text-white shadow-lg shadow-[#008080]/15">
                {/* Date Badge Top Right */}
                <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-semibold text-teal-100 border border-white/20 shadow-xs">
                  <span>📅</span>
                  <span>Oct 26, 2026</span>
                </div>

                <div className="relative z-10 max-w-xl pr-0 sm:pr-48">
                  <span className="text-xs sm:text-sm font-medium text-teal-100 flex items-center gap-1.5">
                    <span>Hello, {user?.store_name || user?.name || 'Shop Owner'}</span>
                    <span>👋</span>
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1 font-display tracking-tight">
                    Welcome Back!
                  </h2>
                  <p className="text-xs sm:text-sm text-teal-100/90 mt-1 font-normal">
                    Let's make your business bigger and better.
                  </p>

                  {/* 4 Feature Tags */}
                  <div className="flex items-center gap-2 mt-4 flex-wrap">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-medium text-white border border-white/20 shadow-2xs">
                      <span>🏷️</span>
                      <span>Sell More</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-medium text-white border border-white/20 shadow-2xs">
                      <span>📋</span>
                      <span>Manage Orders</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-medium text-white border border-white/20 shadow-2xs">
                      <span>📈</span>
                      <span>Grow Faster</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-medium text-white border border-white/20 shadow-2xs">
                      <span>🌿</span>
                      <span>AR Market BD</span>
                    </div>
                  </div>
                </div>

                {/* 3D Illustration Right Side */}
                <div className="absolute right-0 bottom-0 top-0 w-40 sm:w-64 pointer-events-none flex items-center justify-end overflow-hidden opacity-90 sm:opacity-100">
                  <OptimizedImage
                    src={welcomeBannerImg}
                    alt="Welcome Illustration"
                    className="h-full w-full object-contain object-right drop-shadow-2xl"
                  />
                </div>
              </div>

              {/* ================= SELLER LEVEL PROGRESS CARD ================= */}
              {sellerLevelProgress && (
                <div
                  data-testid="seller-level-progress-card"
                  className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      {sellerLevelProgress.badge_url ? (
                        <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center p-2 shrink-0">
                          <img
                            src={sellerLevelProgress.badge_url}
                            alt={sellerLevelProgress.current_level_label}
                            className="w-10 h-10 object-contain"
                          />
                        </div>
                      ) : (
                        <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                          <Crown className="w-6 h-6" />
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#008080]">
                            Seller Level Status
                          </span>
                          {(user?.is_verified || sellerLevelProgress.kyc_verified) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <BadgeCheck className="w-3 h-3" />
                              <span>KYC Verified (Private)</span>
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">
                          {sellerLevelProgress.current_level_label}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {sellerLevelProgress.next_level
                            ? `Next Tier: ${sellerLevelProgress.next_level_label}`
                            : 'Maximum Gold Seller Tier Achieved'}
                        </p>
                      </div>
                    </div>

                    <div className="sm:text-right min-w-[160px]">
                      <div className="flex items-center sm:justify-end justify-between gap-2 text-xs font-bold text-slate-700 mb-1">
                        <span>Overall Progress</span>
                        <span className="text-[#008080] tabular-nums">{sellerLevelProgress.overall_progress}%</span>
                      </div>
                      <div className="w-full sm:w-44 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#008080] transition-all duration-500"
                          style={{ width: `${sellerLevelProgress.overall_progress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {sellerLevelProgress.in_grace_period && sellerLevelProgress.grace_expires_at && (
                    <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        <strong>Downgrade Grace Period Active:</strong> Maintain required metrics by{' '}
                        <strong>{new Date(sellerLevelProgress.grace_expires_at).toLocaleDateString()}</strong> to retain your{' '}
                        {sellerLevelProgress.current_level_label} badge.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {([
                      { key: 'completedOrders', item: sellerLevelProgress.requirements.completedOrders, suffix: ' orders' },
                      { key: 'completionRate', item: sellerLevelProgress.requirements.completionRate, suffix: '%' },
                      { key: 'averageRating', item: sellerLevelProgress.requirements.averageRating, suffix: ' ★' },
                      { key: 'accountAgeDays', item: sellerLevelProgress.requirements.accountAgeDays, suffix: ' days' },
                    ] as const).map(({ key, item, suffix }) => (
                      <div key={key} className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700">{item.label}</span>
                          {item.completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[10px] font-bold text-[#008080] tabular-nums">{item.percent}%</span>
                          )}
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              item.completed ? 'bg-emerald-500' : 'bg-[#008080]'
                            }`}
                            style={{ width: `${item.percent}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                          <span>
                            <strong>{item.current}</strong> / {item.target}
                            {suffix}
                          </span>
                          {!item.completed && (
                            <span className="text-[10px] font-semibold text-amber-700">
                              Need {item.remaining}
                              {suffix}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeCommissionFreeStatus?.isActive && activeCommissionFreeStatus.endAt && (
                <div className="bg-white rounded-2xl border border-teal-200/90 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#008080] border border-teal-200 flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          New Seller Commission-Free Period Active
                        </span>
                        <span className="px-2.5 py-0.5 rounded-md bg-teal-50 text-[#008080] border border-teal-200 text-[11px] font-black tabular-nums">
                          0% Platform Commission
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Orders placed during this window incur 0% Category, Seller, and Platform commission. COD &amp; Delivery charges still apply normally.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:items-end shrink-0 bg-teal-50/70 px-3.5 py-2 rounded-xl border border-teal-200/80">
                    <span className="text-xs font-black text-[#008080] tabular-nums">
                      {activeCommissionFreeStatus.remainingDays > 0
                        ? `${activeCommissionFreeStatus.remainingDays} ${activeCommissionFreeStatus.remainingDays === 1 ? 'Day' : 'Days'} Remaining`
                        : `${activeCommissionFreeStatus.remainingHours} ${activeCommissionFreeStatus.remainingHours === 1 ? 'Hour' : 'Hours'} Remaining`}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600">
                      Ends on{' '}
                      {new Date(activeCommissionFreeStatus.endAt).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>
              )}

              {/* Low Stock & Out-of-Stock Action Banner */}
              {(lowStockCount > 0 || stockOutCount > 0) && (
                <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          Inventory Stock Attention Needed
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {lowStockCount > 0 && (
                            <span>
                              <strong className="text-amber-800 tabular-nums">{lowStockCount}</strong> product{lowStockCount === 1 ? '' : 's'} at or below {LOW_STOCK_THRESHOLD} units.{' '}
                            </span>
                          )}
                          {stockOutCount > 0 && (
                            <span>
                              <strong className="text-rose-700 tabular-nums">{stockOutCount}</strong> Out of Stock (auto-hidden from marketplace until restocked).
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProductCatalogFilter(lowStockCount > 0 ? 'low_stock' : 'stock_out');
                        setActiveTab('products');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                    >
                      Review in Catalog
                    </button>
                  </div>

                  {lowStockCatalogProducts.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                      {lowStockCatalogProducts.slice(0, 3).map((lp) => (
                        <div
                          key={lp.id}
                          className="bg-white rounded-xl border border-amber-200/80 px-3 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{lp.title}</p>
                            <p className="text-[11px] font-bold text-amber-700 tabular-nums">
                              {lp.stock} units remaining
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenProductStockEditor(lp.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#008080]/10 hover:bg-[#008080] text-[#008080] hover:text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                          >
                            Update Stock
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ================= 6 STAT CARDS (RESPONSIVE 3x2 GRID) ================= */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                
                {/* Card 1: Current Amount (Withdrawable Balance) */}
                <div
                  onClick={() => setActiveTab('earnings')}
                  className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-teal-300 transition-all cursor-pointer group select-none"
                  title="Click to view Earnings & Withdrawal"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-10 h-10 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Wallet className="w-5 h-5 text-[#008080]" />
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsWithdrawModalOpen(true);
                        }}
                        className="text-[11px] font-bold text-white bg-[#008080] hover:bg-[#006666] px-3 py-1 rounded-full shadow-2xs transition-colors cursor-pointer"
                      >
                        Withdraw
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-500">Current Amount</span>
                      {Number(overviewStats.totalOutstandingDeduction || 0) > 0 ? (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('deductions');
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                          title="Click to view Outstanding Deduction Ledger"
                        >
                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                          <span>Due ৳ {Number(overviewStats.totalOutstandingDeduction).toLocaleString('en-BD')}</span>
                        </span>
                      ) : overviewStats.escrowLockedAmount > 0 ? (
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md font-mono tabular-nums whitespace-nowrap shrink-0"
                          title="Pre-delivery order funds are securely locked in escrow until marked Delivered"
                        >
                          <Lock className="w-2.5 h-2.5 shrink-0" />
                          <span>Escrow ৳ {overviewStats.escrowLockedAmount.toLocaleString('en-BD')}</span>
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 font-display tracking-tight tabular-nums">
                      ৳ {overviewStats.currentAmount.toLocaleString('en-BD')}
                    </p>
                    <div className="flex items-center justify-between text-[11px] mt-2">
                      {overviewStats.currentAmount > 0 ? (
                        <span className="font-bold text-[#008080]">Net ready for payout</span>
                      ) : overviewStats.escrowOrdersCount > 0 ? (
                        <span className="font-semibold text-amber-700 inline-flex items-center gap-1">
                          <Lock className="w-3 h-3 shrink-0" />
                          <span>{overviewStats.escrowOrdersCount} awaiting delivery</span>
                        </span>
                      ) : (
                        <span className="font-semibold text-slate-500 inline-flex items-center gap-1">
                          <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>Unlocks on delivery</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsWithdrawModalOpen(true);
                        }}
                        className="text-slate-500 hover:text-[#008080] font-semibold transition-colors cursor-pointer"
                      >
                        Details &rarr;
                      </button>
                    </div>
                  </div>
                  {/* Teal SVG Sparkline */}
                  <div className="mt-3 -mx-2 -mb-2">
                    <svg viewBox="0 0 100 24" className="w-full h-8 overflow-visible">
                      <path
                        d="M 0 18 Q 20 22, 35 15 T 70 17 T 100 8"
                        fill="none"
                        stroke="#008080"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

                {/* Card 2: Total Orders */}
                <div
                  onClick={() => setActiveTab('orders')}
                  className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-sky-300 transition-all cursor-pointer group select-none"
                  title="Click to view Orders Management"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <FileText className="w-5 h-5 text-sky-600" />
                      </div>
                      <span className="text-[10px] font-bold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-100">
                        Orders
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 block">Total Orders</span>
                    <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 font-display tracking-tight">
                      {overviewStats.totalOrders}
                    </p>
                    <div className="flex items-center justify-between text-[11px] mt-2">
                      <span className="font-bold text-sky-600">
                        {overviewStats.deliveredOrdersCount || 0} delivered
                      </span>
                      <span className="text-slate-400 group-hover:text-sky-600 transition-colors">Manage &rarr;</span>
                    </div>
                  </div>
                  {/* Blue SVG Sparkline */}
                  <div className="mt-3 -mx-2 -mb-2">
                    <svg viewBox="0 0 100 24" className="w-full h-8 overflow-visible">
                      <path
                        d="M 0 19 Q 25 10, 50 18 T 80 14 T 100 6"
                        fill="none"
                        stroke="#0284C7"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

                {/* Card 3: Net Revenue (All Time) */}
                <div
                  onClick={() => setActiveTab('earnings')}
                  className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer group select-none"
                  title="Click to view Revenue Breakdown"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <TrendingUp className="w-5 h-5 text-emerald-600" />
                      </div>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                        Earnings
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 block">Net Revenue</span>
                    <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 font-display tracking-tight tabular-nums">
                      ৳ {overviewStats.netRevenue.toLocaleString('en-BD')}
                    </p>
                    <div className="flex items-center justify-between text-[11px] mt-2">
                      <span className="font-bold text-emerald-600">
                        {overviewStats.deliveredOrdersCount > 0
                          ? 'Delivered net (after commission & COD)'
                          : 'Unlocks on delivery'}
                      </span>
                      <span className="text-slate-400 group-hover:text-emerald-600 transition-colors">Ledger &rarr;</span>
                    </div>
                  </div>
                  {/* Emerald SVG Sparkline */}
                  <div className="mt-3 -mx-2 -mb-2">
                    <svg viewBox="0 0 100 24" className="w-full h-8 overflow-visible">
                      <path
                        d="M 0 16 Q 20 20, 45 13 T 75 16 T 100 7"
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

                {/* Card 4: Total Live Products (Replaces Total Customers) */}
                <div
                  onClick={() => {
                    setProductCatalogFilter('live');
                    setActiveTab('products');
                  }}
                  className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-indigo-300 transition-all cursor-pointer group select-none"
                  title="Click to view Live Products in Catalog"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Layers className="w-5 h-5 text-indigo-600" />
                      </div>
                      <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
                        Active
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 block">Total Live Products</span>
                    <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 font-display tracking-tight">
                      {overviewStats.totalLiveProducts > 0 ? overviewStats.totalLiveProducts : liveProductCount}
                    </p>
                    <div className="flex items-center justify-between text-[11px] mt-2">
                      <span className="font-bold text-indigo-600">Active in marketplace</span>
                      <span className="text-slate-400 group-hover:text-indigo-600 transition-colors">Catalog &rarr;</span>
                    </div>
                  </div>
                  {/* Indigo SVG Sparkline */}
                  <div className="mt-3 -mx-2 -mb-2">
                    <svg viewBox="0 0 100 24" className="w-full h-8 overflow-visible">
                      <path
                        d="M 0 18 Q 30 12, 55 19 T 80 13 T 100 8"
                        fill="none"
                        stroke="#6366F1"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

                {/* Card 5: Total Stock Products */}
                <div
                  onClick={() => {
                    setProductCatalogFilter('all');
                    setActiveTab('products');
                  }}
                  className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-amber-300 transition-all cursor-pointer group select-none"
                  title="Click to view Total Stock Units in Catalog"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Boxes className="w-5 h-5 text-amber-600" />
                      </div>
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-100">
                        Inventory
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 block">Total Stock Products</span>
                    <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 font-display tracking-tight">
                      {(overviewStats.totalStockProducts > 0 ? overviewStats.totalStockProducts : totalStockCount).toLocaleString('en-BD')}{' '}
                      <span className="text-xs font-medium text-slate-400">units</span>
                    </p>
                    <div className="flex items-center justify-between text-[11px] mt-2">
                      <span className="font-bold text-amber-600">Available units</span>
                      <span className="text-slate-400 group-hover:text-amber-600 transition-colors">Inspect &rarr;</span>
                    </div>
                  </div>
                  {/* Amber SVG Sparkline */}
                  <div className="mt-3 -mx-2 -mb-2">
                    <svg viewBox="0 0 100 24" className="w-full h-8 overflow-visible">
                      <path
                        d="M 0 17 Q 25 21, 50 14 T 75 16 T 100 9"
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

                {/* Card 6: Stock Out Products */}
                <div
                  onClick={() => {
                    setProductCatalogFilter('stock_out');
                    setActiveTab('products');
                  }}
                  className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-rose-300 transition-all cursor-pointer group select-none"
                  title="Click to filter 0-stock products requiring restock"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <AlertTriangle className="w-5 h-5 text-rose-600" />
                      </div>
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        (overviewStats.stockOutProducts > 0 || stockOutCount > 0)
                          ? 'text-rose-700 bg-rose-50 border-rose-200'
                          : 'text-slate-600 bg-slate-50 border-slate-200'
                      }`}>
                        {(overviewStats.stockOutProducts > 0 || stockOutCount > 0) ? 'Action Required' : 'Healthy'}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 block">Stock Out Products</span>
                    <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 font-display tracking-tight">
                      {overviewStats.stockOutProducts > 0 ? overviewStats.stockOutProducts : stockOutCount}{' '}
                      <span className="text-xs font-medium text-rose-500">items</span>
                    </p>
                    <div className="flex items-center justify-between text-[11px] mt-2">
                      <span className="font-bold text-rose-600">
                        {(overviewStats.stockOutProducts > 0 || stockOutCount > 0) ? 'Needs restocking' : 'All items in stock'}
                      </span>
                      <span className="text-slate-400 group-hover:text-rose-600 transition-colors">Filter &rarr;</span>
                    </div>
                  </div>
                  {/* Rose SVG Sparkline */}
                  <div className="mt-3 -mx-2 -mb-2">
                    <svg viewBox="0 0 100 24" className="w-full h-8 overflow-visible">
                      <path
                        d="M 0 10 Q 25 18, 50 12 T 75 20 T 100 17"
                        fill="none"
                        stroke="#E11D48"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

              </div>

              {/* ================= MIDDLE ROW: CHARTS ================= */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
                
                {/* Sales Overview Line Chart (7 Cols) */}
                <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center">
                        <TrendingUp className="w-4 h-4 text-[#008080]" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-sm text-slate-900">Sales Overview</h3>
                        <p className="text-[11px] text-slate-400">Your sales performance at a glance</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 text-xs text-slate-600 bg-slate-50 cursor-pointer font-medium">
                      <span>Last 7 Days</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </div>

                  {/* SVG Chart Graphic */}
                  <div className="pt-4 relative">
                    <svg viewBox="0 0 520 200" className="w-full h-52 sm:h-56 overflow-visible">
                      <defs>
                        <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#008080" stopOpacity="0.28" />
                          <stop offset="100%" stopColor="#008080" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {/* Horizontal Grid Lines & Y-Labels */}
                      <g className="text-[10px] fill-slate-400 font-medium font-sans">
                        <line x1="55" y1="20" x2="510" y2="20" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x="15" y="24">৳60K</text>

                        <line x1="55" y1="58" x2="510" y2="58" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x="15" y="62">৳45K</text>

                        <line x1="55" y1="95" x2="510" y2="95" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x="15" y="99">৳30K</text>

                        <line x1="55" y1="133" x2="510" y2="133" stroke="#F1F5F9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x="15" y="137">৳15K</text>

                        <line x1="55" y1="170" x2="510" y2="170" stroke="#E2E8F0" strokeWidth="1" />
                        <text x="25" y="174">৳0</text>
                      </g>

                      {/* Area Fill & Curve */}
                      {overviewStats.totalSales > 0 ? (
                        <>
                          <path
                            d="M 70 135 Q 120 120, 140 128 T 210 115 T 280 125 T 350 100 T 420 85 T 490 40 L 490 170 L 70 170 Z"
                            fill="url(#salesGradient)"
                          />
                          <path
                            d="M 70 135 Q 120 120, 140 128 T 210 115 T 280 125 T 350 100 T 420 85 T 490 40"
                            fill="none"
                            stroke="#008080"
                            strokeWidth="3"
                            strokeLinecap="round"
                          />

                          {/* Data Points */}
                          <circle cx="70" cy="135" r="4" fill="#008080" stroke="#ffffff" strokeWidth="2" />
                          <circle cx="140" cy="128" r="4" fill="#008080" stroke="#ffffff" strokeWidth="2" />
                          <circle cx="210" cy="115" r="4" fill="#008080" stroke="#ffffff" strokeWidth="2" />
                          <circle cx="280" cy="125" r="4" fill="#008080" stroke="#ffffff" strokeWidth="2" />
                          <circle cx="350" cy="100" r="4" fill="#008080" stroke="#ffffff" strokeWidth="2" />
                          <circle cx="420" cy="85" r="4" fill="#008080" stroke="#ffffff" strokeWidth="2" />
                          
                          {/* Active Peak Point with Tooltip */}
                          <circle cx="490" cy="40" r="6" fill="#008080" stroke="#ffffff" strokeWidth="3" className="drop-shadow-md" />
                          
                          {/* Tooltip Tag */}
                          <g transform="translate(425, 0)">
                            <rect x="0" y="0" width="85" height="26" rx="8" fill="#043E3E" className="drop-shadow-lg" />
                            <text x="42" y="12" textAnchor="middle" className="text-[9px] font-extrabold fill-teal-200">
                              ৳ {overviewStats.totalSales.toLocaleString()}
                            </text>
                            <text x="42" y="21" textAnchor="middle" className="text-[8px] font-medium fill-slate-300">
                              Oct 26
                            </text>
                          </g>
                        </>
                      ) : (
                        <>
                          {/* Zero Mock Baseline */}
                          <path
                            d="M 70 170 L 490 170"
                            fill="none"
                            stroke="#CBD5E1"
                            strokeWidth="2"
                            strokeDasharray="4 4"
                          />
                          <text x="280" y="100" textAnchor="middle" className="text-xs font-semibold fill-slate-400">
                            No sales activity recorded in this period yet
                          </text>
                        </>
                      )}

                      {/* X-Axis Date Labels */}
                      <g className="text-[10px] fill-slate-400 font-medium font-sans">
                        <text x="70" y="190" textAnchor="middle">Oct 20</text>
                        <text x="140" y="190" textAnchor="middle">Oct 21</text>
                        <text x="210" y="190" textAnchor="middle">Oct 22</text>
                        <text x="280" y="190" textAnchor="middle">Oct 23</text>
                        <text x="350" y="190" textAnchor="middle">Oct 24</text>
                        <text x="420" y="190" textAnchor="middle">Oct 25</text>
                        <text x="490" y="190" textAnchor="middle">Oct 26</text>
                      </g>
                    </svg>
                  </div>
                </div>

                {/* Order Status Donut Chart (5 Cols) */}
                <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center">
                        <Package className="w-4 h-4 text-[#008080]" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-sm text-slate-900">Order Status</h3>
                        <p className="text-[11px] text-slate-400">Current order processing status</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 text-xs text-slate-600 bg-slate-50 cursor-pointer font-medium">
                      <span>This Week</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-6 py-4">
                    {/* Donut Chart SVG */}
                    <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                        {/* Background track */}
                        <circle cx="50" cy="50" r="38" fill="transparent" stroke="#F1F5F9" strokeWidth="12" />
                        
                        {totalBreakdownOrders > 0 ? (
                          (() => {
                            const circumference = 238.76;
                            let currentOffset = 0;
                            return roleOrderStatusList.map((item) => {
                              if (item.count <= 0) return null;
                              const strokeDash = (item.count / totalBreakdownOrders) * circumference;
                              const offset = currentOffset;
                              currentOffset += strokeDash;
                              return (
                                <circle
                                  key={item.key}
                                  cx="50"
                                  cy="50"
                                  r="38"
                                  fill="transparent"
                                  stroke={item.color}
                                  strokeWidth="12"
                                  strokeDasharray={`${strokeDash} ${circumference}`}
                                  strokeDashoffset={`-${offset}`}
                                />
                              );
                            });
                          })()
                        ) : (
                          <circle cx="50" cy="50" r="38" fill="transparent" stroke="#E2E8F0" strokeWidth="12" />
                        )}
                      </svg>

                      {/* Center Summary Counter */}
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                        <span className="text-2xl font-black text-slate-900 leading-none">
                          {totalBreakdownOrders}
                        </span>
                        <span className="text-[9px] font-bold text-slate-400 tracking-tight mt-1">
                          Total Orders
                        </span>
                      </div>
                    </div>

                    {/* Donut Legend */}
                    <div className="flex-1 w-full space-y-1.5 text-xs">
                      {roleOrderStatusList.map((item) => {
                        const pct = totalBreakdownOrders > 0
                          ? Math.round((item.count / totalBreakdownOrders) * 100)
                          : 0;
                        return (
                          <div key={item.key} className="flex items-center justify-between">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className="text-slate-600 font-medium truncate">{item.label}</span>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-bold text-slate-800">{item.count}</span>
                              <span className="text-slate-400 w-10 text-right">
                                {pct}%
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

              </div>

              {/* ================= BOTTOM ROW (3 Columns) ================= */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-5">
                
                {/* Column 1: Top Selling Products (4 Cols) */}
                <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
                      <div className="flex items-center gap-2">
                        <Crown className="w-4 h-4 text-amber-500" />
                        <h3 className="font-extrabold text-sm text-slate-900">Top Selling Products</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('products')}
                        className="text-xs font-bold text-[#008080] hover:underline cursor-pointer"
                      >
                        View All
                      </button>
                    </div>

                    <div className="space-y-3">
                      {(overviewStats.topProducts.length > 0
                        ? overviewStats.topProducts
                        : sellerProducts.slice(0, 4)
                      ).map((prod: any, idx: number) => (
                        <div key={prod.id || idx} className="flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center border border-slate-100">
                              {prod.image_url || prod.image ? (
                                <OptimizedImage
                                  src={prod.image_url || prod.image}
                                  alt={prod.name || prod.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Package className="w-5 h-5 text-slate-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 truncate leading-tight">
                                {prod.name || prod.title || 'Product'}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {prod.sold_count ?? 0} sold • ৳{Number(prod.price || 0).toLocaleString()}
                              </p>
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 shrink-0">
                            <span>↑</span>
                            <span>{prod.trend || '15%'}</span>
                          </span>
                        </div>
                      ))}

                      {overviewStats.topProducts.length === 0 && sellerProducts.length === 0 && (
                        <div className="py-6 text-center text-xs text-slate-400 space-y-1">
                          <p className="font-semibold text-slate-600">No products recorded yet</p>
                          <p className="text-[11px]">List your products to start tracking top sales</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Column 2: Recent Orders Table (5 Cols) */}
                <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-2">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#008080]" />
                        <h3 className="font-extrabold text-sm text-slate-900">Recent Orders</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('orders')}
                        className="text-xs font-bold text-[#008080] hover:underline cursor-pointer"
                      >
                        View All
                      </button>
                    </div>

                    {overviewStats.recentOrders.length > 0 || sellerOrders.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="text-slate-400 font-semibold text-[10px] uppercase border-b border-slate-100">
                              <th className="py-2 pr-2">#</th>
                              <th className="py-2 px-2">Customer</th>
                              <th className="py-2 px-2">Amount</th>
                              <th className="py-2 pl-2 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(overviewStats.recentOrders.length > 0
                              ? overviewStats.recentOrders
                              : sellerOrders.slice(0, 4)
                            ).map((o: any, idx: number) => {
                              const orderNum = o.order_number || o.id?.slice(-4) || String(1020 + idx);
                              const st = (o.status || 'confirmed').toLowerCase();
                              return (
                                <tr key={o.id || idx} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="py-2.5 pr-2 font-mono font-bold text-slate-500 text-[11px]">
                                    #{orderNum}
                                  </td>
                                  <td className="py-2.5 px-2">
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-800 truncate leading-tight">
                                        {o.customer_name || o.buyer_name || 'Customer'}
                                      </p>
                                      <p className="text-[10px] text-slate-400">
                                        {o.customer_city || 'Dhaka'}
                                      </p>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-2 font-bold text-slate-900">
                                    ৳{Number(o.amount || o.total_amount || 0).toLocaleString()}
                                  </td>
                                  <td className="py-2.5 pl-2 text-right">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold capitalize ${
                                        st === 'confirmed'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : st === 'processing'
                                          ? 'bg-blue-100 text-blue-800'
                                          : st === 'shipped'
                                          ? 'bg-purple-100 text-purple-800'
                                          : st === 'pending'
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-teal-100 text-teal-800'
                                      }`}
                                    >
                                      {st.replace(/_/g, ' ')}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="py-8 text-center text-xs text-slate-400 space-y-1">
                        <p className="font-semibold text-slate-600">No orders received yet</p>
                        <p className="text-[11px]">Confirmed orders will appear here automatically</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Column 3: Better Sales Bigger Dreams Promotional Card (3 Cols) */}
                <div className="lg:col-span-3 rounded-3xl bg-gradient-to-b from-[#E7F6F3] via-[#DCF1ED] to-[#C9ECE5] border border-teal-100/70 p-5 shadow-xs flex flex-col justify-between overflow-hidden relative min-h-[220px]">
                  {/* 3D Parcel Box Center */}
                  <div className="w-full h-32 flex items-center justify-center relative">
                    <OptimizedImage
                      src={promoBoxImg}
                      alt="Better Sales Promotional Parcel"
                      className="h-28 w-28 object-contain drop-shadow-xl hover:scale-105 transition-transform"
                    />
                  </div>

                  {/* Typography & Brand Tag */}
                  <div className="relative z-10 pt-2 text-left">
                    <h3 className="text-lg font-black text-[#004747] leading-tight font-display tracking-tight">
                      Better Sales<br />Bigger Dreams
                    </h3>
                    <div className="flex items-center gap-1.5 mt-3">
                      <div className="w-5 h-5 rounded-md bg-[#008080] flex items-center justify-center text-white font-extrabold text-[10px]">
                        AR
                      </div>
                      <span className="text-[10px] font-bold text-teal-900 tracking-wide">
                        AR Market BD Retailer Portal
                      </span>
                    </div>
                  </div>

                  {/* Organic Wave Graphic at Bottom */}
                  <div className="absolute -bottom-1 -left-2 -right-2 pointer-events-none">
                    <svg viewBox="0 0 100 24" className="w-full h-7 block" preserveAspectRatio="none">
                      <path
                        d="M 0 15 Q 30 8, 60 16 T 100 10 L 100 24 L 0 24 Z"
                        fill="#008080"
                        opacity="0.15"
                      />
                    </svg>
                  </div>
                </div>

              </div>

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
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex flex-wrap items-center bg-slate-100 p-1 rounded-xl text-xs font-semibold border border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => setProductCatalogFilter('all')}
                      className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        productCatalogFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All ({sellerProducts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProductCatalogFilter('live')}
                      className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        productCatalogFilter === 'live'
                          ? 'bg-white text-indigo-700 shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Live ({liveProductCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProductCatalogFilter('low_stock')}
                      className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        productCatalogFilter === 'low_stock'
                          ? 'bg-white text-amber-700 shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Low Stock ({lowStockCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProductCatalogFilter('stock_out')}
                      className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                        productCatalogFilter === 'stock_out'
                          ? 'bg-white text-rose-700 shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Stock Out ({stockOutCount})
                    </button>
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
              </div>

              {lowStockCount > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                    <p className="text-xs text-amber-900">
                      <strong className="font-extrabold">{lowStockCount} product{lowStockCount === 1 ? '' : 's'}</strong> reached Low Stock (&le; {LOW_STOCK_THRESHOLD} units). Increase stock above {LOW_STOCK_THRESHOLD} to automatically clear the alert.
                    </p>
                  </div>
                  {productCatalogFilter !== 'low_stock' && (
                    <button
                      type="button"
                      onClick={() => setProductCatalogFilter('low_stock')}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      Show Low Stock
                    </button>
                  )}
                </div>
              )}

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
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                        {displayedCatalogProducts.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-12 text-center text-slate-500">
                              <p className="font-semibold text-sm text-slate-700">
                                No products found matching &ldquo;{productCatalogFilter === 'stock_out' ? 'Stock Out' : productCatalogFilter === 'low_stock' ? 'Low Stock' : 'Live'}&rdquo; filter.
                              </p>
                              <button
                                type="button"
                                onClick={() => setProductCatalogFilter('all')}
                                className="mt-2 text-xs font-bold text-[#008080] hover:underline cursor-pointer"
                              >
                                View all {sellerProducts.length} products &rarr;
                              </button>
                            </td>
                          </tr>
                        ) : paginatedCatalogProducts.map((p) => (
                            <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-3.5 px-4 flex items-center gap-3">
                              <OptimizedImage
                                src={p.image_url || p.image_urls?.[0] || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=80&q=80'}
                                alt={p.title}
                                className="w-10 h-10 rounded-lg object-cover bg-slate-100 border border-slate-200 shrink-0"
                              />
                              <div className="min-w-0">
                                <h4 className="font-bold text-slate-900 truncate max-w-[200px]" title={p.title}>
                                  {p.title}
                                </h4>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`text-[10px] font-semibold ${
                                    (parseInt(String(p.stock), 10) || 0) <= 0 || p.status === 'out_of_stock'
                                      ? 'text-rose-600'
                                      : (parseInt(String(p.stock), 10) || 0) <= LOW_STOCK_THRESHOLD
                                      ? 'text-amber-700'
                                      : 'text-slate-400 capitalize'
                                  }`}>
                                    {(parseInt(String(p.stock), 10) || 0) <= 0 || p.status === 'out_of_stock'
                                      ? 'Out of Stock · Hidden'
                                      : (parseInt(String(p.stock), 10) || 0) <= LOW_STOCK_THRESHOLD
                                      ? 'Low Stock'
                                      : p.status || 'active'}
                                  </span>
                                  {(p.image_urls?.length || 0) > 1 && (
                                    <span className="text-[9px] font-bold text-[#008080] bg-teal-50 px-1.5 py-0.2 rounded">
                                      {p.image_urls.length} photos
                                    </span>
                                  )}
                                </div>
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
                                className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg text-[10px] font-bold tabular-nums border ${
                                  (parseInt(String(p.stock), 10) || 0) <= 0 || p.status === 'out_of_stock'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : (parseInt(String(p.stock), 10) || 0) <= LOW_STOCK_THRESHOLD
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {(parseInt(String(p.stock), 10) || 0) <= 0
                                  ? '0 units'
                                  : (parseInt(String(p.stock), 10) || 0) <= LOW_STOCK_THRESHOLD
                                  ? `${p.stock} units · Low`
                                  : `${p.stock} units`}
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
                                <button
                                  type="button"
                                  onClick={() => handleToggleSellerFeatured(p)}
                                  disabled={togglingFeaturedProductId === p.id}
                                  aria-pressed={Boolean(p.is_featured)}
                                  aria-label={`Toggle Featured Product Listing for ${p.title}`}
                                  title="Toggle Featured Product Listing"
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase border transition-all cursor-pointer disabled:opacity-50 ${
                                    p.is_featured
                                      ? 'bg-amber-500 text-white border-amber-600 shadow-2xs hover:bg-amber-600'
                                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-[#008080] hover:text-[#008080] hover:bg-teal-50'
                                  }`}
                                >
                                  <Star className={`w-2.5 h-2.5 ${p.is_featured ? 'fill-white text-white' : ''}`} />
                                  <span>{p.is_featured ? 'FEATURED ON' : 'SET FEATURED'}</span>
                                </button>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="relative inline-block text-right">
                                <button
                                  type="button"
                                  onClick={(e) => handleToggleProductDropdown(e, p.id)}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer shadow-2xs ${
                                    activeProductDropdownId === p.id
                                      ? 'bg-teal-50 text-[#008080] border-teal-300 ring-2 ring-[#008080]/15'
                                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-transparent hover:border-slate-300'
                                  }`}
                                >
                                  <span>Actions</span>
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                      activeProductDropdownId === p.id ? 'rotate-180 text-[#008080]' : 'text-slate-500'
                                    }`}
                                  />
                                </button>

                                {activeProductDropdownId === p.id && productDropdownPosition && (
                                  <>
                                    <div
                                      className="fixed inset-0 z-40 bg-transparent"
                                      onClick={() => {
                                        setActiveProductDropdownId(null);
                                        setProductDropdownPosition(null);
                                      }}
                                    />
                                    <div
                                      style={{
                                        position: 'fixed',
                                        top: productDropdownPosition.top !== undefined ? `${productDropdownPosition.top}px` : 'auto',
                                        bottom: productDropdownPosition.bottom !== undefined ? `${productDropdownPosition.bottom}px` : 'auto',
                                        right: `${productDropdownPosition.right}px`,
                                      }}
                                      className={`w-44 rounded-2xl bg-white shadow-2xl border border-slate-200 z-50 py-1.5 text-left animate-in fade-in zoom-in-95 duration-100 ${
                                        productDropdownPosition.openUpward ? 'origin-bottom-right' : 'origin-top-right'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveProductDropdownId(null);
                                          setProductDropdownPosition(null);
                                          handleOpenEditProduct(p);
                                        }}
                                        className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-teal-50 hover:text-[#008080] flex items-center gap-2 transition-colors cursor-pointer"
                                      >
                                        <Edit2 className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#008080]" />
                                        <span>Edit Product</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveProductDropdownId(null);
                                          setProductDropdownPosition(null);
                                          handleToggleSellerFeatured(p);
                                        }}
                                        className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:text-amber-700 flex items-center gap-2 transition-colors cursor-pointer border-t border-slate-100"
                                      >
                                        <Star className={`w-3.5 h-3.5 ${p.is_featured ? 'fill-amber-500 text-amber-500' : 'text-slate-500'}`} />
                                        <span>{p.is_featured ? 'Remove Featured' : 'Featured Listing'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveProductDropdownId(null);
                                          setProductDropdownPosition(null);
                                          setProductToDelete(p);
                                        }}
                                        className="w-full px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer border-t border-slate-100"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                        <span>Delete Product</span>
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="p-3 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-400 font-bold text-center">
                    Displaying {displayedCatalogProducts.length} of {sellerProducts.length} premium products listed in your seller account.
                  </div>
                  <PaginationControl
                    page={productsPagination.page}
                    totalPages={productsPagination.totalPages}
                    totalItems={productsPagination.totalItems}
                    pageSize={productsPagination.pageSize}
                    onPageChange={productsPagination.setPage}
                    onPageSizeChange={productsPagination.setPageSize}
                    itemLabel="products"
                    hideWhenEmpty
                  />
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

                    const allSelected =
                      paginatedDisplayedOrders.length > 0 &&
                      paginatedDisplayedOrders.every((o) => selectedOrderIds.includes(o.id));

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
                                ? `Select All (${paginatedDisplayedOrders.length})`
                                : allSelected
                                ? 'Deselect All'
                                : `Selected ${selectedOrderIds.length} of ${paginatedDisplayedOrders.length}`}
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

                  {paginatedDisplayedOrders.map((order) => {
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
                            <p className="text-slate-500 mt-1">{order.buyer_address}, {order.buyer_district}</p>
                            {order.customer_level_summary && (
                              <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-xl bg-teal-50/80 border border-teal-200/80 text-[11px]">
                                <span className="font-bold text-[#008080]">
                                  Customer Level: {order.customer_level_summary.level_label}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-600">
                                  Orders: <strong>{order.customer_level_summary.completed_orders}</strong>
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-700">
                                  Purchase: <strong>৳{Math.round(order.customer_level_summary.total_purchase).toLocaleString()}</strong>
                                </span>
                              </div>
                            )}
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
                                        <OptimizedImage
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
                                <p
                                  className="text-xs font-semibold text-slate-600 mt-1 line-clamp-2"
                                  title={(order.items || [])
                                    .map((i: any) => {
                                      const parts = [
                                        i.selected_color ? `Color: ${i.selected_color}` : '',
                                        i.selected_size ? `Size: ${i.selected_size}` : '',
                                      ].filter(Boolean);
                                      return parts.length > 0 ? `${i.title} [${parts.join(', ')}]` : i.title;
                                    })
                                    .filter(Boolean)
                                    .join(', ')}
                                >
                                  Items: {order.items?.length || 0} product(s)
                                  {(order.items || []).length > 0 &&
                                    ` (${(order.items || [])
                                      .map((i: any) => {
                                        const parts = [
                                          i.selected_color ? `Color: ${i.selected_color}` : '',
                                          i.selected_size ? `Size: ${i.selected_size}` : '',
                                        ].filter(Boolean);
                                        return parts.length > 0 ? `${i.title} [${parts.join(', ')}]` : i.title;
                                      })
                                      .filter(Boolean)
                                      .join(', ')})`}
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
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    <PaginationControl
                      page={ordersPagination.page}
                      totalPages={ordersPagination.totalPages}
                      totalItems={ordersPagination.totalItems}
                      pageSize={ordersPagination.pageSize}
                      onPageChange={ordersPagination.setPage}
                      onPageSizeChange={ordersPagination.setPageSize}
                      itemLabel="orders"
                      hideWhenEmpty
                      className="border-t-0"
                    />
                  </div>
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
                <div className="flex items-center gap-2">
                  {unreadNotificationsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleMarkSellerNotificationsRead()}
                      className="px-3.5 py-2 bg-[#008080]/10 hover:bg-[#008080]/20 text-[#008080] text-xs font-bold rounded-xl transition-colors cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={fetchSellerNotifications}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Refresh</span>
                  </button>
                </div>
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
                  {notifications.map((n) => {
                    const isStockAlert =
                      (n.category === 'low_stock' || n.category === 'out_of_stock') && Boolean(n.product_id);
                    const isDeductionAlert =
                      n.category === 'deduction' || n.target_tab === 'deductions';
                    return (
                      <div
                        key={n.id}
                        onClick={() => {
                          if (isStockAlert && n.product_id) {
                            handleOpenProductStockEditor(n.product_id, n.id);
                          } else if (isDeductionAlert) {
                            if (!n.read) handleMarkSellerNotificationsRead(n.id);
                            if (n.invoice_number) {
                              setPendingDeductionInvoiceNumber(n.invoice_number);
                            }
                            setActiveTab('deductions');
                          }
                        }}
                        className={`p-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          isStockAlert || isDeductionAlert
                            ? 'bg-amber-50/40 hover:bg-amber-50/80 cursor-pointer'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          <div
                            className={`p-2.5 rounded-xl mt-0.5 shrink-0 ${
                              n.category === 'out_of_stock'
                                ? 'bg-rose-50 text-rose-600'
                                : n.category === 'low_stock' || isDeductionAlert
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-teal-50 text-[#008080]'
                            }`}
                          >
                            {isStockAlert || isDeductionAlert ? (
                              <AlertTriangle className="w-4 h-4" />
                            ) : (
                              <Bell className="w-4 h-4" />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm font-bold text-slate-900">{n.title}</h4>
                              {!n.read && (
                                <span className="text-[10px] bg-rose-100 text-rose-700 font-bold px-2 py-0.5 rounded-full">
                                  New
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                          {isStockAlert && n.product_id && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenProductStockEditor(n.product_id, n.id);
                              }}
                              className="px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Update Stock
                            </button>
                          )}
                          {isDeductionAlert && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!n.read) handleMarkSellerNotificationsRead(n.id);
                                if (n.invoice_number) {
                                  setPendingDeductionInvoiceNumber(n.invoice_number);
                                }
                                setActiveTab('deductions');
                              }}
                              className="px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {n.invoice_number ? 'View / Download Invoice' : 'View Deductions'}
                            </button>
                          )}
                          <span className="text-[11px] text-slate-400 whitespace-nowrap">{n.time}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'pickup' && <SellerPickupView onShowToast={onShowToast} />}

          {/* 4.5 Payment Methods View */}
          {activeTab === 'payment_methods' && (
            <SellerPaymentMethodsView
              paymentMethods={sellerPaymentMethods}
              isLoading={isLoadingPaymentMethods}
              userId={user?.id}
              onShowToast={onShowToast}
              onMethodsChange={(updated) => {
                setSellerPaymentMethods(updated);
                if (updateUserSession) {
                  updateUserSession({ payment_methods: updated } as any);
                }
              }}
            />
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
                    Delivery-gated financial balance — unlocks after commission &amp; COD fee deduction only when orders are marked Delivered.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    fetchOverviewStats(true);
                    fetchSellerWithdrawals(true);
                  }}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${overviewStats.isLoading || isLoadingWithdrawals ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {activeCommissionFreeStatus?.isActive && activeCommissionFreeStatus.endAt && (
                <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#006666]">
                    <Clock className="w-4 h-4 text-[#008080] shrink-0" />
                    <span>
                      Commission-Free Period Active: 0% Platform / Category / Seller Commission (COD &amp; Delivery charges apply normally)
                    </span>
                  </div>
                  <span className="font-black text-[#008080] tabular-nums shrink-0">
                    {activeCommissionFreeStatus.remainingDays > 0
                      ? `${activeCommissionFreeStatus.remainingDays}d left`
                      : `${activeCommissionFreeStatus.remainingHours}h left`}{' '}
                    • Ends{' '}
                    {new Date(activeCommissionFreeStatus.endAt).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Card 1: Current Amount */}
                <div className="p-5 rounded-2xl bg-teal-50 border border-teal-200/80 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-teal-800 font-bold">Current Amount</span>
                      <button
                        type="button"
                        onClick={() => setIsWithdrawModalOpen(true)}
                        className="text-[11px] font-bold text-white bg-[#008080] hover:bg-[#006666] px-3 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Withdraw
                      </button>
                    </div>
                    <p className="text-2xl font-extrabold text-[#008080] mt-2 font-mono tabular-nums">
                      ৳ {overviewStats.currentAmount.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-teal-200/60">
                    <span className="text-[11px] text-teal-700/90 font-medium">
                      {overviewStats.currentAmount > 0
                        ? 'Available withdrawable balance'
                        : 'Escrow protected until Delivered'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsWithdrawModalOpen(true)}
                      className="text-[11px] font-bold text-[#008080] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Details &rarr;
                    </button>
                  </div>
                </div>

                {/* Card 2: Pending Amount (Click to filter Pending requests) */}
                <button
                  type="button"
                  onClick={() => handleToggleWithdrawalFilter('pending')}
                  className={`text-left p-5 rounded-2xl border transition-all flex flex-col justify-between cursor-pointer group ${
                    withdrawalHistoryFilter === 'pending'
                      ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-400/25 shadow-xs'
                      : 'bg-amber-50/70 border-amber-200/80 hover:border-amber-400 hover:bg-amber-50'
                  }`}
                >
                  <div className="w-full">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-amber-800 font-bold flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-600" />
                        <span>Pending Amount</span>
                      </span>
                      <span className="text-[11px] font-semibold text-amber-700 font-mono tabular-nums">
                        {withdrawalHistory.length > 0 ? withdrawalAggregates.pendingCount : overviewStats.pendingCount} req
                      </span>
                    </div>
                    <p className="text-2xl font-extrabold text-amber-800 mt-2 font-mono tabular-nums">
                      ৳ {(withdrawalHistory.length > 0 ? withdrawalAggregates.pendingAmount : overviewStats.pendingAmount).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="flex items-center justify-between w-full mt-3 pt-2 border-t border-amber-200/60 text-[11px]">
                    <span className="text-amber-700/90 font-medium">
                      Awaiting admin payout
                    </span>
                    <span className="font-bold text-amber-800 group-hover:underline whitespace-nowrap">
                      {withdrawalHistoryFilter === 'pending' ? 'Filtered ✓' : 'View Pending →'}
                    </span>
                  </div>
                </button>

                {/* Card 3: Paid Amount (Click to filter Paid requests) */}
                <button
                  type="button"
                  onClick={() => handleToggleWithdrawalFilter('paid')}
                  className={`text-left p-5 rounded-2xl border transition-all flex flex-col justify-between cursor-pointer group ${
                    withdrawalHistoryFilter === 'paid'
                      ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/25 shadow-xs'
                      : 'bg-emerald-50/70 border-emerald-200/80 hover:border-emerald-400 hover:bg-emerald-50'
                  }`}
                >
                  <div className="w-full">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-emerald-800 font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Paid Amount</span>
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700 font-mono tabular-nums">
                        {withdrawalHistory.length > 0 ? withdrawalAggregates.paidCount : overviewStats.paidCount} paid
                      </span>
                    </div>
                    <p className="text-2xl font-extrabold text-emerald-800 mt-2 font-mono tabular-nums">
                      ৳ {(withdrawalHistory.length > 0 ? withdrawalAggregates.paidAmount : overviewStats.paidAmount).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="flex items-center justify-between w-full mt-3 pt-2 border-t border-emerald-200/60 text-[11px]">
                    <span className="text-emerald-700/90 font-medium">
                      Total settled payouts
                    </span>
                    <span className="font-bold text-emerald-800 group-hover:underline whitespace-nowrap">
                      {withdrawalHistoryFilter === 'paid' ? 'Filtered ✓' : 'View Paid →'}
                    </span>
                  </div>
                </button>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">Withdrawal Request</h3>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-[#008080] font-mono tabular-nums">
                      Available: ৳ {overviewStats.currentAmount.toLocaleString('en-BD')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsWithdrawModalOpen(true)}
                      className="px-4 py-2 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>Withdraw Funds</span>
                    </button>
                  </div>
                </div>
                {/* Configured Payout Account Summary */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-[#008080]" />
                      <span>Configured Withdrawal Account</span>
                    </div>
                    {sellerPaymentMethods.length > 0 ? (
                      (() => {
                        const primary =
                          sellerPaymentMethods.find((m) => m.is_default) || sellerPaymentMethods[0];
                        const prov = primary.provider || primary.type || 'bKash';
                        const num = primary.account_number || primary.number || '';
                        return (
                          <p className="text-xs text-slate-600">
                            <span className="font-bold text-[#008080]">{prov}</span>
                            {primary.account_type ? ` (${primary.account_type})` : ''} —{' '}
                            <span className="font-mono font-bold text-slate-900">{num}</span>
                            {primary.bank_name ? ` · ${primary.bank_name}` : ''}
                            {sellerPaymentMethods.length > 1 && (
                              <span className="text-slate-400 ml-1">
                                (+{sellerPaymentMethods.length - 1} more)
                              </span>
                            )}
                          </p>
                        );
                      })()
                    ) : (
                      <p className="text-xs text-amber-700 font-medium">
                        No payout account configured yet. Add bKash, Nagad, Rocket, or Bank Account to receive withdrawals.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('payment_methods')}
                    className="px-3.5 py-2 bg-[#008080]/10 hover:bg-[#008080]/20 text-[#008080] border border-[#008080]/30 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-auto whitespace-nowrap"
                  >
                    {sellerPaymentMethods.length > 0 ? 'Manage Payment Methods' : 'Add Payment Method'}
                  </button>
                </div>

                {overviewStats.currentAmount <= 0 ? (
                  overviewStats.escrowLockedAmount <= 0 ? (
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>
                        No available balance for withdrawal right now. Once customer orders reach Delivered status, your net payout (after commission &amp; COD fee) unlocks automatically.
                      </span>
                    </p>
                  ) : null
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600">
                      Your store has an available balance of <span className="font-bold text-[#008080] font-mono tabular-nums">৳ {overviewStats.currentAmount.toLocaleString('en-BD')}</span>. Click <span className="font-bold text-slate-900">Withdraw Funds</span> above to submit a payout request directly to your saved account.
                    </p>
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Payout Eligibility:</span>
                      <span className="font-bold text-emerald-600">Ready for instant withdrawal request</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Withdrawal History Table */}
              <div
                ref={withdrawalHistorySectionRef}
                className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4 scroll-mt-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Withdrawal History
                      {withdrawalHistoryFilter === 'pending' && ' — Pending Requests'}
                      {withdrawalHistoryFilter === 'paid' && ' — Paid Payouts'}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Unique Payment Request IDs, submission timestamps, and settlement paid dates.
                    </p>
                  </div>

                  {/* Synced Filter Tabs (All | Pending | Paid) */}
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setWithdrawalHistoryFilter('all')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        withdrawalHistoryFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All ({withdrawalHistory.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setWithdrawalHistoryFilter('pending')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        withdrawalHistoryFilter === 'pending'
                          ? 'bg-amber-500 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-amber-700'
                      }`}
                    >
                      Pending ({withdrawalAggregates.pendingCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setWithdrawalHistoryFilter('paid')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        withdrawalHistoryFilter === 'paid'
                          ? 'bg-[#008080] text-white shadow-2xs'
                          : 'text-slate-600 hover:text-[#008080]'
                      }`}
                    >
                      Paid ({withdrawalAggregates.paidCount})
                    </button>
                  </div>
                </div>

                {filteredWithdrawalHistory.length === 0 ? (
                  <div className="py-8 text-center space-y-2.5">
                    <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-bold text-slate-700">
                      {withdrawalHistoryFilter === 'pending'
                        ? 'No pending withdrawal requests'
                        : withdrawalHistoryFilter === 'paid'
                        ? 'No paid payouts completed yet'
                        : 'No withdrawal requests yet'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {withdrawalHistoryFilter === 'all'
                        ? 'Submit a withdrawal request from your Current Amount card to see payout records here.'
                        : 'Click Show All Requests to view your complete withdrawal history.'}
                    </p>
                    {withdrawalHistoryFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setWithdrawalHistoryFilter('all')}
                        className="mt-1 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                      >
                        Show All Requests
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 tracking-wide">
                          <th className="py-2.5 pr-4 whitespace-nowrap">Payment Request ID</th>
                          <th className="py-2.5 pr-4 whitespace-nowrap">Payout Account</th>
                          <th className="py-2.5 pr-4 whitespace-nowrap">Payment Request Date</th>
                          <th className="py-2.5 pr-4 whitespace-nowrap">Payment Paid Date</th>
                          <th className="py-2.5 pr-4 text-right whitespace-nowrap">Amount</th>
                          <th className="py-2.5 text-right whitespace-nowrap">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {paginatedWithdrawalHistory.map((wd, idx) => {
                          const statusLower = (wd.status || 'pending').toLowerCase();
                          const isPaid =
                            statusLower === 'completed' ||
                            statusLower === 'approved' ||
                            statusLower === 'paid';
                          const isReady = statusLower === 'ready';
                          const isRejected = statusLower === 'rejected';
                          const paidTimestamp = isPaid ? wd.paid_at || wd.processed_at || wd.updated_at : null;
                          const requestIdDisplay =
                            wd.request_code || `WR-${10000 + filteredWithdrawalHistory.length - (withdrawalPagination.startIndex + idx)}`;
                          const statusClass = isPaid
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : isReady
                            ? 'bg-teal-50 text-[#008080] border-teal-200'
                            : isRejected
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200';

                          return (
                            <tr key={wd.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 pr-4 whitespace-nowrap">
                                <span className="font-mono tabular-nums font-bold text-[#008080]">
                                  {requestIdDisplay}
                                </span>
                                {(wd.admin_note || wd.note) && (
                                  <span className="block text-[11px] text-slate-400 truncate max-w-[190px] mt-0.5">
                                    {wd.admin_note || wd.note}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 pr-4">
                                <div className="font-semibold text-slate-900">
                                  {wd.payment_provider}
                                  {wd.account_type ? ` · ${wd.account_type}` : ''}
                                </div>
                                <div className="text-[11px] font-mono tabular-nums text-slate-500">
                                  {wd.account_number}
                                  {wd.bank_name ? ` · ${wd.bank_name}` : ''}
                                </div>
                              </td>
                              <td className="py-3 pr-4 text-slate-700 whitespace-nowrap font-mono tabular-nums">
                                <div>
                                  {new Date(wd.created_at).toLocaleDateString('en-BD', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                  })}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {new Date(wd.created_at).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </div>
                              </td>
                              <td className="py-3 pr-4 whitespace-nowrap font-mono tabular-nums">
                                {paidTimestamp ? (
                                  <div>
                                    <div className="text-emerald-700 font-semibold">
                                      {new Date(paidTimestamp).toLocaleDateString('en-BD', {
                                        year: 'numeric',
                                        month: 'short',
                                        day: 'numeric',
                                      })}
                                    </div>
                                    <div className="text-[11px] text-emerald-600/80">
                                      {new Date(paidTimestamp).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </div>
                                  </div>
                                ) : isReady ? (
                                  <span className="text-[#008080] font-sans text-[11px] font-semibold">
                                    Ready for payout
                                  </span>
                                ) : isRejected ? (
                                  <span className="text-rose-600 font-sans text-[11px] font-medium">
                                    Rejected{wd.processed_at ? ` · ${new Date(wd.processed_at).toLocaleDateString('en-BD', { month: 'short', day: 'numeric' })}` : ''}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-sans text-[11px]">
                                    Awaiting payout
                                  </span>
                                )}
                              </td>
                              <td className="py-3 pr-4 text-right font-mono tabular-nums font-extrabold text-[#008080] whitespace-nowrap">
                                ৳ {Number(wd.amount || 0).toLocaleString('en-BD')}
                              </td>
                              <td className="py-3 text-right whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusClass}`}
                                >
                                  {statusLower === 'pending' && <Clock className="w-3 h-3" />}
                                  {isReady && <CheckCircle2 className="w-3 h-3" />}
                                  {isPaid && <CheckCircle2 className="w-3 h-3" />}
                                  {isRejected && <XCircle className="w-3 h-3" />}
                                  <span>{isPaid ? 'Paid' : isReady ? 'Ready' : isRejected ? 'Rejected' : 'Pending'}</span>
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <PaginationControl
                    page={withdrawalPagination.page}
                    totalPages={withdrawalPagination.totalPages}
                    totalItems={withdrawalPagination.totalItems}
                    pageSize={withdrawalPagination.pageSize}
                    onPageChange={withdrawalPagination.setPage}
                    onPageSizeChange={withdrawalPagination.setPageSize}
                    itemLabel="withdrawals"
                    hideWhenEmpty
                    className="-mx-5 -mb-5 rounded-b-2xl"
                  />
                </>
                )}
              </div>
            </div>
          )}

          {/* 6. Reviews & Ratings View (Strict Reply-Only for Sellers) */}
          {activeTab === 'reviews' && isApproved && (
            <SellerReviewsView onShowToast={onShowToast} />
          )}

          {/* GROUPS COMMUNITY FEATURE HUB TAB (Identical to Customer Dashboard) */}
          {activeTab === 'groups' && isApproved && (
            <div className="space-y-4">
              <CustomerGroupsView
                userId={user?.id}
                userName={shopName || user?.name || 'Seller'}
                userAvatar={shopLogo || user?.avatar}
                userRole={user?.role || businessType}
                joinedGroups={joinedGroups}
                onGroupsUpdate={(updated) => setJoinedGroups(updated)}
                posts={groupsPosts}
                onPostsUpdate={(updated) => setGroupsPosts(updated)}
                onShowToast={onShowToast}
              />
            </div>
          )}

          {/* HELP & SUPPORT TAB (Identical to Customer Dashboard) */}
          {activeTab === 'support' && (
            <HelpSupportPortal
              tickets={tickets}
              categories={SELLER_SUPPORT_CATEGORIES}
              category={newTicketCategory}
              onCategoryChange={setNewTicketCategory}
              title={newTicketTitle}
              onTitleChange={setNewTicketTitle}
              description={newTicketDesc}
              onDescriptionChange={setNewTicketDesc}
              attachment={ticketAttachment}
              previewUrl={ticketPreviewUrl}
              onFileSelect={handleTicketFileSelect}
              onRemoveAttachment={removeTicketAttachment}
              onSubmit={handleCreateTicket}
              isSubmitting={isSubmittingTicket}
              fileInputId="seller-ticket-attachment"
              onShowToast={onShowToast}
            />
          )}

          {/* 5.5 Deductions & Penalties View */}
          {activeTab === 'deductions' && isApproved && (
            <SellerDeductionsView
              initialInvoiceNumber={pendingDeductionInvoiceNumber}
              onClearInitialInvoice={() => setPendingDeductionInvoiceNumber(null)}
              onShowToast={onShowToast}
            />
          )}

          {/* Fallback view for other unlocked tabs */}
          {activeTab !== 'kyc' && activeTab !== 'security' && activeTab !== 'profile' && activeTab !== 'my_profile' && activeTab !== 'dashboard' && activeTab !== 'products' && activeTab !== 'orders' && activeTab !== 'notifications_tab' && activeTab !== 'payment_methods' && activeTab !== 'pickup' && activeTab !== 'earnings' && activeTab !== 'deductions' && activeTab !== 'reviews' && activeTab !== 'groups' && activeTab !== 'support' && isApproved && (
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
    </div>

    {/* ================= FIXED MOBILE BOTTOM NAVIGATION BAR ================= */}
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-3 py-2 flex items-center justify-around shadow-lg">
      <button
        type="button"
        onClick={() => setActiveTab('dashboard')}
        className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-colors cursor-pointer ${
          activeTab === 'dashboard' ? 'text-[#008080]' : 'text-slate-400 hover:text-slate-700'
        }`}
      >
        <Home className="w-5 h-5" />
        <span className="text-[10px] font-bold">Home</span>
      </button>
      <button
        type="button"
        onClick={() => setActiveTab('orders')}
        className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-colors cursor-pointer ${
          activeTab === 'orders' ? 'text-[#008080]' : 'text-slate-400 hover:text-slate-700'
        }`}
      >
        <ShoppingCart className="w-5 h-5" />
        <span className="text-[10px] font-bold">Orders</span>
      </button>
      <button
        type="button"
        onClick={() => setActiveTab('products')}
        className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-colors cursor-pointer ${
          activeTab === 'products' ? 'text-[#008080]' : 'text-slate-400 hover:text-slate-700'
        }`}
      >
        <Package className="w-5 h-5" />
        <span className="text-[10px] font-bold">Products</span>
      </button>
      <button
        type="button"
        onClick={() => setActiveTab('messages')}
        className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-colors cursor-pointer ${
          activeTab === 'messages' ? 'text-[#008080]' : 'text-slate-400 hover:text-slate-700'
        }`}
      >
        <MessageSquare className="w-5 h-5" />
        <span className="text-[10px] font-bold">Messages</span>
      </button>
      <button
        type="button"
        onClick={() => setIsMobileDrawerOpen(true)}
        className="flex flex-col items-center gap-1 py-1 px-3 rounded-xl text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
      >
        <MoreHorizontal className="w-5 h-5" />
        <span className="text-[10px] font-bold">More</span>
      </button>
    </nav>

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
              isSellerView={true}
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
                  selected_color: it.selected_color || it.selectedColor,
                  selected_color_hex: it.selected_color_hex || it.selectedColorHex,
                  selected_size: it.selected_size || it.selectedSize,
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
      {/* ================= EDIT PRODUCT MODAL (USING EXACT SAME FULL ADD PRODUCT FORM) ================= */}
      {isEditModalOpen && editingProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="relative w-full max-w-6xl my-auto animate-in zoom-in-95 duration-150">
            <AddProductPage
              editProduct={editingProduct}
              isModal={true}
              focusStock={focusEditStock}
              onBackToDashboard={() => {
                setIsEditModalOpen(false);
                setEditingProduct(null);
                setFocusEditStock(false);
              }}
              onShowToast={onShowToast}
              onProductUpdated={(updated) => {
                setSellerProducts((prev) =>
                  prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p))
                );
                fetchSellerNotifications();
                fetchOverviewStats(false);
                window.dispatchEvent(new CustomEvent('products-updated'));
                setIsEditModalOpen(false);
                setEditingProduct(null);
                setFocusEditStock(false);
              }}
            />
          </div>
        </div>
      )}

      {/* ================= DELETE PRODUCT CONFIRMATION MODAL ================= */}
      {productToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-100 text-center space-y-4 animate-in zoom-in-95 duration-150">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto shadow-2xs">
              <Trash2 className="w-7 h-7 text-rose-600" />
            </div>

            <div>
              <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 uppercase tracking-widest">
                Permanent Removal
              </span>
              <h3 className="text-lg font-black text-slate-900 mt-2 font-display">
                Delete This Product?
              </h3>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-2xl flex items-center gap-3 text-left">
              <OptimizedImage
                src={productToDelete.image_url || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=80&q=80'}
                alt={productToDelete.title}
                className="w-12 h-12 rounded-xl object-cover bg-white border border-slate-200 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <h4 className="font-bold text-slate-900 text-xs truncate">{productToDelete.title}</h4>
                <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5 font-mono">
                  <span>SKU: {productToDelete.sku || 'N/A'}</span>
                  <span>•</span>
                  <span className="text-slate-900 font-bold">৳{productToDelete.price}</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to remove this product? It will be permanently removed from your seller catalog and will no longer appear on AR Market BD storefront.
            </p>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setProductToDelete(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Keep Product
              </button>
              <button
                type="button"
                disabled={isDeletingProduct}
                onClick={handleConfirmDeleteProduct}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeletingProduct ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Product</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SELLER WITHDRAWAL REQUEST MODAL ================= */}
      <SellerWithdrawalModal
        isOpen={isWithdrawModalOpen}
        onClose={() => setIsWithdrawModalOpen(false)}
        currentAmount={overviewStats.currentAmount}
        netRevenue={overviewStats.netRevenue}
        withdrawnAmount={overviewStats.withdrawnAmount || 0}
        escrowLockedAmount={overviewStats.escrowLockedAmount}
        escrowOrdersCount={overviewStats.escrowOrdersCount}
        paymentMethods={sellerPaymentMethods}
        userId={user?.id}
        onNavigateToPaymentMethods={() => setActiveTab('payment_methods')}
        onSuccess={(payload) => {
          setOverviewStats((prev) => ({
            ...prev,
            currentAmount: payload.currentAmount,
            withdrawnAmount: payload.withdrawnAmount,
            netRevenue: payload.netRevenue !== undefined ? payload.netRevenue : prev.netRevenue,
            escrowLockedAmount: payload.escrowLockedAmount !== undefined ? payload.escrowLockedAmount : prev.escrowLockedAmount,
            escrowOrdersCount: payload.escrowOrdersCount !== undefined ? payload.escrowOrdersCount : prev.escrowOrdersCount,
            pendingAmount: payload.pendingAmount !== undefined ? payload.pendingAmount : prev.pendingAmount,
            pendingCount: payload.pendingCount !== undefined ? payload.pendingCount : prev.pendingCount,
            paidAmount: payload.paidAmount !== undefined ? payload.paidAmount : prev.paidAmount,
            paidCount: payload.paidCount !== undefined ? payload.paidCount : prev.paidCount,
          }));
          setWithdrawalHistory(payload.withdrawals);
          fetchOverviewStats(false);
          fetchSellerWithdrawals(false);
        }}
        onShowToast={onShowToast}
      />
    </div>
  );
};
