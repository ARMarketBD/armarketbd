import React, { useState, useEffect } from 'react';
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
  ArrowLeft,
  Menu,
  X,
  Copy,
  Check,
  Clock,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Product, CartItem } from '../types/marketplace';
import { InvoiceView } from '../components/InvoiceView';
import { couponService, COUPONS_UPDATED_EVENT } from '../services/couponService';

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
  | 'dashboard'
  | 'orders'
  | 'wishlist'
  | 'cart'
  | 'groups'
  | 'market-feed'
  | 'notifications'
  | 'reviews'
  | 'coupons'
  | 'following'
  | 'payment'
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
  const { user, logout, setIsMailboxOpen, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [customerId, setCustomerId] = useState<string>(user?.customer_id || user?.id || '');

  React.useEffect(() => {
    if (user?.customer_id || user?.id) {
      setCustomerId(user.customer_id || user.id);
    }
  }, [user?.customer_id, user?.id]);

  // --- 1. Customer Level Progress State ---
  const [orderCount, setOrderCount] = useState(0);
  const getLevelInfo = () => {
    if (orderCount >= 10) {
      return { level: 'Level S (Platinum)', progress: 100, remaining: 0, nextLevel: 'Max' };
    } else if (orderCount >= 5) {
      return { level: 'Level A (Gold)', progress: Math.min(((orderCount - 5) / 5) * 100, 100), remaining: 10 - orderCount, nextLevel: 'Level S (Platinum)' };
    } else {
      return { level: 'Level B (Silver)', progress: (orderCount / 5) * 100, remaining: 5 - orderCount, nextLevel: 'Level A (Gold)' };
    }
  };
  const { level, progress, remaining, nextLevel } = getLevelInfo();

  // --- 2. Orders Management State & Filter ---
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<any | null>(null);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);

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
        className: 'bg-emerald-50 text-emerald-700 border-emerald-300',
        dotClass: 'bg-emerald-500',
      };
    }
    if (s === 'pending_for_advance' || s === 'advance_pending') {
      return {
        label: 'PENDING FOR ADVANCE',
        className: 'bg-amber-50 text-amber-800 border-amber-300',
        dotClass: 'bg-amber-500 animate-pulse',
      };
    }
    if (s === 'paid_advance') {
      return {
        label: 'PAID ADVANCE',
        className: 'bg-cyan-50 text-cyan-800 border-cyan-300',
        dotClass: 'bg-cyan-500',
      };
    }
    if (s === 'import_processing' || s === 'processing') {
      return {
        label: 'IMPORT PROCESSING',
        className: 'bg-blue-50 text-blue-800 border-blue-300',
        dotClass: 'bg-blue-500',
      };
    }
    if (s === 'packing') {
      return {
        label: 'PACKING',
        className: 'bg-amber-100 text-amber-900 border-amber-400',
        dotClass: 'bg-amber-600',
      };
    }
    if (s === 'awaiting_bangladesh_shipment' || s === 'awaiting_shipment') {
      return {
        label: 'AWAITING BANGLADESH SHIPMENT',
        className: 'bg-purple-50 text-purple-800 border-purple-300',
        dotClass: 'bg-purple-500',
      };
    }
    if (s === 'ready_for_bangladesh_delivery' || s === 'ready_for_shipment') {
      return {
        label: 'READY FOR BANGLADESH DELIVERY',
        className: 'bg-indigo-50 text-indigo-800 border-indigo-300',
        dotClass: 'bg-indigo-500',
      };
    }
    if (s === 'shipped') {
      return {
        label: 'SHIPPED',
        className: 'bg-purple-50 text-purple-800 border-purple-300',
        dotClass: 'bg-purple-500',
      };
    }
    if (s === 'delivered' || s === 'completed') {
      return {
        label: 'DELIVERED',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-300',
        dotClass: 'bg-emerald-600',
      };
    }
    if (s === 'cancelled') {
      return {
        label: 'CANCELLED',
        className: 'bg-rose-50 text-rose-700 border-rose-300',
        dotClass: 'bg-rose-500',
      };
    }
    return {
      label: s.replace(/_/g, ' ').toUpperCase(),
      className: 'bg-slate-100 text-slate-700 border-slate-300',
      dotClass: 'bg-slate-400',
    };
  };

  // Fetch real-time orders for the logged-in customer
  const fetchCustomerOrders = async () => {
    try {
      const res = await fetch('/api/user/orders', {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.orders)) {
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
              item.thumbnail ||
              item.image_url ||
              'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80',
            segment: item.segment || o.order_segment || 'retail',
            seller_name: item.seller_name || o.seller_name || 'Verified Vendor',
          })),
        }));
        setOrders(mapped);
        setOrderCount(mapped.length);
      }
    } catch (error) {
      console.error('Failed to fetch orders:', error);
    } finally {
      setIsLoadingOrders(false);
    }
  };

  useEffect(() => {
    fetchCustomerOrders();
    const interval = setInterval(fetchCustomerOrders, 3000); // Poll every 3s

    const handleSync = () => { fetchCustomerOrders(); };
    window.addEventListener('order-status-updated', handleSync);
    window.addEventListener('storage', handleSync);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('order-status-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // --- 6. Group Activity State ---
  const [joinedGroups, setJoinedGroups] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [newPostContent, setNewPostContent] = useState('');
  const [selectedGroupForPost, setSelectedGroupForPost] = useState('General Discussion');

  // --- 7. Notifications State ---
  const [notifications, setNotifications] = useState<any[]>([]);

  // --- 8. Reviews & Ratings State ---
  const [reviews, setReviews] = useState<any[]>([]);
  const [newReviewProduct, setNewReviewProduct] = useState('');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewComment, setNewReviewComment] = useState('');

  // Helper to retrieve user-specific dismissed popup keys from localStorage
  const getDismissedBannerPopups = (): Record<string, boolean> => {
    try {
      const effectiveUserKey = user?.email || user?.id || user?.customer_id || customerId || 'guest';
      const storageKey = `armarket_dismissed_coupon_popups_${effectiveUserKey}`;
      const stored = localStorage.getItem(storageKey);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  };

  // Synchronous coupon processor: enables instant ("zero-delay") banner popup trigger on initial render
  const processCoupons = (allCoupons: any[]) => {
    const isReturningCustomer = orders.length > 0 || Boolean(user?.order_count && user.order_count > 0);
    const effectiveUserKey = user?.email || user?.id || user?.customer_id || customerId || 'guest';

    const customerActiveList = (Array.isArray(allCoupons) ? allCoupons : []).filter((c) => {
      // Status must strictly be active in coupon table
      if (c.status !== 'active') return false;

      // Strict New Customer Validation (First Order Only):
      // Returning customers who already placed an order CANNOT see or use First Order Only coupons!
      if (c.firstOrderOnly && isReturningCustomer) {
        return false;
      }

      // Offer Validity Window (Hours) Check:
      // For new customer / welcome coupons, validity window begins when the customer's account is created or first unlocked
      if (c.popupDeadlineHours) {
        const userWindowKey = `armarket_coupon_window_${effectiveUserKey}_${c.code.trim().toUpperCase()}`;
        let userStartTime = 0;
        try {
          const saved = localStorage.getItem(userWindowKey);
          if (saved) {
            userStartTime = parseInt(saved, 10);
          } else {
            userStartTime = user?.created_at ? new Date(user.created_at).getTime() : Date.now();
            localStorage.setItem(userWindowKey, userStartTime.toString());
          }
        } catch {
          userStartTime = user?.created_at ? new Date(user.created_at).getTime() : Date.now();
        }

        const hoursElapsed = (Date.now() - userStartTime) / (3600 * 1000);
        if (hoursElapsed > c.popupDeadlineHours) {
          return false; // User's personal validity window has expired -> auto vanishes!
        }
      }

      // Global Campaign Expiry Date Check
      if (c.expiryDate) {
        const expiryTime = new Date(`${c.expiryDate}T23:59:59`).getTime();
        if (!isNaN(expiryTime) && Date.now() > expiryTime) {
          return false; // Global campaign expired
        }
      }

      return true;
    });

    const mapped = customerActiveList.map((c) => {
      let remainingHoursText: string | null = null;
      if (c.popupDeadlineHours) {
        const userWindowKey = `armarket_coupon_window_${effectiveUserKey}_${c.code.trim().toUpperCase()}`;
        let userStartTime = 0;
        try {
          const saved = localStorage.getItem(userWindowKey);
          if (saved) {
            userStartTime = parseInt(saved, 10);
          } else {
            userStartTime = user?.created_at ? new Date(user.created_at).getTime() : Date.now();
          }
        } catch {
          userStartTime = user?.created_at ? new Date(user.created_at).getTime() : Date.now();
        }

        const hoursElapsed = (Date.now() - userStartTime) / (3600 * 1000);
        const remaining = Math.max(0, c.popupDeadlineHours - hoursElapsed);
        if (remaining >= 1) {
          remainingHoursText = `${Math.floor(remaining)} Hours remaining`;
        } else {
          remainingHoursText = `${Math.max(1, Math.floor(remaining * 60))} Minutes remaining`;
        }
      }

      return {
        code: c.code,
        discount:
          c.discountType === 'percentage'
            ? `${c.value}% OFF`
            : c.discountType === 'fixed'
            ? `৳${c.value} FLAT`
            : 'FREE SHIPPING (0 ৳)',
        desc: c.firstOrderOnly
          ? '✨ First Order Only · New Customer Exclusive'
          : `${c.categoryRestriction || 'All Categories'} · Funded by ${c.fundedBy}`,
        validUntil: c.expiryDate || '2026-12-31',
        popupDeadlineHours: c.popupDeadlineHours,
        remainingHoursText,
        firstOrderOnly: Boolean(c.firstOrderOnly),
        bannerImage: c.bannerImage,
        categoryRestriction: c.categoryRestriction,
        minPurchase: c.minPurchase,
        discountType: c.discountType,
        value: c.value,
        raw: c,
      };
    });

    const dismissedMap = getDismissedBannerPopups();
    const pop = customerActiveList.find((c) => {
      // Auto-triggers for any First Order Only coupon or banner-promoted coupon
      if (!c.firstOrderOnly && !c.promoteBannerPopup) return false;
      if (c.status !== 'active') return false;
      // Strict New Customer Validation for popup:
      if (c.firstOrderOnly && isReturningCustomer) return false;
      // One-Time Dismissal: if dismissed before via Close/X button, never show again!
      if (dismissedMap[c.code.trim().toUpperCase()]) return false;
      if (c.id && dismissedMap[c.id.trim().toUpperCase()]) return false;
      return true;
    });

    return { mapped, popup: pop || null };
  };

  // --- 9. Coupons State with Instant Cache-First Initialization ---
  const [coupons, setCoupons] = useState<any[]>(() => {
    try {
      const cached = couponService.getCachedCoupons();
      return processCoupons(cached).mapped;
    } catch {
      return [];
    }
  });
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState<number>(0);
  const [appliedCouponItem, setAppliedCouponItem] = useState<any | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [isFreeShipping, setIsFreeShipping] = useState<boolean>(false);
  const [bannerPopupCoupon, setBannerPopupCoupon] = useState<any | null>(() => {
    try {
      const cached = couponService.getCachedCoupons();
      return processCoupons(cached).popup;
    } catch {
      return null;
    }
  });
  const [copiedCouponCode, setCopiedCouponCode] = useState<string | null>(null);

  // One-Time Dashboard Popup Close Action:
  // Saves dismissal to localStorage so it will NEVER pop up repeatedly on this customer's dashboard
  // As long as the customer has not clicked "Close", it will persist and display each time dashboard opens
  const handleDismissBannerPopup = (couponCode: string) => {
    try {
      const effectiveUserKey = user?.email || user?.id || user?.customer_id || customerId || 'guest';
      const storageKey = `armarket_dismissed_coupon_popups_${effectiveUserKey}`;
      const current = getDismissedBannerPopups();
      current[couponCode.trim().toUpperCase()] = true;
      localStorage.setItem(storageKey, JSON.stringify(current));
    } catch {
      // Ignore storage errors
    }
    setBannerPopupCoupon(null);
  };

  useEffect(() => {
    const syncCoupons = async () => {
      try {
        const list = await couponService.getCoupons();
        const { mapped, popup } = processCoupons(list);
        setCoupons(mapped);
        setBannerPopupCoupon(popup);
      } catch {
        // Fallback
      }
    };

    // Immediately trigger on mount so welcome popup and portal stay fully synced
    syncCoupons();

    const intervalId = setInterval(() => {
      syncCoupons();
    }, 5000);

    const handleCouponsUpdated = () => {
      syncCoupons();
    };

    window.addEventListener(COUPONS_UPDATED_EVENT, handleCouponsUpdated);
    return () => {
      window.removeEventListener(COUPONS_UPDATED_EVENT, handleCouponsUpdated);
      clearInterval(intervalId);
    };
  }, [orders.length, user?.id, user?.email, user?.order_count, user?.created_at, customerId]);

  // --- 10. Following State ---
  const [followingSellers, setFollowingSellers] = useState<any[]>([]);

  // --- 11. Payment Methods State ---
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [newPayType, setNewPayType] = useState('bKash');
  const [newPayNumber, setNewPayNumber] = useState('');

  // --- 12. Address Book State ---
  const [addresses, setAddresses] = useState<any[]>([]);
  const [newAddrLabel, setNewAddrLabel] = useState('Home');
  const [newAddrText, setNewAddrText] = useState('');
  const [newAddrPhone, setNewAddrPhone] = useState('');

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

  // --- 14. Help & Support State ---
  const [tickets, setTickets] = useState<any[]>([]);
  const [newTicketTitle, setNewTicketTitle] = useState('');
  const [newTicketCategory, setNewTicketCategory] = useState('Logistics');
  const [newTicketDesc, setNewTicketDesc] = useState('');

  // Fetch all 100% real user data from backend database
  const fetchUserData = async () => {
    try {
      const [notifRes, ticketRes, addrRes, payRes, followRes, revRes, groupRes, postRes] = await Promise.all([
        fetch('/api/user/notifications', { credentials: 'include' }).catch(() => null),
        fetch('/api/user/support-tickets', { credentials: 'include' }).catch(() => null),
        fetch('/api/user/addresses', { credentials: 'include' }).catch(() => null),
        fetch('/api/user/payment-methods', { credentials: 'include' }).catch(() => null),
        fetch('/api/user/following', { credentials: 'include' }).catch(() => null),
        fetch('/api/user/reviews', { credentials: 'include' }).catch(() => null),
        fetch('/api/user/groups', { credentials: 'include' }).catch(() => null),
        fetch('/api/user/posts', { credentials: 'include' }).catch(() => null),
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
  }, []);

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

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = couponCodeInput.trim().toUpperCase();
    const found = coupons.find((c) => c.code.toUpperCase() === clean);
    const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

    if (found && found.raw) {
      const coupon = found.raw;

      // 1. Category Restriction check
      if (coupon.categoryRestriction && coupon.categoryRestriction !== 'All Categories') {
        const matchesCategory = cart.some((item) => item.product.category?.toLowerCase() === coupon.categoryRestriction.toLowerCase());
        if (!matchesCategory) {
          onShowToast(`⚠️ Coupon "${coupon.code}" is restricted to category: "${coupon.categoryRestriction}".`);
          return;
        }
      }

      // 2. Min Purchase check
      if (coupon.minPurchase && subtotal < coupon.minPurchase) {
        onShowToast(`⚠️ Minimum purchase of ৳${coupon.minPurchase} required for coupon ${coupon.code}.`);
        return;
      }

      // 3. First Order Only check: returning customers strictly blocked
      const isPriorCustomer = orders.length > 0 || Boolean(user?.order_count && user.order_count > 0);
      if (coupon.firstOrderOnly && isPriorCustomer) {
        onShowToast(`⚠️ কুপন "${coupon.code}" শুধুমাত্র নতুন কাস্টমারদের প্রথম অর্ডারে প্রযোজ্য (Valid for First Order Only).`);
        return;
      }

      // 4. Offer Validity Window (Hours) check
      if (coupon.popupDeadlineHours) {
        const effectiveUserKey = user?.email || user?.id || user?.customer_id || customerId || 'guest';
        const userWindowKey = `armarket_coupon_window_${effectiveUserKey}_${coupon.code.trim().toUpperCase()}`;
        let userStartTime = 0;
        try {
          const saved = localStorage.getItem(userWindowKey);
          if (saved) {
            userStartTime = parseInt(saved, 10);
          } else if (user?.created_at) {
            userStartTime = new Date(user.created_at).getTime();
          }
        } catch {
          // Fallback
        }
        if (!userStartTime) {
          userStartTime = new Date(coupon.created_at || Date.now()).getTime();
        }

        const hoursElapsed = (Date.now() - userStartTime) / (3600 * 1000);
        if (hoursElapsed > coupon.popupDeadlineHours) {
          onShowToast(`⚠️ কুপন "${coupon.code}" এর নির্ধারিত সময়সীমা (${coupon.popupDeadlineHours} ঘণ্টা) শেষ হয়ে গেছে। আর কোনো ডিসকাউন্ট প্রযোজ্য নয়।`);
          return;
        }
      }

      // 4. Discount Calculation by Type
      let calculatedDiscount = 0;
      if (coupon.discountType === 'percentage') {
        calculatedDiscount = (subtotal * coupon.value) / 100;
        if (coupon.maxDiscount && calculatedDiscount > coupon.maxDiscount) {
          calculatedDiscount = coupon.maxDiscount;
        }
        setDiscountAmount(calculatedDiscount);
        setAppliedDiscount(coupon.value);
        setIsFreeShipping(false);
      } else if (coupon.discountType === 'fixed') {
        calculatedDiscount = coupon.value;
        if (calculatedDiscount > subtotal) calculatedDiscount = subtotal;
        setDiscountAmount(calculatedDiscount);
        setAppliedDiscount(0);
        setIsFreeShipping(false);
      } else if (coupon.discountType === 'free_shipping') {
        setDiscountAmount(0);
        setAppliedDiscount(0);
        setIsFreeShipping(true);
      }

      setAppliedCouponItem(coupon);
      onShowToast(`🎉 Coupon "${coupon.code}" applied successfully! (Funded by: ${coupon.fundedBy})`);
    } else {
      onShowToast('⚠️ কুপনটি নিষ্ক্রিয়, বাতিল বা সঠিক নয় (Coupon is inactive, deleted or invalid).');
    }
  };

  const handleAddPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostContent.trim()) return;
    try {
      const res = await fetch('/api/user/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ group: selectedGroupForPost, content: newPostContent }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPosts(data.posts || [data.post, ...posts]);
        setNewPostContent('');
        onShowToast('Post shared to Market Feed!');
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
    if (!newAddrText.trim() || !newAddrPhone.trim()) return;
    try {
      const res = await fetch('/api/user/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ label: newAddrLabel, phone: newAddrPhone.trim(), text: newAddrText.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAddresses(data.addresses || [...addresses, data.address]);
        setNewAddrText('');
        setNewAddrPhone('');
        onShowToast('New shipping address saved.');
      } else {
        onShowToast(`Failed: ${data.error || 'Could not save address'}`);
      }
    } catch {
      onShowToast('Network error saving address.');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      const res = await fetch(`/api/user/addresses/${id}`, {
        method: 'DELETE',
        credentials: 'include',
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

  const handleFileMock = (type: 'profile' | 'cover') => {
    if (type === 'profile') {
      onShowToast('Profile photo updated.');
    } else {
      onShowToast('Background cover picture updated.');
    }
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
    if (!newTicketTitle.trim()) return;
    try {
      const res = await fetch('/api/user/support-tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: newTicketTitle.trim(),
          category: newTicketCategory,
          description: newTicketDesc.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTickets(data.tickets || [data.ticket, ...tickets]);
        setNewTicketTitle('');
        setNewTicketDesc('');
        onShowToast('Support ticket dispatched to system administrator.');
      } else {
        onShowToast(`Failed: ${data.error || 'Could not create ticket'}`);
      }
    } catch {
      onShowToast('Network error submitting ticket.');
    }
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
    { key: 'dashboard', label: 'Dashboard', icon: ClipboardList },
    { key: 'orders', label: 'My Orders', icon: ShoppingBag, count: orders.length },
    { key: 'wishlist', label: 'Wishlist', icon: Heart, count: wishlistProducts.length },
    { key: 'cart', label: 'Cart', icon: ShoppingCart, count: cart.length },
    { key: 'groups', label: 'Market Feed Activity', icon: Users },
    { key: 'notifications', label: 'Notifications', icon: Bell, count: notifications.filter((n) => !n.read).length },
    { key: 'reviews', label: 'Reviews & Ratings', icon: Star },
    { key: 'coupons', label: 'Coupons & Rewards', icon: Tag },
    { key: 'following', label: 'Following', icon: UserCheck },
    { key: 'payment', label: 'Payment Methods', icon: CreditCard },
    { key: 'address', label: 'Address Book', icon: MapPin },
    { key: 'settings', label: 'Profile Settings', icon: Settings },
    { key: 'support', label: 'Help & Support', icon: LifeBuoy, count: tickets.filter(t => t.status === 'Open').length },
  ];

  return (
    <div className={`h-screen overflow-hidden bg-[#F8FAFA] font-sans text-slate-800 flex flex-col ${selectedInvoiceOrder ? 'print:hidden' : ''}`}>
      {/* ================= TOP HEADER BAR ================= */}
      <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-2 shrink-0">
        <header className="w-full bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
          {/* Left: Breadcrumb & Mobile Drawer Trigger */}
        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-start">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              className="p-1.5 -ml-1 rounded-xl text-slate-700 hover:text-[#008080] hover:bg-slate-100 lg:hidden cursor-pointer flex items-center justify-center"
              title="Open Customer Menu"
              aria-label="Open Customer Menu"
            >
              <Menu className="w-5 h-5 text-slate-800" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium flex-wrap">
              <span className="text-[#008080] font-bold">Customer Portal</span>
              <span className="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-slate-900 text-teal-300 border border-teal-500/30 flex items-center gap-1 shadow-2xs">
                <User className="w-2.5 h-2.5 text-teal-400" />
                <span>ID: {customerId}</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-800 font-semibold capitalize truncate max-w-[140px] sm:max-w-none">
                {menuItems.find((m) => m.key === activeTab)?.label || 'Dashboard Overview'}
              </span>
            </div>
          </div>
          <span className="sm:hidden px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#008080]/10 text-[#008080] border border-[#008080]/20">
            {level.split(' ')[0]}
          </span>
        </div>

        {/* Right: Actions & User Profile */}
        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-end">
          {/* Edit Profile / Security Button */}
          <button
            onClick={() => setActiveTab('settings')}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#008080] bg-[#008080]/10 hover:bg-[#008080]/20 border border-[#008080]/20 transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[#008080]" />
            <span className="hidden md:inline">Edit Profile / Security</span>
          </button>

          {/* User Profile Button with Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsProfileDropdownOpen((prev) => !prev)}
              className="flex items-center gap-2.5 p-1.5 pr-3 rounded-xl border border-slate-200 hover:border-[#008080]/40 bg-slate-50/50 hover:bg-slate-100/80 transition-all cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg overflow-hidden ring-2 ring-[#008080]/20 flex items-center justify-center shrink-0 bg-teal-50">
                {profilePhoto && profilePhoto.trim() ? (
                  <img
                    src={profilePhoto}
                    alt={profileName || 'Customer'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[#008080] text-white font-bold text-xs flex items-center justify-center">
                    {(profileName || user?.name || 'C').charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="text-left hidden sm:block">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold text-slate-800 leading-tight">{profileName}</p>
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-900 text-teal-300 border border-teal-500/30">
                    {customerId}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 truncate max-w-[120px]">{profileEmail}</p>
              </div>
              <ChevronRight
                className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                  isProfileDropdownOpen ? 'rotate-90' : ''
                }`}
              />
            </button>

            {/* User Profile Dropdown Menu */}
            {isProfileDropdownOpen && (
              <>
                {/* Backdrop */}
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsProfileDropdownOpen(false)}
                />

                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  {/* Customer Name & Email Header */}
                  <div className="px-4 py-3 border-b border-slate-100">
                    <p className="text-xs font-bold text-slate-900 leading-tight">{profileName}</p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{profileEmail}</p>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <span className="inline-block px-2 py-0.5 rounded-md text-[9px] font-bold bg-[#008080]/10 text-[#008080]">
                        Verified Customer
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-mono font-bold bg-slate-900 text-teal-300 shadow-2xs">
                        <User className="w-2.5 h-2.5 text-teal-400" />
                        <span>ID: {customerId}</span>
                      </span>
                    </div>
                  </div>

                  <div className="py-1">
                    {/* Edit Profile / Security Settings */}
                    <button
                      onClick={() => {
                        setActiveTab('settings');
                        setIsProfileDropdownOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-[#008080]/5 hover:text-[#008080] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-[#008080]" />
                      <span>Edit Profile / Security Settings</span>
                    </button>

                    {/* Visit Marketplace Storefront */}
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
                  </div>

                  {/* Exit Dashboard (Logout) */}
                  <div className="pt-1 border-t border-slate-100">
                    <button
                      onClick={() => {
                        setIsProfileDropdownOpen(false);
                        handleSignOut();
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 text-rose-500" />
                      <span>Exit Dashboard (Logout)</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>
      </div>

      {/* Mobile Customer Tab Quick Bar */}
      <div className="lg:hidden mx-3 mb-2 bg-white border border-slate-200 rounded-2xl p-3 flex items-center justify-between gap-2 shadow-xs shrink-0">
        <button
          type="button"
          onClick={() => setIsMobileDrawerOpen(true)}
          className="flex items-center gap-2 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl cursor-pointer"
        >
          <Menu className="w-4 h-4 text-[#008080]" />
          <span>Tab: <span className="text-[#008080]">{menuItems.find((m) => m.key === activeTab)?.label}</span></span>
        </button>
        
        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#008080]/10 text-[#008080] border border-[#008080]/20">
          {level.split(' ')[0]}
        </span>
      </div>

      {/* Mobile Off-Canvas Drawer */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
          {/* Drawer Body */}
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between z-50 animate-in slide-in-from-left duration-200 overflow-y-auto">
            <div>
              {/* Drawer Top Branding: 1. Teal Accent Header */}
              <div className="p-4 bg-[#008080] text-white flex items-center justify-between shadow-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white text-[#008080] flex items-center justify-center font-bold text-sm shadow-xs">
                    AR
                  </div>
                  <div>
                    <h3 className="font-extrabold text-white text-xs leading-tight font-display">AR Market BD</h3>
                    <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold bg-white/20 text-white uppercase">
                      Customer Portal
                    </span>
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

              {/* Level Progress Panel */}
              <div className="p-4 bg-gradient-to-b from-[#008080]/15 to-transparent border-b border-slate-100">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg bg-[#008080]/10 flex items-center justify-center text-[#008080]">
                    <Trophy className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[9px] text-[#008080] font-bold uppercase tracking-wider">Account Level</div>
                    <h4 className="text-xs font-bold text-slate-800 leading-tight">{level}</h4>
                  </div>
                </div>

                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden mb-1">
                  <div
                    className="bg-[#008080] h-1.5 rounded-full transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                
                <div className="flex items-center justify-between text-[9px] text-slate-500">
                  <span>{orderCount} Orders</span>
                  <span className="font-bold text-[#008080]">{Math.round(progress)}%</span>
                </div>
              </div>

              {/* 13 Menu Items */}
              <nav className="p-3 space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-black text-[#008080] uppercase tracking-wider">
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
                          ? 'border-l-4 border-[#008080] bg-[#008080]/10 text-[#008080] font-bold shadow-2xs rounded-r-lg'
                          : 'border-l-4 border-transparent text-slate-700 hover:text-[#008080] hover:bg-slate-50 rounded-r-lg'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <IconComp
                          className={`w-4 h-4 ${
                            isActive ? 'text-[#008080]' : 'text-slate-400 group-hover:text-[#008080]'
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span
                          className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full ${
                            isActive
                              ? 'bg-[#008080] text-white'
                              : 'bg-slate-100 text-[#008080]'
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
            <div className="p-3 border-t border-slate-100 bg-slate-50 space-y-2">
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
              <button
                type="button"
                onClick={() => {
                  setIsMobileDrawerOpen(false);
                  handleSignOut();
                }}
                className="w-full py-2 px-3 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-rose-500" />
                <span>Logout Portal</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Layout Area */}
      <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 pb-3 sm:pb-4 flex-1 flex flex-col lg:flex-row gap-4 sm:gap-6 min-h-0 overflow-hidden">
        
        {/* ================= SIDEBAR LAYOUT (Teal Theme) Desktop ================= */}
        <aside className="hidden lg:flex w-72 shrink-0 bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden flex-col h-full">
          
          {/* 0. AR Market BD Branding Top Bar: 1. Teal Accent Header */}
          <div className="p-4 bg-[#008080] text-white flex items-center justify-between shadow-xs shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white text-[#008080] flex items-center justify-center font-black text-base shadow-sm">
                AR
              </div>
              <div>
                <h3 className="font-extrabold text-white text-sm leading-tight font-display">AR Market BD</h3>
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white uppercase tracking-wider">
                    Customer Portal
                  </span>
                  <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-slate-900 text-teal-300 border border-teal-500/30">
                    {customerId}
                  </span>
                </div>
              </div>
            </div>
          </div>
          
          {/* 1. Customer Level Progress Panel (Teal Accent) */}
          <div className="p-4 bg-gradient-to-b from-[#008080]/15 to-transparent border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl bg-[#008080]/10 flex items-center justify-center text-[#008080]">
                <Trophy className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] text-[#008080] font-bold uppercase tracking-wider">Verified Account Level</div>
                <h4 className="text-xs font-bold text-slate-800 leading-tight">{level}</h4>
              </div>
            </div>

            {/* Level progress bar */}
            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden mb-1">
              <div
                className="bg-[#008080] h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            
            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <span>{orderCount} Orders Completed</span>
              <span className="font-bold text-[#008080]">{Math.round(progress)}%</span>
            </div>

            {remaining > 0 && (
              <p className="text-[10px] bg-amber-50 text-amber-800 p-1.5 rounded-lg border border-amber-200/50 mt-2 text-center font-medium leading-tight">
                🏆 {remaining} more {remaining === 1 ? 'order' : 'orders'} needed for {nextLevel}
              </p>
            )}
          </div>

          {/* Sidebar Menu Items */}
          <nav className="p-3.5 space-y-1 flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
            <div className="px-2.5 py-1 text-[10px] font-black text-[#008080] uppercase tracking-wider">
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
                      ? 'border-l-4 border-[#008080] bg-[#008080]/10 text-[#008080] font-bold shadow-2xs rounded-r-lg'
                      : 'border-l-4 border-transparent text-slate-700 hover:text-[#008080] hover:bg-slate-50 rounded-r-lg'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <IconComp className={`w-4 h-4 ${isActive ? 'text-[#008080]' : 'text-slate-400 group-hover:text-[#008080]'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.count !== undefined && item.count > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-[#008080] text-white' : 'bg-slate-100 text-[#008080]'
                    }`}>
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}

            {/* 15. Logout Button (Sidebar bottom) */}
            <div className="pt-4 border-t border-slate-100 mt-4 space-y-1">
              <button
                onClick={onNavigateHome}
                className="w-full flex items-center gap-2.5 p-2.5 rounded-xl text-xs font-semibold text-[#008080] hover:bg-[#008080]/5 transition-colors cursor-pointer text-left"
              >
                <ArrowLeft className="w-4 h-4 text-[#008080]" />
                <span>Back to Store (Home)</span>
              </button>
              <button
                onClick={handleSignOut}
                className="w-full flex items-center gap-2.5 p-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left"
              >
                <LogOut className="w-4 h-4 text-rose-500" />
                <span>Logout Portal</span>
              </button>
            </div>
          </nav>
        </aside>

        {/* ================= MAIN DASHBOARD VIEWS ================= */}
        <section className="flex-1 min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs overflow-y-auto h-full scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
          
          {/* 2. DASHBOARD OVERVIEW TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="p-6 rounded-2xl bg-gradient-to-br from-[#008080] to-[#004D40] text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                  <div className="flex items-center gap-2.5 mb-1 flex-wrap">
                    <h2 className="text-xl font-bold font-display">Welcome Back, {profileName || user?.name || 'Customer'}!</h2>
                    {(customerId || user?.customer_id || user?.id) && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-extrabold bg-slate-900 text-teal-300 border border-teal-500/40 shadow-2xs">
                        Customer ID: {customerId || user?.customer_id || user?.id}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#008080]/20 mt-1 text-teal-50/80">
                    Monitor your escrow order status, wishlist items, loyalty rewards, and active multi-vendor wholesale coupons.
                  </p>
                </div>
                <div className="bg-white/15 px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-white/10">
                  <UserCheck className="w-4 h-4" />
                  <span>Level: {level.split(' ')[0]}</span>
                </div>
              </div>

              {/* Grid Metrics */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center">
                  <div className="text-slate-400 text-xs mb-1">Total Orders</div>
                  <div className="text-2xl font-black text-slate-800">{orders.length}</div>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center">
                  <div className="text-slate-400 text-xs mb-1">Wishlist Products</div>
                  <div className="text-2xl font-black text-[#008080]">{wishlistProducts.length}</div>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center">
                  <div className="text-slate-400 text-xs mb-1">Cart Items</div>
                  <div className="text-2xl font-black text-[#008080]">{cart.length}</div>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center">
                  <div className="text-slate-400 text-xs mb-1">Support Tickets</div>
                  <div className="text-2xl font-black text-slate-800">{tickets.length}</div>
                </div>
              </div>

              {/* Recent Orders List */}
              <div>
                <h3 className="text-sm font-bold text-slate-800 mb-3.5 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#008080]" />
                  <span>Recent Transactions</span>
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2.5">Order ID</th>
                        <th className="py-2.5">Date</th>
                        <th className="py-2.5">Total</th>
                        <th className="py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-slate-400 font-medium">
                            No recent transactions found. Real-time orders will display here once placed.
                          </td>
                        </tr>
                      ) : (
                        orders.slice(0, 5).map((ord) => (
                          <tr key={ord.id} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="py-3 font-semibold text-slate-800">{ord.id}</td>
                            <td className="py-3 text-slate-500">{ord.date}</td>
                            <td className="py-3 font-bold text-[#008080]">৳{ord.total}</td>
                            <td className="py-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                ord.status === 'delivered' ? 'bg-emerald-50 text-emerald-700' :
                                ord.status === 'cancelled' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-700'
                              }`}>
                                {ord.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. MY ORDERS TAB */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              {/* Header with Single "All Orders" Tab & Total Count */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
                <div className="flex items-center gap-2">
                  <div className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-[#008080] text-white shadow-sm shadow-[#008080]/20 flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-white" />
                    <span>All Orders</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-white/20 text-white">
                      {orders.length}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                  <span>Total Orders:</span>
                  <strong className="text-slate-900 font-black text-sm">{orders.length}</strong>
                </div>
              </div>

              {isLoadingOrders ? (
                <div className="flex justify-center items-center py-16">
                  <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-[#008080]"></div>
                </div>
              ) : orders.length > 0 ? (
                <div className="space-y-4">
                  {orders.map((ord, index) => {
                    const statusBadge = getOrderStatusBadge(ord.status);
                    const isImport = isOrderImport(ord);
                    const isWholesale = isOrderWholesale(ord);
                    const serialNumber = String(index + 1).padStart(2, '0');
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
                        className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all duration-200"
                      >
                        {/* Order Card Header */}
                        <div className="bg-slate-50/90 px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                          {/* Left: Big Serial Number Tag + Order Details */}
                          <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                            {/* Big Serial Number Tag (01, 02, etc.) */}
                            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 shadow-2xs">
                              <span className="text-base sm:text-lg font-black text-[#008080]">
                                {serialNumber}
                              </span>
                            </div>

                            {/* Middle Meta Info */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                              <div>
                                <span className="text-slate-400 font-semibold text-[10px] uppercase block">
                                  ORDER ID
                                </span>
                                <span className="font-mono text-slate-900 font-bold text-xs sm:text-sm">
                                  {ord.id}
                                </span>
                              </div>
                              <div className="h-6 w-px bg-slate-200 hidden sm:block" />
                              <div>
                                <span className="text-slate-400 font-semibold text-[10px] uppercase block">
                                  CUSTOMER NAME
                                </span>
                                <span className="text-slate-900 font-bold text-xs sm:text-sm flex items-center gap-1 capitalize">
                                  <User className="w-3.5 h-3.5 text-[#008080]" />
                                  {customerName}
                                </span>
                              </div>
                              <div className="h-6 w-px bg-slate-200 hidden sm:block" />
                              <div>
                                <span className="text-slate-400 font-semibold text-[10px] uppercase block">
                                  DATE
                                </span>
                                <span className="text-slate-700 font-medium">
                                  {ord.date}
                                </span>
                              </div>
                              <div className="h-6 w-px bg-slate-200 hidden sm:block" />
                              <div>
                                <span className="text-slate-400 font-semibold text-[10px] uppercase block">
                                  PAYMENT METHOD
                                </span>
                                <span className="text-slate-700 font-semibold">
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
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : isWholesale
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-teal-50 text-[#008080] border-teal-200'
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
                                className="flex items-center justify-between gap-3 sm:gap-4 p-2.5 sm:p-3 rounded-xl bg-slate-50/50 border border-slate-100 hover:border-slate-200 hover:bg-slate-50 transition-colors"
                              >
                                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                  <img
                                    src={
                                      item.image ||
                                      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                                    }
                                    alt={item.name}
                                    className="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-xl border border-slate-200 shrink-0 bg-white"
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src =
                                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80';
                                    }}
                                  />
                                  <div className="min-w-0">
                                    <h4 className="font-bold text-slate-800 text-xs sm:text-sm line-clamp-1 hover:text-[#008080] transition-colors">
                                      {item.name}
                                    </h4>
                                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] sm:text-xs text-slate-500 font-medium">
                                      <span className="bg-white border border-slate-200 px-2 py-0.5 rounded-md font-semibold text-slate-700">
                                        Qty: {itemQty}
                                      </span>
                                      <span>×</span>
                                      <span className="font-semibold text-slate-700">
                                        ৳{itemPrice.toLocaleString()}
                                      </span>
                                      {item.seller_name && (
                                        <>
                                          <span className="hidden sm:inline text-slate-300">•</span>
                                          <span className="hidden sm:inline text-slate-400 truncate text-[11px]">
                                            {item.seller_name}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <span className="text-[10px] text-slate-400 block font-medium">
                                    Item Total
                                  </span>
                                  <span className="font-bold text-slate-900 text-xs sm:text-sm">
                                    ৳{itemTotal.toLocaleString()}
                                  </span>
                                </div>
                              </div>
                            );
                          })}

                          {/* Order Card Footer: Invoice Button & Grand Total */}
                          <div className="pt-3.5 border-t border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                Total Amount:
                              </span>
                              <strong className="text-lg sm:text-xl font-black text-[#008080]">
                                ৳{Number(ord.total).toLocaleString()}
                              </strong>
                              {Boolean(ord.is_advance_paid && ord.advance_amount > 0) && (
                                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                  Paid: ৳{Number(ord.advance_amount).toLocaleString()} • Due: ৳
                                  {Number(
                                    ord.due_amount ?? ord.total - ord.advance_amount
                                  ).toLocaleString()}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                              <button
                                type="button"
                                onClick={() => setSelectedInvoiceOrder(ord)}
                                className="w-full sm:w-auto px-4 py-2 border-2 border-[#008080]/30 hover:border-[#008080] hover:bg-[#008080]/5 text-[#008080] rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 bg-white shadow-2xs hover:shadow-xs"
                              >
                                <FileText className="w-4 h-4 text-[#008080]" />
                                <span>View Invoice</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-14 border border-dashed border-slate-300 rounded-2xl bg-white">
                  <ShoppingBag className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <h3 className="text-sm font-bold text-slate-700">No orders placed yet</h3>
                  <p className="text-xs text-slate-500 mt-1 mb-4">Start shopping to see your orders here!</p>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateHome();
                      setActiveTab('dashboard');
                    }}
                    className="px-4 py-2 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl cursor-pointer transition-colors shadow-2xs"
                  >
                    Start Shopping
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 4. WISHLIST TAB */}
          {activeTab === 'wishlist' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Heart className="w-5 h-5 text-rose-500" />
                <span>My Saved Wishlist</span>
              </h2>

              {wishlistProducts.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  Your saved wishlist items will appear here. Currently empty.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {wishlistProducts.map((prod) => (
                    <div key={prod.id} className="p-4 border border-slate-200 rounded-2xl bg-white flex gap-3.5">
                      <img
                        src={
                          prod.image ||
                          'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                        }
                        alt={prod.title}
                        className="w-16 h-16 object-cover rounded-xl border border-slate-100 shrink-0"
                      />
                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <h4 className="text-xs font-bold text-slate-800 line-clamp-1">{prod.title}</h4>
                          <p className="text-xs font-bold text-[#008080] mt-0.5">৳{prod.price}</p>
                        </div>
                        <div className="flex gap-2 mt-2">
                          <button
                            onClick={() => {
                              onAddToCart(prod);
                              onRemoveFromWishlist(prod.id);
                            }}
                            className="px-2.5 py-1 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-lg text-[10px] transition-colors cursor-pointer flex items-center gap-1"
                          >
                            <ShoppingCart className="w-3 h-3" />
                            <span>Move to Cart</span>
                          </button>
                          <button
                            onClick={() => onRemoveFromWishlist(prod.id)}
                            className="p-1 border border-rose-200 hover:border-rose-400 text-rose-600 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#008080]" />
                <span>My Active Cart items</span>
              </h2>

              {cart.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  Your cart is empty. Add products to get started!
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="divide-y divide-slate-150">
                    {cart.map((item) => (
                      <div key={item.product.id} className="py-3.5 flex justify-between items-center gap-4">
                        <div className="flex gap-3">
                          <img
                            src={
                              item.product.image ||
                              'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                            }
                            alt={item.product.title}
                            className="w-12 h-12 object-cover rounded-xl shrink-0"
                          />
                          <div>
                            <h4 className="text-xs font-bold text-slate-800 line-clamp-1">{item.product.title}</h4>
                            <p className="text-[10px] text-slate-400">৳{item.product.price} each</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white">
                            <button
                              onClick={() => onUpdateCartQuantity(item.product.id, Math.max(item.quantity - 1, 1))}
                              className="px-2 py-0.5 text-xs text-slate-500 hover:bg-slate-50"
                            >
                              -
                            </button>
                            <span className="px-2.5 text-xs font-semibold text-slate-800">{item.quantity}</span>
                            <button
                              onClick={() => onUpdateCartQuantity(item.product.id, item.quantity + 1)}
                              className="px-2 py-0.5 text-xs text-slate-500 hover:bg-slate-50"
                            >
                              +
                            </button>
                          </div>

                          <button
                            onClick={() => onRemoveFromCart(item.product.id)}
                            className="text-rose-500 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Apply coupon */}
                  <form onSubmit={handleApplyCoupon} className="flex gap-2 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                    <input
                      type="text"
                      required
                      value={couponCodeInput}
                      onChange={(e) => setCouponCodeInput(e.target.value)}
                      placeholder="ENTER COUPON CODE"
                      className="flex-1 bg-white border border-slate-200 px-3.5 py-1.5 text-xs rounded-xl focus:outline-none focus:border-[#008080]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-[#008080] hover:bg-[#006666] text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                    >
                      Apply
                    </button>
                  </form>

                  {/* Cart Totals Panel */}
                  <div className="p-5 bg-teal-50/50 border border-teal-200/50 rounded-2xl text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Cart Subtotal:</span>
                      <span className="font-bold text-slate-800">৳{cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0)}</span>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-600 font-semibold">
                        <span>Discount ({appliedCouponItem?.code || 'Promo'} - {appliedCouponItem?.fundedBy || 'Admin'}):</span>
                        <span>-৳{discountAmount.toFixed(2)}</span>
                      </div>
                    )}
                    {isFreeShipping && (
                      <div className="flex justify-between text-emerald-600 font-semibold">
                        <span>Shipping Fee:</span>
                        <span className="font-bold">FREE (0 ৳)</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2.5 border-t border-slate-150 text-sm">
                      <strong className="text-slate-800">Final Escrow Total:</strong>
                      <strong className="font-black text-[#008080]">
                        ৳{Math.max(0, cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0) - discountAmount)}
                      </strong>
                    </div>

                    <button
                      onClick={handleProceedToCheckout}
                      className="w-full mt-3 py-3 bg-[#008080] hover:bg-[#006666] text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer text-center block"
                    >
                      Proceed to Secure Escrow Checkout
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. MARKET FEED ACTIVITY TAB */}
          {(activeTab === 'groups' || activeTab === 'market-feed') && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Users className="w-5 h-5 text-[#008080]" />
                <span>Market Feed Activity</span>
              </h2>

              {/* Joined Groups / Feed Channels */}
              <div>
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">My Followed Market Channels</h3>
                {joinedGroups.length === 0 ? (
                  <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl text-center text-xs text-slate-400">
                    No followed market channels yet. Follow channels from vendor marketplace listings.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {joinedGroups.map((g) => (
                      <div key={g.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex justify-between items-center text-xs">
                        <div>
                          <p className="font-bold text-slate-800">{g.name}</p>
                          <p className="text-[10px] text-slate-500">{g.members} members participating</p>
                        </div>
                        <span className="px-2 py-0.5 bg-[#008080]/10 text-[#008080] rounded-full text-[10px] font-bold">
                          Followed
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Share new post in Market Feed */}
              <form onSubmit={handleAddPost} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="text-xs">
                  <label className="block font-bold text-slate-700 mb-1">Select Market Channel</label>
                  <select
                    value={selectedGroupForPost}
                    onChange={(e) => setSelectedGroupForPost(e.target.value)}
                    className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg focus:outline-none"
                  >
                    <option value="General Discussion">General Discussion</option>
                    <option value="Wholesale Bulk Buyers">Wholesale Bulk Buyers</option>
                    <option value="Handloom & Artisans">Handloom & Artisans</option>
                  </select>
                </div>
                <div className="text-xs">
                  <label className="block font-bold text-slate-700 mb-1">Post Content</label>
                  <textarea
                    required
                    value={newPostContent}
                    onChange={(e) => setNewPostContent(e.target.value)}
                    placeholder="Share vendor reviews, coordinate bulk deals, and ask trade advice..."
                    rows={2}
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#008080] hover:bg-[#006666] text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  Publish Post
                </button>
              </form>

              {/* My Posts Feed */}
              <div>
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">My Recent Feed Posts</h3>
                {posts.length === 0 ? (
                  <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl text-center text-xs text-slate-400">
                    No posts published yet. Share your thoughts or vendor reviews above!
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    {posts.map((p) => (
                      <div key={p.id} className="p-4 border border-slate-150 rounded-2xl bg-white space-y-2">
                        <div className="flex justify-between text-[11px]">
                          <strong className="text-[#008080]">{p.group}</strong>
                          <span className="text-slate-400">{p.created_at ? new Date(p.created_at).toLocaleDateString() : 'Just Now'}</span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{p.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 7. NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Bell className="w-5 h-5 text-[#008080]" />
                  <span>Notifications Center</span>
                </h2>
                <button
                  onClick={() => {
                    setNotifications(notifications.map((n) => ({ ...n, read: true })));
                    onShowToast('All notifications marked as read.');
                  }}
                  className="text-xs font-semibold text-[#008080] hover:underline cursor-pointer"
                >
                  Mark All as Read
                </button>
              </div>

              <div className="space-y-3.5">
                {notifications.length === 0 ? (
                  <div className="p-8 border border-slate-200 rounded-2xl text-center bg-slate-50 text-xs text-slate-400">
                    No new notifications. Real-time updates and notifications will appear here.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-4 border rounded-2xl flex items-start gap-3.5 text-xs transition-colors ${
                        n.read ? 'bg-white border-slate-150' : 'bg-teal-50/20 border-[#008080]/30'
                      }`}
                    >
                      <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                        n.read ? 'bg-slate-100 text-slate-400' : 'bg-[#008080]/10 text-[#008080]'
                      }`}>
                        <Bell className="w-4 h-4" />
                      </div>
                      <div className="flex-1 space-y-1">
                        <div className="flex justify-between">
                          <strong className="text-slate-800">{n.title || 'Notification'}</strong>
                          <span className="text-[10px] text-slate-400">{n.date || (n.created_at ? new Date(n.created_at).toLocaleDateString() : 'Just now')}</span>
                        </div>
                        <p className="text-slate-600 leading-relaxed">{n.msg || n.message}</p>
                        {!n.read && (
                          <button
                            onClick={() => handleMarkNotificationRead(n.id)}
                            className="text-[10px] font-bold text-[#008080] hover:underline cursor-pointer"
                          >
                            Mark as Read
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 8. REVIEWS & RATINGS TAB */}
          {activeTab === 'reviews' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Star className="w-5 h-5 text-amber-400" />
                <span>My Product Reviews & Ratings</span>
              </h2>

              {/* Add review form */}
              <form onSubmit={handleAddReview} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3.5">
                <h3 className="text-xs font-bold text-slate-700">Add New Product Review</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Product Name</label>
                    <input
                      type="text"
                      required
                      value={newReviewProduct}
                      onChange={(e) => setNewReviewProduct(e.target.value)}
                      placeholder="e.g. Organic Jute Tote Bag"
                      className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Rating</label>
                    <select
                      value={newReviewRating}
                      onChange={(e) => setNewReviewRating(Number(e.target.value))}
                      className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-xl text-amber-500 font-bold"
                    >
                      <option value={5}>⭐⭐⭐⭐⭐ (5 Star)</option>
                      <option value={4}>⭐⭐⭐⭐ (4 Star)</option>
                      <option value={3}>⭐⭐⭐ (3 Star)</option>
                      <option value={2}>⭐⭐ (2 Star)</option>
                      <option value={1}>⭐ (1 Star)</option>
                    </select>
                  </div>
                </div>
                <div className="text-xs">
                  <label className="block font-semibold text-slate-600 mb-1">Review Comments</label>
                  <textarea
                    required
                    value={newReviewComment}
                    onChange={(e) => setNewReviewComment(e.target.value)}
                    placeholder="Describe your purchase experience, quality of material, and courier delivery speed..."
                    rows={2}
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#008080] hover:bg-[#006666] text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  Submit Review
                </button>
              </form>

              {/* Reviews List */}
              <div className="space-y-3.5">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">My Published Reviews</h3>
                {reviews.length === 0 ? (
                  <div className="p-8 border border-slate-200 rounded-2xl text-center bg-slate-50 text-xs text-slate-400">
                    No reviews published yet. Your product reviews will appear here.
                  </div>
                ) : (
                  reviews.map((rev) => (
                    <div key={rev.id} className="p-4 border border-slate-150 rounded-2xl bg-white space-y-2 text-xs">
                      <div className="flex justify-between">
                        <strong className="text-slate-800">{rev.productName}</strong>
                        <div className="flex text-amber-400 font-bold">
                          {Array.from({ length: rev.rating }).map((_, i) => '★')}
                        </div>
                      </div>
                      <p className="text-slate-600 italic">"{rev.comment}"</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 9. COUPONS & REWARDS TAB */}
          {activeTab === 'coupons' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Tag className="w-5 h-5 text-[#008080]" />
                <span>My Coupons & Rewards Portal</span>
              </h2>

              {/* Loyalty Scorecard */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-5 bg-teal-50 border border-teal-200 rounded-2xl text-center">
                  <div className="text-[#008080] text-xs font-bold uppercase tracking-wider mb-1">Total Cashback Balance</div>
                  <div className="text-3xl font-black text-[#008080]">৳{user?.cashback_balance ?? 0}</div>
                  <div className="text-[10px] text-slate-400 mt-1">Directly applicable on next checkout</div>
                </div>
                <div className="p-5 bg-amber-50/50 border border-amber-200 rounded-2xl text-center">
                  <div className="text-amber-800 text-xs font-bold uppercase tracking-wider mb-1">My Loyalty Reward Points</div>
                  <div className="text-3xl font-black text-amber-700">{user?.reward_points ?? (orders.length * 50)} PTS</div>
                  <div className="text-[10px] text-slate-400 mt-1">Convertable to free shipping vouchers</div>
                </div>
              </div>

              {/* List of Available Coupons in Customer Portal */}
              <div className="space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Available Promotional Coupons ({coupons.length})
                  </h3>
                  <div className="text-[11px] text-teal-700 bg-teal-50 px-3 py-1 rounded-full border border-teal-200/60 font-medium flex items-center gap-1.5 self-start sm:self-auto">
                    <Clock className="w-3.5 h-3.5 text-[#008080]" />
                    <span>Coupons remain safely stored here until their offer validity window expires</span>
                  </div>
                </div>

                {coupons.length === 0 ? (
                  <div className="p-8 border-2 border-dashed border-slate-200 rounded-3xl text-center bg-slate-50/50 space-y-2">
                    <Tag className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-slate-600">No active promotional vouchers currently available</p>
                    <p className="text-[11px] text-slate-400">
                      Promotional vouchers will appear here once new campaigns or welcome rewards are launched.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {coupons.map((c) => (
                      <div
                        key={c.code}
                        className="p-4 border-2 border-dashed border-[#008080]/35 hover:border-[#008080]/60 rounded-2xl bg-gradient-to-br from-teal-50/30 to-white flex flex-col justify-between text-xs space-y-3 transition-all shadow-xs"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2.5 py-1 bg-[#008080] text-white rounded-lg text-xs font-mono font-black tracking-wider shadow-2xs">
                                {c.code}
                              </span>
                              <button
                                onClick={() => {
                                  navigator.clipboard?.writeText?.(c.code);
                                  setCopiedCouponCode(c.code);
                                  onShowToast(`Coupon code "${c.code}" copied to clipboard!`);
                                  setTimeout(() => setCopiedCouponCode(null), 2500);
                                }}
                                className="p-1 text-slate-400 hover:text-[#008080] rounded hover:bg-teal-50 transition-colors cursor-pointer"
                                title="Copy code"
                              >
                                {copiedCouponCode === c.code ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-teal-100/80 text-[#008080] font-black text-[11px]">
                              {c.discount}
                            </span>
                          </div>

                          {/* First Order Only Badge */}
                          {c.firstOrderOnly && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[10px] font-bold">
                              <Sparkles className="w-3 h-3 text-emerald-600" />
                              <span>First Order Only (New Customer Exclusive)</span>
                            </div>
                          )}

                          {/* Offer Validity Window (Hours) Countdown */}
                          {c.remainingHoursText && (
                            <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold">
                              <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                              <span>⏱️ Offer Window: {c.remainingHoursText}</span>
                            </div>
                          )}

                          <p className="text-[11px] text-slate-600 leading-relaxed">{c.desc}</p>
                          {c.categoryRestriction && c.categoryRestriction !== 'All Categories' && (
                            <div className="text-[10px] text-slate-500">
                              Category: <strong className="text-slate-700">{c.categoryRestriction}</strong>
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[10px]">
                          <span className="text-slate-400">
                            Valid Until: <strong className="text-slate-600">{c.validUntil}</strong>
                          </span>
                          <button
                            onClick={() => {
                              setCouponCodeInput(c.code);
                              navigator.clipboard?.writeText?.(c.code);
                              onShowToast(`Coupon "${c.code}" loaded into coupon input!`);
                            }}
                            className="px-3 py-1 bg-[#008080] hover:bg-[#006666] text-white rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            Apply Code
                          </button>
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
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#008080]" />
                <span>Followed Sellers & Market Channels</span>
              </h2>

              <div className="space-y-3.5">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">My Followed Sellers</h3>
                {followingSellers.length === 0 ? (
                  <div className="text-center py-6 text-slate-400 text-xs">No merchants followed yet.</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {followingSellers.map((s) => (
                      <div key={s.id} className="p-4 border border-slate-150 rounded-2xl flex justify-between items-center text-xs">
                        <div>
                          <strong className="text-slate-800 font-bold">{s.name}</strong>
                          <p className="text-[10px] text-amber-500 font-bold mt-0.5">★ {s.rating} Merchant Rating</p>
                        </div>
                        <button
                          onClick={() => handleUnfollowSeller(s.id, s.name)}
                          className="px-3 py-1 border border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-800 rounded-lg font-semibold"
                        >
                          Unfollow
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 11. PAYMENT METHODS TAB */}
          {activeTab === 'payment' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#008080]" />
                <span>My Saved Payment Methods</span>
              </h2>

              {/* Bind new system form */}
              <form onSubmit={handleAddPayment} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 text-xs">
                <h3 className="font-bold text-slate-700">Bind New Account / Card</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-slate-600 mb-1">Wallet/Card Type</label>
                    <select
                      value={newPayType}
                      onChange={(e) => setNewPayType(e.target.value)}
                      className="w-full bg-white border border-slate-200 px-3.5 py-1.5 rounded-xl"
                    >
                      <option value="bKash">bKash Personal Wallet</option>
                      <option value="Nagad">Nagad Personal Wallet</option>
                      <option value="Debit Card">Debit / Credit Card</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Account Number / Masked Card</label>
                    <input
                      type="text"
                      required
                      value={newPayNumber}
                      onChange={(e) => setNewPayNumber(e.target.value)}
                      placeholder="e.g. 01700000000 or Visa 4242"
                      className="w-full bg-white border border-slate-200 px-3.5 py-1.5 rounded-xl"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-xl cursor-pointer"
                >
                  Save Method
                </button>
              </form>

              {/* Saved list */}
              <div className="space-y-3">
                {paymentMethods.length === 0 ? (
                  <div className="p-8 border border-slate-200 rounded-2xl text-center bg-slate-50 text-xs text-slate-400">
                    No payment methods saved yet. Bind your bKash, Nagad or card above for rapid checkout.
                  </div>
                ) : (
                  paymentMethods.map((pm) => (
                    <div key={pm.id} className="p-4 border border-slate-150 rounded-2xl bg-white flex justify-between items-center text-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#008080]/10 text-[#008080] font-black flex items-center justify-center tracking-tight text-[10px]">
                          {pm.type.substring(0, 5)}
                        </div>
                        <div>
                          <strong className="text-slate-800">{pm.type} Account</strong>
                          <p className="text-[10px] text-slate-400 mt-0.5">{pm.number}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeletePayment(pm.id)}
                        className="p-1.5 border border-rose-100 hover:border-rose-300 text-rose-500 rounded-lg hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 12. ADDRESS BOOK TAB */}
          {activeTab === 'address' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#008080]" />
                <span>My Delivery Address Book</span>
              </h2>

              {/* Save address */}
              <form onSubmit={handleAddAddress} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 text-xs">
                <h3 className="font-bold text-slate-700">Add New Shipping Address</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-slate-600 mb-1">Address Label</label>
                    <select
                      value={newAddrLabel}
                      onChange={(e) => setNewAddrLabel(e.target.value)}
                      className="w-full bg-white border border-slate-200 px-3.5 py-1.5 rounded-xl"
                    >
                      <option value="Home">Home Address</option>
                      <option value="Office">Office Address</option>
                      <option value="Factory">Factory Address</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Recipient Phone</label>
                    <input
                      type="text"
                      required
                      value={newAddrPhone}
                      onChange={(e) => setNewAddrPhone(e.target.value)}
                      placeholder="e.g. +8801700000000"
                      className="w-full bg-white border border-slate-200 px-3.5 py-1.5 rounded-xl"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Full Shipping Street Address</label>
                  <input
                    type="text"
                    required
                    value={newAddrText}
                    onChange={(e) => setNewAddrText(e.target.value)}
                    placeholder="House No, Road No, Area, District"
                    className="w-full bg-white border border-slate-200 px-3.5 py-1.5 rounded-xl"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-xl cursor-pointer"
                >
                  Save Address
                </button>
              </form>

              {/* Addresses Book List */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.length === 0 ? (
                  <div className="col-span-full p-8 border border-slate-200 rounded-2xl text-center bg-slate-50 text-xs text-slate-400">
                    No delivery addresses saved yet. Add your shipping address above to enable 1-click checkout.
                  </div>
                ) : (
                  addresses.map((addr) => (
                    <div key={addr.id} className="p-4 border border-slate-150 rounded-2xl bg-white space-y-2 text-xs relative">
                      <div className="flex justify-between items-center">
                        <span className="px-2 py-0.5 bg-[#008080]/15 text-[#008080] rounded-full text-[10px] font-bold">
                          {addr.label}
                        </span>
                        <button
                          onClick={() => handleDeleteAddress(addr.id)}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="font-bold text-slate-800">{addr.name}</p>
                      <p className="text-slate-500 font-mono">{addr.phone}</p>
                      <p className="text-slate-600 leading-relaxed text-[11px]">{addr.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 13. PROFILE SETTINGS TAB */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#008080]" />
                <span>My Profile Credentials & Password</span>
              </h2>

              {/* Cover Photo and Avatar Photo uploading */}
              <div className="relative">
                <div className="w-full h-32 rounded-2xl overflow-hidden border border-slate-200 relative group bg-slate-100">
                  {coverPhoto && coverPhoto.trim() ? (
                    <img src={coverPhoto} alt="Cover" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-r from-teal-800 to-teal-900 flex items-center justify-center text-white/50 text-xs font-bold">AR Market Cover</div>
                  )}
                  <button
                    onClick={() => handleFileMock('cover')}
                    className="absolute inset-0 bg-black/40 text-white font-bold text-xs flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Change Cover Background</span>
                  </button>
                </div>

                <div className="absolute -bottom-8 left-6 group">
                  <div className="w-20 h-20 rounded-2xl overflow-hidden border-4 border-white shadow-md relative bg-white flex items-center justify-center">
                    {profilePhoto && profilePhoto.trim() ? (
                      <img src={profilePhoto} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-[#008080] text-white font-black text-lg flex items-center justify-center">
                        {(profileName || 'U').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <button
                      onClick={() => handleFileMock('profile')}
                      className="absolute inset-0 bg-black/40 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Camera className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Profile Details Edit Form */}
              <form onSubmit={handleUpdateProfile} className="pt-10 space-y-4 text-xs">
                <h3 className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">Personal Profile Details</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">Full Name</label>
                    <input
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl focus:bg-white focus:border-[#008080] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">Email Address</label>
                    <input
                      type="email"
                      required
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl focus:bg-white focus:border-[#008080] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">Phone Number</label>
                    <input
                      type="text"
                      required
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl focus:bg-white focus:border-[#008080] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">Default Address</label>
                    <input
                      type="text"
                      required
                      value={profileAddress}
                      onChange={(e) => setProfileAddress(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl focus:bg-white focus:border-[#008080] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-xl transition-all cursor-pointer"
                >
                  Update Profile Credentials
                </button>
              </form>

              {/* Change Password Form */}
              <form onSubmit={handleChangePassword} className="border-t border-slate-150 pt-6 space-y-4 text-xs">
                <h3 className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">Security Credentials Hashing</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">Old Password</label>
                    <input
                      type="password"
                      required
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">New Password</label>
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-semibold">Confirm Password</label>
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-xl transition-all cursor-pointer"
                >
                  Hash & Store Password
                </button>
              </form>
            </div>
          )}

          {/* 14. HELP & SUPPORT TAB */}
          {activeTab === 'support' && (
            <div className="space-y-6">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <LifeBuoy className="w-5 h-5 text-[#008080]" />
                <span>Help & Escrow Support Ticket portal</span>
              </h2>

              {/* Ticket creation */}
              <form onSubmit={handleCreateTicket} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3.5 text-xs">
                <h3 className="font-bold text-slate-700">Open Technical Support Ticket</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-600 mb-1">Issue Category</label>
                    <select
                      value={newTicketCategory}
                      onChange={(e) => setNewTicketCategory(e.target.value)}
                      className="w-full bg-white border border-slate-200 px-3.5 py-1.5 rounded-xl"
                    >
                      <option value="Logistics">Logistics & Delivery delay</option>
                      <option value="Refund">Refund / Escrow dispute</option>
                      <option value="Quality">Product quality mismatch</option>
                      <option value="Account">Account Security & 2FA</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Brief Issue Title</label>
                    <input
                      type="text"
                      required
                      value={newTicketTitle}
                      onChange={(e) => setNewTicketTitle(e.target.value)}
                      placeholder="e.g. Courier didn't deliver organic interlock"
                      className="w-full bg-white border border-slate-200 px-3.5 py-1.5 rounded-xl"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Full Explanatory Description</label>
                  <textarea
                    required
                    value={newTicketDesc}
                    onChange={(e) => setNewTicketDesc(e.target.value)}
                    placeholder="Enter order ID, product name, and details of issue for administrative intervention..."
                    rows={2}
                    className="w-full bg-white border border-slate-200 px-3.5 py-2 rounded-xl"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-xl cursor-pointer"
                >
                  File Ticket
                </button>
              </form>

              {/* Past Tickets List */}
              <div className="space-y-3.5">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">My Support Tickets</h3>
                {tickets.length === 0 ? (
                  <div className="p-8 border border-slate-200 rounded-2xl text-center bg-slate-50 text-xs text-slate-400">
                    No support tickets found. If you have an inquiry or escrow dispute, file a ticket above.
                  </div>
                ) : (
                  tickets.map((t) => (
                    <div key={t.id} className="p-4 border border-slate-150 rounded-2xl bg-white flex justify-between items-center text-xs">
                      <div>
                        <strong className="text-slate-800 font-bold">{t.title}</strong>
                        <div className="flex gap-2 text-[10px] text-slate-400 mt-1">
                          <span>ID: {t.id}</span>
                          <span>•</span>
                          <span>Cat: {t.category}</span>
                          <span>•</span>
                          <span>Date: {t.date}</span>
                        </div>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        t.status === 'Resolved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                      }`}>
                        {t.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* ================= 100% EXACT REPLICA INVOICE MODAL ================= */}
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
          </div>
        </div>
      )}

      {/* Promotional Banner Popup Modal (One-time display, dismissable via X or Close) */}
      {bannerPopupCoupon && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-teal-200 w-full max-w-md overflow-hidden animate-scale-in relative">
            <div className="h-1.5 bg-[#008080] w-full" />

            {/* Top-Right "X" Close Button */}
            <button
              onClick={() => handleDismissBannerPopup(bannerPopupCoupon.code)}
              className="absolute top-3 right-3 z-20 p-1.5 rounded-full bg-slate-900/40 hover:bg-slate-900/70 text-white backdrop-blur-xs transition-colors cursor-pointer"
              title="Close Popup (One-time dismiss)"
              aria-label="Close coupon banner"
            >
              <X className="w-4 h-4" />
            </button>

            {bannerPopupCoupon.bannerImage && bannerPopupCoupon.bannerImage.trim() ? (
              <div className="w-full h-44 overflow-hidden border-b border-teal-100 bg-slate-900/5 relative">
                <img
                  src={bannerPopupCoupon.bannerImage}
                  alt={bannerPopupCoupon.code}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : null}
            <div className="p-6 text-center space-y-4">
              {(!bannerPopupCoupon.bannerImage || !bannerPopupCoupon.bannerImage.trim()) && (
                <div className="w-12 h-12 bg-teal-50 rounded-2xl flex items-center justify-center mx-auto text-[#008080]">
                  <Tag className="w-6 h-6" />
                </div>
              )}
              <div className="space-y-1.5">
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <span className="inline-block px-3 py-1 bg-teal-50 text-[#008080] font-mono font-black text-xs rounded-full border border-teal-200 shadow-2xs">
                    {bannerPopupCoupon.code}
                  </span>
                  {bannerPopupCoupon.firstOrderOnly && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                      ✨ First Order Exclusive
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                    <span>⏱️ Validity Window: {bannerPopupCoupon.popupDeadlineHours || 24} Hours</span>
                  </span>
                </div>
                <h3 className="text-lg font-black text-slate-900 mt-2">
                  {bannerPopupCoupon.discountType === 'percentage'
                    ? `${bannerPopupCoupon.value}% OFF Exclusive Voucher!`
                    : bannerPopupCoupon.discountType === 'fixed'
                    ? `৳${bannerPopupCoupon.value} Flat Discount!`
                    : 'Free Shipping Voucher!'}
                </h3>
                <p className="text-xs text-slate-500">
                  Restricted to category: <strong className="text-slate-800">{bannerPopupCoupon.categoryRestriction}</strong>.
                </p>
                <div className="text-[11px] text-teal-800 bg-teal-50/70 border border-teal-200/60 rounded-xl p-2.5 font-medium text-left space-y-1">
                  <div>⏳ This promotional banner and discount will auto-vanish after the {bannerPopupCoupon.popupDeadlineHours || 24}-Hour offer window expires.</div>
                  <div className="text-[10px] text-teal-600 font-normal">💡 If closed, this popup will not appear again on your dashboard, but this offer is safely preserved in your <strong>Coupons & Rewards Portal</strong> until the deadline ends.</div>
                </div>
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  onClick={() => {
                    handleDismissBannerPopup(bannerPopupCoupon.code);
                    setCouponCodeInput(bannerPopupCoupon.code);
                    navigator.clipboard?.writeText?.(bannerPopupCoupon.code);
                    onShowToast(`Coupon code ${bannerPopupCoupon.code} copied and loaded!`);
                  }}
                  className="flex-1 py-2.5 bg-[#008080] hover:bg-[#006666] text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Use Code Now</span>
                </button>
                <button
                  onClick={() => handleDismissBannerPopup(bannerPopupCoupon.code)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
