import { secureFetch } from './authApi';

export type DatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

export type AnalyticsModuleKey =
  | 'business-overview'
  | 'sales'
  | 'revenue-profit'
  | 'orders'
  | 'sellers'
  | 'customers'
  | 'products-categories'
  | 'payment-financial'
  | 'delivery-operations'
  | 'marketing-traffic';

export interface AnalyticsFilterState {
  preset: DatePreset;
  startDate: string;
  endDate: string;
  orderType: string;
  sellerType: string;
  paymentMethod: string;
  orderStatus: string;
  category: string;
  district: string;
  sellerId: string;
}

export interface KpiDeltaMetric {
  current: number | null;
  previous?: number | null;
  growthPercent?: number | null;
  direction?: 'up' | 'down' | 'flat';
  restricted?: boolean;
  totalCount?: number;
  pendingCount?: number | null;
}

export interface AnalyticsOverviewResponse {
  success: boolean;
  window: {
    preset: DatePreset;
    startDate: string;
    endDate: string;
    prevStartDate: string;
    prevEndDate: string;
    timezoneLabel: string;
  };
  lastUpdated: string;
  permissions: {
    canViewAnalytics: boolean;
    canViewFinancial: boolean;
  };
  kpis: {
    totalSalesGmv: KpiDeltaMetric;
    totalPlatformRevenue: KpiDeltaMetric;
    netProfitLoss: KpiDeltaMetric;
    totalOrders: KpiDeltaMetric;
    totalSellers: KpiDeltaMetric;
    totalCustomers: KpiDeltaMetric;
    totalProducts: KpiDeltaMetric;
    pendingPayments: KpiDeltaMetric;
  };
  filterOptions: {
    districts: string[];
    categories: string[];
    sellers: Array<{ id: string; name: string; type: string }>;
    paymentMethods: string[];
    orderTypes: string[];
    sellerTypes: string[];
    orderStatuses: string[];
  };
}

export interface PlatformExpenseItem {
  id: string;
  category: 'operational' | 'marketing' | 'refund' | 'other';
  title: string;
  amount: number;
  expense_date: string;
  notes?: string;
  created_by?: string;
  created_at: string;
}

function buildQueryParams(filters: Partial<AnalyticsFilterState>): string {
  const params = new URLSearchParams();
  if (filters.preset) params.set('preset', filters.preset);
  if (filters.startDate) params.set('startDate', filters.startDate);
  if (filters.endDate) params.set('endDate', filters.endDate);
  if (filters.orderType && filters.orderType !== 'all') params.set('orderType', filters.orderType);
  if (filters.sellerType && filters.sellerType !== 'all') params.set('sellerType', filters.sellerType);
  if (filters.paymentMethod && filters.paymentMethod !== 'all') params.set('paymentMethod', filters.paymentMethod);
  if (filters.orderStatus && filters.orderStatus !== 'all') params.set('orderStatus', filters.orderStatus);
  if (filters.category && filters.category !== 'all') params.set('category', filters.category);
  if (filters.district && filters.district !== 'all') params.set('district', filters.district);
  if (filters.sellerId && filters.sellerId !== 'all') params.set('sellerId', filters.sellerId);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const analyticsApi = {
  async getOverview(
    filters: Pick<AnalyticsFilterState, 'preset' | 'startDate' | 'endDate'>
  ): Promise<AnalyticsOverviewResponse> {
    const qs = buildQueryParams(filters);
    const res = await secureFetch(`/api/admin/analytics/overview${qs}`, {
      headers: { 'x-admin-request': 'true' },
    });
    const data = await res.json();
    if (!res.ok) {
      const err: any = new Error(data?.error || 'Failed to load analytics overview.');
      err.code = data?.code;
      err.status = res.status;
      throw err;
    }
    return data;
  },

  async getModuleData(moduleKey: AnalyticsModuleKey, filters: Partial<AnalyticsFilterState>): Promise<any> {
    const qs = buildQueryParams(filters);
    const res = await secureFetch(`/api/admin/analytics/module/${moduleKey}${qs}`, {
      headers: { 'x-admin-request': 'true' },
    });
    const data = await res.json();
    if (!res.ok) {
      const err: any = new Error(data?.error || 'Failed to load module analytics.');
      err.code = data?.code;
      err.status = res.status;
      throw err;
    }
    return data;
  },

  async createExpense(payload: {
    category: 'operational' | 'marketing' | 'refund' | 'other';
    title: string;
    amount: number;
    expense_date: string;
    notes?: string;
  }): Promise<{ success: boolean; expense: PlatformExpenseItem }> {
    const res = await secureFetch('/api/admin/analytics/expenses', {
      method: 'POST',
      headers: { 'x-admin-request': 'true' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to save expense.');
    return data;
  },

  async deleteExpense(id: string): Promise<{ success: boolean }> {
    const res = await secureFetch(`/api/admin/analytics/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-admin-request': 'true' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Failed to delete expense.');
    return data;
  },
};

function getSessionId(): string {
  try {
    const key = 'ar_analytics_session_id';
    let sid = sessionStorage.getItem(key);
    if (!sid) {
      sid = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(key, sid);
    }
    return sid;
  } catch {
    return 'sess_browser';
  }
}

function detectReferrerSource(): 'direct' | 'search' | 'social' | 'referral' | 'campaign' {
  try {
    const search = window.location.search.toLowerCase();
    if (search.includes('utm_') || search.includes('campaign') || search.includes('coupon')) {
      return 'campaign';
    }
    const ref = (document.referrer || '').toLowerCase();
    if (!ref) return 'direct';
    if (ref.includes('google.') || ref.includes('bing.') || ref.includes('yahoo.') || ref.includes('duckduckgo.')) {
      return 'search';
    }
    if (ref.includes('facebook.') || ref.includes('instagram.') || ref.includes('tiktok.') || ref.includes('youtube.') || ref.includes('t.co')) {
      return 'social';
    }
    if (!ref.includes(window.location.hostname.toLowerCase())) {
      return 'referral';
    }
    return 'direct';
  } catch {
    return 'direct';
  }
}

function detectDeviceType(): 'desktop' | 'mobile' | 'tablet' {
  try {
    const w = window.innerWidth;
    if (w < 640) return 'mobile';
    if (w < 1024) return 'tablet';
    return 'desktop';
  } catch {
    return 'desktop';
  }
}

export function trackAnalyticsEvent(payload: {
  event_type: 'product_view' | 'page_view' | 'checkout_start';
  product_id?: string;
  seller_id?: string;
  category?: string;
  page_path?: string;
}): void {
  try {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        referrer_source: detectReferrerSource(),
        device_type: detectDeviceType(),
        session_id: getSessionId(),
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-blocking telemetry
  }
}
