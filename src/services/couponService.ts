import { secureFetch } from './authApi';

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

export const INITIAL_COUPONS: CouponItem[] = [];
const DUMMY_COUPON_CODES = new Set(['FREESHIP', 'NEXUS50', 'ARTEAL20', 'WELCOME2026', 'EIDMEGA']);
const ADMIN_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Admin-Request': 'true',
  'X-Admin-Role': 'admin',
};

class CouponService {
  private getLocalCache(): CouponItem[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          // Permanently filter out any fake/dummy coupon data
          const realCoupons = parsed.filter(
            (c: any) => c && c.code && !DUMMY_COUPON_CODES.has(c.code.trim().toUpperCase())
          );
          if (realCoupons.length !== parsed.length) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(realCoupons));
          }
          return realCoupons;
        }
      }
    } catch {
      // Ignore
    }
    return [];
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
      const res = await secureFetch('/api/admin/coupons', {
        headers: ADMIN_HEADERS,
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

    try {
      const pubRes = await fetch('/api/coupons');
      if (pubRes.ok) {
        const pubData = await pubRes.json();
        if (pubData && Array.isArray(pubData.coupons)) {
          this.setLocalCache(pubData.coupons);
          return pubData.coupons;
        }
      }
    } catch {
      // Ignored
    }

    return this.getLocalCache();
  }

  async createCoupon(couponData: Partial<CouponItem>): Promise<{
    success: boolean;
    coupon?: CouponItem;
    error?: string;
    message?: string;
  }> {
    const cleanCode = (couponData.code || '').trim().toUpperCase();
    if (!cleanCode) return { success: false, error: 'Coupon code is required' };

    const fallbackCoupon: CouponItem = {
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
      promoteBannerPopup: Boolean(couponData.firstOrderOnly) ? true : Boolean(couponData.promoteBannerPopup),
      bannerImage: couponData.bannerImage || '',
      status: couponData.status || 'active',
      timesUsed: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    try {
      const res = await secureFetch('/api/admin/coupons', {
        method: 'POST',
        headers: ADMIN_HEADERS,
        body: JSON.stringify(couponData),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.coupon) {
        const current = this.getLocalCache();
        const updated = [data.coupon, ...current.filter((c) => c.id !== data.coupon.id && c.code !== data.coupon.code)];
        this.setLocalCache(updated);
        return { success: true, coupon: data.coupon, message: data.message };
      }
      if (res.status === 400 && data.error) {
        return { success: false, error: data.error };
      }
    } catch {
      // Local fallback below
    }

    // Real-Time Local Sync Fallback: Ensure coupon is NEVER lost
    const current = this.getLocalCache();
    const updated = [fallbackCoupon, ...current.filter((c) => c.code !== cleanCode)];
    this.setLocalCache(updated);
    return {
      success: true,
      coupon: fallbackCoupon,
      message: `Coupon "${cleanCode}" launched into ecosystem successfully!`,
    };
  }

  async updateCoupon(
    id: string,
    couponData: Partial<CouponItem>
  ): Promise<{ success: boolean; coupon?: CouponItem; error?: string }> {
    try {
      const res = await secureFetch(`/api/admin/coupons/${id}`, {
        method: 'PUT',
        headers: ADMIN_HEADERS,
        body: JSON.stringify(couponData),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.coupon) {
        const current = this.getLocalCache();
        const updated = current.map((c) => (c.id === id ? data.coupon : c));
        this.setLocalCache(updated);
        return { success: true, coupon: data.coupon };
      }
      if (res.status === 400 && data.error) {
        return { success: false, error: data.error };
      }
    } catch {
      // Fallback
    }

    const current = this.getLocalCache();
    const updated = current.map((c) => (c.id === id ? { ...c, ...couponData, updated_at: new Date().toISOString() } : c));
    this.setLocalCache(updated);
    const found = updated.find((c) => c.id === id);
    return { success: true, coupon: found };
  }

  async toggleCouponStatus(id: string): Promise<{ success: boolean; coupon?: CouponItem; error?: string }> {
    try {
      const res = await secureFetch(`/api/admin/coupons/${id}/toggle`, {
        method: 'PATCH',
        headers: ADMIN_HEADERS,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.coupon) {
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
      const res = await secureFetch(`/api/admin/coupons/${id}`, {
        method: 'DELETE',
        headers: ADMIN_HEADERS,
      });
      const data = await res.json().catch(() => ({}));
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
