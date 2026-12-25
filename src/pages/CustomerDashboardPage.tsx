import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  User,
  Lock,
  Mail,
  ShoppingBag,
  Building2,
  LogOut,
  Trophy,
  ClipboardList,
  Heart,
  ShoppingCart,
  Users,
  Bell,
  Star,
  Tag,
  UserCheck,
  CreditCard,
  MapPin,
  Settings,
  LifeBuoy,
  Plus,
  Trash2,
  CheckCircle,
  AlertTriangle,
  FileText,
  Camera,
  Image as ImageIcon,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  Menu,
  X,
  Copy,
  Check,
  Clock,
  Sparkles,
  Package,
  Zap,
  Video,
  Newspaper,
  Send,
  Eye,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Product, CartItem } from '../types/marketplace';
import { InvoiceView } from '../components/InvoiceView';
import { couponService, COUPONS_UPDATED_EVENT } from '../services/couponService';
import { INITIAL_DISTRICTS } from '../services/deliverySettings';
import { usePublicLocations, resolveActiveThanasForDistrict } from '../services/locationService';
import { secureFetch } from '../services/authApi';
import { CustomerGroupsView } from '../components/customer/CustomerGroupsView';
import { uploadOptimizedImage, isSupportedImageFile } from '../services/imageUploadService';
import { OptimizedImage } from '../components/OptimizedImage';
import { getCartItemMatchKey } from '../utils/productAttributes';
import { HelpSupportPortal, SupportCategoryOption } from '../components/HelpSupportPortal';
import { levelApi, CustomerLevelProgress } from '../services/levelApi';
import { usePagination } from '../hooks/usePagination';
import PaginationControl from '../components/PaginationControl';
import { useSiteBranding } from '../hooks/useSiteBranding';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../components/ui/native-select';
import { Textarea } from '../components/ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../components/ui/dialog';
import { Sheet, SheetContent, SheetTitle } from '../components/ui/sheet';
import { ThemeToggle } from '../components/ThemeToggle';

const CUSTOMER_SUPPORT_CATEGORIES: SupportCategoryOption[] = [
  { value: 'Logistics', label: 'Logistics & Delivery Delay' },
  { value: 'Damaged', label: 'Damaged / Defective Product Received' },
  { value: 'WrongItem', label: 'Wrong Item Delivered' },
  { value: 'Refund', label: 'Escrow Payment & Refund Dispute' },
  { value: 'Account', label: 'Account Issue' },
  { value: 'Quality', label: 'Product Quality & Description Mismatch' },
  { value: 'General', label: 'General Inquiry & Support' },
];

interface CustomerDashboardPageProps {
  onNavigateHome: () => void;
  onNavigatePage?: (pageId: string, urlPath?: string) => void;
  onShowToast: (msg: string) => void;
  cart: CartItem[];
  onUpdateCartQuantity: (id: string, qty: number) => void;
  onRemoveFromCart: (id: string) => void;
  wishlistProducts: Product[];
  onRemoveFromWishlist: (id: string) => void;
  onAddToCart: (product: Product, qty?: number) => void;
}

type TabKey =
  | 'profile'
  | 'dashboard'
  | 'orders'
  | 'wishlist'
  | 'cart'
  | 'groups'
  | 'notifications'
  | 'coupons'
  | 'following'
  | 'address'
  | 'settings'
  | 'support';

export const CustomerDashboardPage: React.FC<CustomerDashboardPageProps> = ({
  onNavigateHome,
  onNavigatePage,
  onShowToast,
  cart,
  onUpdateCartQuantity,
  onRemoveFromCart,
  wishlistProducts,
  onRemoveFromWishlist,
  onAddToCart,
}) => {
  const { user, logout, setIsMailboxOpen, refreshUser, loginSessionId } = useAuth();
  const { locations } = usePublicLocations();
  const { dashboardLogoUrl } = useSiteBranding();
  const [dashboardLogoError, setDashboardLogoError] = useState(false);
  useEffect(() => {
    setDashboardLogoError(false);
  }, [dashboardLogoUrl]);
  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    if (typeof window !== 'undefined') {
      const urlTab = new URLSearchParams(window.location.search).get('tab') as TabKey | null;
      if (urlTab) return urlTab;
    }
    return 'dashboard';
  });
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [customerId, setCustomerId] = useState<string>(user?.customer_id || user?.id || '');
  const profileFileInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const cropContainerRef = useRef<HTMLDivElement>(null);
  const postImageInputRef = useRef<HTMLInputElement>(null);
  const postVideoInputRef = useRef<HTMLInputElement>(null);

  // --- Cropper Modal & Image Upload Enhancements State ---
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [cropType, setCropType] = useState<'profile' | 'cover'>('profile');
  const [cropRawImage, setCropRawImage] = useState<string>('');
  const [cropZoom, setCropZoom] = useState<number>(1);
  const [cropPan, setCropPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingCrop, setIsDraggingCrop] = useState<boolean>(false);
  const [cropDragStart, setCropDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  React.useEffect(() => {
    if (user?.customer_id || user?.id) {
      setCustomerId(user.customer_id || user.id);
    }
  }, [user?.customer_id, user?.id]);

  // --- 1. Customer Level Progress State ---
  const [orderCount, setOrderCount] = useState(0);
  const [customerLevelProgress, setCustomerLevelProgress] = useState<CustomerLevelProgress | null>(null);
  const level = customerLevelProgress?.current_level_label || 'Bronze – Not Qualified';
  const progress = customerLevelProgress?.overall_progress ?? 0;
  const remaining = customerLevelProgress?.requirements?.completedOrders?.remaining ?? 2;
  const nextLevel = customerLevelProgress?.next_level_label || 'Bronze Customer';

  // --- 2. Orders Management State & Filter ---
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<any | null>(null);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const ordersPagination = usePagination({ totalItems: orders.length });
  const paginatedOrders = ordersPagination.paginateItems(orders);

  // Category classification helpers for order badges
  const isOrderWholesale = (ord: any) => {
    if (ord.order_segment === 'wholesale' || ord.category === 'wholesale' || ord.type === 'wholesale') return true;
    return Boolean(
      ord.items?.some(
        (i: any) =>
          i.segment === 'wholesale' ||
          i.order_segment === 'wholesale' ||
          i.isWholesale ||
          (i.name || i.title || '').toLowerCase().includes('wholesale')
      )
    );
  };

  const isOrderImport = (ord: any) => {
    if (ord.order_segment === 'import' || ord.category === 'import' || ord.type === 'import' || ord.requires_advance || (ord.advance_amount && ord.advance_amount > 0)) return true;
    return Boolean(
      ord.items?.some(
        (i: any) =>
          i.segment === 'import' ||
          i.order_segment === 'import' ||
          i.originCountry ||
          i.isImport ||
          (i.name || i.title || '').toLowerCase().includes('import')
      )
    );
  };

  const isOrderRetail = (ord: any) => {
    if (ord.order_segment === 'retail') return true;
    return !isOrderWholesale(ord) && !isOrderImport(ord);
  };

  const getOrderStatusBadge = (status: string) => {
    const s = (status || 'pending').toLowerCase().trim();
    if (s === 'confirmed') {
      return {
        label: 'CONFIRMED',
        className: 'bg-success/8 text-success border-success/30',
        dotClass: 'bg-success',
      };
    }
    if (s === 'pending_for_advance' || s === 'advance_pending') {
      return {
        label: 'PENDING FOR ADVANCE',
        className: 'bg-warning/8 text-warning border-warning/30',
        dotClass: 'bg-warning animate-pulse',
      };
    }
    if (s === 'paid_advance') {
      return {
        label: 'PAID ADVANCE',
        className: 'bg-primary/8 text-primary border-primary/30',
        dotClass: 'bg-primary',
      };
    }
    if (s === 'import_processing' || s === 'processing') {
      return {
        label: 'IMPORT PROCESSING',
        className: 'bg-info/8 text-info border-info/30',
        dotClass: 'bg-info',
      };
    }
    if (s === 'packing') {
      return {
        label: 'PACKING',
        className: 'bg-warning/14 text-warning border-warning/30',
        dotClass: 'bg-warning',
      };
    }
    if (s === 'awaiting_bangladesh_shipment' || s === 'awaiting_shipment') {
      return {
        label: 'AWAITING BANGLADESH SHIPMENT',
        className: 'bg-info/8 text-info border-info/30',
        dotClass: 'bg-info',
      };
    }
    if (s === 'ready_for_bangladesh_delivery' || s === 'ready_for_shipment') {
      return {
        label: 'READY FOR BANGLADESH DELIVERY',
        className: 'bg-info/8 text-info border-info/30',
        dotClass: 'bg-info',
      };
    }
    if (s === 'shipped') {
      return {
        label: 'SHIPPED',
        className: 'bg-info/8 text-info border-info/30',
        dotClass: 'bg-info',
      };
    }
    if (s === 'delivered' || s === 'completed') {
      return {
        label: 'DELIVERED',
        className: 'bg-success/8 text-success border-success/30',
        dotClass: 'bg-success',
      };
    }
    if (s === 'cancelled') {
      return {
        label: 'CANCELLED',
        className: 'bg-destructive/8 text-destructive border-destructive/30',
        dotClass: 'bg-destructive',
      };
    }
    return {
      label: s.replace(/_/g, ' ').toUpperCase(),
      className: 'bg-muted text-foreground border-border',
      dotClass: 'bg-muted-foreground/60',
    };
  };

  // Fetch real-time orders for the logged-in customer
  const fetchCustomerOrders = async () => {
    try {
      const authHeaders: Record<string, string> = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
      if (user?.id) authHeaders['x-user-id'] = user.id;
      const res = await secureFetch('/api/user/orders', {
        headers: authHeaders,
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (data.success && Array.isArray(data.orders)) {
        const mapped = data.orders.map((o: any) => ({
          ...o,
          id: o.id?.startsWith('#') ? o.id : `#${o.id || 'N/A'}`,
          date: o.created_at ? new Date(o.created_at).toISOString().split('T')[0] : 'N/A',
          total: o.total_amount || 0,
          status: o.status || 'pending',
          buyer_name: o.buyer_name || o.buyerName || o.customer_name || o.customerName || user?.name || 'Customer',
          customerName: o.buyer_name || o.buyerName || o.customer_name || o.customerName || user?.name || 'Customer',
          paymentMethod: o.payment_method || o.payment_gateway || 'Cash on Delivery',
          items: (o.items || []).map((item: any) => ({
            ...item,
            id: item.product_id || item.id,
            name: item.title || item.name || item.product_name || 'Marketplace Item',
            qty: item.quantity || item.qty || 1,
            price: item.unit_price || item.price || 0,
            image:
              item.image ||
              item.image_url ||
              item.thumbnail ||
              item.product?.image ||
              item.product?.image_url ||
              '',
            segment: item.segment || o.order_segment || 'retail',
            seller_name: item.seller_name || o.seller_name || 'Verified Vendor',
          })),
        }));
        setOrders(mapped);
        setOrderCount(mapped.length);
        }
      }
    } catch (error) {
      console.error('Failed to fetch orders:', error);
    } finally {
      setIsLoadingOrders(false);
    }
  };

  const fetchCustomerLevel = async () => {
    try {
      const res = await levelApi.getCustomerProgress();
      if (res.success && res.progress) {
        setCustomerLevelProgress(res.progress);
      }
    } catch {
      // Keep existing progress state
    }
  };

  useEffect(() => {
    fetchCustomerOrders();
    fetchCustomerLevel();
    const interval = setInterval(fetchCustomerOrders, 3000); // Poll every 3s

    const handleSync = () => {
      fetchCustomerOrders();
      fetchCustomerLevel();
    };
    window.addEventListener('order-status-updated', handleSync);
    window.addEventListener('storage', handleSync);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('order-status-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // --- 6. Group Activity & Modern Feed Publisher State ---
  const [joinedGroups, setJoinedGroups] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [newPostContent, setNewPostContent] = useState('');
  const [selectedGroupForPost, setSelectedGroupForPost] = useState('General Discussion');
  const [postAttachmentImage, setPostAttachmentImage] = useState<string | null>(null);
  const [postAttachmentVideo, setPostAttachmentVideo] = useState<string | null>(null);
  const [postAttachmentVideoName, setPostAttachmentVideoName] = useState<string | null>(null);
  const [isComposerExpanded, setIsComposerExpanded] = useState<boolean>(false);
  const [isArticleModalOpen, setIsArticleModalOpen] = useState<boolean>(false);
  const [articleTitle, setArticleTitle] = useState<string>('');
  const [articleBody, setArticleBody] = useState<string>('');

  // --- 7. Notifications State ---
  const [notifications, setNotifications] = useState<any[]>([]);
  const [isNotificationPopoverOpen, setIsNotificationPopoverOpen] = useState(false);
  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  // Helper to guarantee 100% standard English notification formatting
  const formatNotificationItem = (n: any) => {
    let msg = n.msg || n.message || '';
    let title = n.title || 'Notification';
    if (/[\u0980-\u09F2\u09F4-\u09FF]/.test(msg)) {
      const orderMatch = msg.match(/#([A-Za-z0-9_-]+)/);
      const orderId = orderMatch ? orderMatch[1].replace(/-+$/, '') : '';
      const statusMatch = msg.match(/:\s*([A-Za-z0-9_\s-]+)/);
      const status = statusMatch ? statusMatch[1].trim() : 'UPDATED';
      if (orderId) {
        title = `Order #${orderId} ${status}`;
        msg = `Your order #${orderId} status has been updated to: ${status}`;
      } else {
        title = 'Order Update';
        msg = 'Your order status has been updated.';
      }
    }
    return { title, msg };
  };

  // --- 8. Reviews & Ratings State ---
  const [reviews, setReviews] = useState<any[]>([]);
  const [newReviewProduct, setNewReviewProduct] = useState('');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewComment, setNewReviewComment] = useState('');

  const formatCouponCountdown = (remainingMs: number): string => {
    const safeMs = Math.max(0, remainingMs);
    const totalSeconds = Math.floor(safeMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    if (days > 0) {
      return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    }
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  };

  const effectiveUserKey = user?.email || user?.id || user?.customer_id || customerId || 'guest';
  const sessionPopupStorageKey = `armarket_dismissed_coupon_popups_${effectiveUserKey}_${loginSessionId || 'default'}`;

  const readSessionDismissedPopups = (): Record<string, boolean> => {
    try {
      const stored = sessionStorage.getItem(sessionPopupStorageKey);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  };

  const [rawCoupons, setRawCoupons] = useState<any[]>(() => {
    try {
      return couponService.getCachedCoupons();
    } catch {
      return [];
    }
  });
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [dismissedPopupCodes, setDismissedPopupCodes] = useState<Record<string, boolean>>(() =>
    readSessionDismissedPopups()
  );

  // Refresh session dismissal map whenever user or loginSessionId changes (e.g. re-login)
  useEffect(() => {
    setDismissedPopupCodes(readSessionDismissedPopups());
  }, [sessionPopupStorageKey]);

  // 1-second live countdown ticker so popup & Coupon & Reward timers tick and auto-vanish cleanly
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const hasNonCancelledOrder = React.useMemo(() => {
    const hasLocalOrder = orders.some((o: any) => String(o.status || '').toLowerCase() !== 'cancelled');
    if (hasLocalOrder) return true;
    if (orders.length === 0 && Boolean(user?.order_count && user.order_count > 0)) return true;
    return false;
  }, [orders, user?.order_count]);

  const usedCouponCodes = React.useMemo(() => {
    const set = new Set<string>();
    for (const o of orders) {
      if (String(o.status || '').toLowerCase() === 'cancelled') continue;
      const code = String(o.coupon_code || o.couponCode || '').trim().toUpperCase();
      if (code) set.add(code);
    }
    return set;
  }, [orders]);

  const { coupons, bannerPopupCoupon } = React.useMemo(() => {
    const todayStr = new Date(nowMs).toISOString().split('T')[0];
    const userJoinTime = user?.created_at ? new Date(user.created_at).getTime() : NaN;

    const eligibleRaw = (Array.isArray(rawCoupons) ? rawCoupons : []).filter((c) => {
      if (!c || c.status !== 'active') return false;
      const code = String(c.code || '').trim().toUpperCase();
      if (!code) return false;

      // Single-use per account: hide coupons already redeemed by this customer
      if (usedCouponCodes.has(code)) return false;

      // Total usage limit check
      const totalLimit = Number(c.totalUsageLimit ?? c.total_usage_limit ?? 0);
      const timesUsed = Number(c.timesUsed ?? c.times_used ?? 0);
      if (totalLimit > 0 && timesUsed >= totalLimit) return false;

      const isFirstOrder = Boolean(c.firstOrderOnly || c.first_order_only);
      if (isFirstOrder) {
        // Must be an eligible new account created AFTER the coupon was created, with 0 prior orders
        const couponCreatedTime = c.created_at ? new Date(c.created_at).getTime() : NaN;
        if (!Number.isFinite(userJoinTime) || !Number.isFinite(couponCreatedTime) || userJoinTime < couponCreatedTime) {
          return false;
        }
        if (hasNonCancelledOrder) {
          return false;
        }

        const deadlineHours = Number(c.popupDeadlineHours ?? c.popup_deadline_hours ?? 24);
        if (deadlineHours > 0) {
          const expiresAtMs = userJoinTime + deadlineHours * 3600 * 1000;
          if (nowMs >= expiresAtMs) {
            return false; // Offer validity window expired -> auto-vanish
          }
        }
      } else {
        // Regular coupons obey Start Date & Expiry Date
        const startDate = c.startDate || c.start_date || '';
        const expiryDate = c.expiryDate || c.expiry_date || '';
        if (startDate && todayStr < startDate) return false;
        if (expiryDate) {
          const expiryTime = new Date(`${expiryDate}T23:59:59`).getTime();
          if (!isNaN(expiryTime) && nowMs > expiryTime) {
            return false;
          }
        }
      }

      return true;
    });

    const mapped = eligibleRaw.map((c) => {
      const isFirstOrder = Boolean(c.firstOrderOnly || c.first_order_only);
      const deadlineHours = isFirstOrder ? Number(c.popupDeadlineHours ?? c.popup_deadline_hours ?? 24) : 0;
      let remainingMs: number | null = null;
      let countdownText: string | null = null;
      let remainingHoursText: string | null = null;

      if (isFirstOrder && deadlineHours > 0 && Number.isFinite(userJoinTime)) {
        const expiresAtMs = userJoinTime + deadlineHours * 3600 * 1000;
        remainingMs = Math.max(0, expiresAtMs - nowMs);
        countdownText = formatCouponCountdown(remainingMs);
        const remainingHours = remainingMs / (3600 * 1000);
        remainingHoursText =
          remainingHours >= 1
            ? `${Math.floor(remainingHours)}h ${Math.floor((remainingHours % 1) * 60)}m remaining`
            : `${Math.max(1, Math.floor(remainingHours * 60))}m remaining`;
      }

      return {
        code: String(c.code || '').trim().toUpperCase(),
        discount:
          c.discountType === 'percentage'
            ? `${c.value}% OFF`
            : c.discountType === 'fixed'
            ? `৳${c.value} FLAT`
            : 'FREE SHIPPING (0 ৳)',
        desc: isFirstOrder
          ? 'First Order Only · New Customer Exclusive'
          : `${c.categoryRestriction || 'All Categories'} · Funded by ${c.fundedBy}`,
        validUntil: isFirstOrder ? 'While offer timer is active' : c.expiryDate || 'Active',
        popupDeadlineHours: isFirstOrder ? deadlineHours : undefined,
        remainingMs,
        countdownText,
        remainingHoursText,
        firstOrderOnly: isFirstOrder,
        promoteBannerPopup: Boolean(c.promoteBannerPopup || c.promote_banner_popup),
        bannerImage: c.bannerImage || c.banner_image || '',
        categoryRestriction: c.categoryRestriction || 'All Categories',
        minPurchase: Number(c.minPurchase ?? c.min_purchase ?? 0),
        discountType: c.discountType || c.discount_type || 'percentage',
        value: Number(c.value || 0),
        raw: c,
      };
    });

    // Wait until orders finish initial load if user.order_count isn't known, avoiding popup flash for returning buyers
    const ordersResolved = !isLoadingOrders || user?.order_count !== undefined;
    const pop = ordersResolved
      ? mapped.find((c) => {
          // Popup ONLY displays when BOTH First Order Only AND Promote via Banner Popup are ON
          if (!c.firstOrderOnly || !c.promoteBannerPopup) return false;
          if (dismissedPopupCodes[c.code]) return false;
          if (c.remainingMs !== null && c.remainingMs <= 0) return false;
          return true;
        }) || null
      : null;

    return { coupons: mapped, bannerPopupCoupon: pop };
  }, [rawCoupons, nowMs, user?.created_at, user?.order_count, hasNonCancelledOrder, usedCouponCodes, isLoadingOrders, dismissedPopupCodes]);

  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState<number>(0);
  const [appliedCouponItem, setAppliedCouponItem] = useState<any | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [isFreeShipping, setIsFreeShipping] = useState<boolean>(false);
  const [copiedCouponCode, setCopiedCouponCode] = useState<string | null>(null);

  // Session-Scoped Dashboard Popup Close Action:
  // Hides the popup for the current login session only; reappears on next login while the validity window is active.
  const handleDismissBannerPopup = (couponCode: string) => {
    const clean = String(couponCode || '').trim().toUpperCase();
    if (!clean) return;
    setDismissedPopupCodes((prev) => {
      const next = { ...prev, [clean]: true };
      try {
        sessionStorage.setItem(sessionPopupStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const syncCoupons = async () => {
      try {
        const list = await couponService.getCoupons();
        if (Array.isArray(list)) {
          setRawCoupons(list);
        }
      } catch {
        // Fallback
      }
    };

    syncCoupons();

    const intervalId = setInterval(() => {
      syncCoupons();
    }, 5000);

    const handleCouponsUpdated = (e: any) => {
      if (e?.detail?.coupons && Array.isArray(e.detail.coupons)) {
        setRawCoupons(e.detail.coupons);
      } else {
        syncCoupons();
      }
    };

    window.addEventListener(COUPONS_UPDATED_EVENT, handleCouponsUpdated as EventListener);
    return () => {
      window.removeEventListener(COUPONS_UPDATED_EVENT, handleCouponsUpdated as EventListener);
      clearInterval(intervalId);
    };
  }, [user?.id, customerId]);

  // --- 10. Following State ---
  const [followingSellers, setFollowingSellers] = useState<any[]>([]);

  // --- 11. Payment Methods State ---
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [newPayType, setNewPayType] = useState('bKash');
  const [newPayNumber, setNewPayNumber] = useState('');

  // --- 12. Address Book State ---
  const [addresses, setAddresses] = useState<any[]>([]);
  const [newAddrLabel, setNewAddrLabel] = useState('Home');
  const [newAddrName, setNewAddrName] = useState(user?.name || '');
  const [newAddrPhone, setNewAddrPhone] = useState(user?.phone || '');
  const [newAddrDistrict, setNewAddrDistrict] = useState('Dhaka');
  const [newAddrThana, setNewAddrThana] = useState('');
  const [newAddrText, setNewAddrText] = useState('');

  const customerBdDistricts =
    locations.bdDistricts.length > 0 ? locations.bdDistricts : INITIAL_DISTRICTS;
  const customerAvailableThanas = React.useMemo(
    () => resolveActiveThanasForDistrict(locations, newAddrDistrict),
    [locations, newAddrDistrict]
  );

  // Auto-sync thana dropdown when newAddrDistrict or central locations change
  useEffect(() => {
    if (customerAvailableThanas && customerAvailableThanas.length > 0) {
      setNewAddrThana((prev) =>
        customerAvailableThanas.some((t) => t.toLowerCase() === prev.trim().toLowerCase())
          ? prev
          : customerAvailableThanas[0]
      );
    } else {
      setNewAddrThana('');
    }
  }, [newAddrDistrict, customerAvailableThanas]);

  // --- 13. Profile Settings State ---
  const [profilePhoto, setProfilePhoto] = useState(user?.avatar || '');
  const [coverPhoto, setCoverPhoto] = useState(user?.cover_photo || '');
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileEmail, setProfileEmail] = useState(user?.email || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [profileAddress, setProfileAddress] = useState(user?.address || '');

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [realFollowersCount, setRealFollowersCount] = useState<number>(0);

  // --- 14. Help & Support State ---
  const [tickets, setTickets] = useState<any[]>([]);
  const [newTicketTitle, setNewTicketTitle] = useState('');
  const [newTicketCategory, setNewTicketCategory] = useState('');
  const [newTicketDesc, setNewTicketDesc] = useState('');
  const [ticketAttachment, setTicketAttachment] = useState<File | null>(null);
  const [ticketPreviewUrl, setTicketPreviewUrl] = useState<string | null>(null);
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  // Fetch all 100% real user data from backend database
  const fetchUserData = async () => {
    try {
      const authHeaders: Record<string, string> = {};
      if (user?.id) authHeaders['x-user-id'] = user.id;

      const [notifRes, ticketRes, addrRes, payRes, followRes, revRes, groupRes, postRes, profileSummaryRes] = await Promise.all([
        secureFetch('/api/user/notifications', { headers: authHeaders }).catch(() => null),
        secureFetch('/api/user/support-tickets', { headers: authHeaders }).catch(() => null),
        secureFetch('/api/user/addresses', { headers: authHeaders }).catch(() => null),
        secureFetch('/api/user/payment-methods', { headers: authHeaders }).catch(() => null),
        secureFetch('/api/user/following', { headers: authHeaders }).catch(() => null),
        secureFetch('/api/user/reviews', { headers: authHeaders }).catch(() => null),
        secureFetch('/api/user/groups', { headers: authHeaders }).catch(() => null),
        secureFetch('/api/user/posts', { headers: authHeaders }).catch(() => null),
        user?.id ? fetch(`/api/profile/${encodeURIComponent(user.id)}`, { credentials: 'include', headers: authHeaders }).catch(() => null) : Promise.resolve(null),
      ]);

      if (notifRes && notifRes.ok) {
        const d = await notifRes.json();
        if (d.success && Array.isArray(d.notifications)) setNotifications(d.notifications);
      }
      if (ticketRes && ticketRes.ok) {
        const d = await ticketRes.json();
        if (d.success && Array.isArray(d.tickets)) setTickets(d.tickets);
      }
      if (addrRes && addrRes.ok) {
        const d = await addrRes.json();
        if (d.success && Array.isArray(d.addresses)) setAddresses(d.addresses);
      }
      if (payRes && payRes.ok) {
        const d = await payRes.json();
        if (d.success && Array.isArray(d.paymentMethods)) setPaymentMethods(d.paymentMethods);
      }
      if (followRes && followRes.ok) {
        const d = await followRes.json();
        if (d.success && Array.isArray(d.following)) setFollowingSellers(d.following);
      }
      if (profileSummaryRes && profileSummaryRes.ok) {
        const d = await profileSummaryRes.json();
        if (d.success && d.stats && typeof d.stats.followersCount === 'number') {
          setRealFollowersCount(d.stats.followersCount);
        }
      }
      if (revRes && revRes.ok) {
        const d = await revRes.json();
        if (d.success && Array.isArray(d.reviews)) setReviews(d.reviews);
      }
      if (groupRes && groupRes.ok) {
        const d = await groupRes.json();
        if (d.success && Array.isArray(d.groups)) setJoinedGroups(d.groups);
      }
      if (postRes && postRes.ok) {
        const d = await postRes.json();
        if (d.success && Array.isArray(d.posts)) setPosts(d.posts);
      }
    } catch (err) {
      console.error('Error fetching real database records for user:', err);
    }
  };

  useEffect(() => {
    fetchUserData();
    const notifInterval = setInterval(async () => {
      try {
        const authHeaders: Record<string, string> = {};
        if (user?.id) authHeaders['x-user-id'] = user.id;
        const res = await secureFetch('/api/user/notifications', { headers: authHeaders }).catch(() => null);
        if (res && res.ok) {
          const d = await res.json();
          if (d.success && Array.isArray(d.notifications)) {
            setNotifications(d.notifications);
          }
        }
      } catch {
        // silent
      }
    }, 5000);

    return () => clearInterval(notifInterval);
  }, [user?.id]);

  useEffect(() => {
    if (user) {
      if (user.customer_id || user.id) setCustomerId(user.customer_id || user.id);
      if (user.name) setProfileName(user.name);
      if (user.email) setProfileEmail(user.email);
      if (user.phone) setProfilePhone(user.phone);
      if (user.address) setProfileAddress(user.address);
      if (user.avatar) setProfilePhoto(user.avatar);
      if (user.cover_photo) setCoverPhoto(user.cover_photo);
    }
  }, [user]);

  // --- Helper Functions ---
  const handleSignOut = async () => {
    await logout();
    onShowToast('Successfully signed out of AR Market BD.');
    onNavigateHome();
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = couponCodeInput.trim().toUpperCase();
    const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

    // Try authoritative server validation first
    const serverCheck = await couponService.validateCoupon({
      code: clean,
      items: cart.map((item) => ({
        product_id: item.product.id,
        category: item.product.category || (item.product as any).category_name || '',
      })),
      subtotal,
      buyerPhone: user?.phone || '',
    });

    if (!serverCheck.offlineFallback && !serverCheck.valid) {
      onShowToast(serverCheck.error || 'Coupon is inactive, expired, or not eligible.');
      return;
    }

    const found = coupons.find((c) => c.code.toUpperCase() === clean);
    const coupon = serverCheck.coupon || found?.raw;

    if (!coupon) {
      onShowToast('Coupon is inactive, deleted, or invalid.');
      return;
    }

    // Fallback/client-side checks (strict all-items category, single-use, creation time, window)
    if (usedCouponCodes.has(clean)) {
      onShowToast(`Coupon "${clean}" has already been redeemed on this account (max 1 use per account).`);
      return;
    }

    const restriction = String(coupon.categoryRestriction || coupon.category_restriction || 'All Categories').trim();
    if (restriction && restriction.toLowerCase() !== 'all categories') {
      const allItemsMatch =
        cart.length > 0 &&
        cart.every((item) => {
          const itemCat = String(item.product.category || (item.product as any).category_name || '')
            .trim()
            .toLowerCase();
          return itemCat === restriction.toLowerCase();
        });
      if (!allItemsMatch) {
        onShowToast(`Coupon "${clean}" requires all items in your cart to belong to the ${restriction} category.`);
        return;
      }
    }

    const minPurchase = Number(coupon.minPurchase ?? coupon.min_purchase ?? 0);
    if (minPurchase > 0 && subtotal < minPurchase) {
      onShowToast(`⚠️ Minimum purchase of ৳${minPurchase} required for coupon ${coupon.code}.`);
      return;
    }

    const isFirstOrder = Boolean(coupon.firstOrderOnly || coupon.first_order_only);
    if (isFirstOrder) {
      const userJoinTime = user?.created_at ? new Date(user.created_at).getTime() : NaN;
      const couponCreatedTime = coupon.created_at ? new Date(coupon.created_at).getTime() : NaN;
      if (!Number.isFinite(userJoinTime) || !Number.isFinite(couponCreatedTime) || userJoinTime < couponCreatedTime) {
        onShowToast(`Coupon "${coupon.code}" is only eligible for new accounts created after this promotion launched.`);
        return;
      }
      if (hasNonCancelledOrder) {
        onShowToast(`Coupon "${coupon.code}" is valid for new customers on their first order only.`);
        return;
      }
      const deadlineHours = Number(coupon.popupDeadlineHours ?? coupon.popup_deadline_hours ?? 24);
      if (deadlineHours > 0) {
        const expiresAtMs = userJoinTime + deadlineHours * 3600 * 1000;
        if (Date.now() > expiresAtMs) {
          onShowToast(`Coupon "${coupon.code}" offer window (${deadlineHours} hours) has expired. No discount applies.`);
          return;
        }
      }
    }

    let calculatedDiscount = 0;
    const dType = coupon.discountType || coupon.discount_type || 'percentage';
    if (dType === 'percentage') {
      calculatedDiscount = Math.round((subtotal * Number(coupon.value || 0)) / 100);
      const maxDisc = Number(coupon.maxDiscount ?? coupon.max_discount ?? 0);
      if (maxDisc > 0 && calculatedDiscount > maxDisc) {
        calculatedDiscount = maxDisc;
      }
      setDiscountAmount(calculatedDiscount);
      setAppliedDiscount(Number(coupon.value || 0));
      setIsFreeShipping(false);
    } else if (dType === 'fixed') {
      calculatedDiscount = Math.min(subtotal, Number(coupon.value || 0));
      setDiscountAmount(calculatedDiscount);
      setAppliedDiscount(0);
      setIsFreeShipping(false);
    } else if (dType === 'free_shipping') {
      setDiscountAmount(0);
      setAppliedDiscount(0);
      setIsFreeShipping(true);
    }

    setAppliedCouponItem(coupon);
    onShowToast(`🎉 Coupon "${coupon.code}" applied successfully!`);
  };

  const handlePostImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isSupportedImageFile(file, false)) {
      onShowToast('⚠️ Please select a valid image file.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      onShowToast('⚠️ Image must be smaller than 8MB.');
      return;
    }
    try {
      const res = await uploadOptimizedImage(file, 'feed');
      setPostAttachmentImage(res.url);
      setIsComposerExpanded(true);
      onShowToast('Photo attached to post!');
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to upload image.');
    }
    e.target.value = '';
  };

  const handlePostVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      onShowToast('⚠️ Please select a valid video file.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      onShowToast('⚠️ Video file must be smaller than 50MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPostAttachmentVideo(reader.result as string);
      setPostAttachmentVideoName(file.name);
      setIsComposerExpanded(true);
      onShowToast('Video attached to post!');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddPost = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanContent = newPostContent.trim();
    if (!cleanContent && !postAttachmentImage && !postAttachmentVideo && !articleTitle.trim()) {
      onShowToast('⚠️ Please enter post text or attach media before sharing.');
      return;
    }
    try {
      const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.id) authHeaders['x-user-id'] = user.id;

      const res = await secureFetch('/api/user/posts', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          group: selectedGroupForPost,
          content: cleanContent || (articleTitle ? `[Article] ${articleTitle}` : 'Shared an update with the community.'),
          image_url: postAttachmentImage || undefined,
          video_url: postAttachmentVideo || undefined,
          article_title: articleTitle.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPosts(data.posts || [data.post, ...posts]);
        setNewPostContent('');
        setPostAttachmentImage(null);
        setPostAttachmentVideo(null);
        setPostAttachmentVideoName(null);
        setArticleTitle('');
        setIsComposerExpanded(false);
        setIsArticleModalOpen(false);
        onShowToast('🎉 Post shared to Market Feed successfully!');
      } else {
        onShowToast(`Failed: ${data.error || 'Could not publish post'}`);
      }
    } catch {
      onShowToast('Network error publishing post.');
    }
  };

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReviewComment.trim()) return;
    try {
      const res = await fetch('/api/user/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          productName: newReviewProduct.trim() || 'Purchased Product',
          rating: newReviewRating,
          comment: newReviewComment.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReviews(data.reviews || [data.review, ...reviews]);
        setNewReviewComment('');
        onShowToast('Product review published successfully!');
      } else {
        onShowToast(`Failed: ${data.error || 'Could not submit review'}`);
      }
    } catch {
      onShowToast('Network error submitting review.');
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPayNumber.trim()) return;
    try {
      const res = await fetch('/api/user/payment-methods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ type: newPayType, number: newPayNumber.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPaymentMethods(data.paymentMethods || [...paymentMethods, data.paymentMethod]);
        setNewPayNumber('');
        onShowToast('Payment wallet bound successfully.');
      } else {
        onShowToast(`Failed: ${data.error || 'Could not save payment method'}`);
      }
    } catch {
      onShowToast('Network error saving payment method.');
    }
  };

  const handleDeletePayment = async (id: string) => {
    try {
      const res = await fetch(`/api/user/payment-methods/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPaymentMethods(data.paymentMethods || paymentMethods.filter((item) => item.id !== id));
      } else {
        setPaymentMethods(paymentMethods.filter((item) => item.id !== id));
      }
    } catch {
      setPaymentMethods(paymentMethods.filter((item) => item.id !== id));
    }
    onShowToast('Payment credential removed.');
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddrName.trim() || newAddrName.trim().length < 2) {
      onShowToast('Recipient full name is required.');
      return;
    }

    const cleanPhone = newAddrPhone.replace(/[\s-]/g, '');
    if (!cleanPhone || !/^(?:\+?8801|01)[3-9]\d{8}$/.test(cleanPhone)) {
      onShowToast('Valid 11-digit Bangladeshi mobile phone number is required.');
      return;
    }

    if (!newAddrDistrict.trim()) {
      onShowToast('Please select a delivery district.');
      return;
    }

    if (!newAddrThana.trim()) {
      onShowToast('Please select a delivery thana / area.');
      return;
    }

    if (!newAddrText.trim() || newAddrText.trim().length < 5) {
      onShowToast('Full shipping street address is required.');
      return;
    }

    try {
      const authHeaders: Record<string, string> = {};
      if (user?.id) authHeaders['x-user-id'] = user.id;

      const res = await secureFetch('/api/user/addresses', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          label: newAddrLabel,
          name: newAddrName.trim(),
          phone: cleanPhone,
          district: newAddrDistrict,
          thana: newAddrThana,
          text: newAddrText.trim(),
          street_address: newAddrText.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAddresses(data.addresses || [...addresses, data.address]);
        setNewAddrText('');
        onShowToast('✅ Delivery address saved to address book successfully!');
      } else {
        onShowToast(`Failed: ${data.error || 'Could not save address'}`);
      }
    } catch {
      onShowToast('Network error saving address.');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      const authHeaders: Record<string, string> = {};
      if (user?.id) authHeaders['x-user-id'] = user.id;

      const res = await secureFetch(`/api/user/addresses/${id}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAddresses(data.addresses || addresses.filter((item) => item.id !== id));
      } else {
        setAddresses(addresses.filter((item) => item.id !== id));
      }
    } catch {
      setAddresses(addresses.filter((item) => item.id !== id));
    }
    onShowToast('Address deleted.');
  };

  const handleUnfollowSeller = async (id: string | number, name: string) => {
    try {
      const res = await fetch(`/api/user/following/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFollowingSellers(data.following || followingSellers.filter((item) => String(item.id) !== String(id)));
      } else {
        setFollowingSellers(followingSellers.filter((item) => String(item.id) !== String(id)));
      }
    } catch {
      setFollowingSellers(followingSellers.filter((item) => String(item.id) !== String(id)));
    }
    onShowToast(`Unfollowed ${name}`);
  };

  const handleProceedToCheckout = () => {
    if (cart.length === 0) {
      onShowToast('Your cart is empty.');
      return;
    }
    if (onNavigatePage) {
      onNavigatePage('checkout', '/checkout');
    } else {
      onNavigateHome();
    }
  };

  const handleProfileImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      onShowToast('⚠️ Please select a valid image file.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onShowToast('Image size must be less than 5MB. Please choose a smaller image.');
      e.target.value = '';
      return;
    }

    try {
      const uploadRes = await uploadOptimizedImage(file, 'profiles');
      const hostedUrl = uploadRes.url;
      setProfilePhoto(hostedUrl);
      setCropRawImage(hostedUrl);
      setCropType('profile');
      setCropZoom(1);
      setCropPan({ x: 0, y: 0 });

      try {
        const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
        if (user?.id) authHeaders['x-user-id'] = user.id;

        await secureFetch('/api/user/profile', {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({
            avatar: hostedUrl,
            name: profileName || user?.name || '',
            email: profileEmail || user?.email || '',
            phone: profilePhone || user?.phone || '',
            address: profileAddress || user?.address || '',
          }),
        });
        if (refreshUser) refreshUser();
        onShowToast('🎉 Profile picture updated with full original fit!');
      } catch {
        onShowToast('Profile picture loaded in full fit.');
      }
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to upload profile picture.');
    }
    e.target.value = '';
  };

  const handleUseOriginalFullPicture = async () => {
    if (!cropRawImage) return;

    if (cropType === 'profile') {
      setProfilePhoto(cropRawImage);
    } else {
      setCoverPhoto(cropRawImage);
    }

    try {
      const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.id) authHeaders['x-user-id'] = user.id;

      const res = await secureFetch('/api/user/profile', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          [cropType === 'profile' ? 'avatar' : 'cover_photo']: cropRawImage,
          name: profileName || user?.name || '',
          email: profileEmail || user?.email || '',
          phone: profilePhone || user?.phone || '',
          address: profileAddress || user?.address || '',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast(`🎉 Updated to full original ${cropType === 'profile' ? 'profile picture' : 'cover photo'}!`);
        if (refreshUser) refreshUser();
      } else {
        onShowToast(`Updated to full original ${cropType === 'profile' ? 'profile photo' : 'cover photo'}.`);
      }
    } catch {
      onShowToast(`Updated to full original ${cropType === 'profile' ? 'profile photo' : 'cover photo'}.`);
    }

    setIsCropModalOpen(false);
  };

  const handleCoverImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      onShowToast('⚠️ Please select a valid image file.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onShowToast('Image size must be less than 5MB. Please choose a smaller image.');
      e.target.value = '';
      return;
    }

    try {
      const uploadRes = await uploadOptimizedImage(file, 'profiles');
      setCropRawImage(uploadRes.url);
      setCropType('cover');
      setCropZoom(1);
      setCropPan({ x: 0, y: 0 });
      setIsCropModalOpen(true);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to upload cover photo.');
    }
    e.target.value = '';
  };

  const handleRemoveProfilePhoto = async () => {
    setProfilePhoto('');
    try {
      const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.id) authHeaders['x-user-id'] = user.id;
      await secureFetch('/api/user/profile', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          avatar: '',
          name: profileName || user?.name || '',
          email: profileEmail || user?.email || '',
        }),
      });
      onShowToast('Profile picture removed.');
      if (refreshUser) refreshUser();
    } catch {
      onShowToast('Profile picture removed from session.');
    }
  };

  const handleRemoveCoverPhoto = async () => {
    setCoverPhoto('');
    try {
      const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user?.id) authHeaders['x-user-id'] = user.id;
      await secureFetch('/api/user/profile', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          cover_photo: '',
          name: profileName || user?.name || '',
          email: profileEmail || user?.email || '',
        }),
      });
      onShowToast('Cover background photo removed.');
      if (refreshUser) refreshUser();
    } catch {
      onShowToast('Cover background photo removed from session.');
    }
  };

  const handleApplyCrop = async () => {
    if (!cropRawImage) return;

    const targetWidth = cropType === 'profile' ? 400 : 1200;
    const targetHeight = cropType === 'profile' ? 400 : 400;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = cropRawImage;

    img.onload = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');

      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);

      const aspectRatio = img.width / img.height;
      let drawWidth = targetWidth;
      let drawHeight = targetHeight;

      if (cropType === 'profile') {
        if (aspectRatio > 1) {
          drawWidth = targetHeight * aspectRatio;
        } else {
          drawHeight = targetWidth / aspectRatio;
        }
      } else {
        const targetAspect = 3;
        if (aspectRatio > targetAspect) {
          drawWidth = targetHeight * aspectRatio;
        } else {
          drawHeight = targetWidth / aspectRatio;
        }
      }

      drawWidth *= cropZoom;
      drawHeight *= cropZoom;

      const containerElem = cropContainerRef.current;
      const containerWidth = containerElem ? containerElem.clientWidth : (cropType === 'profile' ? 288 : 448);
      const containerHeight = containerElem ? containerElem.clientHeight : (cropType === 'profile' ? 288 : 149);
      
      const scaleX = targetWidth / Math.max(1, containerWidth);
      const scaleY = targetHeight / Math.max(1, containerHeight);

      const drawX = (targetWidth - drawWidth) / 2 + (cropPan.x * scaleX);
      const drawY = (targetHeight - drawHeight) / 2 + (cropPan.y * scaleY);

      ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      );
      if (!blob) return;

      try {
        const uploaded = await uploadOptimizedImage(blob, 'profiles', `${cropType}-cropped-${Date.now()}.png`);
        const finalUrl = uploaded.url;

        if (cropType === 'profile') {
          setProfilePhoto(finalUrl);
        } else {
          setCoverPhoto(finalUrl);
        }

        const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
        if (user?.id) authHeaders['x-user-id'] = user.id;

        const res = await secureFetch('/api/user/profile', {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({
            [cropType === 'profile' ? 'avatar' : 'cover_photo']: finalUrl,
            name: profileName || user?.name || '',
            email: profileEmail || user?.email || '',
            phone: profilePhone || user?.phone || '',
            address: profileAddress || user?.address || '',
          }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          onShowToast(`🎉 ${cropType === 'profile' ? 'Profile picture' : 'Cover photo'} cropped & updated successfully!`);
          if (refreshUser) refreshUser();
        } else {
          onShowToast(`${cropType === 'profile' ? 'Profile picture' : 'Cover photo'} updated in preview.`);
        }
      } catch {
        onShowToast(`${cropType === 'profile' ? 'Profile picture' : 'Cover photo'} updated in preview.`);
      }

      setIsCropModalOpen(false);
    };
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: profileName.trim(),
          email: profileEmail.trim(),
          phone: profilePhone.trim(),
          address: profileAddress.trim(),
          avatar: profilePhoto.trim(),
          cover_photo: coverPhoto.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast('Personal profile credentials updated in database.');
        if (refreshUser) refreshUser();
      } else {
        onShowToast(`Update failed: ${data.error || 'Could not save profile'}`);
      }
    } catch {
      onShowToast('Network error updating profile.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      onShowToast('Passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      onShowToast('New password must be at least 8 characters long.');
      return;
    }
    try {
      const res = await fetch('/api/user/security', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          current_password: oldPassword,
          new_password: newPassword,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast('Security credentials updated. Hashed with Bcrypt Cost Factor 12.');
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        onShowToast(`Failed: ${data.error || 'Password update failed'}`);
      }
    } catch {
      onShowToast('Network error updating password.');
    }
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
    // Strictly pass both 'title' and 'subject' keys so backend never fails validation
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
    const fileInput = document.getElementById('ticket-attachment') as HTMLInputElement;
    if (fileInput) fileInput.value = '';
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      const res = await fetch('/api/user/notifications/mark-read', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setNotifications(data.notifications || notifications.map((n) => ({ ...n, read: true })));
      } else {
        setNotifications(notifications.map((n) => ({ ...n, read: true })));
      }
    } catch {
      setNotifications(notifications.map((n) => ({ ...n, read: true })));
    }
    onShowToast('All notifications marked as read.');
  };

  const handleMarkNotificationRead = async (id: string | number) => {
    try {
      await fetch('/api/user/notifications/mark-read', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id }),
      });
    } catch {
      // ignore
    }
    setNotifications((prev) => prev.map((item) => (item.id === id ? { ...item, read: true } : item)));
    onShowToast('Marked notification as read.');
  };

  // --- Sidebar Menu Items Config ---
  const menuItems = [
    { key: 'profile', label: 'My Social Profile', icon: User },
    { key: 'dashboard', label: 'Dashboard', icon: ClipboardList },
    { key: 'orders', label: 'My Orders', icon: ShoppingBag, count: orders.length },
    { key: 'wishlist', label: 'Wishlist', icon: Heart, count: wishlistProducts.length },
    { key: 'cart', label: 'Cart', icon: ShoppingCart, count: cart.length },
    { key: 'groups', label: 'Groups', icon: Users },
    { key: 'notifications', label: 'Notifications', icon: Bell, count: notifications.filter((n) => !n.read).length },
    { key: 'coupons', label: 'Coupons & Rewards', icon: Tag },
    { key: 'following', label: 'Following', icon: UserCheck },
    { key: 'address', label: 'Address Book', icon: MapPin },
    { key: 'settings', label: 'Profile Settings', icon: Settings },
    { key: 'support', label: 'Help & Support', icon: LifeBuoy, count: tickets.filter(t => t.status === 'Open').length },
  ];

  return (
    <div className={`h-screen overflow-hidden bg-muted/40 font-sans text-foreground flex flex-col relative ${selectedInvoiceOrder ? 'print:hidden' : ''}`}>
      {/* Top-left decorative teal wave background accent matching reference image */}
      <div className="absolute top-0 left-0 w-80 h-36 bg-gradient-to-br from-brand-accent via-brand to-transparent rounded-br-[120px] opacity-25 pointer-events-none -z-0" />

      {/* ================= TOP HEADER BAR ================= */}
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-2 shrink-0 relative z-10">
        <header className="w-full bg-card border border-border rounded-2xl p-3 sm:p-4 shadow-xs flex flex-row items-center justify-between gap-3">
          {/* Left: Mobile Drawer Trigger & Brand Logo */}
          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              variant="ghost" size="icon-sm" className="-ml-1 lg:hidden"
              title="Open Customer Menu"
              aria-label="Open Customer Menu"
            >
              <Menu />
            </Button>
            <div className="flex items-center gap-2.5">
              {dashboardLogoUrl && !dashboardLogoError ? (
                <img
                  src={dashboardLogoUrl}
                  alt="Dashboard Logo"
                  referrerPolicy="no-referrer"
                  onError={() => setDashboardLogoError(true)}
                  className="h-9 sm:h-10 w-auto max-w-[180px] object-contain"
                />
              ) : (
                <>
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-accent to-brand text-brand-foreground flex items-center justify-center font-extrabold text-sm shadow-md shrink-0">
                    AR
                  </div>
                  <div>
                    <h1 className="font-extrabold text-xs sm:text-base text-foreground leading-tight font-display tracking-tight whitespace-nowrap">
                      MARKET BD
                    </h1>
                    <p className="text-[9px] sm:text-[10px] text-muted-foreground font-medium tracking-wide whitespace-nowrap">
                      Buy · Sell · Grow Together
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

        {/* Right: Actions & User Profile */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          {/* Interactive Notification Bell Button & Popover Dropdown */}
          <div className="relative">
            <Button
              onClick={() => {
                setIsNotificationPopoverOpen((prev) => !prev);
                setIsProfileDropdownOpen(false);
              }}
              title="Notifications"
              variant="ghost" size="icon-lg" className="relative"
              aria-label="View notifications"
            >
              <Bell />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[20px] h-[20px] px-1 bg-destructive text-destructive-foreground font-black text-[10px] rounded-full flex items-center justify-center shadow-xs ring-2 ring-destructive-foreground">
                  {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                </span>
              )}
            </Button>

            {/* Notification Dropdown Popover */}
            {isNotificationPopoverOpen && createPortal(
              <>
                {/* Click-outside backdrop */}
                <div
                  className="fixed inset-0 z-[999998] bg-black/5 sm:bg-transparent pointer-events-auto"
                  onClick={() => setIsNotificationPopoverOpen(false)}
                />

                <div className="fixed top-16 sm:top-20 left-4 right-4 sm:left-auto sm:right-8 sm:w-96 bg-card rounded-2xl shadow-2xl border border-border z-[999999] isolate overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
                  {/* Popover Header */}
                  <div className="p-3.5 px-4 bg-muted border-b border-border flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                        <Bell className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-foreground">Notifications</h4>
                        <p className="text-[10px] text-muted-foreground">
                          {unreadNotifCount > 0 ? `${unreadNotifCount} unread update${unreadNotifCount > 1 ? 's' : ''}` : '0 unread notifications · All caught up'}
                        </p>
                      </div>
                    </div>

                    {unreadNotifCount > 0 && (
                      <Button
                        type="button"
                        onClick={handleMarkAllNotificationsRead}
                        variant="link" size="sm"
                      >
                        Mark all as read
                      </Button>
                    )}
                  </div>

                  {/* Popover Notifications List */}
                  <div className="max-h-80 overflow-y-auto divide-y divide-border text-xs bg-card">
                    {notifications.length === 0 ? (
                      <div className="p-8 text-center text-muted-foreground bg-card">
                        <Bell className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                        <p className="font-semibold text-xs text-muted-foreground">No notifications yet</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">Order status updates, escrow alerts, and support responses will appear here.</p>
                      </div>
                    ) : (
                      notifications.slice(0, 8).map((n) => {
                        const { title: formattedTitle, msg: formattedMsg } = formatNotificationItem(n);
                        return (
                          <div
                            key={n.id}
                            onClick={() => {
                              if (!n.read) handleMarkNotificationRead(n.id);
                              if (n.type === 'order' || (formattedTitle && formattedTitle.toLowerCase().includes('order'))) {
                                setActiveTab('orders');
                                setIsNotificationPopoverOpen(false);
                              } else if (n.type === 'ticket' || (formattedTitle && formattedTitle.toLowerCase().includes('ticket'))) {
                                setActiveTab('support');
                                setIsNotificationPopoverOpen(false);
                              }
                            }}
                            className={`p-3.5 px-4 flex items-start gap-3 transition-colors cursor-pointer ${
                              n.read ? 'hover:bg-muted bg-card' : 'bg-primary/4 hover:bg-primary/6'
                            }`}
                          >
                            <div
                              className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                                n.read
                                  ? 'bg-muted text-muted-foreground'
                                  : 'bg-primary/15 text-primary ring-1 ring-ring/30'
                              }`}
                            >
                              <Bell className="w-3.5 h-3.5" />
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1">
                                <span className={`text-xs truncate ${n.read ? 'font-semibold text-foreground' : 'font-bold text-foreground'}`}>
                                  {formattedTitle}
                                </span>
                                {!n.read && (
                                  <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5 leading-relaxed">
                                {formattedMsg}
                              </p>
                              <div className="flex items-center justify-between mt-1.5 text-[10px] text-muted-foreground">
                                <span>{n.date || (n.created_at ? new Date(n.created_at).toLocaleDateString() : 'Recent')}</span>
                                {!n.read && (
                                  <Button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleMarkNotificationRead(n.id);
                                    }}
                                    variant="link" size="sm"
                                  >
                                    Mark read
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Popover Footer */}
                  <div className="p-2.5 px-4 bg-muted border-t border-border text-center">
                    <Button
                      type="button"
                      onClick={() => {
                        setActiveTab('notifications');
                        setIsNotificationPopoverOpen(false);
                      }}
                      variant="ghost" size="sm" className="mx-auto"
                    >
                      <span>View All in Notification Center</span>
                      <ChevronRight data-icon="inline-end" />
                    </Button>
                  </div>
                </div>
              </>,
              document.body
            )}
          </div>

          {/* User Profile Button with Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-label="Open profile menu"
              onClick={() => {
                setIsProfileDropdownOpen((prev) => !prev);
                setIsNotificationPopoverOpen(false);
              }}
              className="flex items-center gap-2 p-1 rounded-full hover:bg-muted transition-all cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full overflow-hidden ring-4 ring-ring/20 flex items-center justify-center shrink-0 bg-primary text-primary-foreground shadow-sm">
                {profilePhoto && profilePhoto.trim() ? (
                  <OptimizedImage
                    src={profilePhoto}
                    alt={profileName || 'Customer'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-5 h-5 text-primary-foreground" />
                )}
              </div>
              <ChevronDown
                className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                  isProfileDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* User Profile Dropdown Menu */}
            {isProfileDropdownOpen && createPortal(
              <>
                {/* Backdrop */}
                <div
                  className="fixed inset-0 z-[999998] bg-black/5 sm:bg-transparent pointer-events-auto"
                  onClick={() => setIsProfileDropdownOpen(false)}
                />

                <div className="fixed top-16 sm:top-20 right-4 sm:right-8 w-64 max-w-[calc(100vw-2rem)] bg-card rounded-2xl shadow-2xl border border-border py-2 z-[999999] isolate animate-in fade-in slide-in-from-top-2 duration-150">
                  {/* Customer Name & Email Header */}
                  <div className="px-4 py-3 border-b border-border bg-card">
                    <p className="text-xs font-bold text-foreground leading-tight">{profileName}</p>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">{profileEmail}</p>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <span className="inline-block px-2 py-0.5 rounded-md text-[9px] font-bold bg-primary/10 text-primary">
                        Verified Customer
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-mono font-bold bg-foreground text-background/85 shadow-2xs">
                        <User className="w-2.5 h-2.5 text-background/85" />
                        <span>ID: {customerId}</span>
                      </span>
                    </div>
                  </div>

                  <div className="py-1 bg-card">
                    {/* Full Facebook-style View Profile Page */}
                    <Button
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
                      variant="outline" size="lg" className="w-full justify-start"
                    >
                      <Eye data-icon="inline-start" />
                      <span>View Profile</span>
                    </Button>

                    {/* My Social Profile Page Option */}
                    <Button
                      onClick={() => {
                        setActiveTab('profile');
                        setIsProfileDropdownOpen(false);
                      }}
                      variant="ghost" size="lg" className="w-full justify-start"
                    >
                      <User data-icon="inline-start" />
                      <span>My Social Profile</span>
                    </Button>

                    {/* Edit Profile / Security Settings */}
                    <Button
                      onClick={() => {
                        setActiveTab('settings');
                        setIsProfileDropdownOpen(false);
                      }}
                      variant="ghost" size="lg" className="w-full justify-start"
                    >
                      <Settings data-icon="inline-start" />
                      <span>Edit Profile / Security Settings</span>
                    </Button>

                    {/* Visit Marketplace Storefront */}
                    <Button
                      onClick={() => {
                        setIsProfileDropdownOpen(false);
                        onNavigateHome();
                      }}
                      variant="ghost" size="lg" className="w-full justify-start"
                    >
                      <ShoppingBag data-icon="inline-start" />
                      <span>Visit Marketplace Storefront</span>
                    </Button>
                  </div>

                  {/* Exit Dashboard (Logout) */}
                  <div className="pt-1 border-t border-border bg-card">
                    <Button
                      onClick={() => {
                        setIsProfileDropdownOpen(false);
                        handleSignOut();
                      }}
                      variant="destructive" size="lg" className="w-full justify-start"
                    >
                      <LogOut data-icon="inline-start" />
                      <span>Exit Dashboard (Logout)</span>
                    </Button>
                  </div>
                </div>
              </>,
              document.body
            )}
          </div>
        </div>
      </header>
      </div>


      {/* Mobile Off-Canvas Drawer */}
      {isMobileDrawerOpen && (
        <Sheet open onOpenChange={(open) => !open && setIsMobileDrawerOpen(false)}>
          <SheetContent
            side="left"
            showCloseButton={false}
            aria-describedby={undefined}
            className="p-0 data-[side=left]:w-72 data-[side=left]:sm:max-w-[85vw] justify-between overflow-y-auto gap-0 lg:hidden"
          >
            <div>
              {/* Drawer Top Branding: 1. Teal Accent Header */}
              <div className="p-4 bg-brand-accent text-brand-foreground flex items-center justify-between shadow-xs">
                {dashboardLogoUrl && !dashboardLogoError ? (
                  <div className="bg-card/95 rounded-xl px-2.5 py-1.5 shadow-xs max-w-[185px] flex items-center">
                    <img
                      src={dashboardLogoUrl}
                      alt="Dashboard Logo"
                      referrerPolicy="no-referrer"
                      onError={() => setDashboardLogoError(true)}
                      className="max-h-7 w-auto max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-card text-primary flex items-center justify-center font-bold text-sm shadow-xs">
                      AR
                    </div>
                    <div>
                      <SheetTitle className="font-extrabold text-brand-foreground text-xs leading-tight font-display">AR Market BD</SheetTitle>
                      <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold bg-brand-foreground/20 text-brand-foreground uppercase">
                        Customer Portal
                      </span>
                    </div>
                  </div>
                )}
                <Button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  variant="ghost" size="icon-sm"
                >
                  <X />
                </Button>
              </div>

              {/* Level Progress Panel */}
              <div className="p-4 bg-gradient-to-b from-primary/15 to-transparent border-b border-border">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                    <Trophy className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[9px] text-primary font-bold uppercase tracking-wider">Account Level</div>
                    <h4 className="text-xs font-bold text-foreground leading-tight">{level}</h4>
                  </div>
                </div>

                <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden mb-1">
                  <div
                    className="bg-primary h-1.5 rounded-full transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                
                <div className="flex items-center justify-between text-[9px] text-muted-foreground">
                  <span>{orderCount} Orders</span>
                  <span className="font-bold text-primary">{Math.round(progress)}%</span>
                </div>
              </div>

              {/* 13 Menu Items */}
              <nav className="p-3 space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-black text-primary uppercase tracking-wider">
                  Customer Navigation
                </div>
                {menuItems.map((item) => {
                  const IconComp = item.icon;
                  const isActive = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      onClick={() => {
                        setActiveTab(item.key as TabKey);
                        setIsMobileDrawerOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'border-l-4 border-primary bg-primary/10 text-primary font-bold shadow-2xs rounded-r-lg'
                          : 'border-l-4 border-transparent text-foreground hover:text-primary hover:bg-muted rounded-r-lg'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <IconComp
                          className={`w-4 h-4 ${
                            isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-primary'
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span
                          className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full ${
                            isActive
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-primary'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Bottom Actions */}
            <div className="p-3 border-t border-border bg-muted space-y-2">
              <Button
                type="button"
                onClick={() => {
                  setIsMobileDrawerOpen(false);
                  onNavigateHome();
                }}
                variant="outline" className="w-full"
              >
                <ShoppingBag data-icon="inline-start" />
                <span>Visit Storefront</span>
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setIsMobileDrawerOpen(false);
                  handleSignOut();
                }}
                variant="destructive" className="w-full"
              >
                <LogOut data-icon="inline-start" />
                <span>Logout Portal</span>
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}

      {/* Main Layout Area */}
      <div className="w-full px-4 sm:px-6 lg:px-8 pb-3 sm:pb-4 flex-1 flex flex-col lg:flex-row gap-4 sm:gap-6 min-h-0 overflow-hidden">
        
        {/* ================= SIDEBAR LAYOUT (Teal Theme) Desktop ================= */}
        <aside className="hidden lg:flex w-72 shrink-0 bg-card border border-border rounded-2xl shadow-xs overflow-hidden flex-col h-full">
          
          {/* 0. AR Market BD Branding Top Bar: 1. Teal Accent Header */}
          <div className="p-4 bg-brand-accent text-brand-foreground flex items-center justify-between shadow-xs shrink-0">
            {dashboardLogoUrl && !dashboardLogoError ? (
              <div className="flex flex-col gap-2 w-full">
                <div className="bg-card/95 rounded-xl px-2.5 py-1.5 shadow-sm max-w-[205px] self-start flex items-center">
                  <img
                    src={dashboardLogoUrl}
                    alt="Dashboard Logo"
                    referrerPolicy="no-referrer"
                    onError={() => setDashboardLogoError(true)}
                    className="max-h-8 w-auto max-w-full object-contain"
                  />
                </div>
                <span className="inline-block self-start px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-foreground text-background/85 border border-primary/30">
                  {customerId}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-card text-primary flex items-center justify-center font-black text-base shadow-sm">
                  AR
                </div>
                <div>
                  <h3 className="font-extrabold text-brand-foreground text-sm leading-tight font-display">AR Market BD</h3>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-foreground/20 text-brand-foreground uppercase tracking-wider">
                      Customer Portal
                    </span>
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-foreground text-background/85 border border-primary/30">
                      {customerId}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
          
          {/* 1. Customer Level Progress Panel (Teal Accent) */}
          <div className="p-4 bg-gradient-to-b from-primary/15 to-transparent border-b border-border shrink-0">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <Trophy className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] text-primary font-bold uppercase tracking-wider">Private Loyalty Level</div>
                <h4 className="text-xs font-bold text-foreground leading-tight">{level}</h4>
              </div>
            </div>

            {/* Level progress bar */}
            <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden mb-1">
              <div
                className="bg-primary h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>
                {customerLevelProgress?.requirements?.completedOrders?.current ?? orderCount} Completed Orders
              </span>
              <span className="font-bold text-primary">{Math.round(progress)}%</span>
            </div>

            {customerLevelProgress?.next_level && (
              <p className="text-[10px] bg-warning/8 text-warning p-1.5 rounded-lg border border-warning/30 mt-2 text-center font-medium leading-tight">
                {remaining > 0
                  ? `🏆 ${remaining} more ${remaining === 1 ? 'order' : 'orders'} & ৳${Math.round(
                      customerLevelProgress.requirements.totalPurchase.remaining
                    ).toLocaleString()} needed for ${nextLevel}`
                  : `🏆 ৳${Math.round(
                      customerLevelProgress.requirements.totalPurchase.remaining
                    ).toLocaleString()} more purchase needed for ${nextLevel}`}
              </p>
            )}
          </div>

          {/* Sidebar Menu Items */}
          <nav className="p-3.5 space-y-1 flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
            <div className="px-2.5 py-1 text-[10px] font-black text-primary uppercase tracking-wider">
              Customer Navigation
            </div>
            {menuItems.map((item) => {
              const IconComp = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveTab(item.key as TabKey)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'border-l-4 border-primary bg-primary/10 text-primary font-bold shadow-2xs rounded-r-lg'
                      : 'border-l-4 border-transparent text-foreground hover:text-primary hover:bg-muted rounded-r-lg'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <IconComp className={`w-4 h-4 ${isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-primary'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.count !== undefined && item.count > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-primary'
                    }`}>
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}

            {/* 15. Logout Button (Sidebar bottom) */}
            <div className="pt-4 border-t border-border mt-4 space-y-1">
              <Button
                onClick={onNavigateHome}
                variant="ghost" size="lg" className="w-full justify-start"
              >
                <ArrowLeft data-icon="inline-start" />
                <span>Back to Store (Home)</span>
              </Button>
              <Button
                onClick={handleSignOut}
                variant="destructive" size="lg" className="w-full justify-start"
              >
                <LogOut data-icon="inline-start" />
                <span>Logout Portal</span>
              </Button>
            </div>
          </nav>
        </aside>

        {/* ================= MAIN DASHBOARD VIEWS ================= */}
        <section className="flex-1 min-w-0 bg-card border border-border rounded-2xl p-4 sm:p-6 shadow-xs overflow-y-auto h-full scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
          
          {/* 1. MY SOCIAL PROFILE TAB */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              {/* Profile Cover Photo and Avatar Header (View-Only Display) */}
              <div className="relative">
                <div className="w-full h-44 sm:h-56 rounded-3xl overflow-hidden border border-brand-foreground/30 relative group bg-gradient-to-r from-brand via-brand-accent to-brand-accent shadow-md">
                  {coverPhoto && coverPhoto.trim() ? (
                    <OptimizedImage src={coverPhoto} alt="Cover" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-brand-foreground/80 p-4 text-center">
                      <div className="text-xl sm:text-2xl font-black font-display tracking-tight text-brand-foreground">AR Market BD</div>
                      <p className="text-xs text-brand-foreground/90 font-medium mt-1">Bangladesh's B2B & B2C Marketplace for Wholesale, Import & Retail</p>
                    </div>
                  )}
                </div>

                {/* Overlapping Avatar Box & Details */}
                <div className="relative px-4 sm:px-6 -mt-12 sm:-mt-14 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="flex items-end gap-4">
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-4 border-primary-foreground shadow-xl relative bg-primary overflow-hidden shrink-0 flex items-center justify-center">
                      {profilePhoto && profilePhoto.trim() ? (
                        <OptimizedImage src={profilePhoto} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-primary text-primary-foreground font-black text-2xl flex items-center justify-center">
                          {(profileName || user?.name || 'U').charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>

                    <div className="pb-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-xl sm:text-2xl font-extrabold text-foreground leading-tight">
                          {profileName || user?.name || 'Customer Profile'}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                          Verified Member
                        </span>
                      </div>
                      
                      {/* Customer ID under Name (Email address removed) */}
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-bold bg-foreground text-background/85 shadow-2xs">
                          <User className="w-3.5 h-3.5 text-background/85" />
                          <span>Customer ID: {customerId}</span>
                        </span>
                        <span className="text-[10px] text-muted-foreground font-semibold">
                          · Joined AR Market BD Community
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
                    <Button
                      type="button"
                      onClick={() => {
                        const targetPath = `/profile/${user?.id || 'me'}`;
                        if (onNavigatePage) {
                          onNavigatePage('user-profile', targetPath);
                        }
                      }}
                      variant="outline"
                    >
                      <Eye data-icon="inline-start" />
                      <span>View Public Profile</span>
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                    >
                      <Settings data-icon="inline-start" />
                      <span>Edit Profile / Security Settings</span>
                    </Button>
                  </div>
                </div>
              </div>

              {/* Social Metrics Summary (Clean Inline Typography Format) */}
              <div className="p-4 bg-muted border border-border rounded-2xl flex items-center justify-between gap-4 flex-wrap text-xs text-muted-foreground font-medium shadow-2xs">
                <div className="flex items-center gap-3 sm:gap-6 flex-wrap">
                  {/* Followers */}
                  <div className="flex items-center gap-1.5">
                    <strong className="text-sm font-black text-foreground tabular-nums">{realFollowersCount}</strong>
                    <span className="text-muted-foreground font-semibold">followers</span>
                  </div>

                  <span className="text-muted-foreground">•</span>

                  {/* Following */}
                  <Button
                    type="button"
                    onClick={() => setActiveTab('following')}
                    variant="ghost" size="sm"
                  >
                    <strong className="text-sm font-black text-foreground tabular-nums">{followingSellers.length}</strong>
                    <span className="text-muted-foreground font-semibold">following</span>
                  </Button>

                  <span className="text-muted-foreground">•</span>

                  {/* Joined Groups */}
                  <Button
                    type="button"
                    onClick={() => setActiveTab('groups')}
                    variant="ghost" size="sm"
                  >
                    <strong className="text-sm font-black text-foreground tabular-nums">{joinedGroups.length}</strong>
                    <span className="text-muted-foreground font-semibold">joined groups</span>
                  </Button>

                </div>

                <span className="text-[10px] text-primary bg-primary/8 px-2.5 py-1 rounded-full border border-primary/30 font-bold">
                  ★ Active Member Stats
                </span>
              </div>

            </div>
          )}

          {/* GROUPS COMMUNITY FEATURE HUB TAB */}
          {activeTab === 'groups' && (
            <CustomerGroupsView
              userId={user?.id}
              userName={user?.name || profileName}
              userAvatar={profilePhoto || user?.avatar}
              userRole={user?.role}
              joinedGroups={joinedGroups}
              onGroupsUpdate={(updated) => setJoinedGroups(updated)}
              posts={posts}
              onPostsUpdate={(updated) => setPosts(updated)}
              onShowToast={onShowToast}
            />
          )}

          {/* 2. DASHBOARD OVERVIEW TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Hero Banner (Teal Gradient matching reference image) */}
              <div className="relative p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-brand via-brand-accent to-brand text-brand-foreground shadow-lg overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                {/* Background decorative shapes */}
                <div className="absolute right-0 top-0 bottom-0 w-1/2 opacity-15 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
                
                <div className="relative z-10 max-w-xl">
                  <span className="inline-block px-3 py-1 rounded-full bg-brand-foreground/20 text-brand-foreground/90 text-xs font-bold mb-2">
                    Welcome Back,
                  </span>
                  <div className="flex items-center gap-3 flex-wrap mb-2">
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display">
                      {profileName || user?.name || 'Alex Merchant!'}
                    </h2>
                  </div>
                  
                  <div className="mb-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-foreground text-background/85 border border-primary/40 shadow-2xs">
                      <User className="w-3.5 h-3.5 text-background/85" />
                      <span>Customer ID: {customerId || user?.customer_id || user?.id || 'CUST-10001'}</span>
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-brand-foreground/90 leading-relaxed mb-4">
                    Monitor your order status, wishlist items, loyalty rewards, and enjoy a better shopping experience with AR Market BD.
                  </p>

                  <Button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                  >
                    <Star data-icon="inline-start" className="fill-rating text-rating" />
                    <span>Level: {level}</span>
                    <ChevronRight data-icon="inline-end" />
                  </Button>
                </div>

                {/* Right Side Graphics Illustration Box */}
                <div className="relative z-10 hidden lg:flex flex-col items-end justify-center text-right">
                  <span className="text-brand-foreground/80 text-sm font-script italic tracking-wider font-semibold mb-1">
                    Shop Smart, Live Better
                  </span>
                  <div className="flex items-center gap-3 bg-brand-foreground/10 backdrop-blur-md p-4 rounded-2xl border border-brand-foreground/25 shadow-xl">
                    {dashboardLogoUrl && !dashboardLogoError ? (
                      <div className="bg-card/95 rounded-xl px-3 py-2 shadow-md flex items-center justify-center">
                        <img
                          src={dashboardLogoUrl}
                          alt="Dashboard Logo"
                          referrerPolicy="no-referrer"
                          onError={() => setDashboardLogoError(true)}
                          className="max-h-9 w-auto max-w-[170px] object-contain"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="w-12 h-12 rounded-xl bg-card text-primary flex items-center justify-center font-black text-lg shadow-md">
                          AR
                        </div>
                        <div className="text-left">
                          <h4 className="font-extrabold text-brand-foreground text-xs">AR Market BD</h4>
                          <p className="text-[10px] text-brand-foreground/90">Verified Platform Store</p>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Customer Level Progress Card (Strictly Private to Customer Dashboard) */}
              {customerLevelProgress && (
                <div
                  data-testid="customer-level-progress-card"
                  className="bg-card rounded-3xl border border-border p-5 sm:p-6 shadow-xs space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Trophy className="w-6 h-6" />
                      </div>
                      <div>
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                          Your Private Customer Level
                        </span>
                        <h3 className="text-lg font-extrabold text-foreground mt-0.5">
                          {customerLevelProgress.current_level_label}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {customerLevelProgress.next_level
                            ? `Next Level: ${customerLevelProgress.next_level_label}`
                            : 'Maximum Gold Customer Tier Achieved'}
                        </p>
                      </div>
                    </div>

                    <div className="sm:text-right min-w-[160px]">
                      <div className="flex items-center sm:justify-end justify-between gap-2 text-xs font-bold text-foreground mb-1">
                        <span>Overall Progress</span>
                        <span className="text-primary tabular-nums">{customerLevelProgress.overall_progress}%</span>
                      </div>
                      <div className="w-full sm:w-44 h-2.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-500"
                          style={{ width: `${customerLevelProgress.overall_progress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {customerLevelProgress.in_grace_period && customerLevelProgress.grace_expires_at && (
                    <div className="p-3 rounded-2xl bg-warning/8 border border-warning/30 text-xs text-warning flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
                      <span>
                        <strong>Grace Period Notice:</strong> Keep qualifying orders active before{' '}
                        <strong>{new Date(customerLevelProgress.grace_expires_at).toLocaleDateString()}</strong>.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-muted border border-border space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground">
                          {customerLevelProgress.requirements.completedOrders.label}
                        </span>
                        <span className="text-xs font-bold text-primary tabular-nums">
                          {customerLevelProgress.requirements.completedOrders.percent}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-accent overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            customerLevelProgress.requirements.completedOrders.completed
                              ? 'bg-success'
                              : 'bg-primary'
                          }`}
                          style={{ width: `${customerLevelProgress.requirements.completedOrders.percent}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                        <span>
                          <strong>{customerLevelProgress.requirements.completedOrders.current}</strong> /{' '}
                          {customerLevelProgress.requirements.completedOrders.target} orders
                        </span>
                        {customerLevelProgress.requirements.completedOrders.remaining > 0 && (
                          <span className="text-[11px] font-semibold text-warning">
                            Need {customerLevelProgress.requirements.completedOrders.remaining} more
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-muted border border-border space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground">
                          {customerLevelProgress.requirements.totalPurchase.label}
                        </span>
                        <span className="text-xs font-bold text-primary tabular-nums">
                          {customerLevelProgress.requirements.totalPurchase.percent}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-accent overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            customerLevelProgress.requirements.totalPurchase.completed
                              ? 'bg-success'
                              : 'bg-primary'
                          }`}
                          style={{ width: `${customerLevelProgress.requirements.totalPurchase.percent}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                        <span>
                          <strong>৳{Math.round(customerLevelProgress.requirements.totalPurchase.current).toLocaleString()}</strong> / ৳
                          {Math.round(customerLevelProgress.requirements.totalPurchase.target).toLocaleString()}
                        </span>
                        {customerLevelProgress.requirements.totalPurchase.remaining > 0 && (
                          <span className="text-[11px] font-semibold text-warning">
                            Need ৳{Math.round(customerLevelProgress.requirements.totalPurchase.remaining).toLocaleString()} more
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Grid Metrics (4 Cards) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {/* Total Orders Card */}
                <div
                  onClick={() => setActiveTab('orders')}
                  className="p-4 sm:p-5 bg-gradient-to-br from-primary/7 via-primary/5 to-card border border-primary/20 rounded-2xl flex items-center justify-between cursor-pointer shadow-2xs hover:shadow-md transition-all group"
                >
                  <div>
                    <div className="text-muted-foreground text-xs font-semibold mb-1">Total Orders</div>
                    <div className="text-2xl sm:text-3xl font-black text-foreground tabular-nums">
                      {orders.length}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-primary/11 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                    <Package className="w-5 h-5" />
                  </div>
                </div>

                {/* Wishlist Products Card */}
                <div
                  onClick={() => setActiveTab('wishlist')}
                  className="p-4 sm:p-5 bg-gradient-to-br from-info/7 via-destructive/5 to-card border border-info/20 rounded-2xl flex items-center justify-between cursor-pointer shadow-2xs hover:shadow-md transition-all group"
                >
                  <div>
                    <div className="text-muted-foreground text-xs font-semibold mb-1">Wishlist Products</div>
                    <div className="text-2xl sm:text-3xl font-black text-info tabular-nums">
                      {wishlistProducts.length}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-info/11 flex items-center justify-center text-info group-hover:scale-110 transition-transform">
                    <Heart className="w-5 h-5" />
                  </div>
                </div>

                {/* Cart Items Card */}
                <div
                  onClick={() => setActiveTab('cart')}
                  className="p-4 sm:p-5 bg-gradient-to-br from-warning/7 via-warning/5 to-card border border-warning/20 rounded-2xl flex items-center justify-between cursor-pointer shadow-2xs hover:shadow-md transition-all group"
                >
                  <div>
                    <div className="text-muted-foreground text-xs font-semibold mb-1">Cart Items</div>
                    <div className="text-2xl sm:text-3xl font-black text-warning tabular-nums">
                      {cart.length}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-warning/11 flex items-center justify-center text-warning group-hover:scale-110 transition-transform">
                    <Tag className="w-5 h-5" />
                  </div>
                </div>

                {/* Support Tickets Card */}
                <div
                  onClick={() => setActiveTab('support')}
                  className="p-4 sm:p-5 bg-gradient-to-br from-info/7 via-info/5 to-card border border-info/20 rounded-2xl flex items-center justify-between cursor-pointer shadow-2xs hover:shadow-md transition-all group"
                >
                  <div>
                    <div className="text-muted-foreground text-xs font-semibold mb-1">Support Tickets</div>
                    <div className="text-2xl sm:text-3xl font-black text-info tabular-nums">
                      {tickets.length}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-info/11 flex items-center justify-center text-info group-hover:scale-110 transition-transform">
                    <LifeBuoy className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* Quick Access Section */}
              <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-2">
                    <Zap className="w-4 h-4 text-primary" />
                    <span>Quick Access</span>
                  </h3>
                  <Button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    variant="link" size="sm"
                  >
                    <span>View All</span>
                    <ChevronRight data-icon="inline-end" />
                  </Button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="p-3.5 rounded-xl bg-muted hover:bg-primary/4 border border-border hover:border-primary/30 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-primary/14 text-primary flex items-center justify-center group-hover:scale-110 transition-transform">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-foreground group-hover:text-primary">My Orders</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('wishlist')}
                    className="p-3.5 rounded-xl bg-muted hover:bg-info/4 border border-border hover:border-info/30 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-info/14 text-info flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Heart className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-foreground group-hover:text-info">Wishlist</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('support')}
                    className="p-3.5 rounded-xl bg-muted hover:bg-info/4 border border-border hover:border-info/30 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-info/14 text-info flex items-center justify-center group-hover:scale-110 transition-transform">
                      <LifeBuoy className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-foreground group-hover:text-info">Support</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="p-3.5 rounded-xl bg-muted hover:bg-success/4 border border-border hover:border-success/30 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-success/14 text-success flex items-center justify-center group-hover:scale-110 transition-transform">
                      <User className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-foreground group-hover:text-success">Profile</span>
                  </button>
                </div>
              </div>

              {/* Recent Orders List (Matching Reference Image exact style) */}
              <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary" />
                    <span>Recent Orders</span>
                  </h3>
                  <Button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    variant="link" size="sm"
                  >
                    <span>View All</span>
                    <ChevronRight data-icon="inline-end" />
                  </Button>
                </div>

                <div className="space-y-3">
                  {orders.length > 0 ? (
                    orders.slice(0, 3).map((ord: any, idx: number) => {
                      const firstItem = ord.items?.[0] || { name: 'Product Item', price: ord.total || 0, image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=150&auto=format&fit=crop&q=80' };
                      const statusLower = (ord.status || '').toLowerCase();
                      const isDelivered = statusLower === 'delivered';
                      const isProcessing = statusLower === 'processing' || statusLower === 'pending';
                      const isShipped = statusLower === 'shipped';

                      return (
                        <div
                          key={ord.id || idx}
                          onClick={() => setActiveTab('orders')}
                          className="p-3 sm:p-4 rounded-2xl bg-muted hover:bg-primary/4 border border-border hover:border-primary/30 flex items-center justify-between gap-3 transition-all cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                            <OptimizedImage
                              src={firstItem.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=150&auto=format&fit=crop&q=80'}
                              alt={firstItem.name}
                              className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border border-border shrink-0 bg-card"
                            />
                            <div className="min-w-0">
                              <h4 className="text-xs sm:text-sm font-bold text-foreground truncate group-hover:text-primary transition-colors">
                                {firstItem.name}
                              </h4>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                Order #{ord.id}
                              </p>
                              <p className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>{ord.date}</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                            <div className="text-right">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider mb-1 ${
                                isDelivered ? 'bg-success/14 text-success' :
                                isShipped ? 'bg-primary/14 text-primary' :
                                'bg-info/14 text-info'
                              }`}>
                                {isDelivered && <CheckCircle className="w-3 h-3 text-success" />}
                                {isShipped && <Package className="w-3 h-3 text-primary" />}
                                {isProcessing && <Clock className="w-3 h-3 text-info" />}
                                <span>{ord.status}</span>
                              </span>
                              <div className="text-xs sm:text-sm font-black text-foreground tabular-nums">
                                ৳{Number(ord.total || firstItem.price || 0).toLocaleString()}
                              </div>
                            </div>

                            <div className="w-7 h-7 rounded-full bg-accent group-hover:bg-primary group-hover:text-primary-foreground flex items-center justify-center text-muted-foreground transition-colors">
                              <ChevronRight className="w-4 h-4" />
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-center py-8 text-xs text-muted-foreground">
                      No orders placed yet
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 3. MY ORDERS TAB */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              {/* Header with Single "All Orders" Tab & Total Count */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3.5">
                <div className="flex items-center gap-2">
                  <div className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/20 flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-primary-foreground" />
                    <span>All Orders</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-primary-foreground/20 text-primary-foreground">
                      {orders.length}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
                  <span>Total Orders:</span>
                  <strong className="text-foreground font-black text-sm">{orders.length}</strong>
                </div>
              </div>

              {isLoadingOrders ? (
                <div className="flex justify-center items-center py-16">
                  <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-primary"></div>
                </div>
              ) : orders.length > 0 ? (
                <div className="space-y-4">
                  {paginatedOrders.map((ord, index) => {
                    const statusBadge = getOrderStatusBadge(ord.status);
                    const isImport = isOrderImport(ord);
                    const isWholesale = isOrderWholesale(ord);
                    const serialNumber = String(ordersPagination.startIndex + index + 1).padStart(2, '0');
                    const customerName =
                      ord.customerName ||
                      ord.buyer_name ||
                      ord.buyerName ||
                      ord.customer_name ||
                      user?.name ||
                      'Customer';

                    return (
                      <div
                        key={ord.id || index}
                        className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all duration-200"
                      >
                        {/* Order Card Header */}
                        <div className="bg-muted px-4 sm:px-5 py-3.5 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
                          {/* Left: Big Serial Number Tag + Order Details */}
                          <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                            {/* Big Serial Number Tag (01, 02, etc.) */}
                            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-primary/8 border border-primary/30 flex items-center justify-center shrink-0 shadow-2xs">
                              <span className="text-base sm:text-lg font-black text-primary">
                                {serialNumber}
                              </span>
                            </div>

                            {/* Middle Meta Info */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                              <div>
                                <span className="text-muted-foreground font-semibold text-[10px] uppercase block">
                                  ORDER ID
                                </span>
                                <span className="font-mono text-foreground font-bold text-xs sm:text-sm">
                                  {ord.id}
                                </span>
                              </div>
                              <div className="h-6 w-px bg-accent hidden sm:block" />
                              <div>
                                <span className="text-muted-foreground font-semibold text-[10px] uppercase block">
                                  CUSTOMER NAME
                                </span>
                                <span className="text-foreground font-bold text-xs sm:text-sm flex items-center gap-1 capitalize">
                                  <User className="w-3.5 h-3.5 text-primary" />
                                  {customerName}
                                </span>
                              </div>
                              <div className="h-6 w-px bg-accent hidden sm:block" />
                              <div>
                                <span className="text-muted-foreground font-semibold text-[10px] uppercase block">
                                  DATE
                                </span>
                                <span className="text-foreground font-medium">
                                  {ord.date}
                                </span>
                              </div>
                              <div className="h-6 w-px bg-accent hidden sm:block" />
                              <div>
                                <span className="text-muted-foreground font-semibold text-[10px] uppercase block">
                                  PAYMENT METHOD
                                </span>
                                <span className="text-foreground font-semibold">
                                  {ord.paymentMethod}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Right: Category Tag & Status Badge */}
                          <div className="flex items-center gap-2 self-start md:self-center">
                            {/* Category Tag */}
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                                isImport
                                  ? 'bg-info/8 text-info border-info/30'
                                  : isWholesale
                                  ? 'bg-warning/8 text-warning border-warning/30'
                                  : 'bg-primary/8 text-primary border-primary/30'
                              }`}
                            >
                              {isImport ? 'Import' : isWholesale ? 'Wholesale' : 'Retail'}
                            </span>

                            {/* Specific Status Badge */}
                            <span
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${statusBadge.className}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotClass}`} />
                              <span>{statusBadge.label}</span>
                            </span>
                          </div>
                        </div>

                        {/* Order Card Body: Products List */}
                        <div className="p-4 sm:p-5 space-y-3">
                          {ord.items.map((item: any, idx: number) => {
                            const itemPrice = Number(item.price || 0);
                            const itemQty = Number(item.qty || 1);
                            const itemTotal = itemPrice * itemQty;

                            return (
                              <div
                                key={idx}
                                className="flex items-center justify-between gap-3 sm:gap-4 p-2.5 sm:p-3 rounded-xl bg-muted/50 border border-border hover:border-border hover:bg-muted transition-colors"
                              >
                                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                  <OptimizedImage
                                    src={
                                      item.image ||
                                      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                                    }
                                    alt={item.name}
                                    className="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-xl border border-border shrink-0 bg-card"
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src =
                                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80';
                                    }}
                                  />
                                  <div className="min-w-0">
                                    <h4 className="font-bold text-foreground text-xs sm:text-sm line-clamp-1 hover:text-primary transition-colors">
                                      {item.name}
                                    </h4>
                                    {(item.selected_color || item.selected_size) && (
                                      <p className="text-[11px] font-medium text-primary mt-0.5 truncate">
                                        {[
                                          item.selected_color ? `Color: ${item.selected_color}` : '',
                                          item.selected_size ? `Size: ${item.selected_size}` : '',
                                        ]
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] sm:text-xs text-muted-foreground font-medium">
                                      <span className="bg-card border border-border px-2 py-0.5 rounded-md font-semibold text-foreground">
                                        Qty: {itemQty}
                                      </span>
                                      <span>×</span>
                                      <span className="font-semibold text-foreground">
                                        ৳{itemPrice.toLocaleString()}
                                      </span>
                                      {item.seller_name && (
                                        <>
                                          <span className="hidden sm:inline text-muted-foreground">•</span>
                                          <span className="hidden sm:inline text-muted-foreground truncate text-[11px]">
                                            {item.seller_name}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <span className="text-[10px] text-muted-foreground block font-medium">
                                    Item Total
                                  </span>
                                  <span className="font-bold text-foreground text-xs sm:text-sm">
                                    ৳{itemTotal.toLocaleString()}
                                  </span>
                                </div>
                              </div>
                            );
                          })}

                          {/* Order Card Footer: Invoice Button & Grand Total */}
                          <div className="pt-3.5 border-t border-border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                Total Amount:
                              </span>
                              <strong className="text-lg sm:text-xl font-black text-primary">
                                ৳{Number(ord.total).toLocaleString()}
                              </strong>
                              {Boolean(ord.is_advance_paid && ord.advance_amount > 0) && (
                                <span className="text-[11px] font-semibold text-success bg-success/8 border border-success/30 px-2 py-0.5 rounded-md">
                                  Paid: ৳{Number(ord.advance_amount).toLocaleString()} • Due: ৳
                                  {Number(
                                    ord.due_amount ?? ord.total - ord.advance_amount
                                  ).toLocaleString()}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                              <Button
                                type="button"
                                onClick={() => setSelectedInvoiceOrder(ord)}
                                variant="outline" className="w-full sm:w-auto"
                              >
                                <FileText data-icon="inline-start" />
                                <span>View Invoice</span>
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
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
              ) : (
                <div className="text-center py-14 border border-dashed border-border rounded-2xl bg-card">
                  <ShoppingBag className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                  <h3 className="text-sm font-bold text-foreground">No orders placed yet</h3>
                  <p className="text-xs text-muted-foreground mt-1 mb-4">Start shopping to see your orders here!</p>
                  <Button
                    type="button"
                    onClick={() => {
                      onNavigateHome();
                      setActiveTab('dashboard');
                    }}
                  >
                    Start Shopping
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* 4. WISHLIST TAB */}
          {activeTab === 'wishlist' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <Heart className="w-5 h-5 text-destructive" />
                <span>My Saved Wishlist</span>
              </h2>

              {wishlistProducts.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground text-xs">
                  Your saved wishlist items will appear here. Currently empty.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {wishlistProducts.map((prod) => (
                    <div key={prod.id} className="p-4 border border-border rounded-2xl bg-card flex gap-3.5">
                      <OptimizedImage
                        src={
                          prod.image ||
                          'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                        }
                        alt={prod.title}
                        className="w-16 h-16 object-cover rounded-xl border border-border shrink-0"
                      />
                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <h4 className="text-xs font-bold text-foreground line-clamp-1">{prod.title}</h4>
                          <p className="text-xs font-bold text-primary mt-0.5">৳{prod.price}</p>
                        </div>
                        <div className="flex gap-2 mt-2">
                          <Button
                            onClick={() => {
                              onAddToCart(prod);
                              onRemoveFromWishlist(prod.id);
                            }}
                            size="xs"
                          >
                            <ShoppingCart data-icon="inline-start" />
                            <span>Move to Cart</span>
                          </Button>
                          <Button
                            onClick={() => onRemoveFromWishlist(prod.id)}
                            variant="destructive" size="icon-xs"
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. CART TAB */}
          {activeTab === 'cart' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-primary" />
                <span>My Active Cart items</span>
              </h2>

              {cart.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground text-xs">
                  Your cart is empty. Add products to get started!
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="divide-y divide-border">
                    {cart.map((item) => {
                      const itemKey = getCartItemMatchKey(item);
                      return (
                        <div key={itemKey} className="py-3.5 flex justify-between items-center gap-4">
                          <div className="flex gap-3">
                            <OptimizedImage
                              src={
                                item.product.image ||
                                'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                              }
                              alt={item.product.title}
                              className="w-12 h-12 object-cover rounded-xl shrink-0"
                            />
                            <div>
                              <h4 className="text-xs font-bold text-foreground line-clamp-1">{item.product.title}</h4>
                              {(item.selectedColor || item.selectedSize) && (
                                <p className="text-[11px] text-primary font-medium mt-0.5">
                                  {[
                                    item.selectedColor ? `Color: ${item.selectedColor}` : '',
                                    item.selectedSize ? `Size: ${item.selectedSize}` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                              <p className="text-[10px] text-muted-foreground">৳{item.product.price} each</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="flex items-center border border-border rounded-lg overflow-hidden bg-card">
                              <Button
                                onClick={() => onUpdateCartQuantity(itemKey, Math.max(item.quantity - 1, 1))}
                                variant="ghost" size="sm"
                              >
                                -
                              </Button>
                              <span className="px-2.5 text-xs font-semibold text-foreground">{item.quantity}</span>
                              <Button
                                onClick={() => onUpdateCartQuantity(itemKey, item.quantity + 1)}
                                variant="ghost" size="sm"
                              >
                                +
                              </Button>
                            </div>

                            <Button
                              onClick={() => onRemoveFromCart(itemKey)}
                              variant="destructive" size="icon"
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Apply coupon */}
                  <form onSubmit={handleApplyCoupon} className="flex gap-2 p-4 bg-muted border border-border rounded-2xl">
                    <Input
                      type="text"
                      required
                      value={couponCodeInput}
                      onChange={(e) => setCouponCodeInput(e.target.value)}
                      placeholder="ENTER COUPON CODE"
                      className="flex-1"
                    />
                    <Button
                      type="submit"
                      size="sm"
                    >
                      Apply
                    </Button>
                  </form>

                  {/* Cart Totals Panel */}
                  <div className="p-5 bg-primary/4 border border-primary/30 rounded-2xl text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Cart Subtotal:</span>
                      <span className="font-bold text-foreground">৳{cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0)}</span>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex justify-between text-success font-semibold">
                        <span>Discount ({appliedCouponItem?.code || 'Promo'} - {appliedCouponItem?.fundedBy || 'Admin'}):</span>
                        <span>-৳{discountAmount.toFixed(2)}</span>
                      </div>
                    )}
                    {isFreeShipping && (
                      <div className="flex justify-between text-success font-semibold">
                        <span>Shipping Fee:</span>
                        <span className="font-bold">FREE (0 ৳)</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2.5 border-t border-border text-sm">
                      <strong className="text-foreground">Final Escrow Total:</strong>
                      <strong className="font-black text-primary">
                        ৳{Math.max(0, cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0) - discountAmount)}
                      </strong>
                    </div>

                    <Button
                      onClick={handleProceedToCheckout}
                      size="lg" className="w-full mt-3"
                    >
                      Proceed to Secure Escrow Checkout
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 7. NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Bell className="w-5 h-5 text-primary" />
                  <span>Notifications Center</span>
                </h2>
                {unreadNotifCount > 0 && (
                  <Button
                    onClick={handleMarkAllNotificationsRead}
                    variant="link" size="sm"
                  >
                    Mark All as Read
                  </Button>
                )}
              </div>

              <div className="space-y-3.5">
                {notifications.length === 0 ? (
                  <div className="p-8 border border-border rounded-2xl text-center bg-muted text-xs text-muted-foreground">
                    No new notifications. Real-time updates and notifications will appear here.
                  </div>
                ) : (
                  notifications.map((n) => {
                    const { title: formattedTitle, msg: formattedMsg } = formatNotificationItem(n);
                    return (
                      <div
                        key={n.id}
                        className={`p-4 border rounded-2xl flex items-start gap-3.5 text-xs transition-colors ${
                          n.read ? 'bg-card border-border' : 'bg-primary/4 border-primary/30'
                        }`}
                      >
                        <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                          n.read ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary'
                        }`}>
                          <Bell className="w-4 h-4" />
                        </div>
                        <div className="flex-1 space-y-1">
                          <div className="flex justify-between">
                            <strong className="text-foreground">{formattedTitle}</strong>
                            <span className="text-[10px] text-muted-foreground">{n.date || (n.created_at ? new Date(n.created_at).toLocaleDateString() : 'Just now')}</span>
                          </div>
                          <p className="text-muted-foreground leading-relaxed">{formattedMsg}</p>
                          {!n.read && (
                            <Button
                              onClick={() => handleMarkNotificationRead(n.id)}
                              variant="link" size="sm"
                            >
                              Mark as Read
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 9. COUPONS & REWARDS TAB */}
          {activeTab === 'coupons' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <Tag className="w-5 h-5 text-primary" />
                <span>My Coupons & Rewards Portal</span>
              </h2>

              {/* Loyalty Scorecard */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-5 bg-primary/8 border border-primary/30 rounded-2xl text-center">
                  <div className="text-primary text-xs font-bold uppercase tracking-wider mb-1">Total Cashback Balance</div>
                  <div className="text-3xl font-black text-primary">৳{user?.cashback_balance ?? 0}</div>
                  <div className="text-[10px] text-muted-foreground mt-1">Directly applicable on next checkout</div>
                </div>
                <div className="p-5 bg-warning/4 border border-warning/30 rounded-2xl text-center">
                  <div className="text-warning text-xs font-bold uppercase tracking-wider mb-1">My Loyalty Reward Points</div>
                  <div className="text-3xl font-black text-warning">{user?.reward_points ?? (orders.length * 50)} PTS</div>
                  <div className="text-[10px] text-muted-foreground mt-1">Convertable to free shipping vouchers</div>
                </div>
              </div>

              {/* List of Available Coupons in Customer Portal */}
              <div className="space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    Available Promotional Coupons ({coupons.length})
                  </h3>
                  <div className="text-[11px] text-primary bg-primary/8 px-3 py-1 rounded-full border border-primary/30 font-medium flex items-center gap-1.5 self-start sm:self-auto">
                    <Clock className="w-3.5 h-3.5 text-primary" />
                    <span>Coupons remain safely stored here until their offer validity window expires</span>
                  </div>
                </div>

                {coupons.length === 0 ? (
                  <div className="p-8 border-2 border-dashed border-border rounded-3xl text-center bg-muted/50 space-y-2">
                    <Tag className="w-8 h-8 text-muted-foreground mx-auto" />
                    <p className="text-xs font-bold text-muted-foreground">No active promotional vouchers currently available</p>
                    <p className="text-[11px] text-muted-foreground">
                      Promotional vouchers will appear here once new campaigns or welcome rewards are launched.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {coupons.map((c) => (
                      <div
                        key={c.code}
                        className="p-4 border-2 border-dashed border-primary/35 hover:border-primary/60 rounded-2xl bg-gradient-to-br from-primary/5 to-card flex flex-col justify-between text-xs space-y-3 transition-all shadow-xs"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2.5 py-1 bg-primary text-primary-foreground rounded-lg text-xs font-mono font-black tracking-wider shadow-2xs">
                                {c.code}
                              </span>
                              <Button
                                onClick={() => {
                                  navigator.clipboard?.writeText?.(c.code);
                                  setCopiedCouponCode(c.code);
                                  onShowToast(`Coupon code "${c.code}" copied to clipboard!`);
                                  setTimeout(() => setCopiedCouponCode(null), 2500);
                                }}
                                variant="ghost" size="icon-xs" aria-label="Copy code"
                                title="Copy code"
                              >
                                {copiedCouponCode === c.code ? (
                                  <Check />
                                ) : (
                                  <Copy />
                                )}
                              </Button>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-primary/11 text-primary font-black text-[11px]">
                              {c.discount}
                            </span>
                          </div>

                          {/* First Order Only Badge */}
                          {c.firstOrderOnly && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-success/8 text-success border border-success/30 text-[10px] font-bold">
                              <Sparkles className="w-3 h-3 text-success" />
                              <span>First Order Only (New Customer Exclusive)</span>
                            </div>
                          )}

                          {/* Live Offer Validity Window Countdown */}
                          {c.countdownText && (
                            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-warning/8 text-warning border border-warning/30 text-[10px] font-bold">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3 text-warning shrink-0" />
                                <span>Offer Expires In:</span>
                              </span>
                              <span className="font-mono font-black text-warning tracking-wider">
                                {c.countdownText}
                              </span>
                            </div>
                          )}

                          <p className="text-[11px] text-muted-foreground leading-relaxed">{c.desc}</p>
                          <div className="pt-0.5">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${
                              c.categoryRestriction && c.categoryRestriction !== 'All Categories'
                                ? 'bg-primary/8 text-primary border-primary/30'
                                : 'bg-muted text-foreground border-border'
                            }`}>
                              <Tag className="w-3 h-3 text-primary" />
                              <span>Category: <strong className="font-extrabold">{c.categoryRestriction || 'All Categories'}</strong></span>
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-border flex items-center justify-between gap-2 text-[10px]">
                          <span className="text-muted-foreground">
                            {c.firstOrderOnly ? (
                              <>Valid: <strong className="text-muted-foreground">{c.countdownText ? `${c.countdownText} left` : 'Active offer'}</strong></>
                            ) : (
                              <>Valid Until: <strong className="text-muted-foreground">{c.validUntil}</strong></>
                            )}
                          </span>
                          <Button
                            onClick={() => {
                              setCouponCodeInput(c.code);
                              navigator.clipboard?.writeText?.(c.code);
                              onShowToast(`Coupon "${c.code}" loaded into coupon input!`);
                            }}
                            size="xs"
                          >
                            Apply Code
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 10. FOLLOWING TAB */}
          {activeTab === 'following' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-primary" />
                <span>Followed Sellers & Market Channels</span>
              </h2>

              <div className="space-y-3.5">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">My Followed Sellers</h3>
                {followingSellers.length === 0 ? (
                  <div className="text-center py-6 text-muted-foreground text-xs">No merchants followed yet.</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {followingSellers.map((s) => (
                      <div key={s.id} className="p-4 border border-border rounded-2xl flex justify-between items-center text-xs">
                        <div>
                          <strong className="text-foreground font-bold">{s.name}</strong>
                          <p className="text-[10px] text-warning font-bold mt-0.5">★ {s.rating} Merchant Rating</p>
                        </div>
                        <Button
                          onClick={() => handleUnfollowSeller(s.id, s.name)}
                          variant="outline" size="sm"
                        >
                          Unfollow
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 12. ADDRESS BOOK TAB */}
          {activeTab === 'address' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-primary" />
                  <span>My Delivery Address Book</span>
                </h2>
                <span className="text-xs font-semibold text-muted-foreground bg-muted px-3 py-1 rounded-full">
                  {addresses.length} Saved Address{addresses.length === 1 ? '' : 'es'}
                </span>
              </div>

              {/* Save address form with 5 dynamic fields */}
              <form onSubmit={handleAddAddress} className="p-5 bg-card border border-border rounded-3xl space-y-4 text-xs shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-xs text-primary uppercase tracking-wider flex items-center gap-2">
                    <Plus className="w-4 h-4 text-primary" />
                    <span>Add New Shipping Address</span>
                  </h3>
                  <span className="text-[10px] text-muted-foreground font-medium">* All fields required</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Address Label */}
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-1">
                      Address Label
                    </label>
                    <NativeSelect
                      value={newAddrLabel}
                      onChange={(e) => setNewAddrLabel(e.target.value)}
                      className="w-full"
                    >
                      <NativeSelectOption value="Home">Home Address</NativeSelectOption>
                      <NativeSelectOption value="Office">Office Address</NativeSelectOption>
                      <NativeSelectOption value="Factory">Factory Address</NativeSelectOption>
                      <NativeSelectOption value="Warehouse">Warehouse / Shop</NativeSelectOption>
                    </NativeSelect>
                  </div>

                  {/* a) Name (Recipient Name) */}
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-1">
                      Recipient Name <span className="text-destructive">*</span>
                    </label>
                    <Input
                      type="text"
                      required
                      value={newAddrName}
                      onChange={(e) => setNewAddrName(e.target.value)}
                      placeholder="e.g. Mohammad Rahman"
                    />
                  </div>

                  {/* b) Mobile Number */}
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-1">
                      Contact Mobile Number <span className="text-destructive">*</span>
                    </label>
                    <Input
                      type="text"
                      required
                      value={newAddrPhone}
                      onChange={(e) => setNewAddrPhone(e.target.value)}
                      placeholder="e.g. 01712345678"
                    />
                  </div>

                  {/* c) Zila / District (Dropdown) */}
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-1">
                      Zila / District <span className="text-destructive">*</span>
                    </label>
                    <NativeSelect
                      value={newAddrDistrict}
                      onChange={(e) => setNewAddrDistrict(e.target.value)}
                      className="w-full"
                    >
                      {customerBdDistricts.map((d) => (
                        <NativeSelectOption key={d.id} value={d.name}>
                          {d.name}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </div>

                  {/* d) Thana / Upazila (Dynamic Dropdown) */}
                  <div>
                    <label className="block text-[11px] font-bold text-foreground mb-1">
                      Thana / Upazila{' '}
                      {customerAvailableThanas.length > 0 ? (
                        <span className="text-destructive">*</span>
                      ) : (
                        <span className="text-muted-foreground font-normal">(Optional)</span>
                      )}
                    </label>
                    {customerAvailableThanas.length > 0 ? (
                      <NativeSelect
                        value={newAddrThana}
                        onChange={(e) => setNewAddrThana(e.target.value)}
                        className="w-full"
                      >
                        {customerAvailableThanas.map((thanaName) => (
                          <NativeSelectOption key={thanaName} value={thanaName}>
                            {thanaName}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    ) : (
                      <Input
                        type="text"
                        value={newAddrThana}
                        onChange={(e) => setNewAddrThana(e.target.value)}
                        placeholder="Enter Thana / Area (Optional)"
                      />
                    )}
                  </div>

                  {/* e) Full Shipping Street Address */}
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-[11px] font-bold text-foreground mb-1">
                      Full Shipping Street Address <span className="text-destructive">*</span>
                    </label>
                    <Input
                      type="text"
                      required
                      value={newAddrText}
                      onChange={(e) => setNewAddrText(e.target.value)}
                      placeholder="e.g. House 12, Road 4, Sector 7, Area details"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <Button
                    type="submit"
                    size="lg"
                  >
                    <CheckCircle data-icon="inline-start" />
                    <span>Save Shipping Address</span>
                  </Button>
                </div>
              </form>

              {/* My Delivery Address Book List */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Saved Shipping Addresses ({addresses.length})
                </h3>

                {addresses.length === 0 ? (
                  <div className="p-10 border-2 border-dashed border-border rounded-3xl text-center bg-muted/50 space-y-2">
                    <MapPin className="w-8 h-8 text-muted-foreground mx-auto" />
                    <p className="text-xs font-bold text-muted-foreground">No delivery addresses saved yet</p>
                    <p className="text-[11px] text-muted-foreground max-w-sm mx-auto">
                      Save your primary shipping address above to enable 1-click address selection during checkout.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="p-5 border border-border rounded-2xl bg-card space-y-3 text-xs shadow-xs hover:border-primary/50 transition-all relative"
                      >
                        <div className="flex justify-between items-center gap-2">
                          <span className="px-2.5 py-1 bg-primary/8 text-primary border border-primary/30 rounded-lg text-[10px] font-black uppercase tracking-wider">
                            {addr.label || 'Shipping Address'}
                          </span>
                          <Button
                            type="button"
                            onClick={() => handleDeleteAddress(addr.id)}
                            variant="ghost" size="icon-sm" aria-label="Delete Address"
                            title="Delete Address"
                          >
                            <Trash2 />
                          </Button>
                        </div>

                        <div className="space-y-1">
                          <p className="font-extrabold text-sm text-foreground">{addr.name || 'Recipient Name'}</p>
                          <p className="text-primary font-bold font-mono text-xs flex items-center gap-1">
                            <span>📞 {addr.phone || 'No phone'}</span>
                          </p>
                        </div>

                        <div className="p-3 bg-muted rounded-xl border border-border space-y-1 text-[11px]">
                          {(addr.district || addr.thana) && (
                            <p className="font-bold text-foreground">
                              District: <span className="text-primary">{addr.district || 'Dhaka'}</span>
                              {addr.thana && <span> · Thana: {addr.thana}</span>}
                            </p>
                          )}
                          <p className="text-muted-foreground leading-relaxed font-medium">
                            {addr.text || addr.street_address}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 13. PROFILE SETTINGS TAB */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                <Settings className="w-5 h-5 text-primary" />
                <span>My Profile Credentials & Password</span>
              </h2>

              {/* Hidden File Inputs for Device Gallery Selection */}
              <input
                type="file"
                ref={profileFileInputRef}
                accept="image/*"
                className="hidden"
                onChange={handleProfileImageChange}
              />
              <input
                type="file"
                ref={coverFileInputRef}
                accept="image/*"
                className="hidden"
                onChange={handleCoverImageChange}
              />

              {/* Recommended Size Guidelines Badges */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold">
                <span className="inline-flex items-center gap-1.5 bg-primary/8 text-primary px-3 py-1 rounded-xl border border-primary/30 shadow-2xs">
                  <ImageIcon className="w-3.5 h-3.5 text-primary" />
                  <span>Cover Photo Recommended: 1200 × 400 px (3:1 ratio)</span>
                </span>
                <span className="inline-flex items-center gap-1.5 bg-primary/8 text-primary px-3 py-1 rounded-xl border border-primary/30 shadow-2xs">
                  <Camera className="w-3.5 h-3.5 text-primary" />
                  <span>Profile Avatar Recommended: 400 × 400 px (1:1 ratio)</span>
                </span>
              </div>

              {/* Cover Photo and Avatar Photo uploading */}
              <div className="relative">
                <div className="w-full h-32 rounded-2xl overflow-hidden border border-border relative group bg-muted">
                  {coverPhoto && coverPhoto.trim() ? (
                    <OptimizedImage src={coverPhoto} alt="Cover" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-r from-brand-accent to-brand flex items-center justify-center text-brand-foreground/50 text-xs font-bold">AR Market Cover</div>
                  )}

                  {/* Remove/Clear (X) Button for Cover Photo */}
                  {coverPhoto && coverPhoto.trim() && (
                    <Button
                      type="button"
                      onClick={handleRemoveCoverPhoto}
                      variant="destructive" size="icon-sm" aria-label="Remove Cover Photo" className="absolute top-2.5 right-2.5 z-10 rounded-full"
                      title="Remove Cover Photo"
                    >
                      <X />
                    </Button>
                  )}

                  <button
                    type="button"
                    onClick={() => coverFileInputRef.current?.click()}
                    className="absolute inset-0 bg-black/40 text-white font-bold text-xs flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Change Cover Background</span>
                  </button>
                </div>

                <div className="absolute -bottom-8 left-6 flex items-center gap-3">
                  <div className="w-20 h-20 rounded-2xl overflow-hidden border-4 border-background shadow-md relative bg-black shrink-0 flex items-center justify-center group">
                    {profilePhoto && profilePhoto.trim() ? (
                      <OptimizedImage src={profilePhoto} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-primary text-primary-foreground font-black text-lg flex items-center justify-center">
                        {(profileName || 'U').charAt(0).toUpperCase()}
                      </div>
                    )}

                    {/* Remove/Clear (X) Button for Avatar Photo */}
                    {profilePhoto && profilePhoto.trim() && (
                      <Button
                        type="button"
                        onClick={handleRemoveProfilePhoto}
                        variant="destructive" size="icon-xs" aria-label="Remove Profile Picture" className="absolute top-1 right-1 z-20 rounded-full"
                        title="Remove Profile Picture"
                      >
                        <X />
                      </Button>
                    )}

                    <button
                      type="button"
                      onClick={() => profileFileInputRef.current?.click()}
                      className="absolute inset-0 bg-black/40 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Upload New Profile Photo"
                    >
                      <Camera className="w-5 h-5" />
                    </button>
                  </div>

                  {/* On-Demand Crop & Adjust Action Button */}
                  {profilePhoto && profilePhoto.trim() && (
                    <Button
                      type="button"
                      onClick={() => {
                        setCropRawImage(profilePhoto);
                        setCropType('profile');
                        setCropZoom(1);
                        setCropPan({ x: 0, y: 0 });
                        setIsCropModalOpen(true);
                      }}
                      variant="outline" size="sm" className="mt-6"
                      title="Crop & Adjust current profile photo position or zoom"
                    >
                      <Camera data-icon="inline-start" />
                      <span>Crop & Adjust Photo</span>
                    </Button>
                  )}
                </div>
              </div>

              {/* Profile Details Edit Form */}
              <form onSubmit={handleUpdateProfile} className="pt-10 space-y-4 text-xs">
                <h3 className="font-bold text-foreground uppercase tracking-wider text-[11px]">Personal Profile Details</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-muted-foreground mb-1 font-semibold">Full Name</label>
                    <Input
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-muted-foreground mb-1 font-semibold">Email Address</label>
                    <Input
                      type="email"
                      required
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-muted-foreground mb-1 font-semibold">Phone Number</label>
                    <Input
                      type="text"
                      required
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-muted-foreground mb-1 font-semibold">Default Address</label>
                    <Input
                      type="text"
                      required
                      value={profileAddress}
                      onChange={(e) => setProfileAddress(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  size="lg"
                >
                  Update Profile Credentials
                </Button>
              </form>

              {/* Change Password Form */}
              <form onSubmit={handleChangePassword} className="border-t border-border pt-6 space-y-4 text-xs">
                <h3 className="font-bold text-foreground uppercase tracking-wider text-[11px]">Security Credentials Hashing</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-muted-foreground mb-1 font-semibold">Old Password</label>
                    <Input
                      type="password"
                      required
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-muted-foreground mb-1 font-semibold">New Password</label>
                    <Input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-muted-foreground mb-1 font-semibold">Confirm Password</label>
                    <Input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  size="lg"
                >
                  Hash & Store Password
                </Button>
              </form>
            </div>
          )}

          {/* 14. HELP & SUPPORT TAB */}
          {activeTab === 'support' && (
            <HelpSupportPortal
              tickets={tickets}
              categories={CUSTOMER_SUPPORT_CATEGORIES}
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
              fileInputId="ticket-attachment"
              onShowToast={onShowToast}
            />
          )}
        </section>
      </div>

      {/* ================= 100% EXACT REPLICA INVOICE MODAL ================= */}
      {selectedInvoiceOrder && (
        <Dialog open onOpenChange={(open) => !open && setSelectedInvoiceOrder(null)}>
          <DialogContent
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 pt-10 sm:max-w-4xl max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <DialogTitle className="sr-only">Invoice</DialogTitle>
            <InvoiceView
              order={{
                ...selectedInvoiceOrder,
                id: selectedInvoiceOrder.id,
                created_at: selectedInvoiceOrder.created_at || selectedInvoiceOrder.date,
                buyer_name: selectedInvoiceOrder.buyer_name || profileName,
                buyer_phone: selectedInvoiceOrder.buyer_phone || user?.phone || '01XXXXXXXXX',
                buyer_email: selectedInvoiceOrder.buyer_email || profileEmail,
                delivery_address: selectedInvoiceOrder.delivery_address || profileAddress,
                district: selectedInvoiceOrder.district || selectedInvoiceOrder.buyer_district || 'Dhaka',
                payment_method: selectedInvoiceOrder.payment_method || selectedInvoiceOrder.paymentMethod || selectedInvoiceOrder.payment_gateway || 'Cash on Delivery',
                payment_gateway: selectedInvoiceOrder.payment_gateway || selectedInvoiceOrder.paymentGateway || selectedInvoiceOrder.payment_method || selectedInvoiceOrder.paymentMethod,
                transaction_id: selectedInvoiceOrder.transaction_id || selectedInvoiceOrder.transactionId || selectedInvoiceOrder.trx_id || selectedInvoiceOrder.trxId,
                sender_number: selectedInvoiceOrder.sender_number || selectedInvoiceOrder.senderNumber || selectedInvoiceOrder.payment_sender_account || selectedInvoiceOrder.paymentSenderAccount,
                grand_total: selectedInvoiceOrder.grand_total || selectedInvoiceOrder.total_amount || selectedInvoiceOrder.total,
                subtotal: selectedInvoiceOrder.subtotal || selectedInvoiceOrder.items?.reduce((s: number, it: any) => s + ((it.qty || it.quantity || 1) * (it.price || 0)), 0) || selectedInvoiceOrder.total,
                paid_amount: selectedInvoiceOrder.paid_amount || selectedInvoiceOrder.advance_amount,
                due_amount: selectedInvoiceOrder.due_amount,
                items: selectedInvoiceOrder.items?.map((it: any) => ({
                  ...it,
                  title: it.title || it.name,
                  quantity: it.quantity || it.qty || 1,
                  price: it.price || 0,
                  product_id: it.product_id || it.id,
                  selected_color: it.selected_color || it.selectedColor,
                  selected_color_hex: it.selected_color_hex || it.selectedColorHex,
                  selected_size: it.selected_size || it.selectedSize,
                })),
                status: selectedInvoiceOrder.status,
                payment_status: selectedInvoiceOrder.payment_status || (selectedInvoiceOrder.status === 'Processing' || selectedInvoiceOrder.status === 'Completed' || selectedInvoiceOrder.status === 'paid_advance' ? 'paid' : 'pending'),
              }}
              onNavigatePage={(pageId, urlPath) => {
                setSelectedInvoiceOrder(null);
                if (onNavigatePage) {
                  onNavigatePage(pageId, urlPath);
                }
              }}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Promotional Banner Popup Modal (First Order Only + Promote via Banner Popup, session-scoped close) */}
      {bannerPopupCoupon && (
        <Dialog open onOpenChange={(open) => !open && handleDismissBannerPopup(bannerPopupCoupon.code)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 border-primary/30 sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="h-1.5 bg-primary w-full" />

            {/* Top-Right "X" Close Button */}
            <Button
              onClick={() => handleDismissBannerPopup(bannerPopupCoupon.code)}
              variant="ghost" size="icon-sm" className="absolute top-3 right-3 z-20 rounded-full"
              title="Close Popup"
              aria-label="Close coupon banner"
            >
              <X />
            </Button>

            {bannerPopupCoupon.bannerImage && bannerPopupCoupon.bannerImage.trim() ? (
              <div className="w-full h-44 overflow-hidden border-b border-primary/20 bg-black/5 relative">
                <OptimizedImage
                  src={bannerPopupCoupon.bannerImage}
                  alt={bannerPopupCoupon.code}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : null}
            <div className="p-6 text-center space-y-4">
              {(!bannerPopupCoupon.bannerImage || !bannerPopupCoupon.bannerImage.trim()) && (
                <div className="w-12 h-12 bg-primary/8 rounded-2xl flex items-center justify-center mx-auto text-primary">
                  <Tag className="w-6 h-6" />
                </div>
              )}
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <span className="inline-block px-3 py-1 bg-primary/8 text-primary font-mono font-black text-xs rounded-full border border-primary/30 shadow-2xs">
                    {bannerPopupCoupon.code}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success/8 text-success border border-success/30 text-[10px] font-bold">
                    ✨ First Order Exclusive
                  </span>
                </div>

                {/* Live Ticking Countdown Timer */}
                {bannerPopupCoupon.countdownText && (
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-warning/8 text-warning border border-warning/30 text-xs font-bold shadow-2xs">
                    <Clock className="w-3.5 h-3.5 text-warning shrink-0" />
                    <span>Ends in:</span>
                    <span className="font-mono font-black text-warning tracking-wider">
                      {bannerPopupCoupon.countdownText}
                    </span>
                  </div>
                )}

                <DialogTitle className="text-lg font-black text-foreground mt-1">
                  {bannerPopupCoupon.discountType === 'percentage'
                    ? `${bannerPopupCoupon.value}% OFF Exclusive Voucher!`
                    : bannerPopupCoupon.discountType === 'fixed'
                    ? `৳${bannerPopupCoupon.value} Flat Discount!`
                    : 'Free Shipping Voucher!'}
                </DialogTitle>
                <p className="text-xs text-muted-foreground">
                  Category scope: <strong className="text-foreground">{bannerPopupCoupon.categoryRestriction}</strong> · Single use on your first order.
                </p>
                <div className="text-[11px] text-primary bg-primary/6 border border-primary/30 rounded-xl p-2.5 font-medium text-left space-y-1">
                  <div>⏳ This offer and countdown remain available in your <strong>Coupons & Rewards Portal</strong> until the timer reaches 00:00:00.</div>
                  <div className="text-[10px] text-primary font-normal">💡 Closing hides this popup for your current session and will remind you again on your next login if time remains.</div>
                </div>
              </div>

              <div className="pt-2 flex gap-2">
                <Button
                  onClick={() => {
                    handleDismissBannerPopup(bannerPopupCoupon.code);
                    setCouponCodeInput(bannerPopupCoupon.code);
                    navigator.clipboard?.writeText?.(bannerPopupCoupon.code);
                    onShowToast(`Coupon code ${bannerPopupCoupon.code} copied and loaded!`);
                  }}
                  size="lg" className="flex-1"
                >
                  <Sparkles data-icon="inline-start" />
                  <span>Use Code Now</span>
                </Button>
                <Button
                  onClick={() => handleDismissBannerPopup(bannerPopupCoupon.code)}
                  variant="secondary" size="lg"
                >
                  Close
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Interactive Image Cropper Modal */}
      {isCropModalOpen && cropRawImage && createPortal(
        <div className="isolate">
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-[999998] bg-black/60 backdrop-blur-xs pointer-events-auto"
            onClick={() => setIsCropModalOpen(false)}
          />

          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[92vw] max-w-xl bg-card rounded-3xl shadow-2xl border border-border z-[999999] overflow-hidden animate-in zoom-in-95 duration-150 p-4 sm:p-6 space-y-4">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Camera className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-foreground leading-tight">
                    Crop & Adjust {cropType === 'profile' ? 'Profile Avatar' : 'Cover Background Banner'}
                  </h3>
                  <p className="text-[11px] text-muted-foreground font-medium">
                    Recommended Size: {cropType === 'profile' ? '400 × 400 px (1:1 Aspect)' : '1200 × 400 px (3:1 Aspect)'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setIsCropModalOpen(false)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            {/* Interactive Drag-and-Zoom Canvas Container */}
            <div className="space-y-3">
              <p className="text-[11px] text-primary bg-primary/8 px-3 py-1.5 rounded-xl border border-primary/30 font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Drag inside the box to adjust position or use the slider below to zoom in/out.</span>
              </p>

              {/* Crop Frame Box */}
              <div
                ref={cropContainerRef}
                className={`relative border-2 border-dashed border-primary rounded-2xl overflow-hidden bg-black flex items-center justify-center cursor-grab active:cursor-grabbing select-none ${
                  cropType === 'profile' ? 'w-64 sm:w-72 h-64 sm:h-72 aspect-square mx-auto' : 'w-full h-48 sm:h-56 aspect-[3/1]'
                }`}
                onWheel={(e) => {
                  e.preventDefault();
                  setCropZoom((prev) => Math.min(3, Math.max(0.5, prev - e.deltaY * 0.002)));
                }}
                onMouseDown={(e) => {
                  setIsDraggingCrop(true);
                  setCropDragStart({ x: e.clientX - cropPan.x, y: e.clientY - cropPan.y });
                }}
                onMouseMove={(e) => {
                  if (!isDraggingCrop) return;
                  setCropPan({
                    x: e.clientX - cropDragStart.x,
                    y: e.clientY - cropDragStart.y,
                  });
                }}
                onMouseUp={() => setIsDraggingCrop(false)}
                onMouseLeave={() => setIsDraggingCrop(false)}
                onTouchStart={(e) => {
                  if (e.touches.length === 1) {
                    setIsDraggingCrop(true);
                    setCropDragStart({ x: e.touches[0].clientX - cropPan.x, y: e.touches[0].clientY - cropPan.y });
                  }
                }}
                onTouchMove={(e) => {
                  if (!isDraggingCrop || e.touches.length !== 1) return;
                  setCropPan({
                    x: e.touches[0].clientX - cropDragStart.x,
                    y: e.touches[0].clientY - cropDragStart.y,
                  });
                }}
                onTouchEnd={() => setIsDraggingCrop(false)}
              >
                {cropRawImage && cropRawImage.trim() ? (
                  <img
                    src={cropRawImage}
                    alt="Cropper Raw"
                    className="max-w-none pointer-events-none transition-transform duration-75"
                    style={{
                      transform: `translate(${cropPan.x}px, ${cropPan.y}px) scale(${cropZoom})`,
                    }}
                  />
                ) : null}

                {/* Overlay Aspect Grid Lines */}
                <div className="absolute inset-0 border border-background/40 pointer-events-none grid grid-cols-3 grid-rows-3">
                  <div className="border-r border-b border-background/20" />
                  <div className="border-r border-b border-background/20" />
                  <div className="border-b border-background/20" />
                  <div className="border-r border-b border-background/20" />
                  <div className="border-r border-b border-background/20" />
                  <div className="border-b border-background/20" />
                </div>
              </div>

              {/* Zoom Slider Control */}
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[11px] font-bold text-muted-foreground shrink-0">Zoom Level: {cropZoom.toFixed(2)}x</span>
                <input
                  type="range"
                  min="0.5"
                  max="3"
                  step="0.05"
                  value={cropZoom}
                  onChange={(e) => setCropZoom(parseFloat(e.target.value))}
                  className="w-full accent-primary cursor-pointer"
                />
                <Button
                  type="button"
                  onClick={() => {
                    setCropZoom(1);
                    setCropPan({ x: 0, y: 0 });
                  }}
                  variant="link" size="sm"
                >
                  Reset Frame
                </Button>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                onClick={handleUseOriginalFullPicture}
                variant="outline"
                title="Use full original picture without cropping"
              >
                <Sparkles data-icon="inline-start" />
                <span>Use Full Original (No Crop)</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={() => setIsCropModalOpen(false)}
                  variant="secondary"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleApplyCrop}
                >
                  <Check data-icon="inline-start" />
                  <span>Save & Apply Cropped Image</span>
                </Button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Write Article / Bulk Sourcing Inquiry Modal */}
      {isArticleModalOpen && createPortal(
        <div className="isolate">
          <div
            className="fixed inset-0 z-[999998] bg-black/60 backdrop-blur-xs pointer-events-auto"
            onClick={() => setIsArticleModalOpen(false)}
          />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[92vw] max-w-xl max-h-[90vh] bg-card rounded-3xl shadow-2xl border border-border z-[999999] overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between bg-muted">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-warning/10 text-warning flex items-center justify-center font-bold">
                  <Newspaper className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-foreground leading-tight">Write Market Article & Inquiry</h3>
                  <p className="text-[11px] text-muted-foreground">Publish in-depth trade specifications, seller reviews, or sourcing requirements</p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setIsArticleModalOpen(false)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Target Market Channel</label>
                <NativeSelect
                  value={selectedGroupForPost}
                  onChange={(e) => setSelectedGroupForPost(e.target.value)}
                  className="w-full"
                >
                  <NativeSelectOption value="General Discussion">General Market Discussion</NativeSelectOption>
                  <NativeSelectOption value="Wholesale Deals">Wholesale Deals & Queries</NativeSelectOption>
                  <NativeSelectOption value="Import Inquiries">Import Orders & Sourcing</NativeSelectOption>
                  <NativeSelectOption value="Retail Community">Retail Offers</NativeSelectOption>
                </NativeSelect>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Article / Inquiry Headline <span className="text-destructive">*</span></label>
                <Input
                  type="text"
                  required
                  value={articleTitle}
                  onChange={(e) => setArticleTitle(e.target.value)}
                  placeholder="e.g. Sourcing 5,000 Pcs Premium Cotton Twill – Looking for Verified Exporter"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Article Body / Inquiry Description <span className="text-destructive">*</span></label>
                <Textarea
                  rows={5}
                  required
                  value={articleBody}
                  onChange={(e) => setArticleBody(e.target.value)}
                  placeholder="Write full detailed specifications, target unit price, delivery timeline, payment terms, or comprehensive seller feedback..."
                  className="resize-none"
                />
              </div>

              {/* Optional Article Attachment Photo */}
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">Article Cover / Reference Photo (Optional)</label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => postImageInputRef.current?.click()}
                    className="px-3.5 py-2 bg-muted hover:bg-accent text-foreground font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ImageIcon className="w-4 h-4 text-success" />
                    <span>{postAttachmentImage ? 'Change Image' : 'Attach Photo'}</span>
                  </button>
                  {postAttachmentImage && (
                    <div className="relative inline-block">
                      <OptimizedImage src={postAttachmentImage} alt="Article Attachment" className="w-12 h-12 object-cover rounded-xl border border-border" />
                      <Button
                        type="button"
                        onClick={() => setPostAttachmentImage(null)}
                        variant="destructive" size="icon-xs" className="absolute -top-1.5 -right-1.5 rounded-full"
                      >
                        <X />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 sm:p-5 border-t border-border bg-muted flex items-center justify-end gap-3">
              <Button
                type="button"
                onClick={() => setIsArticleModalOpen(false)}
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!articleTitle.trim() || !articleBody.trim()}
                onClick={async () => {
                  if (!articleTitle.trim() || !articleBody.trim()) {
                    onShowToast('⚠️ Article headline and body description are required.');
                    return;
                  }
                  try {
                    const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
                    if (user?.id) authHeaders['x-user-id'] = user.id;

                    const res = await secureFetch('/api/user/posts', {
                      method: 'POST',
                      headers: authHeaders,
                      body: JSON.stringify({
                        group: selectedGroupForPost,
                        content: articleBody.trim(),
                        article_title: articleTitle.trim(),
                        image_url: postAttachmentImage || undefined,
                        video_url: postAttachmentVideo || undefined,
                      }),
                    });
                    const data = await res.json();
                    if (res.ok && data.success) {
                      setPosts(data.posts || [data.post, ...posts]);
                      setArticleTitle('');
                      setArticleBody('');
                      setPostAttachmentImage(null);
                      setPostAttachmentVideo(null);
                      setIsArticleModalOpen(false);
                      onShowToast('🎉 Article published to Market Feed successfully!');
                    } else {
                      onShowToast(`Failed: ${data.error || 'Could not publish article'}`);
                    }
                  } catch {
                    onShowToast('Network error publishing article.');
                  }
                }}
              >
                <Send data-icon="inline-start" />
                <span>Publish Article to Feed</span>
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
