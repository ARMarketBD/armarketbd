import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Truck,
  ShieldCheck,
  MapPin,
  Scale,
  DollarSign,
  PackageCheck,
  Building2,
  Globe,
  Boxes,
  ArrowRight,
  CheckCircle2,
  Layers,
  AlertTriangle,
  Zap,
  Lock,
  Copy,
  Check,
  Smartphone,
  Building,
  Info,
  CreditCard,
  ShoppingBag,
  Clock,
  Printer,
  ChevronRight,
  PhoneCall,
  Tag,
  X,
  Percent,
  Sparkles,
  Plane,
  Ship,
} from 'lucide-react';
import { CartItem, Product } from '../types/marketplace';
import {
  deliverySettingsService,
  DeliverySettingsConfig,
  INITIAL_DISTRICTS,
} from '../services/deliverySettings';
import {
  usePublicLocations,
  resolveActiveThanasForDistrict,
  LOCATION_UPDATED_EVENT,
} from '../services/locationService';
import { OptimizedImage } from '../components/OptimizedImage';
import {
  analyzeCartComposition,
  calculateAdvanceBreakdown,
  submitCheckoutOrder,
} from '../services/checkoutService';
import { getCartItemMatchKey, resolveColorSwatchHex } from '../utils/productAttributes';
import { calculateImportLineMetrics, isImporterProductRecord } from '../utils/importShipping';
import { adminApi, AdvancePaymentSettings } from '../services/adminApi';
import { useAuth } from '../context/AuthContext';
import { InvoiceView } from '../components/InvoiceView';
import { CouponItem, couponService, COUPONS_UPDATED_EVENT } from '../services/couponService';
import { secureFetch } from '../services/authApi';

interface CheckoutPageProps {
  cart: CartItem[];
  onClearCart: () => void;
  onUpdateQuantity?: (productId: string, quantity: number) => void;
  onUpdateShippingMethod?: (targetKey: string, method: 'air' | 'sea') => void;
  onRemoveItem?: (productId: string) => void;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
  onShowToast: (message: string) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  cart,
  onClearCart,
  onUpdateQuantity,
  onUpdateShippingMethod,
  onRemoveItem,
  onNavigatePage,
  onShowToast,
}) => {
  const { user } = useAuth();
  const { locations } = usePublicLocations();
  const checkoutDisplay = locations.displaySettings?.checkout || {
    page_key: 'checkout',
    label: 'Checkout Page',
    show_country: false,
    show_district: true,
    show_thana: true,
  };

  // Delivery & Customer state
  const [selectedDistrict, setSelectedDistrict] = useState<string>('Dhaka');
  const [selectedThana, setSelectedThana] = useState<string>('');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState<string>(user?.phone || '');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const checkoutAttemptRef = useRef<{ signature: string; orderId: string; idempotencyKey: string } | null>(null);

  // Saved Address Book Integration
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('manual');

  // Fetch user saved addresses from backend database
  useEffect(() => {
    const fetchAddresses = async () => {
      if (!user) return;
      try {
        const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
        if (user.id) authHeaders['x-user-id'] = user.id;

        const res = await secureFetch('/api/user/addresses', {
          headers: authHeaders,
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.addresses) && data.addresses.length > 0) {
            setSavedAddresses(data.addresses);
            // Default select the first saved address
            const primary = data.addresses[0];
            setSelectedAddressId(primary.id);
            if (primary.name) setCustomerName(primary.name);
            if (primary.phone) setCustomerPhone(primary.phone);
            if (primary.district) setSelectedDistrict(primary.district);
            if (primary.thana) setSelectedThana(primary.thana);
            if (primary.text || primary.street_address) setDeliveryAddress(primary.text || primary.street_address);
          }
        }
      } catch (err) {
        console.error('Failed to fetch user saved addresses:', err);
      }
    };
    fetchAddresses();
  }, [user]);

  const handleSelectSavedAddress = (addr: any) => {
    if (!addr) {
      setSelectedAddressId('manual');
      return;
    }
    setSelectedAddressId(addr.id);
    if (addr.name) setCustomerName(addr.name);
    if (addr.phone) setCustomerPhone(addr.phone);
    if (addr.district) setSelectedDistrict(addr.district);
    if (addr.thana) setSelectedThana(addr.thana);
    if (addr.text || addr.street_address) setDeliveryAddress(addr.text || addr.street_address);
    onShowToast(`📍 Applied saved address: ${addr.label || 'Saved Address'}`);
  };

  const [serverDeliverySettings, setServerDeliverySettings] = useState<DeliverySettingsConfig | undefined>(undefined);
  const [hasFetchedDeliverySettings, setHasFetchedDeliverySettings] = useState<boolean>(false);

  const configuredDistricts = React.useMemo(() => {
    const rawList = hasFetchedDeliverySettings
      ? serverDeliverySettings?.district_base_rates || []
      : serverDeliverySettings?.district_base_rates &&
        serverDeliverySettings.district_base_rates.length > 0
      ? serverDeliverySettings.district_base_rates
      : INITIAL_DISTRICTS;
    return rawList.filter((d) => d.is_active !== false && d.is_charge_configured !== false);
  }, [hasFetchedDeliverySettings, serverDeliverySettings]);

  const availableThanas = React.useMemo(() => {
    return resolveActiveThanasForDistrict(
      locations,
      selectedDistrict,
      serverDeliverySettings?.active_thanas_by_district
    );
  }, [locations, selectedDistrict, serverDeliverySettings?.active_thanas_by_district]);

  useEffect(() => {
    if (configuredDistricts.length === 0) return;
    const exists = configuredDistricts.some(
      (d) =>
        d.name.toLowerCase() === selectedDistrict.trim().toLowerCase() ||
        d.id.toLowerCase() === selectedDistrict.trim().toLowerCase()
    );
    if (!exists) {
      setSelectedDistrict(configuredDistricts[0].name);
    }
  }, [configuredDistricts, selectedDistrict]);

  // Automatically update selectedThana when selectedDistrict or active thanas change
  useEffect(() => {
    if (availableThanas && availableThanas.length > 0) {
      setSelectedThana((prev) =>
        availableThanas.some((t) => t.toLowerCase() === prev.trim().toLowerCase())
          ? prev
          : availableThanas[0]
      );
    } else {
      setSelectedThana('');
    }
  }, [selectedDistrict, availableThanas]);

  // Placed Order state for receipt / confirmation view
  const [placedOrder, setPlacedOrder] = useState<any | null>(null);

  // Dynamic Advance Payment Settings from Admin
  const [advanceSettings, setAdvanceSettings] = useState<AdvancePaymentSettings>({
    minAdvancePercent: 20,
    allowFullPayment: true,
    accountsInfo: {
      bkashNumber: '01711-234567',
      bkashAccountType: 'Merchant',
      nagadNumber: '01811-987654',
      nagadAccountType: 'Personal',
      rocketNumber: '01911-554433-8',
      rocketAccountType: 'Personal',
      bankName: 'City Bank PLC',
      bankAccountName: 'AR MARKET BD LTD',
      bankAccountNumber: '1102983746001',
      bankBranch: 'Gulshan Branch, Dhaka',
      bankRoutingNumber: '225271890',
      instructionsBn:
        'Complete payment to the designated account number above and provide your sender phone number and TrxID.',
      instructionsEn:
        'Complete payment to the designated account number above and provide your sender phone number and TrxID.',
    },
  });

  // Payment Selection State
  const [paymentChoice, setPaymentChoice] = useState<'advance' | 'full'>('advance');
  const [selectedGateway, setSelectedGateway] = useState<'bkash' | 'nagad' | 'rocket' | 'bank'>('bkash');
  const [senderNumber, setSenderNumber] = useState<string>('');
  const [transactionId, setTransactionId] = useState<string>('');
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);

  // Coupon State & Real-Time Validation
  const [couponCodeInput, setCouponCodeInput] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponItem | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [isFreeShipping, setIsFreeShipping] = useState<boolean>(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccessMsg, setCouponSuccessMsg] = useState<string | null>(null);
  const [availableCoupons, setAvailableCoupons] = useState<CouponItem[]>([]);
  const [isValidatingCoupon, setIsValidatingCoupon] = useState<boolean>(false);
  const [localShippingOverrides, setLocalShippingOverrides] = useState<Record<string, 'air' | 'sea'>>({});

  const effectiveCart = React.useMemo(() => {
    return cart.map((item) => {
      const key = getCartItemMatchKey(item);
      const override = localShippingOverrides[key];
      return override ? { ...item, selectedShippingMethod: override } : item;
    });
  }, [cart, localShippingOverrides]);

  const handleSwitchShippingMethod = (targetKey: string, method: 'air' | 'sea') => {
    if (onUpdateShippingMethod) {
      onUpdateShippingMethod(targetKey, method);
    } else {
      setLocalShippingOverrides((prev) => ({ ...prev, [targetKey]: method }));
    }
  };

  // Fetch real-time settings, delivery rates, and coupons from server
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await adminApi.getAdvancePaymentSettings();
        if (res.success && res.settings) {
          setAdvanceSettings(res.settings);
        }
      } catch {
        // Fallback to default state
      }
    };
    fetchSettings();

    const fetchDeliveryRates = async () => {
      try {
        const res = await fetch('/api/delivery-settings');
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.settings) {
            if (Array.isArray(data.settings.district_base_rates) && data.settings.district_base_rates.length > 0) {
              deliverySettingsService.saveSettings(data.settings);
            }
            setServerDeliverySettings(data.settings);
            setHasFetchedDeliverySettings(true);
          }
        }
      } catch {
        // Fallback to cached delivery settings
      }
    };
    fetchDeliveryRates();

    const fetchCoupons = async () => {
      try {
        const list = await couponService.getCoupons();
        if (list && Array.isArray(list)) {
          setAvailableCoupons(list);
        }
      } catch {
        // Fallback
      }
    };
    fetchCoupons();

    const handleCouponsUpdated = (e: any) => {
      const list = e.detail?.coupons;
      if (Array.isArray(list)) {
        setAvailableCoupons(list);
        setAppliedCoupon((prev) => {
          if (!prev) return null;
          const stillActive = list.find(
            (c: any) => c.code && c.code.toUpperCase() === prev.code.toUpperCase() && c.status === 'active'
          );
          if (!stillActive) {
            setIsFreeShipping(false);
            setDiscountAmount(0);
            setCouponError('⚠️ The applied coupon is no longer active or was removed.');
            onShowToast('⚠️ The applied coupon was deactivated or deleted.');
            return null;
          }
          return prev;
        });
      }
    };
    window.addEventListener(COUPONS_UPDATED_EVENT, handleCouponsUpdated);
    window.addEventListener(LOCATION_UPDATED_EVENT, fetchDeliveryRates);
    return () => {
      window.removeEventListener(COUPONS_UPDATED_EVENT, handleCouponsUpdated);
      window.removeEventListener(LOCATION_UPDATED_EVENT, fetchDeliveryRates);
    };
  }, [onShowToast]);

  // Update customer info if user logs in
  useEffect(() => {
    if (user) {
      if (!customerName && user.name) setCustomerName(user.name);
      if (!customerPhone && user.phone) setCustomerPhone(user.phone);
    }
  }, [user]);

  // Cart composition analysis (checks Retail, Wholesale, Import, Mixed Cart)
  const composition = analyzeCartComposition(effectiveCart);
  const requiresAdvance = composition.requiresAdvance; // false for Pure Retail, true for Wholesale/Import/Mixed

  // Perform calculation & smart order grouping using latest delivery settings
  const calcResult = deliverySettingsService.calculateCheckoutDelivery(
    effectiveCart,
    selectedDistrict,
    serverDeliverySettings
  );
  const itemsSubtotal = effectiveCart.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  // Re-validate applied coupon dynamically if cart items change
  useEffect(() => {
    if (appliedCoupon) {
      const currentSubtotal = effectiveCart.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
      if (appliedCoupon.minPurchase && currentSubtotal < appliedCoupon.minPurchase) {
        setAppliedCoupon(null);
        setDiscountAmount(0);
        setIsFreeShipping(false);
        setCouponError(`⚠️ Minimum purchase of ৳${appliedCoupon.minPurchase.toLocaleString()} required for coupon "${appliedCoupon.code}". Coupon removed.`);
        return;
      }
      if (appliedCoupon.categoryRestriction && appliedCoupon.categoryRestriction !== 'All Categories') {
        const matchesCategory = effectiveCart.some((item) => {
          const cat = (item.product.category || (item.product as any).category_name || '').toLowerCase();
          return cat === appliedCoupon.categoryRestriction.toLowerCase();
        });
        if (!matchesCategory) {
          setAppliedCoupon(null);
          setDiscountAmount(0);
          setIsFreeShipping(false);
          setCouponError(`This coupon is only valid for products in the ${appliedCoupon.categoryRestriction} category.`);
          return;
        }
      }
      if (appliedCoupon.discountType === 'percentage') {
        let disc = Math.round((currentSubtotal * appliedCoupon.value) / 100);
        if (appliedCoupon.maxDiscount && disc > appliedCoupon.maxDiscount) {
          disc = appliedCoupon.maxDiscount;
        }
        setDiscountAmount(disc);
      } else if (appliedCoupon.discountType === 'fixed') {
        setDiscountAmount(Math.min(currentSubtotal, appliedCoupon.value));
      }
    }
  }, [effectiveCart, appliedCoupon]);

  // Real-Time Coupon Validation & Application Handler
  const handleApplyCoupon = async (overrideCode?: string) => {
    const rawInput = (overrideCode !== undefined ? overrideCode : couponCodeInput).trim().toUpperCase();
    setCouponError(null);
    setCouponSuccessMsg(null);

    if (!rawInput) {
      setCouponError('Please enter a coupon code.');
      return;
    }

    setIsValidatingCoupon(true);

    let couponsList = availableCoupons;
    try {
      const refreshed = await couponService.getCoupons();
      if (refreshed && Array.isArray(refreshed)) {
        couponsList = refreshed;
        setAvailableCoupons(refreshed);
      }
    } catch {
      // Use cached list
    }

    const matchedCoupon = couponsList.find((c) => c.code.trim().toUpperCase() === rawInput);

    if (!matchedCoupon) {
      setIsValidatingCoupon(false);
      setAppliedCoupon(null);
      setIsFreeShipping(false);
      setDiscountAmount(0);
      setCouponError(`⚠️ Coupon expired, deleted or invalid for this category`);
      return;
    }

    // 1. Inactive Status Check: Inactive coupons cannot be used anywhere on the platform
    if (matchedCoupon.status !== 'active') {
      setIsValidatingCoupon(false);
      setAppliedCoupon(null);
      setIsFreeShipping(false);
      setDiscountAmount(0);
      setCouponError('This coupon is currently inactive. No discount or free shipping applies.');
      return;
    }

    // 2. Date Expiry Check
    const todayStr = new Date().toISOString().split('T')[0];
    if (matchedCoupon.expiryDate && todayStr > matchedCoupon.expiryDate) {
      setIsValidatingCoupon(false);
      setCouponError(`⚠️ Coupon expired or invalid for this category`);
      return;
    }

    if (matchedCoupon.startDate && todayStr < matchedCoupon.startDate) {
      setIsValidatingCoupon(false);
      setCouponError(`⚠️ Coupon "${matchedCoupon.code}" is not active yet (Starts on ${matchedCoupon.startDate}).`);
      return;
    }

    // 3. Offer Validity Window (Hours) Check
    if (matchedCoupon.popupDeadlineHours) {
      const effectiveUserKey = user?.email || user?.id || user?.customer_id || 'customer_guest';
      const userWindowKey = `armarket_coupon_window_${effectiveUserKey}_${matchedCoupon.code.trim().toUpperCase()}`;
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
        userStartTime = new Date(matchedCoupon.created_at || Date.now()).getTime();
      }

      const hoursElapsed = (Date.now() - userStartTime) / (3600 * 1000);
      if (hoursElapsed > matchedCoupon.popupDeadlineHours) {
        setIsValidatingCoupon(false);
        setCouponError(`The offer window (${matchedCoupon.popupDeadlineHours} hours) for this coupon has expired. No discount applies.`);
        return;
      }
    }

    // 4. Usage Limit Check
    if (matchedCoupon.totalUsageLimit && matchedCoupon.timesUsed >= matchedCoupon.totalUsageLimit) {
      setIsValidatingCoupon(false);
      setCouponError(`⚠️ Coupon "${matchedCoupon.code}" usage limit (${matchedCoupon.totalUsageLimit}) has been reached.`);
      return;
    }

    // 5. Category Restriction Check
    if (matchedCoupon.categoryRestriction && matchedCoupon.categoryRestriction !== 'All Categories') {
      const matchesCategory = cart.some((item) => {
        const cat = (item.product.category || (item.product as any).category_name || '').toLowerCase();
        return cat === matchedCoupon.categoryRestriction.toLowerCase();
      });

      if (!matchesCategory) {
        setIsValidatingCoupon(false);
        setCouponError(`This coupon is only valid for products in the ${matchedCoupon.categoryRestriction} category.`);
        return;
      }
    }

    // 6. Minimum Purchase Check
    if (matchedCoupon.minPurchase && itemsSubtotal < matchedCoupon.minPurchase) {
      setIsValidatingCoupon(false);
      setCouponError(`⚠️ Minimum order of ৳${matchedCoupon.minPurchase.toLocaleString()} required for coupon "${matchedCoupon.code}". Current subtotal: ৳${itemsSubtotal.toLocaleString()}`);
      return;
    }

    // 7. Strict New Customer Validation (First Order Only)
    if (matchedCoupon.firstOrderOnly) {
      if (user?.order_count && user.order_count > 0) {
        setIsValidatingCoupon(false);
        setCouponError(`Coupon "${matchedCoupon.code}" is valid for new customers on their first order only.`);
        return;
      }
      try {
        const userOrdersRes = await fetch('/api/user/orders', {
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
        });
        if (userOrdersRes.ok) {
          const data = await userOrdersRes.json();
          if (data && Array.isArray(data.orders) && data.orders.length > 0) {
            setIsValidatingCoupon(false);
            setCouponError(`Coupon "${matchedCoupon.code}" is valid for new customers on their first order only.`);
            return;
          }
        }
      } catch {
        // Proceed if offline
      }
    }

    // 8. Valid Coupon Application & Calculations
    setAppliedCoupon(matchedCoupon);
    setIsValidatingCoupon(false);

    if (matchedCoupon.discountType === 'free_shipping') {
      setIsFreeShipping(true);
      setDiscountAmount(0);
      const msg = `🎉 "Free Shipping" coupon "${matchedCoupon.code}" applied! Delivery charge is now 0 ৳ (Free).`;
      setCouponSuccessMsg(msg);
      onShowToast(msg);
      return;
    }

    if (matchedCoupon.discountType === 'percentage') {
      let disc = Math.round((itemsSubtotal * matchedCoupon.value) / 100);
      if (matchedCoupon.maxDiscount && disc > matchedCoupon.maxDiscount) {
        disc = matchedCoupon.maxDiscount;
      }
      setDiscountAmount(disc);
      setIsFreeShipping(false);
      const msg = `🎉 Coupon "${matchedCoupon.code}" applied! Saved ৳${disc.toLocaleString()} (${matchedCoupon.value}% discount).`;
      setCouponSuccessMsg(msg);
      onShowToast(msg);
      return;
    }

    if (matchedCoupon.discountType === 'fixed') {
      const disc = Math.min(itemsSubtotal, matchedCoupon.value);
      setDiscountAmount(disc);
      setIsFreeShipping(false);
      const msg = `🎉 Fixed discount coupon "${matchedCoupon.code}" applied! Saved ৳${disc.toLocaleString()}.`;
      setCouponSuccessMsg(msg);
      onShowToast(msg);
      return;
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setDiscountAmount(0);
    setIsFreeShipping(false);
    setCouponError(null);
    setCouponSuccessMsg(null);
    setCouponCodeInput('');
    onShowToast('Coupon removed.');
  };

  // Delivery charge calculation: 0 ৳ if Free Shipping coupon is applied!
  const actualShippingCharge = isFreeShipping
    ? 0
    : calcResult.totalBaseCharge + calcResult.totalWeightCharge;

  // Grand Total Amount Calculation Logic:
  // Products Subtotal - Discount Amount + Actual Shipping Charge + Total Import Cost
  const grandTotal = Math.max(
    0,
    itemsSubtotal - discountAmount + actualShippingCharge + calcResult.totalImportCost
  );

  // Dynamic Advance Calculation (Only applied if Wholesale / Import / Mixed Cart)
  const activeAdvancePercent = requiresAdvance ? (advanceSettings.minAdvancePercent || 20) : 0;
  const calculatedAdvanceAmount = requiresAdvance ? Math.round((grandTotal * activeAdvancePercent) / 100) : 0;

  // Amount calculation based on customer choice
  const payableNow = !requiresAdvance ? 0 : paymentChoice === 'full' ? grandTotal : calculatedAdvanceAmount;
  const remainingDue = !requiresAdvance ? grandTotal : paymentChoice === 'full' ? 0 : Math.max(0, grandTotal - calculatedAdvanceAmount);

  const handleCopy = (text: string, label: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedAccount(label);
      onShowToast(`Copied ${label}: ${text}`);
      setTimeout(() => setCopiedAccount(null), 2000);
    } catch {
      onShowToast(`Copied ${text}`);
    }
  };

  const handlePlaceOrder = async () => {
    // Synchronous double-click / multi-submit lock (prevents race before React state disables button)
    if (isSubmittingRef.current) return;

    if (!user) {
      onShowToast('⚠️ Please sign in or register to confirm your order.');
      localStorage.setItem('ar_return_url', '/checkout');
      return;
    }

    if (cart.length === 0) {
      onShowToast('Your cart is empty.');
      return;
    }

    // Strict Real Customer Input Validations (All Mandatory Shipping Address Fields)
    if (!customerName.trim() || customerName.trim().length < 2) {
      onShowToast('Please enter your full name.');
      return;
    }

    const cleanPhone = customerPhone.replace(/[\s-]/g, '');
    if (!cleanPhone || !/^(?:\+?8801|01)[3-9]\d{8}$/.test(cleanPhone)) {
      onShowToast('Please enter a valid Bangladeshi mobile phone number.');
      return;
    }

    if (configuredDistricts.length === 0) {
      onShowToast('No active configured delivery districts are currently available.');
      return;
    }

    if (!selectedDistrict || !selectedDistrict.trim()) {
      onShowToast('Please select a delivery district.');
      return;
    }

    if (checkoutDisplay.show_thana !== false && availableThanas.length > 0 && (!selectedThana || !selectedThana.trim())) {
      onShowToast('Please select a delivery thana / area.');
      return;
    }

    if (!deliveryAddress.trim() || deliveryAddress.trim().length < 5) {
      onShowToast('Please provide a detailed street/house delivery address.');
      return;
    }

    // Strict validation for Wholesale/Import orders
    if (requiresAdvance) {
      const cleanSender = senderNumber.replace(/[\s-]/g, '');
      if (!cleanSender || cleanSender.length < 10) {
        onShowToast('Please provide your payment sender phone number.');
        return;
      }

      if (!transactionId.trim() || transactionId.trim().length < 4) {
        onShowToast('Please complete payment and enter a valid Transaction ID (TrxID).');
        return;
      }
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      const selectedGatewayCleanName =
        selectedGateway === 'bkash'
          ? 'bKash Direct'
          : selectedGateway === 'nagad'
          ? 'Nagad Gateway'
          : selectedGateway === 'rocket'
          ? 'DBBL Rocket'
          : 'Bank Transfer';

      const paymentMethodLabel = !requiresAdvance
        ? 'Cash on Delivery'
        : selectedGatewayCleanName;

      const formattedShippingAddress = [
        deliveryAddress.trim(),
        selectedThana.trim(),
        selectedDistrict.trim(),
      ]
        .filter(Boolean)
        .join(', ');

      // Deterministic 1-to-1 checkout attempt signature so network retries reuse identical Order ID & Idempotency Key
      const attemptSignature = [
        user.id,
        cleanPhone,
        selectedDistrict,
        selectedThana,
        deliveryAddress.trim(),
        Math.round(grandTotal),
        requiresAdvance ? `${selectedGateway}:${paymentChoice}:${transactionId.trim().toUpperCase()}` : 'cod',
        effectiveCart
          .map(
            (i) =>
              `${i.product.id}:${i.selectedColor || ''}:${i.selectedSize || ''}:${i.selectedShippingMethod || ''}:${i.quantity}`
          )
          .sort()
          .join(','),
      ].join('|');

      if (!checkoutAttemptRef.current || checkoutAttemptRef.current.signature !== attemptSignature) {
        const random8 = Math.floor(10000000 + Math.random() * 90000000);
        const entropy = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        checkoutAttemptRef.current = {
          signature: attemptSignature,
          orderId: `#AR${random8}`,
          idempotencyKey: `chk_${user.id}_${entropy}`,
        };
      }

      const activeAttempt = checkoutAttemptRef.current;

      const orderPayload = {
        id: activeAttempt.orderId,
        idempotency_key: activeAttempt.idempotencyKey,
        created_at: new Date().toISOString(),
        buyer_name: customerName.trim(),
        buyer_phone: cleanPhone,
        district: selectedDistrict,
        buyer_district: selectedDistrict,
        buyer_thana: selectedThana,
        buyer_address: deliveryAddress.trim(),
        delivery_address: formattedShippingAddress,
        shipping_address: formattedShippingAddress,
        payment_method: paymentMethodLabel,
        paymentMethod: paymentMethodLabel,
        payment_gateway: paymentMethodLabel,
        paymentGateway: paymentMethodLabel,
        payment_choice: !requiresAdvance ? 'cod' : paymentChoice,
        paymentChoice: !requiresAdvance ? 'cod' : paymentChoice,
        sender_number: requiresAdvance ? senderNumber.trim() : undefined,
        senderNumber: requiresAdvance ? senderNumber.trim() : undefined,
        payment_sender_account: requiresAdvance ? senderNumber.trim() : undefined,
        paymentSenderAccount: requiresAdvance ? senderNumber.trim() : undefined,
        sender_phone: requiresAdvance ? senderNumber.trim() : undefined,
        senderPhone: requiresAdvance ? senderNumber.trim() : undefined,
        transaction_id: requiresAdvance ? transactionId.trim().toUpperCase() : undefined,
        transactionId: requiresAdvance ? transactionId.trim().toUpperCase() : undefined,
        trx_id: requiresAdvance ? transactionId.trim().toUpperCase() : undefined,
        trxId: requiresAdvance ? transactionId.trim().toUpperCase() : undefined,
        total_items: effectiveCart.length,
        subtotal: itemsSubtotal,
        total_product_price: itemsSubtotal,
        total_weight_kg: calcResult.totalWeightKg,
        base_charge: isFreeShipping ? 0 : calcResult.totalBaseCharge,
        weight_charge: isFreeShipping ? 0 : calcResult.totalWeightCharge,
        import_cost: calcResult.totalImportCost,
        total_import_shipping_cost: calcResult.totalImportCost,
        total_bd_delivery_charge: actualShippingCharge,
        final_delivery_charge: actualShippingCharge,
        grand_total: grandTotal,
        grandTotal: grandTotal,
        applied_discount: discountAmount,
        coupon_discount: discountAmount,
        couponDiscount: discountAmount,
        coupon_code: appliedCoupon ? appliedCoupon.code : undefined,
        couponCode: appliedCoupon ? appliedCoupon.code : undefined,
        is_free_shipping: isFreeShipping,
        isFreeShipping: isFreeShipping,
        coupon_funded_by: appliedCoupon ? appliedCoupon.fundedBy : undefined,
        is_advance_paid: requiresAdvance,
        requires_advance: requiresAdvance,
        advance_percent: activeAdvancePercent,
        advance_amount: calculatedAdvanceAmount,
        paid_amount: payableNow,
        due_amount: remainingDue,
        payment_status: !requiresAdvance ? 'pending' : 'advance_pending',
        is_mixed_cart: composition.isMixedCart,
        shipment_groups: calcResult.shipmentGroups,
        cart: effectiveCart,
        items: effectiveCart.map((i) => ({
          product_id: i.product.id,
          title: i.product.title,
          quantity: i.quantity,
          price: i.product.price,
          segment: i.product.segment,
          vendor_type: (i.product as any).vendor_type || i.product.segment,
          seller_id: i.product.seller?.id || 'admin_store',
          seller_name: i.product.seller?.name || 'AR Market Official Store',
          weight_kg: i.product.weight_kg || (i.product.segment === 'import' ? 1.5 : 0.5),
          import_cost: i.product.segment === 'import' ? i.product.bd_import_cost || 250 : 0,
          ...(i.selectedShippingMethod ? { selected_shipping_method: i.selectedShippingMethod } : {}),
          ...(i.selectedColor ? { selected_color: i.selectedColor, selected_color_hex: resolveColorSwatchHex(i.selectedColor, i) } : {}),
          ...(i.selectedSize ? { selected_size: i.selectedSize } : {}),
        })),
        order_segment: composition.hasImport ? 'import' : composition.hasWholesale ? 'wholesale' : 'retail',
        status: (requiresAdvance || composition.hasImport) ? 'pending_for_advance' : 'pending',
      };

      // Submit to backend checkout API with strict server validation & 1-to-1 idempotency key
      const response = await submitCheckoutOrder(orderPayload);

      if (!response.success) {
        window.dispatchEvent(new CustomEvent('products-updated'));
        onShowToast(response.error || 'Failed to place order. Please try again.');
        return;
      }

      checkoutAttemptRef.current = null;

      if (appliedCoupon) {
        try {
          couponService.updateCoupon(appliedCoupon.id, {
            timesUsed: (appliedCoupon.timesUsed || 0) + 1,
          });
        } catch (err) {
          console.error('Failed to update coupon usage:', err);
        }
      }

      const confirmedOrder = response.order || orderPayload;

      if (!requiresAdvance) {
        onShowToast(`Retail order #${confirmedOrder.id} placed successfully! Our team will contact you shortly.`);
      } else {
        onShowToast(
          paymentChoice === 'full'
            ? `✅ 100% Full Payment submitted! Order #${confirmedOrder.id} registered in Advance Payment Orders for verification.`
            : `✅ ${activeAdvancePercent}% Advance Deposit (৳${payableNow.toLocaleString()}) submitted! TrxID: ${transactionId.trim().toUpperCase()} registered in Advance Payment Orders for verification.`
        );
      }

      window.dispatchEvent(new CustomEvent('products-updated'));
      setPlacedOrder(confirmedOrder);
      onClearCart();
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const accounts = advanceSettings.accountsInfo;

  // Render 100% Exact Replica Invoice screen when order is placed
  if (placedOrder) {
    return <InvoiceView order={placedOrder} onNavigatePage={onNavigatePage} />;
  }

  // Empty Cart Screen
  if (cart.length === 0) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center py-16 px-4 bg-[#F8FAFA]">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 text-center shadow-xl space-y-6">
          <div className="w-20 h-20 rounded-full bg-teal-50 text-[#008080] flex items-center justify-center mx-auto border border-teal-100">
            <ShoppingBag className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-black text-slate-900 font-display">Your Cart is Empty</h2>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Looks like you haven't added any products to your cart yet. Explore our verified marketplace for retail, wholesale, and direct imports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigatePage('shop', '/shop')}
            className="w-full py-3.5 px-6 rounded-2xl bg-[#008080] hover:bg-[#006666] text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
          >
            <span>Explore Marketplace</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFA] text-slate-800 pb-24">
      {/* Top Banner & Breadcrumb Header */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigatePage('shop', '/shop')}
              className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Shopping</span>
            </button>
            <div className="h-4 w-px bg-slate-200" />
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-[#008080]/10 text-[#008080]">
                <Truck className="w-4 h-4" />
              </div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 font-display">
                Multi-Vendor Escrow Checkout
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {!requiresAdvance ? (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                Retail · Zero Advance (COD)
              </span>
            ) : composition.isMixedCart ? (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                Mixed Cart Order ({activeAdvancePercent}% Advance)
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-teal-100 text-teal-900 border border-teal-300">
                {activeAdvancePercent}% Advance Escrow
              </span>
            )}
            <div className="hidden sm:flex items-center gap-1 text-[11px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-[#008080]" />
              <span>IVR Verification Enabled</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Responsive Layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* ========================================================================= */}
          {/* LEFT COLUMN: Checkout Form, Delivery, Shipments, Gateways (8 cols)        */}
          {/* ========================================================================= */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6 text-xs">
            {/* 1. Policy Banner: Retail Zero Advance vs Wholesale/Import Mandatory Advance */}
            {!requiresAdvance ? (
              <div className="p-5 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-2 border-emerald-300 rounded-3xl space-y-2 shadow-2xs">
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 bg-emerald-600 text-white rounded-2xl shrink-0 mt-0.5 shadow-xs">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xs font-black text-emerald-950 uppercase tracking-wider">
                        Retail Product Order Flow · Zero Advance Required
                      </h2>
                      <span className="px-2 py-0.5 text-[10px] font-extrabold bg-emerald-200 text-emerald-900 rounded-md">
                        100% Cash on Delivery
                      </span>
                    </div>

                    <p className="text-xs font-bold text-emerald-900 mt-2 leading-relaxed">
                      ✅ Retail products do not require any advance deposit. You will pay the total amount of <strong>৳{grandTotal.toLocaleString()}</strong> upon home delivery at your doorstep.
                    </p>

                    <p className="text-[11px] text-emerald-800 mt-1 leading-snug flex items-center gap-1.5">
                      <PhoneCall className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Instant Verification: Our automated IVR system will call your phone right after placing the order to confirm dispatch.</span>
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 bg-gradient-to-r from-teal-50 via-teal-50/90 to-emerald-50/80 border-2 border-teal-300 rounded-3xl space-y-2 shadow-2xs">
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 bg-[#008080] text-white rounded-2xl shrink-0 mt-0.5 shadow-xs">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xs font-black text-teal-950 uppercase tracking-wider">
                        Wholesale & Import Advance Escrow Policy (Mandatory)
                      </h2>
                      <span className="px-2 py-0.5 text-[10px] font-extrabold bg-teal-200 text-teal-900 rounded-md">
                        {activeAdvancePercent}% Minimum Escrow Required
                      </span>
                    </div>

                    <p className="text-xs font-black text-teal-900 mt-2 leading-relaxed">
                      ⚠️ For Wholesale/Import products, a minimum <strong>{activeAdvancePercent}% (৳{calculatedAdvanceAmount.toLocaleString()})</strong> advance escrow deposit is required along with your Transaction ID (TrxID).
                    </p>

                    <p className="text-[11px] text-teal-800/95 mt-1 leading-snug">
                      Your order will be registered in Super Admin's <strong>"Advance Payment Orders"</strong>. Upon admin transaction verification, it will automatically transfer to <strong>"Confirmation Calls"</strong> for automated IVR dialing.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 2. Customer Contact & Delivery Destination */}
            <div className="bg-white border border-slate-200 p-6 rounded-3xl shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs font-black text-[#008080] uppercase tracking-wider pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#008080]" />
                  <span>1. Contact & Destination District</span>
                </div>
                <span className="text-[10px] font-bold text-slate-500 normal-case">
                  Bangladesh Nationwide Delivery
                </span>
              </div>

              {/* 1-Click Saved Address Selector */}
              {savedAddresses.length > 0 && (
                <div className="p-4 bg-teal-50/40 border border-teal-200/80 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-[#008080] uppercase tracking-wider flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Select Saved Delivery Address (1-Click Selection)</span>
                    </label>
                    <span className="text-[10px] font-bold text-teal-800 bg-teal-100/90 px-2 py-0.5 rounded-full border border-teal-200">
                      {savedAddresses.length} Address{savedAddresses.length === 1 ? '' : 'es'} Saved
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {savedAddresses.map((addr) => {
                      const isSelected = selectedAddressId === addr.id;
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => handleSelectSavedAddress(addr)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                            isSelected
                              ? 'border-[#008080] bg-white ring-2 ring-[#008080]/30 shadow-2xs'
                              : 'bg-white/80 border-slate-200 hover:border-teal-300'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-black text-xs text-slate-900">{addr.label || 'Saved Address'}</span>
                            {isSelected && (
                              <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-teal-100 text-[#008080]">
                                ✓ Selected
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-extrabold text-slate-800 truncate">{addr.name}</p>
                          <p className="text-[10px] text-slate-500 font-mono">{addr.phone}</p>
                          <p className="text-[10px] text-slate-600 line-clamp-1 mt-1 font-medium">
                            {addr.district && `${addr.district}, `}{addr.thana && `${addr.thana}, `}{addr.text || addr.street_address}
                          </p>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAddressId('manual');
                        onShowToast('Switched to custom shipping address entry.');
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-center ${
                        selectedAddressId === 'manual'
                          ? 'border-[#008080] bg-white ring-2 ring-[#008080]/30 shadow-2xs'
                          : 'bg-white/80 border-dashed border-slate-300 hover:border-teal-300'
                      }`}
                    >
                      <span className="font-black text-xs text-[#008080] flex items-center gap-1">
                        + Enter Custom / New Address
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium mt-0.5">
                        Type a custom recipient or new address below
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Your Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Mohammad Rahman"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-[#008080]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Contact Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="e.g. 01712345678"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-[#008080]"
                  />
                </div>

                {checkoutDisplay.show_district !== false && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Delivery District / Zila <span className="text-rose-500">*</span>
                    </label>
                    <select
                      aria-label="Delivery District"
                      value={selectedDistrict}
                      onChange={(e) => setSelectedDistrict(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-teal-300 font-extrabold text-slate-900 bg-teal-50/30 focus:outline-none focus:ring-2 focus:ring-[#008080]/20 text-xs cursor-pointer"
                    >
                      {configuredDistricts.length === 0 ? (
                        <option value="">No configured Bangladesh districts available</option>
                      ) : (
                        configuredDistricts.map((d) => (
                          <option key={d.id} value={d.name}>
                            {d.name} - Base ৳{d.base_charge}{d.division ? ` (${d.division} Div)` : ''}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                )}

                {checkoutDisplay.show_thana !== false && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Thana / Upazila{' '}
                      {availableThanas.length > 0 ? (
                        <span className="text-rose-500">*</span>
                      ) : (
                        <span className="text-slate-400 font-normal">(Optional)</span>
                      )}
                    </label>
                    {availableThanas.length > 0 ? (
                      <select
                        aria-label="Delivery Thana"
                        value={selectedThana}
                        onChange={(e) => setSelectedThana(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-teal-300 font-bold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#008080]/20 text-xs cursor-pointer"
                      >
                        {availableThanas.map((thanaName) => (
                          <option key={thanaName} value={thanaName}>
                            {thanaName}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        aria-label="Delivery Thana"
                        type="text"
                        value={selectedThana}
                        onChange={(e) => setSelectedThana(e.target.value)}
                        placeholder="Enter Thana / Area (Optional)"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-[#008080]"
                      />
                    )}
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Street / House / Area Address Detail <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="e.g. House 12, Road 4, Sector 7, Area / Street Details"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-[#008080]"
                  />
                </div>
              </div>

              <div className="p-3 bg-teal-50/60 rounded-xl border border-teal-100 flex items-center justify-between text-[11px] text-teal-900">
                <span>
                  Selected District Base Delivery Rate: <strong>৳{calcResult.totalBaseCharge > 0 ? (calcResult.shipmentGroups[0]?.baseCharge || 60) : 60}</strong> (First 1.0 KG included).
                </span>
                <span className="font-bold">
                  Extra: ৳{calcResult.extraPerKgRate}/KG
                </span>
              </div>
            </div>

            {/* 3. Smart Order Grouping - Per Seller Shipment Breakdown */}
            <div className="bg-white border border-slate-200 p-6 rounded-3xl shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <h3 className="font-black text-xs text-[#008080] uppercase tracking-wider flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-[#008080]" />
                  <span>2. Smart Order Grouping & Shipments ({calcResult.shipmentGroups.length} Separate Shipments)</span>
                </h3>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                    Total Weight: {calcResult.totalWeightKg} KG
                  </span>
                  {calcResult.totalCbm > 0 && (
                    <span className="text-[11px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-lg">
                      Total CBM: {calcResult.totalCbm} m³
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                {calcResult.shipmentGroups.map((group, groupIdx) => (
                  <div
                    key={group.sellerId + groupIdx}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3"
                  >
                    {/* Seller Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#008080]" />
                        <span className="font-extrabold text-xs text-slate-900">{group.sellerName}</span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-teal-50 text-[#008080] border border-teal-200">
                          Shipment #{groupIdx + 1}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] font-bold text-slate-600">
                        <span>Combined Weight: <strong>{group.combinedWeightKg} KG</strong></span>
                        {group.totalCbm > 0 && (
                          <span>Volume: <strong>{group.totalCbm} CBM</strong></span>
                        )}
                      </div>
                    </div>

                    {/* Items List in this Shipment */}
                    <div className="space-y-3 divide-y divide-slate-200/60">
                      {group.items.map((item, idx) => (
                        <div key={item.cartItemKey || idx} className="pt-3 first:pt-0 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 flex-1 min-w-0">
                              <PackageCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                              <div className="min-w-0 space-y-1">
                                <p className="font-bold text-slate-900 truncate">{item.productTitle}</p>
                                <div className="text-[10px] text-slate-500 flex items-center gap-2 flex-wrap">
                                  <span className="flex items-center gap-1">
                                    Segment:
                                    <strong
                                      className={`capitalize px-1.5 py-0.5 rounded text-[10px] ${
                                        item.segment === 'wholesale'
                                          ? 'bg-amber-100 text-amber-900 font-bold'
                                          : item.segment === 'import'
                                          ? 'bg-teal-100 text-teal-900 font-bold'
                                          : 'bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      {item.segment}
                                    </strong>
                                  </span>
                                  <span>•</span>
                                  {item.isImporter ? (
                                    <>
                                      <span className="text-[#008080] font-bold inline-flex items-center gap-1">
                                        <Globe className="w-3 h-3" /> {item.originCountry}
                                      </span>
                                      <span>•</span>
                                      <span className="font-semibold text-slate-700">
                                        {item.packagingType === 'per_carton'
                                          ? `Per Carton (${item.piecesPerCarton} pcs/carton)`
                                          : 'Per Piece'}
                                      </span>
                                      <span>•</span>
                                      <span>
                                        Weight: <strong>{item.totalWeightKg} KG</strong> ({item.unitWeightKg} KG/{item.packagingType === 'per_carton' ? 'carton' : 'pc'})
                                      </span>
                                      {item.totalCbm > 0 && (
                                        <>
                                          <span>•</span>
                                          <span>
                                            CBM: <strong>{item.totalCbm} m³</strong>
                                          </span>
                                        </>
                                      )}
                                    </>
                                  ) : (
                                    <span>Weight: {item.unitWeightKg} KG/unit</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <p className="font-bold text-slate-900">
                                {item.quantity}{' '}
                                {item.isImporter && item.packagingType === 'per_carton'
                                  ? item.quantity === 1
                                    ? 'Carton'
                                    : 'Cartons'
                                  : item.isImporter
                                  ? item.quantity === 1
                                    ? 'Piece'
                                    : 'Pieces'
                                  : '×'}{' '}
                                {item.isImporter ? `× ৳${item.price.toLocaleString()}` : `৳${item.price.toLocaleString()}`}
                              </p>
                              {item.isImporter && item.packagingType === 'per_carton' && (
                                <p className="text-[10px] font-semibold text-[#008080]">
                                  Total Pieces: {item.totalPieces.toLocaleString()} pcs
                                </p>
                              )}
                              <p className="text-[10px] text-slate-500 font-mono">
                                Product: ৳{(item.quantity * item.price).toLocaleString()}
                              </p>
                            </div>
                          </div>

                          {/* Importer Shipping Method Switcher & Calculation Breakdown */}
                          {item.isImporter && item.isSmartImport && item.availableQuotes.length > 0 && (
                            <div className="ml-6 p-3 rounded-xl bg-white border border-teal-200/80 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                                  Import Freight Method ({item.originCountry} → BD)
                                </span>
                                <span className="text-[11px] font-mono font-black text-[#008080]">
                                  Import Shipping: ৳{item.importShippingCost.toLocaleString()}
                                </span>
                              </div>

                              <div
                                className={`grid gap-2 ${
                                  item.availableQuotes.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                                }`}
                              >
                                {item.availableQuotes.map((quote) => {
                                  const isSelected = item.selectedShippingMethod === quote.method;
                                  return (
                                    <button
                                      key={quote.method}
                                      type="button"
                                      data-testid={`checkout-shipping-toggle-${item.productId}-${quote.method}`}
                                      onClick={() =>
                                        handleSwitchShippingMethod(item.cartItemKey || item.productId, quote.method)
                                      }
                                      disabled={item.availableQuotes.length === 1}
                                      className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                                        isSelected
                                          ? 'border-[#008080] bg-teal-50/70 ring-1 ring-[#008080]/30'
                                          : 'border-slate-200 bg-slate-50 hover:border-teal-300 cursor-pointer'
                                      } ${item.availableQuotes.length === 1 ? 'cursor-default' : 'cursor-pointer'}`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        {quote.method === 'air' ? (
                                          <Plane className="w-3.5 h-3.5 text-[#008080] shrink-0" />
                                        ) : (
                                          <Ship className="w-3.5 h-3.5 text-[#008080] shrink-0" />
                                        )}
                                        <div className="min-w-0">
                                          <div className="font-black text-[11px] text-slate-900">
                                            {quote.label}
                                          </div>
                                          <div className="text-[10px] text-slate-500">
                                            {quote.calculationLabel}:{' '}
                                            <span className="font-mono font-bold text-slate-700">
                                              ৳{quote.rate.toLocaleString()}
                                              {quote.isFixed ? ' Fixed' : quote.unitLabel}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <span className="font-mono font-black text-xs text-[#008080]">
                                          ৳{quote.cost.toLocaleString()}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {item.isImporter && !item.isSmartImport && item.importCostTotal > 0 && (
                            <div className="ml-6 px-3 py-1.5 rounded-lg bg-indigo-50/60 border border-indigo-200 text-[10px] text-indigo-800 flex items-center justify-between">
                              <span className="font-semibold">
                                Legacy Import Handling ({item.quantity} × ৳{item.importCostUnit.toLocaleString()})
                              </span>
                              <span className="font-mono font-black">৳{item.importCostTotal.toLocaleString()}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Shipment Group Cost Breakdown Box */}
                    <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1.5 text-[11px]">
                      <div className="flex justify-between text-slate-600">
                        <span>District Base Delivery Charge ({selectedDistrict})</span>
                        <span className="font-bold text-slate-900">৳{group.baseCharge}</span>
                      </div>

                      <div className="flex justify-between text-slate-600">
                        <span>
                          Extra Weight Charge ({group.extraWeightKg > 0 ? `${group.extraWeightKg} KG extra × ৳${calcResult.extraPerKgRate}` : 'First 1.0 KG Included'})
                        </span>
                        <span className="font-bold text-slate-900">৳{group.weightCharge}</span>
                      </div>

                      {group.importCost > 0 && (
                        <div className="flex justify-between text-[#008080] font-semibold">
                          <span className="flex items-center gap-1">
                            <Globe className="w-3.5 h-3.5" /> Import Shipping Cost (International Air / Sea Freight)
                          </span>
                          <span className="font-black text-[#008080]">৳{group.importCost.toLocaleString()}</span>
                        </div>
                      )}

                      <div className="flex justify-between font-extrabold text-slate-900 pt-1.5 border-t border-slate-100 text-xs">
                        <span>Shipment Total (BD Delivery{group.importCost > 0 ? ' + Import Freight' : ''})</span>
                        <span className="text-[#008080]">৳{group.totalDeliveryCharge.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Payment Selection Step: Retail COD vs Wholesale/Import Advance */}
            {!requiresAdvance ? (
              <div className="bg-white border border-slate-200 p-6 rounded-3xl shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <label className="block text-xs font-black text-emerald-800 uppercase tracking-wider flex items-center gap-2">
                    <Truck className="w-4 h-4 text-emerald-600" />
                    <span>3. Payment Method: 100% Cash on Delivery</span>
                  </label>
                  <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                    No Advance Required
                  </span>
                </div>

                <div className="p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900">Cash on Delivery (COD)</h4>
                      <p className="text-[11px] text-slate-500">Pay ৳{grandTotal.toLocaleString()} in cash to the delivery agent upon product inspection at your doorstep.</p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-emerald-200/60 flex items-center justify-between text-xs font-bold text-emerald-900">
                    <span>Payable Now: ৳0</span>
                    <span className="font-mono text-base text-slate-900">Due at Doorstep: ৳{grandTotal.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 p-6 rounded-3xl shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <label className="block text-xs font-black text-[#008080] uppercase tracking-wider flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#008080]" />
                    <span>3. Choose Advance Deposit vs Full Payment</span>
                  </label>
                  <span className="text-[11px] font-bold text-[#008080] bg-teal-50 px-2.5 py-0.5 rounded-lg border border-teal-200">
                    Payable Now: ৳{payableNow.toLocaleString()}
                  </span>
                </div>

                {/* Option Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Option 1: Pay Advance % */}
                  <button
                    type="button"
                    onClick={() => setPaymentChoice('advance')}
                    className={`p-5 rounded-2xl border text-left transition-all cursor-pointer relative ${
                      paymentChoice === 'advance'
                        ? 'border-[#008080] bg-teal-50/60 ring-2 ring-[#008080]/20 shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-black text-xs text-slate-900 flex items-center gap-1.5">
                        <Zap className="w-4 h-4 text-amber-600 fill-current" />
                        <span>Pay {activeAdvancePercent}% Advance Deposit</span>
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                        Recommended
                      </span>
                    </div>
                    <div className="text-xl font-black text-[#008080] font-mono">
                      ৳{calculatedAdvanceAmount.toLocaleString()}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5 font-medium">
                      Remaining balance of <strong>৳{Math.max(0, grandTotal - calculatedAdvanceAmount).toLocaleString()}</strong> is payable on delivery via Cash on Delivery.
                    </p>
                  </button>

                  {/* Option 2: 100% Full Payment (if enabled by admin) */}
                  {advanceSettings.allowFullPayment ? (
                    <button
                      type="button"
                      onClick={() => setPaymentChoice('full')}
                      className={`p-5 rounded-2xl border text-left transition-all cursor-pointer relative ${
                        paymentChoice === 'full'
                          ? 'border-[#008080] bg-teal-50/60 ring-2 ring-[#008080]/20 shadow-sm'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-black text-xs text-slate-900 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          <span>100% Full Payment</span>
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">
                          Zero Due on Delivery
                        </span>
                      </div>
                      <div className="text-xl font-black text-emerald-700 font-mono">
                        ৳{grandTotal.toLocaleString()}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1.5 font-medium">
                        Pay the entire Grand Total upfront. Zero due on delivery.
                      </p>
                    </button>
                  ) : (
                    <div className="p-5 rounded-2xl border border-dashed border-slate-200 bg-slate-100/50 flex flex-col justify-center text-slate-400 text-xs">
                      <span className="font-bold">100% Full Payment Unavailable</span>
                      <span className="text-[11px]">Admin has configured mandatory {activeAdvancePercent}% advance deposit only.</span>
                    </div>
                  )}
                </div>

                {/* Step 4: Select Gateway & Display Account Details */}
                <div className="space-y-4 pt-2">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Select Payment Account / Gateway
                  </label>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { id: 'bkash', label: 'bKash Direct', color: 'border-pink-300 bg-pink-50 text-pink-700' },
                      { id: 'nagad', label: 'Nagad Gateway', color: 'border-orange-300 bg-orange-50 text-orange-700' },
                      { id: 'rocket', label: 'DBBL Rocket', color: 'border-purple-300 bg-purple-50 text-purple-700' },
                      { id: 'bank', label: 'Bank Transfer', color: 'border-teal-300 bg-teal-50 text-teal-700' },
                    ].map((gw) => (
                      <button
                        key={gw.id}
                        type="button"
                        onClick={() => setSelectedGateway(gw.id as any)}
                        className={`p-3 rounded-2xl border text-xs font-bold transition-all text-center cursor-pointer ${
                          selectedGateway === gw.id
                            ? `${gw.color} ring-2 ring-[#008080]/30 font-black shadow-xs`
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {gw.label}
                      </button>
                    ))}
                  </div>

                  {/* Account Display Box */}
                  <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-4 shadow-2xs">
                    {selectedGateway === 'bkash' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-xs font-black text-pink-700">bKash Account Number ({accounts.bkashAccountType || 'Merchant'})</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(accounts.bkashNumber || '01711-234567', 'bKash Number')}
                            className="flex items-center gap-1 text-[11px] font-bold text-pink-700 hover:underline cursor-pointer"
                          >
                            {copiedAccount === 'bKash Number' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedAccount === 'bKash Number' ? 'Copied!' : 'Copy Number'}</span>
                          </button>
                        </div>
                        <div className="text-base font-mono font-black text-slate-900 p-3 rounded-xl bg-pink-50/80 border border-pink-200 flex items-center justify-between">
                          <span>{accounts.bkashNumber || '01711-234567'}</span>
                          <span className="text-[10px] font-sans font-extrabold uppercase px-2 py-0.5 rounded bg-pink-200 text-pink-900">
                            {accounts.bkashAccountType || 'Merchant'}
                          </span>
                        </div>
                      </div>
                    )}

                    {selectedGateway === 'nagad' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-xs font-black text-orange-700">Nagad Account Number ({accounts.nagadAccountType || 'Personal'})</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(accounts.nagadNumber || '01811-987654', 'Nagad Number')}
                            className="flex items-center gap-1 text-[11px] font-bold text-orange-700 hover:underline cursor-pointer"
                          >
                            {copiedAccount === 'Nagad Number' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedAccount === 'Nagad Number' ? 'Copied!' : 'Copy Number'}</span>
                          </button>
                        </div>
                        <div className="text-base font-mono font-black text-slate-900 p-3 rounded-xl bg-orange-50/80 border border-orange-200 flex items-center justify-between">
                          <span>{accounts.nagadNumber || '01811-987654'}</span>
                          <span className="text-[10px] font-sans font-extrabold uppercase px-2 py-0.5 rounded bg-orange-200 text-orange-900">
                            {accounts.nagadAccountType || 'Personal'}
                          </span>
                        </div>
                      </div>
                    )}

                    {selectedGateway === 'rocket' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-xs font-black text-purple-700">Rocket Account Number ({accounts.rocketAccountType || 'Personal'})</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(accounts.rocketNumber || '01911-554433-8', 'Rocket Number')}
                            className="flex items-center gap-1 text-[11px] font-bold text-purple-700 hover:underline cursor-pointer"
                          >
                            {copiedAccount === 'Rocket Number' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedAccount === 'Rocket Number' ? 'Copied!' : 'Copy Number'}</span>
                          </button>
                        </div>
                        <div className="text-base font-mono font-black text-slate-900 p-3 rounded-xl bg-purple-50/80 border border-purple-200 flex items-center justify-between">
                          <span>{accounts.rocketNumber || '01911-554433-8'}</span>
                          <span className="text-[10px] font-sans font-extrabold uppercase px-2 py-0.5 rounded bg-purple-200 text-purple-900">
                            {accounts.rocketAccountType || 'Personal'}
                          </span>
                        </div>
                      </div>
                    )}

                    {selectedGateway === 'bank' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-[#008080]">{accounts.bankName || 'City Bank PLC'}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(accounts.bankAccountNumber || '1102983746001', 'Bank Account')}
                            className="flex items-center gap-1 text-[11px] font-bold text-[#008080] hover:underline cursor-pointer"
                          >
                            {copiedAccount === 'Bank Account' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedAccount === 'Bank Account' ? 'Copied!' : 'Copy Acc No'}</span>
                          </button>
                        </div>
                        <div className="p-3.5 rounded-xl bg-teal-50/80 border border-teal-200 text-[11px] space-y-1 text-slate-800">
                          <div>Account Holder: <strong>{accounts.bankAccountName || 'AR MARKET BD LTD'}</strong></div>
                          <div>Account No: <strong className="font-mono">{accounts.bankAccountNumber || '1102983746001'}</strong></div>
                          <div>Branch & Routing: <strong>{accounts.bankBranch || 'Gulshan, Dhaka'}</strong> (Routing: {accounts.bankRoutingNumber || '225271890'})</div>
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-600 leading-relaxed bg-white p-3 rounded-xl border border-slate-200">
                      {accounts.instructionsEn ||
                        'Complete payment to the designated account number above and provide your sender phone number and TrxID below to confirm your order.'}
                    </p>

                    {/* Mandatory Sender Phone Number and Transaction ID Inputs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-800 mb-1">
                          Payment Sender Phone / Account No <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={senderNumber}
                          onChange={(e) => setSenderNumber(e.target.value)}
                          placeholder="e.g. 01711234567"
                          className="w-full px-3.5 py-2.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#008080]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-800 mb-1">
                          Transaction ID (TrxID) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={transactionId}
                          onChange={(e) => setTransactionId(e.target.value)}
                          placeholder="e.g. 9K8F7D2E"
                          className="w-full px-3.5 py-2.5 text-xs font-mono font-bold uppercase bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#008080]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ========================================================================= */}
          {/* RIGHT COLUMN: Sticky Order Summary & Submit Action (4 cols)               */}
          {/* ========================================================================= */}
          <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-md p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="font-black text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#008080]" />
                  <span>Order Summary ({effectiveCart.reduce((sum, i) => sum + i.quantity, 0)} Items)</span>
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 text-[#008080] border border-teal-200">
                  {calcResult.shipmentGroups.length} Shipments
                </span>
              </div>

              {/* Items List */}
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 space-y-2 pr-1">
                {effectiveCart.map((item) => {
                  const isImp = isImporterProductRecord(item.product) || item.product.segment === 'import';
                  const metrics = isImp
                    ? calculateImportLineMetrics(item.product, item.quantity, item.selectedShippingMethod)
                    : null;
                  return (
                    <div key={getCartItemMatchKey(item)} className="pt-2 first:pt-0 flex items-center gap-3">
                      <OptimizedImage
                        src={
                          item.product.image ||
                          'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                        }
                        alt={item.product.title}
                        sizes="48px"
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                      <div className="flex-1 min-w-0 text-xs">
                        <p className="font-bold text-slate-800 truncate">{item.product.title}</p>
                        {(item.selectedColor || item.selectedSize) && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {[
                              item.selectedColor ? `Color: ${item.selectedColor}` : null,
                              item.selectedSize ? `Size: ${item.selectedSize}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500">
                          {item.quantity}
                          {metrics?.packagingType === 'per_carton' ? ' cartons' : ''} × ৳{item.product.price.toLocaleString()}
                          {metrics?.packagingType === 'per_carton' ? ` (${metrics.totalPieces} pcs)` : ''}
                        </p>
                        {metrics && metrics.isSmartConfigured && metrics.selectedQuote && (
                          <p className="text-[10px] font-bold text-[#008080]">
                            {metrics.selectedQuote.label} ({metrics.selectedQuote.calculationLabel}): ৳
                            {metrics.importShippingCost.toLocaleString()}
                          </p>
                        )}
                      </div>
                      <div className="text-right font-bold text-xs text-slate-900">
                        ৳{(item.quantity * item.product.price).toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Coupon Code Section */}
              <div className="pt-3 pb-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#008080]" />
                    <span>Enter Coupon Code</span>
                  </label>
                  {appliedCoupon && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                      Applied
                    </span>
                  )}
                </div>

                {!appliedCoupon ? (
                  <div className="space-y-2">
                    <div className="flex items-stretch gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={couponCodeInput}
                          onChange={(e) => {
                            setCouponCodeInput(e.target.value.toUpperCase());
                            if (couponError) setCouponError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleApplyCoupon();
                            }
                          }}
                          placeholder="Enter Coupon Code"
                          className="w-full px-3.5 py-2.5 text-xs font-mono font-bold uppercase tracking-wider bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] transition-all"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplyCoupon()}
                        disabled={isValidatingCoupon || !couponCodeInput.trim()}
                        className="px-4 py-2.5 bg-[#008080] hover:bg-[#006666] active:bg-[#005555] text-white text-xs font-black rounded-xl shadow-xs hover:shadow transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5 shrink-0"
                      >
                        {isValidatingCoupon ? (
                          <span className="animate-spin text-sm">⏳</span>
                        ) : (
                          <span>Apply</span>
                        )}
                      </button>
                    </div>

                    {/* Instant Error Banner if rule violated or expired */}
                    {couponError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold flex items-start gap-1.5 animate-in fade-in duration-200">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span className="flex-1">{couponError}</span>
                      </div>
                    )}

                    {/* Quick Available Deals chips */}
                    {availableCoupons.filter((c) => c.status === 'active').length > 0 && (
                      <div className="pt-0.5">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5 text-[#008080]" />
                          <span>Available Coupons:</span>
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {availableCoupons
                            .filter((c) => c.status === 'active')
                            .slice(0, 4)
                            .map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  setCouponCodeInput(c.code);
                                  handleApplyCoupon(c.code);
                                }}
                                className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-[#008080] text-[10px] font-mono font-bold flex items-center gap-1 transition-colors cursor-pointer group"
                                title={`${c.discountType === 'free_shipping' ? 'Free Shipping (0 ৳)' : c.discountType === 'percentage' ? `${c.value}% Off` : `৳${c.value} Off`} • ${c.categoryRestriction}`}
                              >
                                <Tag className="w-2.5 h-2.5 text-[#008080]" />
                                <span>{c.code}</span>
                                <span className="text-[9px] text-teal-700 font-sans font-normal opacity-90">
                                  ({c.discountType === 'free_shipping' ? 'Free 0৳' : c.discountType === 'percentage' ? `${c.value}%` : `৳${c.value}`})
                                </span>
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Applied Coupon Card */
                  <div className="p-3 bg-gradient-to-r from-teal-50 via-emerald-50 to-teal-50 border-2 border-[#008080]/30 rounded-2xl space-y-2 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-[#008080] text-white rounded-lg">
                          <Tag className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-mono font-black text-slate-900 tracking-wider">
                              {appliedCoupon.code}
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-emerald-200 text-emerald-900">
                              {isFreeShipping ? 'FREE SHIPPING (0 ৳)' : appliedCoupon.discountType === 'percentage' ? `${appliedCoupon.value}% OFF` : `৳${appliedCoupon.value} OFF`}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 font-medium">
                            {appliedCoupon.categoryRestriction !== 'All Categories'
                              ? `Category: ${appliedCoupon.categoryRestriction}`
                              : 'Valid across all categories'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Remove coupon"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-teal-200/60 text-xs">
                      <span className="text-slate-600 font-bold">Coupon Benefit:</span>
                      <span className="font-mono font-black text-emerald-700">
                        {isFreeShipping
                          ? 'Free Shipping (0 ৳)'
                          : `-৳${discountAmount.toLocaleString()}`}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Cost Calculations */}
              <div className="space-y-2 text-xs pt-1 border-t border-slate-100">
                <div className="flex justify-between text-slate-600">
                  <span>Products Subtotal</span>
                  <span className="font-bold text-slate-900" data-testid="checkout-products-subtotal">
                    ৳{itemsSubtotal.toLocaleString()}
                  </span>
                </div>

                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 bg-emerald-50/70 px-2 py-1.5 rounded-xl border border-emerald-200">
                    <span className="font-bold flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Coupon Discount ({appliedCoupon?.code})</span>
                    </span>
                    <span className="font-mono font-black text-emerald-700">-৳{discountAmount.toLocaleString()}</span>
                  </div>
                )}

                {calcResult.totalImportCost > 0 && (
                  <div className="flex justify-between text-[#008080]">
                    <span className="font-semibold">Import Shipping Cost</span>
                    <span className="font-bold font-mono text-[#008080]" data-testid="checkout-import-shipping-cost">
                      ৳{calcResult.totalImportCost.toLocaleString()}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-slate-600">
                  <span>District Base Shipping ({selectedDistrict})</span>
                  {isFreeShipping ? (
                    <div className="flex items-center gap-1.5">
                      <span className="line-through text-slate-400 font-mono">৳{calcResult.totalBaseCharge.toLocaleString()}</span>
                      <span className="font-mono font-black text-emerald-700">0 ৳ (Free Shipping)</span>
                    </div>
                  ) : (
                    <span className="font-bold text-slate-900">৳{calcResult.totalBaseCharge.toLocaleString()}</span>
                  )}
                </div>

                {calcResult.totalWeightCharge > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Cumulative Extra Weight Charge</span>
                    {isFreeShipping ? (
                      <div className="flex items-center gap-1.5">
                        <span className="line-through text-slate-400 font-mono">৳{calcResult.totalWeightCharge.toLocaleString()}</span>
                        <span className="font-mono font-black text-emerald-700">0 ৳ (Free)</span>
                      </div>
                    ) : (
                      <span className="font-bold text-slate-900">৳{calcResult.totalWeightCharge.toLocaleString()}</span>
                    )}
                  </div>
                )}

                {/* Grand Total */}
                <div className="flex justify-between text-base font-black text-slate-900 pt-3 border-t border-slate-200">
                  <span>Grand Total</span>
                  <div className="text-right">
                    <span className="text-xl text-[#008080] font-mono" data-testid="checkout-grand-total">
                      ৳{grandTotal.toLocaleString()}
                    </span>
                    {(discountAmount > 0 || isFreeShipping) && (
                      <p className="text-[10px] text-emerald-700 font-black">
                        Saved ৳{(discountAmount + (isFreeShipping ? (calcResult.totalBaseCharge + calcResult.totalWeightCharge) : 0)).toLocaleString()} with coupon
                      </p>
                    )}
                  </div>
                </div>

                {/* Advance Deposit & Due Breakdown Box */}
                {!requiresAdvance ? (
                  <div className="mt-3 pt-3 border-t border-emerald-200 bg-emerald-50/80 p-3.5 rounded-2xl space-y-2">
                    <div className="flex justify-between text-xs font-black text-emerald-950">
                      <span className="flex items-center gap-1.5">
                        <Truck className="w-4 h-4 text-emerald-600" />
                        <span>Payable Now (Retail COD):</span>
                      </span>
                      <span className="text-base text-emerald-700 font-mono">
                        ৳0 (Zero Advance)
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] font-bold text-slate-600">
                      <span>Total Payable on Delivery (Doorstep):</span>
                      <span className="text-slate-900 font-mono font-bold">৳{grandTotal.toLocaleString()}</span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 pt-3 border-t border-teal-200 bg-teal-50/80 p-3.5 rounded-2xl space-y-2">
                    <div className="flex justify-between text-xs font-black text-teal-950">
                      <span className="flex items-center gap-1.5">
                        <Zap className="w-4 h-4 text-[#008080] fill-current" />
                        <span>
                          Payable Now ({paymentChoice === 'full' ? '100% Full' : `${activeAdvancePercent}% Advance`}):
                        </span>
                      </span>
                      <span className="text-base text-[#008080] font-mono">
                        ৳{payableNow.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] font-bold text-slate-600">
                      <span>Remaining Due at Doorstep:</span>
                      <span className="text-slate-900 font-mono">৳{remainingDue.toLocaleString()}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Submit / Pay Button */}
              <button
                type="button"
                onClick={handlePlaceOrder}
                disabled={isSubmitting || cart.length === 0}
                className={`w-full py-4 px-6 text-white font-black text-sm rounded-2xl shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-98 ${
                  !requiresAdvance
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800'
                    : 'bg-gradient-to-r from-[#008080] to-[#006666] hover:from-[#006666] hover:to-[#004d4d]'
                }`}
              >
                {isSubmitting ? (
                  <span>Submitting & Verifying...</span>
                ) : !requiresAdvance ? (
                  <>
                    <Truck className="w-4 h-4 text-emerald-200" />
                    <span>Confirm Retail Order (COD · ৳{grandTotal.toLocaleString()})</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 fill-current text-teal-200" />
                    <span>
                      {paymentChoice === 'full'
                        ? `Submit Full Payment ৳${grandTotal.toLocaleString()}`
                        : `Pay Advance ৳${payableNow.toLocaleString()} & Confirm`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500 pt-1">
                <ShieldCheck className="w-4 h-4 text-[#008080]" />
                <span>
                  {!requiresAdvance
                    ? 'Instant Automated IVR Confirmation'
                    : 'Multi-Vendor Escrow & Advance Verification'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
