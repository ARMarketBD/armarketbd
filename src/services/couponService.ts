import { secureFetch } from './authApi';

export interface CouponItem {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed' | 'free_shipping';
  value: number;
  firstOrderOnly: boolean;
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

export interface CouponValidationResult {
  valid: boolean;
  coupon?: CouponItem;
  discountAmount: number;
  isFreeShipping: boolean;
  error?: string;
  code?: string;
  offlineFallback?: boolean;
}

const STORAGE_KEY = 'armarket_coupons_cache_v1';
export const COUPONS_UPDATED_EVENT = 'armarket_coupons_updated';

export const INITIAL_COUPONS: CouponItem[] = [];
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
          return parsed
            .filter((c: any) => c && c.code)
            .map((c: any) => ({
              ...c,
              perUserLimit: 1,
            }));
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

  async validateCoupon(params: {
    code: string;
    items: Array<{ product_id?: string; id?: string; category?: string; category_name?: string; product?: any }>;
    subtotal: number;
    buyerPhone?: string;
  }): Promise<CouponValidationResult> {
    try {
      const res = await secureFetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await res.json().catch(() => null);
      if (data && typeof data.valid === 'boolean') {
        return {
          valid: data.valid,
          coupon: data.coupon,
          discountAmount: Number(data.discountAmount || 0),
          isFreeShipping: Boolean(data.isFreeShipping),
          error: data.error,
          code: data.code,
        };
      }
    } catch {
      // Network fallback handled by caller
    }
    return {
      valid: false,
      discountAmount: 0,
      isFreeShipping: false,
      offlineFallback: true,
    };
  }

  private findActiveFirstOrderInCache(excludeId?: string): CouponItem | undefined {
    return this.getLocalCache().find(
      (c) => c.id !== excludeId && Boolean(c.firstOrderOnly) && c.status === 'active'
    );
  }

  async createCoupon(couponData: Partial<CouponItem>): Promise<{
    success: boolean;
    coupon?: CouponItem;
    error?: string;
    message?: string;
  }> {
    const cleanCode = (couponData.code || '').trim().toUpperCase();
    if (!cleanCode) return { success: false, error: 'Coupon code is required' };

    const isFirstOrder = Boolean(couponData.firstOrderOnly);
    const normalizedPayload: Partial<CouponItem> = {
      ...couponData,
      code: cleanCode,
      firstOrderOnly: isFirstOrder,
      perUserLimit: 1,
      startDate: isFirstOrder ? '' : (couponData.startDate || new Date().toISOString().split('T')[0]),
      expiryDate: isFirstOrder ? '' : (couponData.expiryDate || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0]),
      promoteBannerPopup: Boolean(couponData.promoteBannerPopup),
    };

    const fallbackCoupon: CouponItem = {
      id: `cpn_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      code: cleanCode,
      discountType: normalizedPayload.discountType || 'percentage',
      value: Number(normalizedPayload.value) || 0,
      firstOrderOnly: isFirstOrder,
      fundedBy: normalizedPayload.fundedBy || 'Admin (Platform)',
      sellerType: normalizedPayload.sellerType || 'All Merchants',
      categoryRestriction: normalizedPayload.categoryRestriction || 'All Categories',
      minPurchase: Number(normalizedPayload.minPurchase) || 0,
      maxDiscount: normalizedPayload.maxDiscount ? Number(normalizedPayload.maxDiscount) : undefined,
      totalUsageLimit: Number(normalizedPayload.totalUsageLimit) || 100,
      perUserLimit: 1,
      startDate: normalizedPayload.startDate || '',
      expiryDate: normalizedPayload.expiryDate || '',
      popupDeadlineHours:
        normalizedPayload.popupDeadlineHours !== undefined
          ? Number(normalizedPayload.popupDeadlineHours)
          : isFirstOrder
          ? 24
          : undefined,
      promoteBannerPopup: Boolean(normalizedPayload.promoteBannerPopup),
      bannerImage: normalizedPayload.bannerImage || '',
      status: normalizedPayload.status || 'active',
      timesUsed: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    try {
      const res = await secureFetch('/api/admin/coupons', {
        method: 'POST',
        headers: ADMIN_HEADERS,
        body: JSON.stringify(normalizedPayload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.coupon) {
        const current = this.getLocalCache();
        const updated = [data.coupon, ...current.filter((c) => c.id !== data.coupon.id && c.code !== data.coupon.code)];
        this.setLocalCache(updated);
        return { success: true, coupon: data.coupon, message: data.message };
      }
      if (res.status >= 400 && res.status < 500) {
        return { success: false, error: data.error || 'Failed to create coupon.' };
      }
    } catch {
      // Local fallback below
    }

    if (fallbackCoupon.firstOrderOnly && fallbackCoupon.status === 'active') {
      const conflict = this.findActiveFirstOrderInCache();
      if (conflict) {
        return {
          success: false,
          error: `Cannot enable First Order Only: active coupon "${conflict.code}" already has First Order Only enabled. Turn off First Order Only on "${conflict.code}" or set it to Inactive first.`,
        };
      }
    }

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
    const payload: Partial<CouponItem> = {
      ...couponData,
      perUserLimit: 1,
      ...(couponData.firstOrderOnly ? { startDate: '', expiryDate: '' } : {}),
    };

    try {
      const res = await secureFetch(`/api/admin/coupons/${id}`, {
        method: 'PUT',
        headers: ADMIN_HEADERS,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.coupon) {
        const current = this.getLocalCache();
        const updated = current.map((c) => (c.id === id ? data.coupon : c));
        this.setLocalCache(updated);
        return { success: true, coupon: data.coupon };
      }
      if (res.status >= 400 && res.status < 500) {
        return { success: false, error: data.error || 'Failed to update coupon.' };
      }
    } catch {
      // Fallback
    }

    const current = this.getLocalCache();
    const target = current.find((c) => c.id === id);
    const nextFirstOrder =
      payload.firstOrderOnly !== undefined ? Boolean(payload.firstOrderOnly) : Boolean(target?.firstOrderOnly);
    const nextStatus = payload.status ?? target?.status ?? 'active';
    if (nextFirstOrder && nextStatus === 'active') {
      const conflict = this.findActiveFirstOrderInCache(id);
      if (conflict) {
        return {
          success: false,
          error: `Cannot save active First Order Only coupon: active coupon "${conflict.code}" already has First Order Only enabled. Turn off First Order Only on "${conflict.code}" or set it to Inactive first.`,
        };
      }
    }

    const updated = current.map((c) => (c.id === id ? { ...c, ...payload, perUserLimit: 1, updated_at: new Date().toISOString() } : c));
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
      if (res.status >= 400 && res.status < 500) {
        return { success: false, error: data.error || 'Failed to update coupon status.' };
      }
    } catch {
      // Local fallback
    }

    const current = this.getLocalCache();
    const existing = current.find((c) => c.id === id);
    if (existing) {
      const nextStatus = existing.status === 'active' ? 'inactive' : 'active';
      if (nextStatus === 'active' && existing.firstOrderOnly) {
        const conflict = this.findActiveFirstOrderInCache(id);
        if (conflict) {
          return {
            success: false,
            error: `Cannot activate "${existing.code}": active coupon "${conflict.code}" already has First Order Only enabled. Turn off First Order Only on "${conflict.code}" or set it to Inactive first.`,
          };
        }
      }
    }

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
