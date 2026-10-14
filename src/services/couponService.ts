export interface CouponItem {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed' | 'free_shipping';
  value: number;
  firstOrderOnly: boolean;
  giftableSystem: boolean;
  intentionStrategy: string;
  fundedBy: string;
  sellerType: string;
  categoryRestriction: string;
  minPurchase: number;
  maxDiscount?: number;
  totalUsageLimit: number;
  perUserLimit: number;
  startDate: string;
  expiryDate: string;
  popupDeadlineHours?: number;
  promoteBannerPopup: boolean;
  bannerImage?: string;
  status: 'active' | 'inactive' | 'expired';
  timesUsed: number;
  created_at: string;
  updated_at: string;
}

const STORAGE_KEY = 'armarket_coupons_cache_v1';
export const COUPONS_UPDATED_EVENT = 'armarket_coupons_updated';

export const INITIAL_COUPONS: CouponItem[] = [
  {
    id: 'cpn_freeship',
    code: 'FREESHIP',
    discountType: 'free_shipping',
    value: 0,
    firstOrderOnly: false,
    giftableSystem: true,
    intentionStrategy: 'Manual Usage',
    fundedBy: 'Admin (Platform)',
    sellerType: 'All Merchants',
    categoryRestriction: 'All Categories',
    minPurchase: 0,
    maxDiscount: 0,
    totalUsageLimit: 1000,
    perUserLimit: 5,
    startDate: '2026-10-01',
    expiryDate: '2026-12-31',
    popupDeadlineHours: 72,
    promoteBannerPopup: true,
    status: 'active',
    timesUsed: 12,
    created_at: '2026-10-13T12:00:00Z',
    updated_at: '2026-10-13T12:00:00Z',
  },
  {
    id: 'cpn_nexus50',
    code: 'NEXUS50',
    discountType: 'percentage',
    value: 50,
    firstOrderOnly: true,
    giftableSystem: false,
    intentionStrategy: 'Manual Usage',
    fundedBy: 'Admin (Platform)',
    sellerType: 'All Merchants',
    categoryRestriction: 'All Categories',
    minPurchase: 0,
    maxDiscount: 500,
    totalUsageLimit: 100,
    perUserLimit: 1,
    startDate: '2026-10-01',
    expiryDate: '2026-11-30',
    popupDeadlineHours: 48,
    promoteBannerPopup: true,
    status: 'active',
    timesUsed: 18,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'cpn_arteal20',
    code: 'ARTEAL20',
    discountType: 'percentage',
    value: 20,
    firstOrderOnly: false,
    giftableSystem: true,
    intentionStrategy: 'Welcome Signup Streak',
    fundedBy: 'Admin (Platform)',
    sellerType: 'All Merchants',
    categoryRestriction: 'Fashion & Apparel',
    minPurchase: 500,
    maxDiscount: 800,
    totalUsageLimit: 250,
    perUserLimit: 2,
    startDate: '2026-10-05',
    expiryDate: '2026-10-31',
    promoteBannerPopup: false,
    status: 'active',
    timesUsed: 64,
    created_at: '2026-10-05T12:00:00Z',
    updated_at: '2026-10-12T10:00:00Z',
  },
  {
    id: 'cpn_welcome2026',
    code: 'WELCOME2026',
    discountType: 'percentage',
    value: 10,
    firstOrderOnly: true,
    giftableSystem: false,
    intentionStrategy: 'Cart Abandonment',
    fundedBy: 'Shared 50/50',
    sellerType: 'Verified Retailers',
    categoryRestriction: 'All Categories',
    minPurchase: 1000,
    maxDiscount: 300,
    totalUsageLimit: 500,
    perUserLimit: 1,
    startDate: '2026-09-15',
    expiryDate: '2026-12-31',
    promoteBannerPopup: true,
    status: 'active',
    timesUsed: 142,
    created_at: '2026-09-15T08:00:00Z',
    updated_at: '2026-10-10T14:00:00Z',
  },
  {
    id: 'cpn_eidmega',
    code: 'EIDMEGA',
    discountType: 'fixed',
    value: 300,
    firstOrderOnly: false,
    giftableSystem: true,
    intentionStrategy: 'Exit Intent Popup',
    fundedBy: 'Seller / Merchant',
    sellerType: 'Wholesalers Only',
    categoryRestriction: 'Electronics & Tech',
    minPurchase: 2000,
    maxDiscount: 300,
    totalUsageLimit: 80,
    perUserLimit: 1,
    startDate: '2026-10-01',
    expiryDate: '2026-10-25',
    promoteBannerPopup: false,
    status: 'active',
    timesUsed: 39,
    created_at: '2026-10-01T09:00:00Z',
    updated_at: '2026-10-11T16:00:00Z',
  },
];

class CouponService {
  private getLocalCache(): CouponItem[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {
      // Ignore
    }
    return INITIAL_COUPONS;
  }

  getCachedCoupons(): CouponItem[] {
    return this.getLocalCache();
  }

  private setLocalCache(coupons: CouponItem[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(coupons));
      window.dispatchEvent(new CustomEvent(COUPONS_UPDATED_EVENT, { detail: { coupons } }));
    } catch {
      // Ignore
    }
  }

  async getCoupons(): Promise<CouponItem[]> {
    try {
      const res = await fetch('/api/admin/coupons', {
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.coupons)) {
          this.setLocalCache(data.coupons);
          return data.coupons;
        }
      }
    } catch {
      // Network fallback
    }
    return this.getLocalCache();
  }

  async createCoupon(couponData: Partial<CouponItem>): Promise<{
    success: boolean;
    coupon?: CouponItem;
    error?: string;
    message?: string;
  }> {
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(couponData),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const current = this.getLocalCache();
        const updated = [data.coupon, ...current.filter((c) => c.id !== data.coupon.id)];
        this.setLocalCache(updated);
        return { success: true, coupon: data.coupon, message: data.message };
      }
      return { success: false, error: data.error || 'Failed to create coupon' };
    } catch {
      // Offline fallback
      const cleanCode = (couponData.code || '').trim().toUpperCase();
      if (!cleanCode) return { success: false, error: 'Coupon code is required' };

      const newCoupon: CouponItem = {
        id: `cpn_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        code: cleanCode,
        discountType: couponData.discountType || 'percentage',
        value: Number(couponData.value) || 0,
        firstOrderOnly: Boolean(couponData.firstOrderOnly),
        giftableSystem: Boolean(couponData.giftableSystem),
        intentionStrategy: couponData.intentionStrategy || 'Manual Usage',
        fundedBy: couponData.fundedBy || 'Admin (Platform)',
        sellerType: couponData.sellerType || 'All Merchants',
        categoryRestriction: couponData.categoryRestriction || 'All Categories',
        minPurchase: Number(couponData.minPurchase) || 0,
        maxDiscount: couponData.maxDiscount ? Number(couponData.maxDiscount) : undefined,
        totalUsageLimit: Number(couponData.totalUsageLimit) || 100,
        perUserLimit: Number(couponData.perUserLimit) || 1,
        startDate: couponData.startDate || new Date().toISOString().split('T')[0],
        expiryDate: couponData.expiryDate || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0],
        popupDeadlineHours: couponData.popupDeadlineHours !== undefined ? Number(couponData.popupDeadlineHours) : 24,
        promoteBannerPopup: Boolean(couponData.promoteBannerPopup),
        bannerImage: couponData.bannerImage || '',
        status: 'active',
        timesUsed: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const current = this.getLocalCache();
      const updated = [newCoupon, ...current];
      this.setLocalCache(updated);
      return { success: true, coupon: newCoupon, message: `Coupon "${cleanCode}" launched into ecosystem!` };
    }
  }

  async updateCoupon(
    id: string,
    couponData: Partial<CouponItem>
  ): Promise<{ success: boolean; coupon?: CouponItem; error?: string }> {
    try {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(couponData),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const current = this.getLocalCache();
        const updated = current.map((c) => (c.id === id ? data.coupon : c));
        this.setLocalCache(updated);
        return { success: true, coupon: data.coupon };
      }
      return { success: false, error: data.error || 'Failed to update coupon' };
    } catch {
      const current = this.getLocalCache();
      const updated = current.map((c) => (c.id === id ? { ...c, ...couponData, updated_at: new Date().toISOString() } : c));
      this.setLocalCache(updated);
      const found = updated.find((c) => c.id === id);
      return { success: true, coupon: found };
    }
  }

  async toggleCouponStatus(id: string): Promise<{ success: boolean; coupon?: CouponItem; error?: string }> {
    try {
      const res = await fetch(`/api/admin/coupons/${id}/toggle`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const current = this.getLocalCache();
        const updated = current.map((c) => (c.id === id ? data.coupon : c));
        this.setLocalCache(updated);
        return { success: true, coupon: data.coupon };
      }
    } catch {
      // Local fallback
    }
    const current = this.getLocalCache();
    let toggled: CouponItem | undefined;
    const updated = current.map((c) => {
      if (c.id === id) {
        toggled = { ...c, status: c.status === 'active' ? 'inactive' : 'active', updated_at: new Date().toISOString() };
        return toggled;
      }
      return c;
    });
    this.setLocalCache(updated);
    return { success: true, coupon: toggled };
  }

  async deleteCoupon(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const current = this.getLocalCache();
        this.setLocalCache(current.filter((c) => c.id !== id));
        return { success: true };
      }
    } catch {
      // Local fallback
    }
    const current = this.getLocalCache();
    this.setLocalCache(current.filter((c) => c.id !== id));
    return { success: true };
  }
}

export const couponService = new CouponService();
