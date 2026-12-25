import { db, Order, Product, User, PlatformExpense, AnalyticsEventRecord } from '../Repositories/db';
import { getAllReviews } from '../Repositories/db';
import { database } from '../../database/drizzle';
import { getInventoryHealthStatus, isProductLowStock, isProductPubliclyLive } from '../../src/utils/inventory';
import { isOrderInCommissionFreeWindow } from '../../src/utils/commissionFree';
import {
  hasAnalyticsModulePermission,
  hasModuleActionPermission,
  hasOverviewCardPermission,
} from '../../src/utils/rbacCatalog';

const BST_OFFSET_MS = 6 * 60 * 60 * 1000;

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

export interface AnalyticsFilterInput {
  preset?: string;
  startDate?: string;
  endDate?: string;
  orderType?: string;
  sellerType?: string;
  paymentMethod?: string;
  orderStatus?: string;
  category?: string;
  district?: string;
  sellerId?: string;
}

export interface BstDateWindow {
  preset: DatePreset;
  startDate: string; // YYYY-MM-DD BST
  endDate: string; // YYYY-MM-DD BST
  prevStartDate: string; // YYYY-MM-DD BST
  prevEndDate: string; // YYYY-MM-DD BST
  timezoneLabel: string;
}

export function getBstNowDate(): Date {
  return new Date(Date.now() + BST_OFFSET_MS);
}

export function toBstDateStr(input?: string | Date | null): string {
  if (!input) return '';
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}/.test(input)) {
      return input.slice(0, 10);
    }
    return '';
  }
  const shifted = new Date(d.getTime() + BST_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toBstMonthStr(input?: string | Date | null): string {
  const s = toBstDateStr(input);
  return s ? s.slice(0, 7) : '';
}

export function getBstNowFormatted(): string {
  const shifted = getBstNowDate();
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  const ss = String(shifted.getUTCSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss} BST (UTC+6)`;
}

function addDaysBst(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function diffDaysInclusive(startStr: string, endStr: string): number {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const sMs = Date.UTC(sy, sm - 1, sd);
  const eMs = Date.UTC(ey, em - 1, ed);
  return Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);
}

export function resolveBstRange(
  rawPreset?: string,
  customStart?: string,
  customEnd?: string
): BstDateWindow {
  const todayStr = toBstDateStr(new Date());
  const [ty, tm] = todayStr.split('-').map(Number);

  const validPresets: DatePreset[] = [
    'today',
    'yesterday',
    'last_7_days',
    'last_30_days',
    'this_month',
    'last_month',
    'this_year',
    'custom',
  ];
  const preset: DatePreset = validPresets.includes(rawPreset as DatePreset)
    ? (rawPreset as DatePreset)
    : 'last_30_days';

  let startDate = todayStr;
  let endDate = todayStr;

  if (preset === 'today') {
    startDate = todayStr;
    endDate = todayStr;
  } else if (preset === 'yesterday') {
    const yest = addDaysBst(todayStr, -1);
    startDate = yest;
    endDate = yest;
  } else if (preset === 'last_7_days') {
    startDate = addDaysBst(todayStr, -6);
    endDate = todayStr;
  } else if (preset === 'last_30_days') {
    startDate = addDaysBst(todayStr, -29);
    endDate = todayStr;
  } else if (preset === 'this_month') {
    startDate = `${ty}-${String(tm).padStart(2, '0')}-01`;
    endDate = todayStr;
  } else if (preset === 'last_month') {
    const prevMonthEnd = new Date(Date.UTC(ty, tm - 1, 0));
    const py = prevMonthEnd.getUTCFullYear();
    const pm = prevMonthEnd.getUTCMonth() + 1;
    const lastDay = prevMonthEnd.getUTCDate();
    startDate = `${py}-${String(pm).padStart(2, '0')}-01`;
    endDate = `${py}-${String(pm).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  } else if (preset === 'this_year') {
    startDate = `${ty}-01-01`;
    endDate = todayStr;
  } else if (preset === 'custom') {
    const validStart = customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : addDaysBst(todayStr, -29);
    const validEnd = customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : todayStr;
    startDate = validStart <= validEnd ? validStart : validEnd;
    endDate = validStart <= validEnd ? validEnd : validStart;
  }

  const spanDays = diffDaysInclusive(startDate, endDate);
  const prevEndDate = addDaysBst(startDate, -1);
  const prevStartDate = addDaysBst(prevEndDate, -(spanDays - 1));

  return {
    preset,
    startDate,
    endDate,
    prevStartDate,
    prevEndDate,
    timezoneLabel: 'Asia/Dhaka (UTC+6)',
  };
}

function inBstRange(isoOrDate: string | undefined | null, start: string, end: string): boolean {
  if (!isoOrDate) return false;
  const d = toBstDateStr(isoOrDate);
  if (!d) return false;
  return d >= start && d <= end;
}

function round2(n: number): number {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export function buildDelta(current: number, previous: number) {
  const cur = round2(current);
  const prev = round2(previous);
  let growthPercent = 0;
  if (prev === 0) {
    growthPercent = cur > 0 ? 100 : cur < 0 ? -100 : 0;
  } else {
    growthPercent = round2(((cur - prev) / Math.abs(prev)) * 100);
  }
  const direction: 'up' | 'down' | 'flat' =
    cur > prev ? 'up' : cur < prev ? 'down' : 'flat';
  return { current: cur, previous: prev, growthPercent, direction };
}

// --- RBAC Enforcement Helpers ---
export function hasAnalyticsPermission(user?: User | null): boolean {
  return hasModuleActionPermission(user, 'analytics-reports', 'view');
}

export function hasFinancialAnalyticsPermission(user?: User | null): boolean {
  return (
    hasAnalyticsModulePermission(user, 'revenue-profit') ||
    hasAnalyticsModulePermission(user, 'payment-financial')
  );
}

export function canAccessAnalyticsModule(user: User | null | undefined, moduleKey: AnalyticsModuleKey): boolean {
  return hasAnalyticsModulePermission(user, moduleKey);
}

// --- Short-TTL Cache ---
interface CacheEntry {
  expiresAt: number;
  payload: any;
}
const analyticsCache = new Map<string, CacheEntry>();
let cacheVersion = 1;
const CACHE_TTL_MS = 10_000;

export function invalidateAnalyticsCache() {
  cacheVersion += 1;
  analyticsCache.clear();
}

// --- Classification & Accounting Helpers ---
function normalizeOrderStatus(o: Order): string {
  return String(o.status || 'pending').toLowerCase().trim();
}

function isCancelledOrder(o: Order): boolean {
  const s = normalizeOrderStatus(o);
  return s === 'cancelled' || s === 'rejected' || o.courier_dispatch?.courier_status === 'cancelled';
}

function isReturnedOrder(o: Order): boolean {
  const s = normalizeOrderStatus(o);
  return s === 'returned' || s === 'rto';
}

function isDeliveredOrder(o: Order): boolean {
  const s = normalizeOrderStatus(o);
  return s === 'delivered' || s === 'completed' || o.courier_dispatch?.courier_status === 'delivered';
}

function isFailedDeliveryOrder(o: Order): boolean {
  const s = normalizeOrderStatus(o);
  return s === 'failed' || o.courier_dispatch?.courier_status === 'failed';
}

function isActiveDeliveryOrder(o: Order): boolean {
  if (isCancelledOrder(o) || isReturnedOrder(o) || isDeliveredOrder(o) || isFailedDeliveryOrder(o)) {
    return false;
  }
  const s = normalizeOrderStatus(o);
  return [
    'confirmed',
    'processing',
    'packing',
    'import_processing',
    'awaiting_bangladesh_shipment',
    'ready_for_shipment',
    'ready_for_bangladesh_delivery',
    'shipped',
  ].includes(s);
}

function resolveOrderSegment(
  o: Order,
  sellerById: Map<string, User>,
  productById: Map<string, Product>
): 'retail' | 'wholesale' | 'import' {
  const raw = String(o.order_segment || '').toLowerCase().trim();
  if (raw === 'wholesale' || raw === 'wholesaler') return 'wholesale';
  if (raw === 'import' || raw === 'importer') return 'import';
  if (raw === 'retail' || raw === 'retailer') return 'retail';

  const firstItem = Array.isArray(o.items) ? o.items[0] : undefined;
  if (firstItem?.product_id) {
    const prod = productById.get(firstItem.product_id);
    const vt = String(prod?.vendor_type || '').toLowerCase();
    if (vt.includes('wholesal')) return 'wholesale';
    if (vt.includes('import')) return 'import';
  }
  if (firstItem?.seller_id) {
    const seller = sellerById.get(firstItem.seller_id);
    const bt = String(seller?.business_type || '').toLowerCase();
    if (bt.includes('wholesal')) return 'wholesale';
    if (bt.includes('import')) return 'import';
  }
  return 'retail';
}

function normalizeSellerType(u: User): 'Retailer' | 'Wholesaler' | 'Importer' {
  const raw = String(u.business_type || 'Retailer').toLowerCase();
  if (raw.includes('wholesal')) return 'Wholesaler';
  if (raw.includes('import')) return 'Importer';
  return 'Retailer';
}

function normalizePaymentMethod(o: Order): string {
  const raw = String(o.payment_method || o.paymentMethod || o.payment_gateway || o.paymentGateway || '').toLowerCase();
  if (raw.includes('bkash')) return 'bKash';
  if (raw.includes('nagad')) return 'Nagad';
  if (raw.includes('rocket')) return 'Rocket';
  if (raw.includes('bank')) return 'Bank Transfer';
  if (o.is_cod || raw.includes('cod') || raw.includes('cash')) return 'Cash on Delivery';
  return raw ? raw.replace(/\b\w/g, (c) => c.toUpperCase()) : 'Cash on Delivery';
}

function resolveCourierName(o: Order): string {
  const raw = String(o.courier_dispatch?.provider || o.delivery_partner || '').trim();
  if (!raw) return 'Unassigned';
  const low = raw.toLowerCase();
  if (low.includes('steadfast')) return 'Steadfast Courier';
  if (low.includes('pathao')) return 'Pathao Courier';
  if (low.includes('paperfly')) return 'Paperfly';
  if (low.includes('redx')) return 'RedX';
  if (low.includes('sundarban')) return 'Sundarban Courier';
  return raw;
}

function resolveOrderFinancials(
  o: Order,
  commSettings: any,
  sellerById: Map<string, User>,
  productById: Map<string, Product>
) {
  const grossTotal = Number(o.total_amount || 0);
  const saleBase = Number(o.sale_amount ?? Math.max(0, grossTotal - Number(o.shipping_cost || 0)));
  const cancelled = isCancelledOrder(o);
  const returned = isReturnedOrder(o);
  const validForGmv = !cancelled && !returned;

  // Platform commission (strictly separated from Seller Earnings)
  const primaryItem = o.items?.[0];
  const primarySellerId =
    primaryItem?.seller_id ||
    (primaryItem?.product_id ? productById.get(primaryItem.product_id)?.seller_id : undefined);
  const primarySeller = primarySellerId ? sellerById.get(primarySellerId) : undefined;
  const isCommissionFreeOrder =
    Boolean(o.commission_free_applied) || isOrderInCommissionFreeWindow(primarySeller, o.created_at);

  let commission = 0;
  if (validForGmv && o.marketplace_commission_type !== 'none' && !o.commission_free_applied) {
    if (o.marketplace_commission_amount !== undefined && o.marketplace_commission_amount !== null) {
      commission = Number(o.marketplace_commission_amount || 0);
    } else if (o.commission_amount !== undefined && o.commission_amount !== null) {
      commission = Number(o.commission_amount || 0);
    } else if (!isCommissionFreeOrder && commSettings?.platform_commission_enabled !== false) {
      const seg = resolveOrderSegment(o, sellerById, productById);
      const rate =
        seg === 'wholesale'
          ? Number(commSettings?.wholesaler_commission_percent ?? 2)
          : seg === 'import'
          ? Number(commSettings?.importer_commission_percent ?? 1.5)
          : Number(commSettings?.retailer_commission_percent ?? 3);
      commission = round2((saleBase * rate) / 100);
    }
  }

  // COD fee / commission
  const isCodOrder = Boolean(o.is_cod) || normalizePaymentMethod(o) === 'Cash on Delivery';
  const codCharge = validForGmv
    ? Number(o.cod_commission_amount ?? (isCodOrder ? Number(o.cod_fee ?? 0) : 0))
    : 0;

  // Other platform charges (e.g., handling fee if non-seller shipping fee retained; kept explicit)
  const otherCharge = 0;
  const platformRevenue = validForGmv ? round2(commission + codCharge + otherCharge) : 0;

  // Derived order-level refund liability (cancelled/returned orders where customer had paid)
  const pStatus = String(o.payment_status || '').toLowerCase();
  const hasPaidFunds =
    Boolean(o.is_advance_paid) ||
    pStatus === 'advance_verified' ||
    pStatus === 'full_verified' ||
    Number(o.paid_amount || 0) > 0;
  const refundExpense =
    (cancelled || returned) && hasPaidFunds
      ? round2(Number(o.paid_amount ?? o.advance_amount ?? 0))
      : 0;

  // Platform-funded coupon liability
  const discountAmt = Number(o.applied_discount ?? o.coupon_discount ?? 0);
  const platformCouponCost =
    validForGmv && String(o.coupon_funded_by || '').toLowerCase() === 'platform' && discountAmt > 0
      ? round2(discountAmt)
      : 0;

  // Seller net proceeds
  const sellerProceeds = validForGmv
    ? round2(
        o.seller_earnings !== undefined && o.seller_earnings !== null
          ? Number(o.seller_earnings)
          : Math.max(0, saleBase - commission - codCharge)
      )
    : 0;

  return {
    grossTotal: validForGmv ? round2(grossTotal) : 0,
    cancelledAmount: cancelled ? round2(grossTotal) : 0,
    returnedAmount: returned ? round2(grossTotal) : 0,
    commission: round2(commission),
    codCharge: round2(codCharge),
    otherCharge: round2(otherCharge),
    platformRevenue,
    refundExpense,
    platformCouponCost,
    sellerProceeds,
    validForGmv,
  };
}

async function getAllCategoriesFromDb(): Promise<Array<{ id: string; name: string; is_active: boolean }>> {
  try {
    const rows = await database.prepare('SELECT id, name, is_active FROM categories').all() as any[];
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name || 'General'),
      is_active: Boolean(r.is_active ?? 1),
    }));
  } catch {
    return [];
  }
}

function getAllSpecialOffersCountAndProducts(products: Product[]) {
  const offerProducts = products.filter((p) => Boolean(p.special_offer_id));
  const offerIds = new Set(offerProducts.map((p) => String(p.special_offer_id)));
  return { offerProducts, activeOfferCount: offerIds.size };
}

async function loadRawSnapshot() {
  const users = db.getAllUsersSnapshot();
  const sellers = users.filter((u) => u.role === 'seller');
  const customers = users.filter((u) => u.role === 'buyer');
  const orders = db.getAllOrders();
  const products = db.getAllProducts();
  const withdrawals = db.getAllSellerWithdrawals();
  const coupons = db.getAllCoupons();
  const expenses = await db.getPlatformExpenses();
  const events = await db.getAnalyticsEvents();
  const reviews = getAllReviews();
  const categories = await getAllCategoriesFromDb();
  const commSettings = await db.getCommissionSettings();
  let blogs: any[] = [];
  try {
    blogs = await database.prepare('SELECT id, status FROM blogs').all() as any[];
  } catch {
    blogs = [];
  }

  const sellerById = new Map<string, User>(sellers.map((s) => [s.id, s]));
  const customerById = new Map<string, User>(customers.map((c) => [c.id, c]));
  const productById = new Map<string, Product>(products.map((p) => [p.id, p]));

  return {
    users,
    sellers,
    customers,
    orders,
    products,
    withdrawals,
    coupons,
    expenses,
    events,
    reviews,
    categories,
    commSettings,
    blogs,
    sellerById,
    customerById,
    productById,
  };
}

function filterOrdersByCriteria(
  orders: Order[],
  filters: AnalyticsFilterInput,
  sellerById: Map<string, User>,
  productById: Map<string, Product>
): Order[] {
  return orders.filter((o) => {
    if (filters.orderType && filters.orderType !== 'all') {
      const seg = resolveOrderSegment(o, sellerById, productById);
      if (seg !== filters.orderType.toLowerCase()) return false;
    }
    if (filters.sellerType && filters.sellerType !== 'all') {
      const targetType = filters.sellerType.toLowerCase();
      const matchesSellerType = (o.items || []).some((it) => {
        const s = sellerById.get(it.seller_id);
        return s ? normalizeSellerType(s).toLowerCase() === targetType : false;
      });
      if (!matchesSellerType) return false;
    }
    if (filters.paymentMethod && filters.paymentMethod !== 'all') {
      if (normalizePaymentMethod(o).toLowerCase() !== filters.paymentMethod.toLowerCase()) {
        return false;
      }
    }
    if (filters.orderStatus && filters.orderStatus !== 'all') {
      if (normalizeOrderStatus(o) !== filters.orderStatus.toLowerCase()) return false;
    }
    if (filters.category && filters.category !== 'all') {
      const catTarget = filters.category.toLowerCase();
      const hasCat = (o.items || []).some((it) => {
        const prod = productById.get(it.product_id);
        return prod && String(prod.category || '').toLowerCase() === catTarget;
      });
      if (!hasCat) return false;
    }
    if (filters.district && filters.district !== 'all') {
      const dist = String(o.buyer_district || 'Dhaka').toLowerCase();
      if (dist !== filters.district.toLowerCase()) return false;
    }
    if (filters.sellerId && filters.sellerId !== 'all') {
      const hasSeller = (o.items || []).some((it) => it.seller_id === filters.sellerId);
      if (!hasSeller) return false;
    }
    return true;
  });
}

function buildDateSeries(startDate: string, endDate: string): string[] {
  const days = diffDaysInclusive(startDate, endDate);
  if (days <= 45) {
    const out: string[] = [];
    for (let i = 0; i < days; i++) {
      out.push(addDaysBst(startDate, i));
    }
    return out;
  }
  // Group by YYYY-MM if >45 days
  const months: string[] = [];
  let cursor = startDate;
  const seen = new Set<string>();
  while (cursor <= endDate) {
    const m = cursor.slice(0, 7);
    if (!seen.has(m)) {
      seen.add(m);
      months.push(m);
    }
    cursor = addDaysBst(cursor, 1);
  }
  return months;
}

function getBucketKey(dateOrIso: string, useMonthlyBuckets: boolean): string {
  const d = toBstDateStr(dateOrIso);
  if (!d) return '';
  return useMonthlyBuckets ? d.slice(0, 7) : d;
}

function computeWindowSummary(
  orders: Order[],
  sellers: User[],
  customers: User[],
  products: Product[],
  expenses: PlatformExpense[],
  start: string,
  end: string,
  commSettings: any,
  sellerById: Map<string, User>,
  productById: Map<string, Product>
) {
  const windowOrders = orders.filter((o) => inBstRange(o.created_at, start, end));
  let totalGmv = 0;
  let platformRevenue = 0;
  let totalCommission = 0;
  let totalCodCharges = 0;
  let totalOtherCharges = 0;
  let orderRefundExpenses = 0;
  let platformCouponCosts = 0;
  let deliveredCount = 0;
  let cancelledCount = 0;
  let returnedCount = 0;
  let failedDeliveryCount = 0;
  let activeDeliveries = 0;
  let pendingPaymentsAmount = 0;
  let pendingPaymentsCount = 0;
  let totalItemsSold = 0;

  for (const o of windowOrders) {
    const fin = resolveOrderFinancials(o, commSettings, sellerById, productById);
    totalGmv += fin.grossTotal;
    platformRevenue += fin.platformRevenue;
    totalCommission += fin.commission;
    totalCodCharges += fin.codCharge;
    totalOtherCharges += fin.otherCharge;
    orderRefundExpenses += fin.refundExpense;
    platformCouponCosts += fin.platformCouponCost;

    if (fin.validForGmv) {
      totalItemsSold += (o.items || []).reduce((acc, it) => acc + Number(it.quantity || 0), 0);
    }
    if (isDeliveredOrder(o)) deliveredCount++;
    if (isCancelledOrder(o)) cancelledCount++;
    if (isReturnedOrder(o)) returnedCount++;
    if (isFailedDeliveryOrder(o)) failedDeliveryCount++;
    if (isActiveDeliveryOrder(o)) activeDeliveries++;

    const pStat = String(o.payment_status || '').toLowerCase();
    if (!isCancelledOrder(o) && (pStat === 'advance_pending' || pStat === 'cod_pending')) {
      pendingPaymentsCount++;
      pendingPaymentsAmount +=
        pStat === 'advance_pending'
          ? Number(o.advance_amount ?? o.total_amount ?? 0)
          : Number(o.due_amount ?? o.total_amount ?? 0);
    }
  }

  const windowExpenses = expenses.filter((e) => inBstRange(e.expense_date, start, end));
  const operationalExpenses = windowExpenses
    .filter((e) => e.category === 'operational')
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const marketingExpenses =
    windowExpenses
      .filter((e) => e.category === 'marketing')
      .reduce((s, e) => s + Number(e.amount || 0), 0) + platformCouponCosts;
  const manualRefundExpenses = windowExpenses
    .filter((e) => e.category === 'refund')
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const refundExpenses = round2(orderRefundExpenses + manualRefundExpenses);
  const otherExpenses = windowExpenses
    .filter((e) => e.category === 'other')
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  const totalExpenses = round2(operationalExpenses + marketingExpenses + refundExpenses + otherExpenses);
  const grossPlatformIncome = round2(platformRevenue - refundExpenses);
  const netProfit = round2(platformRevenue - totalExpenses);
  const netProfitMargin = platformRevenue > 0 ? round2((netProfit / platformRevenue) * 100) : 0;

  const newSellers = sellers.filter((s) => inBstRange(s.created_at, start, end)).length;
  const newCustomers = customers.filter((c) => inBstRange(c.created_at, start, end)).length;
  const newProducts = products.filter((p) => inBstRange(p.created_at, start, end)).length;

  return {
    windowOrders,
    totalGmv: round2(totalGmv),
    platformRevenue: round2(platformRevenue),
    totalCommission: round2(totalCommission),
    totalCodCharges: round2(totalCodCharges),
    totalOtherCharges: round2(totalOtherCharges),
    operationalExpenses: round2(operationalExpenses),
    marketingExpenses: round2(marketingExpenses),
    refundExpenses,
    otherExpenses: round2(otherExpenses),
    totalExpenses,
    grossPlatformIncome,
    netProfit,
    netProfitMargin,
    totalOrders: windowOrders.length,
    totalItemsSold,
    deliveredCount,
    cancelledCount,
    returnedCount,
    failedDeliveryCount,
    activeDeliveries,
    pendingPaymentsAmount: round2(pendingPaymentsAmount),
    pendingPaymentsCount,
    newSellers,
    newCustomers,
    newProducts,
  };
}

export async function getAnalyticsOverview(filters: AnalyticsFilterInput, user?: User | null) {
  const canViewFinancial = hasFinancialAnalyticsPermission(user);
  const windowRange = resolveBstRange(filters.preset, filters.startDate, filters.endDate);
  const cacheKey = `overview:${cacheVersion}:${canViewFinancial}:${JSON.stringify(windowRange)}`;
  const cached = analyticsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const snap = await loadRawSnapshot();
  const cur = computeWindowSummary(
    snap.orders,
    snap.sellers,
    snap.customers,
    snap.products,
    snap.expenses,
    windowRange.startDate,
    windowRange.endDate,
    snap.commSettings,
    snap.sellerById,
    snap.productById
  );
  const prev = computeWindowSummary(
    snap.orders,
    snap.sellers,
    snap.customers,
    snap.products,
    snap.expenses,
    windowRange.prevStartDate,
    windowRange.prevEndDate,
    snap.commSettings,
    snap.sellerById,
    snap.productById
  );

  // Also include cumulative platform totals for Sellers/Customers/Products alongside period deltas
  const totalSellersAll = snap.sellers.length;
  const totalCustomersAll = snap.customers.length;
  const totalProductsAll = snap.products.length;

  const districts = Array.from(
    new Set(snap.orders.map((o) => String(o.buyer_district || '').trim()).filter(Boolean))
  ).sort();
  const categories = Array.from(
    new Set([
      ...snap.categories.map((c) => c.name),
      ...snap.products.map((p) => p.category).filter(Boolean),
    ])
  ).sort();
  const sellerOptions = snap.sellers.map((s) => ({
    id: s.id,
    name: s.store_name || s.name,
    type: normalizeSellerType(s),
  }));

  const payload = {
    success: true,
    window: windowRange,
    lastUpdated: getBstNowFormatted(),
    permissions: {
      canViewAnalytics: hasAnalyticsPermission(user),
      canViewFinancial,
    },
    kpis: {
      totalSalesGmv: buildDelta(cur.totalGmv, prev.totalGmv),
      totalPlatformRevenue: canViewFinancial
        ? buildDelta(cur.platformRevenue, prev.platformRevenue)
        : { restricted: true, current: null, previous: null, growthPercent: null, direction: 'flat' },
      netProfitLoss: canViewFinancial
        ? buildDelta(cur.netProfit, prev.netProfit)
        : { restricted: true, current: null, previous: null, growthPercent: null, direction: 'flat' },
      totalOrders: buildDelta(cur.totalOrders, prev.totalOrders),
      totalSellers: {
        ...buildDelta(cur.newSellers, prev.newSellers),
        totalCount: totalSellersAll,
      },
      totalCustomers: {
        ...buildDelta(cur.newCustomers, prev.newCustomers),
        totalCount: totalCustomersAll,
      },
      totalProducts: {
        ...buildDelta(cur.newProducts, prev.newProducts),
        totalCount: totalProductsAll,
      },
      pendingPayments: canViewFinancial
        ? {
            ...buildDelta(cur.pendingPaymentsAmount, prev.pendingPaymentsAmount),
            pendingCount: cur.pendingPaymentsCount,
          }
        : { restricted: true, current: null, previous: null, growthPercent: null, direction: 'flat', pendingCount: null },
    },
    filterOptions: {
      districts,
      categories,
      sellers: sellerOptions,
      paymentMethods: ['bKash', 'Nagad', 'Rocket', 'Bank Transfer', 'Cash on Delivery'],
      orderTypes: ['retail', 'wholesale', 'import'],
      sellerTypes: ['Retailer', 'Wholesaler', 'Importer'],
      orderStatuses: [
        'pending',
        'confirmed',
        'processing',
        'packing',
        'shipped',
        'delivered',
        'completed',
        'cancelled',
      ],
    },
  };

  analyticsCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
  return payload;
}

export async function getAnalyticsModuleData(
  moduleKey: AnalyticsModuleKey,
  filters: AnalyticsFilterInput,
  user?: User | null
) {
  const canViewFinancial = hasFinancialAnalyticsPermission(user);
  if ((moduleKey === 'revenue-profit' || moduleKey === 'payment-financial') && !canViewFinancial) {
    const err: any = new Error('Financial Analytics permission is required to view sensitive financial reports.');
    err.statusCode = 403;
    err.code = 'FINANCIAL_PERMISSION_REQUIRED';
    throw err;
  }
  const canViewModule = canAccessAnalyticsModule(user, moduleKey);
  if (!canViewModule) {
    const err: any = new Error(`You do not have permission to view the "${moduleKey}" analytics module.`);
    err.statusCode = 403;
    err.code = 'ANALYTICS_PERMISSION_REQUIRED';
    throw err;
  }

  const windowRange = resolveBstRange(filters.preset, filters.startDate, filters.endDate);
  const cacheKey = `module:${moduleKey}:${cacheVersion}:${canViewFinancial}:${JSON.stringify(windowRange)}:${JSON.stringify(filters)}`;
  const cached = analyticsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const snap = await loadRawSnapshot();
  const filteredOrdersAllTime = filterOrdersByCriteria(
    snap.orders,
    filters,
    snap.sellerById,
    snap.productById
  );

  const cur = computeWindowSummary(
    filteredOrdersAllTime,
    snap.sellers,
    snap.customers,
    snap.products,
    snap.expenses,
    windowRange.startDate,
    windowRange.endDate,
    snap.commSettings,
    snap.sellerById,
    snap.productById
  );
  const prev = computeWindowSummary(
    filteredOrdersAllTime,
    snap.sellers,
    snap.customers,
    snap.products,
    snap.expenses,
    windowRange.prevStartDate,
    windowRange.prevEndDate,
    snap.commSettings,
    snap.sellerById,
    snap.productById
  );

  const buckets = buildDateSeries(windowRange.startDate, windowRange.endDate);
  const useMonthly = buckets.length > 0 && buckets[0].length === 7;

  let data: any = {};

  if (moduleKey === 'business-overview') {
    const bucketMap = new Map<string, { gmv: number; revenue: number; orders: number; customers: number; sellers: number }>();
    buckets.forEach((b) => bucketMap.set(b, { gmv: 0, revenue: 0, orders: 0, customers: 0, sellers: 0 }));

    cur.windowOrders.forEach((o) => {
      const b = getBucketKey(o.created_at, useMonthly);
      const row = bucketMap.get(b);
      if (!row) return;
      const fin = resolveOrderFinancials(o, snap.commSettings, snap.sellerById, snap.productById);
      row.gmv = round2(row.gmv + fin.grossTotal);
      row.revenue = round2(row.revenue + fin.platformRevenue);
      row.orders += 1;
    });
    snap.customers.forEach((c) => {
      if (inBstRange(c.created_at, windowRange.startDate, windowRange.endDate)) {
        const b = getBucketKey(c.created_at, useMonthly);
        const row = bucketMap.get(b);
        if (row) row.customers += 1;
      }
    });
    snap.sellers.forEach((s) => {
      if (inBstRange(s.created_at, windowRange.startDate, windowRange.endDate)) {
        const b = getBucketKey(s.created_at, useMonthly);
        const row = bucketMap.get(b);
        if (row) row.sellers += 1;
      }
    });

    const segmentSales = { retail: 0, wholesale: 0, import: 0 };
    cur.windowOrders.forEach((o) => {
      const fin = resolveOrderFinancials(o, snap.commSettings, snap.sellerById, snap.productById);
      if (fin.validForGmv) {
        const seg = resolveOrderSegment(o, snap.sellerById, snap.productById);
        segmentSales[seg] = round2(segmentSales[seg] + fin.grossTotal);
      }
    });

    const totalOrders = cur.totalOrders;
    const validOrders = Math.max(0, totalOrders - cur.cancelledCount - cur.returnedCount);
    const orderSuccessRate = totalOrders > 0 ? round2((validOrders / totalOrders) * 100) : 100;
    const cancellationRate = totalOrders > 0 ? round2((cur.cancelledCount / totalOrders) * 100) : 0;
    const deliveryDenominator = cur.deliveredCount + cur.failedDeliveryCount + cur.returnedCount;
    const deliverySuccessRate =
      deliveryDenominator > 0 ? round2((cur.deliveredCount / deliveryDenominator) * 100) : 100;

    const salesDelta = buildDelta(cur.totalGmv, prev.totalGmv);
    const revDelta = buildDelta(cur.platformRevenue, prev.platformRevenue);
    const custDelta = buildDelta(cur.newCustomers, prev.newCustomers);
    const sellerDelta = buildDelta(cur.newSellers, prev.newSellers);

    const clampScore = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
    const growthToScore = (pct: number) => clampScore(50 + pct * 0.5);

    const healthFactors = [
      { key: 'salesGrowth', label: 'Sales Growth', weight: 15, value: `${salesDelta.growthPercent >= 0 ? '+' : ''}${salesDelta.growthPercent}%`, score: growthToScore(salesDelta.growthPercent) },
      { key: 'revenueGrowth', label: 'Revenue Growth', weight: 15, value: canViewFinancial ? `${revDelta.growthPercent >= 0 ? '+' : ''}${revDelta.growthPercent}%` : 'Restricted', score: growthToScore(revDelta.growthPercent) },
      { key: 'orderSuccessRate', label: 'Order Success Rate', weight: 15, value: `${orderSuccessRate}%`, score: clampScore(orderSuccessRate) },
      { key: 'cancellationRate', label: 'Cancellation Rate', weight: 15, value: `${cancellationRate}%`, score: clampScore(100 - cancellationRate * 3) },
      { key: 'deliverySuccessRate', label: 'Delivery Success Rate', weight: 15, value: `${deliverySuccessRate}%`, score: clampScore(deliverySuccessRate) },
      { key: 'customerGrowth', label: 'Customer Growth', weight: 10, value: `${custDelta.growthPercent >= 0 ? '+' : ''}${custDelta.growthPercent}%`, score: growthToScore(custDelta.growthPercent) },
      { key: 'sellerGrowth', label: 'Seller Growth', weight: 10, value: `${sellerDelta.growthPercent >= 0 ? '+' : ''}${sellerDelta.growthPercent}%`, score: growthToScore(sellerDelta.growthPercent) },
      { key: 'platformProfitability', label: 'Platform Profitability', weight: 5, value: canViewFinancial ? `${cur.netProfitMargin}%` : 'Restricted', score: clampScore(50 + cur.netProfitMargin * 1.2) },
    ];
    const healthScore = Math.round(
      healthFactors.reduce((acc, f) => acc + (f.score * f.weight) / 100, 0)
    );

    // Business Alerts derived from real DB state
    const alerts: Array<{
      id: string;
      title: string;
      severity: 'critical' | 'warning' | 'info';
      metricValue: string;
      description: string;
      targetModule: AnalyticsModuleKey;
    }> = [];

    if (prev.totalGmv > 0 && salesDelta.growthPercent <= -5) {
      alerts.push({
        id: 'alert_sales_drop',
        title: 'Sales Decreasing',
        severity: 'warning',
        metricValue: `${salesDelta.growthPercent}% vs prev`,
        description: `GMV decreased by ৳${Math.abs(round2(cur.totalGmv - prev.totalGmv)).toLocaleString()} compared to previous period.`,
        targetModule: 'sales',
      });
    }
    if (totalOrders > 0 && cancellationRate > 12) {
      alerts.push({
        id: 'alert_high_cancel',
        title: 'High Cancellation Rate',
        severity: 'critical',
        metricValue: `${cancellationRate}% (${cur.cancelledCount} orders)`,
        description: `${cur.cancelledCount} out of ${totalOrders} orders were cancelled in the selected window.`,
        targetModule: 'orders',
      });
    }
    const pendingAdvOrders = snap.orders.filter(
      (o) => String(o.payment_status || '').toLowerCase() === 'advance_pending' && !isCancelledOrder(o)
    );
    if (pendingAdvOrders.length > 0) {
      const pendingAdvTotal = round2(
        pendingAdvOrders.reduce((s, o) => s + Number(o.advance_amount ?? o.total_amount ?? 0), 0)
      );
      alerts.push({
        id: 'alert_pending_advance',
        title: 'Pending Advance Payment',
        severity: 'warning',
        metricValue: `${pendingAdvOrders.length} orders · ৳${pendingAdvTotal.toLocaleString()}`,
        description: 'Wholesale/Import orders waiting for manual advance payment verification.',
        targetModule: canViewFinancial ? 'payment-financial' : 'orders',
      });
    }
    const nowMs = Date.now();
    const delayedOrders = snap.orders.filter((o) => {
      if (!isActiveDeliveryOrder(o)) return false;
      const ageHours = (nowMs - new Date(o.created_at).getTime()) / 3600000;
      return ageHours >= 72 || isFailedDeliveryOrder(o);
    });
    if (delayedOrders.length > 0) {
      alerts.push({
        id: 'alert_delivery_delays',
        title: 'Delivery Delays',
        severity: 'warning',
        metricValue: `${delayedOrders.length} shipments`,
        description: 'Shipments active for over 72 hours without final delivery confirmation.',
        targetModule: 'delivery-operations',
      });
    }
    // Low performing categories
    const catSalesMap = new Map<string, number>();
    snap.categories.forEach((c) => catSalesMap.set(c.name, 0));
    cur.windowOrders.forEach((o) => {
      const fin = resolveOrderFinancials(o, snap.commSettings, snap.sellerById, snap.productById);
      if (!fin.validForGmv) return;
      (o.items || []).forEach((it) => {
        const prod = snap.productById.get(it.product_id);
        const cName = prod?.category || 'General';
        catSalesMap.set(cName, round2((catSalesMap.get(cName) || 0) + Number(it.price || 0) * Number(it.quantity || 0)));
      });
    });
    const zeroCats = Array.from(catSalesMap.entries()).filter(([, val]) => val === 0);
    if (zeroCats.length > 0) {
      alerts.push({
        id: 'alert_low_categories',
        title: 'Low Performing Categories',
        severity: 'info',
        metricValue: `${zeroCats.length} categories`,
        description: `${zeroCats.slice(0, 3).map(([k]) => k).join(', ')} recorded ৳0 sales in this period.`,
        targetModule: 'products-categories',
      });
    }
    if (canViewFinancial && prev.platformRevenue > 0 && Math.abs(revDelta.growthPercent) >= 25) {
      alerts.push({
        id: 'alert_revenue_swing',
        title: 'Unusual Revenue Changes',
        severity: revDelta.growthPercent < 0 ? 'critical' : 'info',
        metricValue: `${revDelta.growthPercent >= 0 ? '+' : ''}${revDelta.growthPercent}%`,
        description: `Platform revenue shifted from ৳${prev.platformRevenue.toLocaleString()} to ৳${cur.platformRevenue.toLocaleString()}.`,
        targetModule: 'revenue-profit',
      });
    }

    data = {
      kpis: {
        totalGmv: salesDelta,
        platformRevenue: canViewFinancial ? revDelta : { restricted: true },
        netProfit: canViewFinancial ? buildDelta(cur.netProfit, prev.netProfit) : { restricted: true },
        totalOrders: buildDelta(cur.totalOrders, prev.totalOrders),
        totalSellers: { ...sellerDelta, totalCount: snap.sellers.length },
        totalCustomers: { ...custDelta, totalCount: snap.customers.length },
        totalProducts: { ...buildDelta(cur.newProducts, prev.newProducts), totalCount: snap.products.length },
        activeDeliveries: buildDelta(cur.activeDeliveries, prev.activeDeliveries),
      },
      charts: {
        salesRevenueTrend: Array.from(bucketMap.entries()).map(([date, v]) => ({
          label: date,
          gmv: v.gmv,
          platformRevenue: canViewFinancial ? v.revenue : undefined,
        })),
        orderGrowth: Array.from(bucketMap.entries()).map(([date, v]) => ({ label: date, orders: v.orders })),
        customerGrowth: Array.from(bucketMap.entries()).map(([date, v]) => ({ label: date, customers: v.customers })),
        sellerGrowth: Array.from(bucketMap.entries()).map(([date, v]) => ({ label: date, sellers: v.sellers })),
        segmentSales: [
          { name: 'Retail', value: segmentSales.retail },
          { name: 'Wholesale', value: segmentSales.wholesale },
          { name: 'Import', value: segmentSales.import },
        ],
      },
      healthScore,
      healthFactors,
      alerts,
    };
  } else if (moduleKey === 'sales') {
    const validOrders = cur.windowOrders.filter((o) => !isCancelledOrder(o) && !isReturnedOrder(o));
    const avgOrderValue = validOrders.length > 0 ? round2(cur.totalGmv / validOrders.length) : 0;
    const prevValidOrders = prev.windowOrders.filter((o) => !isCancelledOrder(o) && !isReturnedOrder(o));
    const prevAov = prevValidOrders.length > 0 ? round2(prev.totalGmv / prevValidOrders.length) : 0;

    const todayStr = toBstDateStr(new Date());
    const thisMonthPrefix = todayStr.slice(0, 7);
    const dailySales = round2(
      filteredOrdersAllTime
        .filter((o) => toBstDateStr(o.created_at) === todayStr && !isCancelledOrder(o) && !isReturnedOrder(o))
        .reduce((s, o) => s + Number(o.total_amount || 0), 0)
    );
    const monthlySales = round2(
      filteredOrdersAllTime
        .filter((o) => toBstMonthStr(o.created_at) === thisMonthPrefix && !isCancelledOrder(o) && !isReturnedOrder(o))
        .reduce((s, o) => s + Number(o.total_amount || 0), 0)
    );

    const segmentBreakdown = { retail: 0, wholesale: 0, import: 0 };
    const dailyMap = new Map<string, number>();
    const weeklyMap = new Map<string, number>();
    const monthlyMap = new Map<string, number>();
    const yearlyMap = new Map<string, number>();
    const categorySalesMap = new Map<string, number>();

    buckets.forEach((b) => dailyMap.set(b, 0));

    validOrders.forEach((o) => {
      const seg = resolveOrderSegment(o, snap.sellerById, snap.productById);
      const amt = Number(o.total_amount || 0);
      segmentBreakdown[seg] = round2(segmentBreakdown[seg] + amt);

      const b = getBucketKey(o.created_at, useMonthly);
      if (dailyMap.has(b)) dailyMap.set(b, round2((dailyMap.get(b) || 0) + amt));

      (o.items || []).forEach((it) => {
        const prod = snap.productById.get(it.product_id);
        const cat = prod?.category || 'General';
        categorySalesMap.set(cat, round2((categorySalesMap.get(cat) || 0) + Number(it.price || 0) * Number(it.quantity || 0)));
      });
    });

    // Weekly / Monthly / Yearly rollups from filtered orders
    filteredOrdersAllTime.forEach((o) => {
      if (isCancelledOrder(o) || isReturnedOrder(o)) return;
      const amt = Number(o.total_amount || 0);
      const bstDate = toBstDateStr(o.created_at);
      if (!bstDate) return;
      const monthKey = bstDate.slice(0, 7);
      const yearKey = bstDate.slice(0, 4);
      monthlyMap.set(monthKey, round2((monthlyMap.get(monthKey) || 0) + amt));
      yearlyMap.set(yearKey, round2((yearlyMap.get(yearKey) || 0) + amt));

      // ISO week bucket
      const [y, m, d] = bstDate.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dayOfWeek = dt.getUTCDay() || 7;
      dt.setUTCDate(dt.getUTCDate() - dayOfWeek + 1);
      const weekKey = `Wk ${dt.toISOString().slice(5, 10)}`;
      weeklyMap.set(weekKey, round2((weeklyMap.get(weekKey) || 0) + amt));
    });

    const rows = cur.windowOrders.map((o) => {
      const first = (o.items || [])[0];
      const seller = first ? snap.sellerById.get(first.seller_id) : undefined;
      return {
        date: toBstDateStr(o.created_at),
        orderId: o.id,
        orderType: resolveOrderSegment(o, snap.sellerById, snap.productById),
        sellerId: first?.seller_id || '',
        sellerName: seller?.store_name || seller?.name || first?.shop_id || 'Marketplace Vendor',
        customerId: o.buyer_id,
        customerName: o.buyer_name,
        productName:
          (o.items || []).length > 1
            ? `${first?.title || 'Product'} (+${(o.items || []).length - 1} more)`
            : first?.title || 'Order Item',
        productId: first?.product_id || '',
        salesAmount: round2(Number(o.total_amount || 0)),
        orderStatus: normalizeOrderStatus(o),
        rawOrder: o,
      };
    });

    data = {
      kpis: {
        totalSales: buildDelta(cur.totalGmv, prev.totalGmv),
        totalItemsSold: buildDelta(cur.totalItemsSold, prev.totalItemsSold),
        averageOrderValue: buildDelta(avgOrderValue, prevAov),
        dailySales: { current: dailySales },
        monthlySales: { current: monthlySales },
        salesGrowth: buildDelta(cur.totalGmv, prev.totalGmv),
      },
      breakdown: {
        retailSales: segmentBreakdown.retail,
        wholesaleSales: segmentBreakdown.wholesale,
        importSales: segmentBreakdown.import,
      },
      charts: {
        dailyTrend: Array.from(dailyMap.entries()).map(([label, sales]) => ({ label, sales })),
        weeklyTrend: Array.from(weeklyMap.entries()).slice(-12).map(([label, sales]) => ({ label, sales })),
        monthlyTrend: Array.from(monthlyMap.entries()).sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([label, sales]) => ({ label, sales })),
        yearlyTrend: Array.from(yearlyMap.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([label, sales]) => ({ label, sales })),
        byOrderType: [
          { name: 'Retail', sales: segmentBreakdown.retail },
          { name: 'Wholesale', sales: segmentBreakdown.wholesale },
          { name: 'Import', sales: segmentBreakdown.import },
        ],
        byCategory: Array.from(categorySalesMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([name, sales]) => ({ name, sales })),
      },
      rows,
    };
  } else if (moduleKey === 'revenue-profit') {
    const revTrendMap = new Map<string, { revenue: number; expenses: number; profit: number }>();
    buckets.forEach((b) => revTrendMap.set(b, { revenue: 0, expenses: 0, profit: 0 }));

    cur.windowOrders.forEach((o) => {
      const b = getBucketKey(o.created_at, useMonthly);
      const entry = revTrendMap.get(b);
      if (!entry) return;
      const fin = resolveOrderFinancials(o, snap.commSettings, snap.sellerById, snap.productById);
      entry.revenue = round2(entry.revenue + fin.platformRevenue);
      entry.expenses = round2(entry.expenses + fin.refundExpense + fin.platformCouponCost);
      entry.profit = round2(entry.revenue - entry.expenses);
    });

    snap.expenses.forEach((exp) => {
      if (inBstRange(exp.expense_date, windowRange.startDate, windowRange.endDate)) {
        const b = getBucketKey(exp.expense_date, useMonthly);
        const entry = revTrendMap.get(b);
        if (entry) {
          entry.expenses = round2(entry.expenses + Number(exp.amount || 0));
          entry.profit = round2(entry.revenue - entry.expenses);
        }
      }
    });

    // Monthly Profit Comparison across last 6-12 months from real orders + expenses
    const monthlyProfitMap = new Map<string, { revenue: number; expenses: number; profit: number }>();
    filteredOrdersAllTime.forEach((o) => {
      const m = toBstMonthStr(o.created_at);
      if (!m) return;
      const fin = resolveOrderFinancials(o, snap.commSettings, snap.sellerById, snap.productById);
      const curM = monthlyProfitMap.get(m) || { revenue: 0, expenses: 0, profit: 0 };
      curM.revenue = round2(curM.revenue + fin.platformRevenue);
      curM.expenses = round2(curM.expenses + fin.refundExpense + fin.platformCouponCost);
      curM.profit = round2(curM.revenue - curM.expenses);
      monthlyProfitMap.set(m, curM);
    });
    snap.expenses.forEach((exp) => {
      const m = exp.expense_date.slice(0, 7);
      const curM = monthlyProfitMap.get(m) || { revenue: 0, expenses: 0, profit: 0 };
      curM.expenses = round2(curM.expenses + Number(exp.amount || 0));
      curM.profit = round2(curM.revenue - curM.expenses);
      monthlyProfitMap.set(m, curM);
    });

    const filteredExpensesList = snap.expenses.filter((e) =>
      inBstRange(e.expense_date, windowRange.startDate, windowRange.endDate)
    );

    data = {
      kpis: {
        totalGmv: buildDelta(cur.totalGmv, prev.totalGmv),
        totalPlatformRevenue: buildDelta(cur.platformRevenue, prev.platformRevenue),
        totalExpenses: buildDelta(cur.totalExpenses, prev.totalExpenses),
        grossPlatformIncome: buildDelta(cur.grossPlatformIncome, prev.grossPlatformIncome),
        netProfit: buildDelta(cur.netProfit, prev.netProfit),
        netProfitMargin: buildDelta(cur.netProfitMargin, prev.netProfitMargin),
      },
      revenueSources: {
        platformCommission: cur.totalCommission,
        codCharges: cur.totalCodCharges,
        otherCharges: cur.totalOtherCharges,
      },
      expensesBreakdown: {
        operationalExpenses: cur.operationalExpenses,
        marketingExpenses: cur.marketingExpenses,
        refundExpenses: cur.refundExpenses,
        otherExpenses: cur.otherExpenses,
      },
      charts: {
        trend: Array.from(revTrendMap.entries()).map(([label, v]) => ({
          label,
          revenue: v.revenue,
          expenses: v.expenses,
          profit: v.profit,
        })),
        revenueSourceBreakdown: [
          { name: 'Platform Commission', value: cur.totalCommission },
          { name: 'COD Charges', value: cur.totalCodCharges },
          { name: 'Other Charges', value: cur.totalOtherCharges },
        ],
        monthlyProfitComparison: Array.from(monthlyProfitMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-12)
          .map(([label, v]) => ({ label, revenue: v.revenue, expenses: v.expenses, profit: v.profit })),
      },
      expenseLedger: filteredExpensesList,
    };
  } else if (moduleKey === 'orders') {
    const counts = {
      total: cur.windowOrders.length,
      pending: 0,
      confirmed: 0,
      processing: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
    };
    const typeCounts = { retail: 0, wholesale: 0, import: 0 };
    const trendMap = new Map<string, { orders: number; cancelled: number; delivered: number; finished: number }>();
    buckets.forEach((b) => trendMap.set(b, { orders: 0, cancelled: 0, delivered: 0, finished: 0 }));

    cur.windowOrders.forEach((o) => {
      const s = normalizeOrderStatus(o);
      const seg = resolveOrderSegment(o, snap.sellerById, snap.productById);
      typeCounts[seg]++;
      if (s === 'pending' || s === 'manual_review_needed') counts.pending++;
      else if (s === 'confirmed') counts.confirmed++;
      else if (['processing', 'packing', 'import_processing', 'awaiting_bangladesh_shipment', 'ready_for_shipment', 'ready_for_bangladesh_delivery'].includes(s)) counts.processing++;
      else if (s === 'shipped') counts.shipped++;
      else if (isDeliveredOrder(o)) counts.delivered++;
      if (isCancelledOrder(o)) counts.cancelled++;

      const b = getBucketKey(o.created_at, useMonthly);
      const tr = trendMap.get(b);
      if (tr) {
        tr.orders++;
        if (isCancelledOrder(o)) tr.cancelled++;
        if (isDeliveredOrder(o)) {
          tr.delivered++;
          tr.finished++;
        } else if (isCancelledOrder(o) || isReturnedOrder(o) || isFailedDeliveryOrder(o)) {
          tr.finished++;
        }
      }
    });

    const rows = cur.windowOrders.map((o) => {
      const first = (o.items || [])[0];
      const seller = first ? snap.sellerById.get(first.seller_id) : undefined;
      return {
        orderId: o.id,
        orderType: resolveOrderSegment(o, snap.sellerById, snap.productById),
        customerId: o.buyer_id,
        customerName: o.buyer_name,
        sellerId: first?.seller_id || '',
        sellerName: seller?.store_name || seller?.name || first?.shop_id || 'Marketplace Vendor',
        orderAmount: round2(Number(o.total_amount || 0)),
        orderDate: toBstDateStr(o.created_at),
        paymentStatus: String(o.payment_status || 'cod_pending'),
        orderStatus: normalizeOrderStatus(o),
        rawOrder: o,
      };
    });

    data = {
      kpis: {
        totalOrders: buildDelta(counts.total, prev.totalOrders),
        pendingOrders: counts.pending,
        confirmedOrders: counts.confirmed,
        processingOrders: counts.processing,
        shippedOrders: counts.shipped,
        deliveredOrders: counts.delivered,
        cancelledOrders: counts.cancelled,
      },
      orderTypeBreakdown: typeCounts,
      charts: {
        orderGrowth: Array.from(trendMap.entries()).map(([label, v]) => ({ label, orders: v.orders })),
        statusBreakdown: [
          { name: 'Pending', value: counts.pending },
          { name: 'Confirmed', value: counts.confirmed },
          { name: 'Processing', value: counts.processing },
          { name: 'Shipped', value: counts.shipped },
          { name: 'Delivered', value: counts.delivered },
          { name: 'Cancelled', value: counts.cancelled },
        ],
        typeComparison: [
          { name: 'Retail', value: typeCounts.retail },
          { name: 'Wholesale', value: typeCounts.wholesale },
          { name: 'Import', value: typeCounts.import },
        ],
        cancellationTrend: Array.from(trendMap.entries()).map(([label, v]) => ({
          label,
          cancelled: v.cancelled,
        })),
        deliverySuccessRateTrend: Array.from(trendMap.entries()).map(([label, v]) => ({
          label,
          rate: v.finished > 0 ? round2((v.delivered / v.finished) * 100) : 0,
        })),
      },
      rows,
    };
  } else if (moduleKey === 'sellers') {
    const filteredSellers = snap.sellers.filter((s) => {
      if (filters.sellerType && filters.sellerType !== 'all') {
        if (normalizeSellerType(s).toLowerCase() !== filters.sellerType.toLowerCase()) return false;
      }
      return true;
    });

    const verifiedSellers = filteredSellers.filter((s) => s.seller_status === 'approved').length;
    const pendingVerification = filteredSellers.filter(
      (s) => s.seller_status === 'pending' || s.seller_status === 'unverified' || !s.seller_status
    ).length;
    const suspendedSellers = filteredSellers.filter(
      (s) => s.seller_status === 'suspended' || Boolean(s.is_suspended) || Boolean(s.is_banned)
    ).length;

    const sellerPerfMap = new Map<
      string,
      { orders: Set<string>; sales: number; commission: number }
    >();
    filteredSellers.forEach((s) =>
      sellerPerfMap.set(s.id, { orders: new Set(), sales: 0, commission: 0 })
    );

    cur.windowOrders.forEach((o) => {
      const fin = resolveOrderFinancials(o, snap.commSettings, snap.sellerById, snap.productById);
      if (!fin.validForGmv) return;
      const items = o.items || [];
      const orderSubTotal = items.reduce((sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 0), 0);
      items.forEach((it) => {
        const entry = sellerPerfMap.get(it.seller_id);
        if (!entry) return;
        const itemSales = Number(it.price || 0) * Number(it.quantity || 0);
        const shareRatio = orderSubTotal > 0 ? itemSales / orderSubTotal : 1 / Math.max(1, items.length);
        entry.orders.add(o.id);
        entry.sales = round2(entry.sales + itemSales);
        entry.commission = round2(entry.commission + fin.commission * shareRatio);
      });
    });

    const activeSellers = Array.from(sellerPerfMap.values()).filter((v) => v.orders.size > 0).length;
    const activationRate =
      filteredSellers.length > 0 ? round2((activeSellers / filteredSellers.length) * 100) : 0;

    const rows = filteredSellers.map((s) => {
      const perf = sellerPerfMap.get(s.id) || { orders: new Set(), sales: 0, commission: 0 };
      return {
        sellerId: s.id,
        shopId: s.shop_id || '',
        sellerName: s.store_name || s.name,
        ownerName: s.name,
        email: s.email,
        phone: s.phone || '',
        sellerType: normalizeSellerType(s),
        verificationStatus: s.seller_status || 'unverified',
        totalOrders: perf.orders.size,
        totalSales: perf.sales,
        platformCommission: canViewFinancial ? perf.commission : null,
        sellerStatus: s.is_banned
          ? 'banned'
          : s.is_suspended
          ? 'suspended'
          : s.is_locked
          ? 'locked'
          : s.seller_status || 'active',
        createdAt: toBstDateStr(s.created_at),
      };
    });

    const sortedDesc = [...rows].sort((a, b) => b.totalSales - a.totalSales);
    const sortedAsc = [...rows].sort((a, b) => a.totalSales - b.totalSales);

    const regTrendMap = new Map<string, number>();
    buckets.forEach((b) => regTrendMap.set(b, 0));
    filteredSellers.forEach((s) => {
      if (inBstRange(s.created_at, windowRange.startDate, windowRange.endDate)) {
        const b = getBucketKey(s.created_at, useMonthly);
        if (regTrendMap.has(b)) regTrendMap.set(b, (regTrendMap.get(b) || 0) + 1);
      }
    });

    const typeCounts = { Retailer: 0, Wholesaler: 0, Importer: 0 };
    filteredSellers.forEach((s) => {
      typeCounts[normalizeSellerType(s)]++;
    });

    data = {
      kpis: {
        totalSellers: filteredSellers.length,
        verifiedSellers,
        pendingVerification,
        activeSellers,
        suspendedSellers,
        activationRate,
        sellerGrowth: buildDelta(cur.newSellers, prev.newSellers),
      },
      sellerTypes: typeCounts,
      topPerformingSellers: sortedDesc.slice(0, 5),
      lowestPerformingSellers: sortedAsc.slice(0, 5),
      charts: {
        registrationTrend: Array.from(regTrendMap.entries()).map(([label, count]) => ({ label, count })),
        typeDistribution: [
          { name: 'Retailer', value: typeCounts.Retailer },
          { name: 'Wholesaler', value: typeCounts.Wholesaler },
          { name: 'Importer', value: typeCounts.Importer },
        ],
        topSellerPerformance: sortedDesc.slice(0, 8).map((r) => ({
          name: r.sellerName,
          sales: r.totalSales,
          orders: r.totalOrders,
        })),
        revenueContribution: sortedDesc.slice(0, 8).map((r) => ({
          name: r.sellerName,
          commission: r.platformCommission || 0,
        })),
      },
      rows,
    };
  } else if (moduleKey === 'customers') {
    const custAllStats = new Map<string, { allOrders: number; windowOrders: number; windowSpend: number; lastOrderDate: string }>();
    snap.customers.forEach((c) =>
      custAllStats.set(c.id, { allOrders: 0, windowOrders: 0, windowSpend: 0, lastOrderDate: '' })
    );

    snap.orders.forEach((o) => {
      if (isCancelledOrder(o)) return;
      const entry = custAllStats.get(o.buyer_id);
      if (!entry) return;
      entry.allOrders += 1;
      const dStr = toBstDateStr(o.created_at);
      if (!entry.lastOrderDate || dStr > entry.lastOrderDate) entry.lastOrderDate = dStr;
    });

    cur.windowOrders.forEach((o) => {
      if (isCancelledOrder(o)) return;
      const entry = custAllStats.get(o.buyer_id);
      if (!entry) return;
      entry.windowOrders += 1;
      entry.windowSpend = round2(entry.windowSpend + Number(o.total_amount || 0));
    });

    const totalCustomers = snap.customers.length;
    const newCustomers = snap.customers.filter((c) =>
      inBstRange(c.created_at, windowRange.startDate, windowRange.endDate)
    ).length;
    const activeCustomers = Array.from(custAllStats.values()).filter((v) => v.windowOrders > 0).length;
    const returningCustomers = Array.from(custAllStats.values()).filter((v) => v.allOrders >= 2).length;
    const firstTimeBuyers = Array.from(custAllStats.values()).filter((v) => v.allOrders === 1).length;
    const buyersWithOrders = returningCustomers + firstTimeBuyers;
    const repeatPurchaseRate =
      buyersWithOrders > 0 ? round2((returningCustomers / buyersWithOrders) * 100) : 0;
    const customerRetention =
      totalCustomers > 0 ? round2((returningCustomers / totalCustomers) * 100) : 0;
    const totalWindowSpend = Array.from(custAllStats.values()).reduce((s, v) => s + v.windowSpend, 0);
    const totalWindowOrdersCount = Array.from(custAllStats.values()).reduce((s, v) => s + v.windowOrders, 0);
    const averagePurchaseValue =
      totalWindowOrdersCount > 0 ? round2(totalWindowSpend / totalWindowOrdersCount) : 0;
    const customerOrderFrequency =
      activeCustomers > 0 ? round2(totalWindowOrdersCount / activeCustomers) : 0;

    const regTrendMap = new Map<string, number>();
    buckets.forEach((b) => regTrendMap.set(b, 0));
    snap.customers.forEach((c) => {
      if (inBstRange(c.created_at, windowRange.startDate, windowRange.endDate)) {
        const b = getBucketKey(c.created_at, useMonthly);
        if (regTrendMap.has(b)) regTrendMap.set(b, (regTrendMap.get(b) || 0) + 1);
      }
    });

    const rows = snap.customers.map((c) => {
      const st = custAllStats.get(c.id) || { allOrders: 0, windowOrders: 0, windowSpend: 0, lastOrderDate: '' };
      return {
        customerId: c.id,
        customerCode: c.customer_id || '',
        customerName: c.name,
        email: c.email,
        phone: c.phone || '',
        registrationDate: toBstDateStr(c.created_at),
        totalOrders: st.windowOrders,
        lifetimeOrders: st.allOrders,
        totalPurchase: st.windowSpend,
        lastOrderDate: st.lastOrderDate || '—',
        customerStatus: c.is_banned
          ? 'banned'
          : c.is_suspended
          ? 'suspended'
          : st.allOrders >= 2
          ? 'returning'
          : st.allOrders === 1
          ? 'active'
          : 'registered',
      };
    });

    const topCustomers = [...rows].sort((a, b) => b.totalPurchase - a.totalPurchase).slice(0, 8);

    data = {
      kpis: {
        totalCustomers,
        newCustomers: buildDelta(newCustomers, prev.newCustomers),
        activeCustomers,
        returningCustomers,
        firstTimeBuyers,
      },
      metrics: {
        repeatPurchaseRate,
        customerRetention,
        averagePurchaseValue,
        customerOrderFrequency,
      },
      topCustomers,
      charts: {
        registrationTrend: Array.from(regTrendMap.entries()).map(([label, count]) => ({ label, count })),
        topCustomerSales: topCustomers.map((c) => ({ name: c.customerName, purchase: c.totalPurchase })),
        retentionBreakdown: [
          { name: 'Returning (2+ Orders)', value: returningCustomers },
          { name: 'First-Time Buyers', value: firstTimeBuyers },
          { name: 'No Orders Yet', value: Math.max(0, totalCustomers - buyersWithOrders) },
        ],
      },
      rows,
    };
  } else if (moduleKey === 'products-categories') {
    const filteredProducts = snap.products.filter((p) => {
      if (filters.category && filters.category !== 'all') {
        if (String(p.category || '').toLowerCase() !== filters.category.toLowerCase()) return false;
      }
      if (filters.sellerType && filters.sellerType !== 'all') {
        const vt = String(p.vendor_type || 'Retailer').toLowerCase();
        if (!vt.includes(filters.sellerType.toLowerCase().slice(0, 5))) return false;
      }
      if (filters.sellerId && filters.sellerId !== 'all') {
        if (p.seller_id !== filters.sellerId) return false;
      }
      return true;
    });

    const prodStats = new Map<string, { units: number; sales: number; orders: number }>();
    filteredProducts.forEach((p) => prodStats.set(p.id, { units: 0, sales: 0, orders: 0 }));

    const catStats = new Map<string, { sales: number; units: number }>();
    const prodTypeStats = new Map<string, number>([
      ['Retailer', 0],
      ['Wholesaler', 0],
      ['Importer', 0],
    ]);
    const monthlyProdSales = new Map<string, number>();

    cur.windowOrders.forEach((o) => {
      if (isCancelledOrder(o) || isReturnedOrder(o)) return;
      (o.items || []).forEach((it) => {
        const prod = snap.productById.get(it.product_id);
        const qty = Number(it.quantity || 0);
        const lineSales = round2(Number(it.price || 0) * qty);
        const pEntry = prodStats.get(it.product_id);
        if (pEntry) {
          pEntry.units += qty;
          pEntry.sales = round2(pEntry.sales + lineSales);
          pEntry.orders += 1;
        }
        const cName = prod?.category || 'General';
        const cEntry = catStats.get(cName) || { sales: 0, units: 0 };
        cEntry.sales = round2(cEntry.sales + lineSales);
        cEntry.units += qty;
        catStats.set(cName, cEntry);

        const pType = prod?.vendor_type || 'Retailer';
        prodTypeStats.set(pType, round2((prodTypeStats.get(pType) || 0) + lineSales));
      });
    });

    filteredOrdersAllTime.forEach((o) => {
      if (isCancelledOrder(o) || isReturnedOrder(o)) return;
      const m = toBstMonthStr(o.created_at);
      if (m) {
        monthlyProdSales.set(m, round2((monthlyProdSales.get(m) || 0) + Number(o.total_amount || 0)));
      }
    });

    const viewEventsWindow = snap.events.filter(
      (e) => e.event_type === 'product_view' && inBstRange(e.created_at, windowRange.startDate, windowRange.endDate)
    );
    const windowViewsByProd = new Map<string, number>();
    viewEventsWindow.forEach((e) => {
      if (e.product_id) windowViewsByProd.set(e.product_id, (windowViewsByProd.get(e.product_id) || 0) + 1);
    });

    const totalProducts = filteredProducts.length;
    const activeProducts = filteredProducts.filter((p) => p.status === 'active' && Number(p.stock || 0) > 0).length;
    const rejectedProducts = filteredProducts.filter((p) => (p.status as string) === 'rejected' || p.status === 'archived').length;
    const outOfStockProducts = filteredProducts.filter((p) => Number(p.stock || 0) <= 0 || p.status === 'out_of_stock').length;

    const rows = filteredProducts.map((p) => {
      const st = prodStats.get(p.id) || { units: 0, sales: 0, orders: 0 };
      const views = Math.max(Number(p.views_count || 0), windowViewsByProd.get(p.id) || 0);
      const conversionRate = views > 0 ? round2((st.orders / views) * 100) : 0;
      const seller = snap.sellerById.get(p.seller_id);
      return {
        productId: p.id,
        productImage: p.image_url || '',
        productName: p.title,
        category: p.category || 'General',
        sellerId: p.seller_id,
        sellerName: seller?.store_name || seller?.name || p.seller_name || 'Vendor',
        productType: p.vendor_type || 'Retailer',
        price: Number(p.price || 0),
        stock: Number(p.stock || 0),
        viewsCount: views,
        conversionRate,
        totalUnitsSold: st.units,
        totalSales: st.sales,
        productStatus: Number(p.stock || 0) <= 0 ? 'out_of_stock' : p.status,
      };
    });

    const topSelling = [...rows].sort((a, b) => b.totalSales - a.totalSales).slice(0, 8);
    const mostViewed = [...rows].sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 8);
    const lowSelling = [...rows].sort((a, b) => a.totalUnitsSold - b.totalUnitsSold).slice(0, 5);
    const bestCategories = Array.from(catStats.entries())
      .sort((a, b) => b[1].sales - a[1].sales)
      .map(([name, val]) => ({ name, sales: val.sales, units: val.units }));

    const totalProductViews = rows.reduce((s, r) => s + r.viewsCount, 0);
    const totalProductOrders = rows.reduce((s, r) => s + (prodStats.get(r.productId)?.orders || 0), 0);
    const overallConversionRate = totalProductViews > 0 ? round2((totalProductOrders / totalProductViews) * 100) : 0;

    data = {
      kpis: {
        totalProducts,
        activeProducts,
        rejectedProducts,
        outOfStockProducts,
        overallConversionRate,
      },
      topSellingProducts: topSelling,
      mostViewedProducts: mostViewed,
      lowSellingProducts: lowSelling,
      bestPerformingCategories: bestCategories,
      charts: {
        topProductSales: topSelling.map((p) => ({ name: p.productName.slice(0, 22), sales: p.totalSales, units: p.totalUnitsSold })),
        categoryPerformance: bestCategories.slice(0, 10),
        productTypeComparison: Array.from(prodTypeStats.entries()).map(([name, sales]) => ({ name, sales })),
        monthlyProductSales: Array.from(monthlyProdSales.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-12)
          .map(([label, sales]) => ({ label, sales })),
      },
      rows,
    };
  } else if (moduleKey === 'payment-financial') {
    let totalCollected = 0;
    let totalAdvanceCollected = 0;
    let pendingAdvance = 0;
    let confirmedAdvance = 0;
    let totalCodCollection = 0;
    let refundAmount = cur.refundExpenses;

    const methodMap = new Map<string, { count: number; amount: number }>([
      ['bKash', { count: 0, amount: 0 }],
      ['Nagad', { count: 0, amount: 0 }],
      ['Rocket', { count: 0, amount: 0 }],
      ['Bank Transfer', { count: 0, amount: 0 }],
      ['Cash on Delivery', { count: 0, amount: 0 }],
    ]);

    const txRows: any[] = [];

    cur.windowOrders.forEach((o) => {
      const method = normalizePaymentMethod(o);
      const pStat = String(o.payment_status || 'cod_pending').toLowerCase();
      const cancelled = isCancelledOrder(o);
      const delivered = isDeliveredOrder(o);
      const paidAmt = Number(o.paid_amount || 0);
      const advAmt = Number(o.advance_amount || 0);
      const totalAmt = Number(o.total_amount || 0);

      if (!cancelled) {
        if (pStat === 'advance_verified' || pStat === 'full_verified' || delivered) {
          const collectedForOrder =
            pStat === 'full_verified' || delivered ? Math.max(paidAmt, totalAmt) : Math.max(paidAmt, advAmt);
          totalCollected = round2(totalCollected + collectedForOrder);
        }
        if (o.is_advance_paid || pStat === 'advance_verified') {
          const advVal = Math.max(advAmt, paidAmt);
          totalAdvanceCollected = round2(totalAdvanceCollected + advVal);
          confirmedAdvance = round2(confirmedAdvance + advVal);
        }
        if (pStat === 'advance_pending') {
          pendingAdvance = round2(pendingAdvance + (advAmt || totalAmt));
        }
        if (method === 'Cash on Delivery' && delivered) {
          const codCollected = Math.max(0, totalAmt - advAmt);
          totalCodCollection = round2(totalCodCollection + codCollected);
        }
      }

      const mEntry = methodMap.get(method) || { count: 0, amount: 0 };
      mEntry.count += 1;
      if (!cancelled) mEntry.amount = round2(mEntry.amount + totalAmt);
      methodMap.set(method, mEntry);

      txRows.push({
        transactionId: o.transaction_id || o.trx_id || `TX-${o.id}`,
        orderId: o.id,
        customerId: o.buyer_id,
        customerName: o.buyer_name,
        paymentMethod: method,
        paymentAmount: round2(paidAmt > 0 ? paidAmt : totalAmt),
        totalOrderAmount: round2(totalAmt),
        advanceAmount: round2(advAmt),
        dueAmount: round2(Number(o.due_amount || 0)),
        paymentDate: toBstDateStr(o.payment_verified_at || o.created_at),
        paymentStatus: pStat,
        orderStatus: normalizeOrderStatus(o),
        senderNumber: o.sender_number || o.payment_sender_account || o.sender_phone || '—',
        verifiedBy: o.payment_verified_by || '—',
        verifiedAt: o.payment_verified_at || null,
        isCod: method === 'Cash on Delivery',
      });
    });

    const windowWithdrawals = snap.withdrawals.filter((w) =>
      inBstRange(w.paid_at || w.created_at, windowRange.startDate, windowRange.endDate)
    );
    const sellerPayout = round2(
      windowWithdrawals
        .filter((w) => w.status === 'completed' || w.status === 'approved')
        .reduce((s, w) => s + Number(w.amount || 0), 0)
    );

    data = {
      kpis: {
        totalPaymentCollected: totalCollected,
        totalAdvanceCollected,
        pendingAdvance,
        confirmedAdvance,
        totalCodCollection,
        sellerPayout,
        refundAmount: round2(refundAmount),
      },
      paymentMethods: Array.from(methodMap.entries()).map(([method, v]) => ({
        method,
        count: v.count,
        amount: v.amount,
      })),
      reports: {
        allTransactions: txRows,
        advancePayments: txRows.filter((t) => t.advanceAmount > 0 || t.paymentStatus.includes('advance')),
        codCollections: txRows.filter((t) => t.isCod),
        sellerSettlements: windowWithdrawals,
        refunds: txRows.filter((t) => (t.orderStatus === 'cancelled' || t.orderStatus === 'returned') && t.paymentAmount > 0),
        failedTransactions: txRows.filter((t) => t.paymentStatus === 'rejected'),
        pendingTransactions: txRows.filter((t) => t.paymentStatus === 'advance_pending' || t.paymentStatus === 'cod_pending'),
      },
      rows: txRows,
    };
  } else if (moduleKey === 'delivery-operations') {
    let totalShipments = 0;
    let deliveredShipments = 0;
    let pendingShipments = 0;
    let failedDeliveries = 0;
    let returnedOrders = 0;
    let deliveryTimeSumHours = 0;
    let deliveryTimeCount = 0;
    let deliveryChargeCollected = 0;

    const courierMap = new Map<string, { total: number; delivered: number; failed: number; returned: number; pending: number }>();
    const districtMap = new Map<string, { orders: number; sales: number }>();
    const deliveryTimeTrendMap = new Map<string, { totalHours: number; count: number }>();
    buckets.forEach((b) => deliveryTimeTrendMap.set(b, { totalHours: 0, count: 0 }));

    const rows: any[] = [];

    cur.windowOrders.forEach((o) => {
      if (isCancelledOrder(o)) return;
      totalShipments++;
      const courier = resolveCourierName(o);
      const district = String(o.buyer_district || 'Dhaka').trim() || 'Dhaka';
      const delivered = isDeliveredOrder(o);
      const failed = isFailedDeliveryOrder(o);
      const returned = isReturnedOrder(o);

      let deliveryStatus = 'pending';
      if (delivered) {
        deliveredShipments++;
        deliveryStatus = 'delivered';
      } else if (returned) {
        returnedOrders++;
        deliveryStatus = 'returned';
      } else if (failed) {
        failedDeliveries++;
        deliveryStatus = 'failed';
      } else {
        pendingShipments++;
        deliveryStatus = o.courier_dispatch?.courier_status || (normalizeOrderStatus(o) === 'shipped' ? 'in_transit' : 'pending');
      }

      const shipDateIso = o.courier_dispatch?.dispatched_at || o.status_history?.shipped_at || o.created_at;
      const delDateIso = o.status_history?.delivered_at || (delivered ? o.updated_at : '');

      if (delivered && shipDateIso && delDateIso) {
        const diffHrs = Math.max(
          1,
          (new Date(delDateIso).getTime() - new Date(shipDateIso).getTime()) / 3600000
        );
        if (Number.isFinite(diffHrs) && diffHrs < 24 * 60) {
          deliveryTimeSumHours += diffHrs;
          deliveryTimeCount++;
          const b = getBucketKey(delDateIso, useMonthly);
          const tmEntry = deliveryTimeTrendMap.get(b);
          if (tmEntry) {
            tmEntry.totalHours += diffHrs;
            tmEntry.count++;
          }
        }
      }

      const shippingCharge = Number(o.shipping_cost || 0);
      if (delivered || !isCancelledOrder(o)) {
        deliveryChargeCollected = round2(deliveryChargeCollected + shippingCharge);
      }

      const cEntry = courierMap.get(courier) || { total: 0, delivered: 0, failed: 0, returned: 0, pending: 0 };
      cEntry.total++;
      if (delivered) cEntry.delivered++;
      else if (failed) cEntry.failed++;
      else if (returned) cEntry.returned++;
      else cEntry.pending++;
      courierMap.set(courier, cEntry);

      const dEntry = districtMap.get(district) || { orders: 0, sales: 0 };
      dEntry.orders++;
      dEntry.sales = round2(dEntry.sales + Number(o.total_amount || 0));
      districtMap.set(district, dEntry);

      rows.push({
        orderId: o.id,
        courierName: courier,
        // Older orders may hold a generated test number, so show only real courier numbers.
        trackingCode: (o.courier_dispatch?.provider === 'paperfly' && o.courier_dispatch.tracking_id) || '—',
        district,
        shipmentDate: toBstDateStr(shipDateIso),
        deliveryDate: delDateIso ? toBstDateStr(delDateIso) : 'Pending',
        deliveryStatus,
        deliveryCharge: round2(shippingCharge),
      });
    });

    const avgDeliveryHours = deliveryTimeCount > 0 ? round2(deliveryTimeSumHours / deliveryTimeCount) : 0;
    const finishedCount = deliveredShipments + failedDeliveries + returnedOrders;
    const deliverySuccessRate = finishedCount > 0 ? round2((deliveredShipments / finishedCount) * 100) : 0;
    const deliveryFailureRate = finishedCount > 0 ? round2((failedDeliveries / finishedCount) * 100) : 0;
    const rtoRate = totalShipments > 0 ? round2((returnedOrders / totalShipments) * 100) : 0;

    data = {
      kpis: {
        totalShipments,
        deliveredShipments,
        pendingShipments,
        failedDeliveries,
        returnedOrders,
        averageDeliveryHours: avgDeliveryHours,
      },
      metrics: {
        deliverySuccessRate,
        deliveryFailureRate,
        rtoRate,
        deliveryChargeCollected,
      },
      charts: {
        statusBreakdown: [
          { name: 'Delivered', value: deliveredShipments },
          { name: 'Pending / In Transit', value: pendingShipments },
          { name: 'Failed', value: failedDeliveries },
          { name: 'Returned (RTO)', value: returnedOrders },
        ],
        courierPerformance: Array.from(courierMap.entries()).map(([name, v]) => ({
          name,
          total: v.total,
          delivered: v.delivered,
          failed: v.failed,
          returned: v.returned,
        })),
        districtSales: Array.from(districtMap.entries())
          .sort((a, b) => b[1].sales - a[1].sales)
          .slice(0, 12)
          .map(([district, v]) => ({ district, orders: v.orders, sales: v.sales })),
        deliveryTimeTrend: Array.from(deliveryTimeTrendMap.entries()).map(([label, v]) => ({
          label,
          avgHours: v.count > 0 ? round2(v.totalHours / v.count) : 0,
        })),
      },
      rows,
    };
  } else if (moduleKey === 'marketing-traffic') {
    const windowEvents = snap.events.filter((e) =>
      inBstRange(e.created_at, windowRange.startDate, windowRange.endDate)
    );
    const prevEvents = snap.events.filter((e) =>
      inBstRange(e.created_at, windowRange.prevStartDate, windowRange.prevEndDate)
    );

    const pageViews = windowEvents.filter((e) => e.event_type === 'page_view').length;
    const productViews = windowEvents.filter((e) => e.event_type === 'product_view').length;
    const checkoutStarts = windowEvents.filter((e) => e.event_type === 'checkout_start').length;
    const uniqueSessions = new Set(windowEvents.map((e) => e.session_id).filter(Boolean)).size;
    const totalViews = pageViews + productViews;
    const prevTotalViews = prevEvents.filter(
      (e) => e.event_type === 'page_view' || e.event_type === 'product_view'
    ).length;

    const conversionRate =
      totalViews > 0 ? round2((cur.totalOrders / totalViews) * 100) : 0;

    // Traffic Trend by Date
    const trafficMap = new Map<string, { pageViews: number; productViews: number; orders: number }>();
    buckets.forEach((b) => trafficMap.set(b, { pageViews: 0, productViews: 0, orders: 0 }));
    const sourceMap = new Map<string, number>([
      ['direct', 0],
      ['search', 0],
      ['social', 0],
      ['referral', 0],
      ['campaign', 0],
    ]);
    const deviceMap = new Map<string, number>([
      ['desktop', 0],
      ['mobile', 0],
      ['tablet', 0],
    ]);

    windowEvents.forEach((ev) => {
      const b = getBucketKey(ev.created_at, useMonthly);
      const tRow = trafficMap.get(b);
      if (tRow) {
        if (ev.event_type === 'page_view') tRow.pageViews++;
        if (ev.event_type === 'product_view') tRow.productViews++;
      }
      sourceMap.set(ev.referrer_source, (sourceMap.get(ev.referrer_source) || 0) + 1);
      deviceMap.set(ev.device_type, (deviceMap.get(ev.device_type) || 0) + 1);
    });
    cur.windowOrders.forEach((o) => {
      const b = getBucketKey(o.created_at, useMonthly);
      const tRow = trafficMap.get(b);
      if (tRow) tRow.orders++;
    });

    // Real Coupon & Special Offer ROI
    const couponOrders = cur.windowOrders.filter((o) => Boolean(o.coupon_code) && !isCancelledOrder(o));
    const totalCouponDiscounts = round2(
      couponOrders.reduce((s, o) => s + Number(o.applied_discount ?? o.coupon_discount ?? 0), 0)
    );
    const couponRevenue = round2(
      couponOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0)
    );

    const { offerProducts, activeOfferCount } = getAllSpecialOffersCountAndProducts(snap.products);
    const couponRows = snap.coupons.map((c) => {
      const matchingOrders = couponOrders.filter(
        (o) => String(o.coupon_code || '').toUpperCase() === String(c.code || '').toUpperCase()
      );
      return {
        code: c.code,
        strategy: c.intention_strategy || 'Manual Usage',
        discountType: c.discount_type,
        value: c.value,
        fundedBy: c.funded_by || 'platform',
        timesUsedInPeriod: matchingOrders.length,
        totalTimesUsed: Number(c.times_used || 0),
        revenueGenerated: round2(matchingOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0)),
        discountCost: round2(
          matchingOrders.reduce((s, o) => s + Number(o.applied_discount ?? o.coupon_discount ?? 0), 0)
        ),
        status: c.status,
      };
    });

    const publishedBlogs = snap.blogs.filter((b) => b.status === 'published').length;
    const totalReviewsInPeriod = snap.reviews.filter((r) =>
      inBstRange(r.created_at, windowRange.startDate, windowRange.endDate)
    ).length;

    data = {
      kpis: {
        totalViews: buildDelta(totalViews, prevTotalViews),
        productViews,
        uniqueSessions,
        checkoutStarts,
        conversionRate,
        couponOrdersCount: couponOrders.length,
        totalCouponDiscounts,
        couponRevenue,
      },
      engagement: {
        activeCoupons: snap.coupons.filter((c) => c.status === 'active').length,
        activeSpecialOffers: activeOfferCount,
        specialOfferProducts: offerProducts.length,
        publishedBlogs,
        reviewsInPeriod: totalReviewsInPeriod,
      },
      charts: {
        trafficTrend: Array.from(trafficMap.entries()).map(([label, v]) => ({
          label,
          pageViews: v.pageViews,
          productViews: v.productViews,
          orders: v.orders,
        })),
        trafficSources: Array.from(sourceMap.entries()).map(([name, value]) => ({
          name: name.charAt(0).toUpperCase() + name.slice(1),
          value,
        })),
        deviceDistribution: Array.from(deviceMap.entries()).map(([name, value]) => ({
          name: name.charAt(0).toUpperCase() + name.slice(1),
          value,
        })),
        couponPerformance: couponRows
          .sort((a, b) => b.revenueGenerated - a.revenueGenerated)
          .slice(0, 8)
          .map((c) => ({ name: c.code, revenue: c.revenueGenerated, discount: c.discountCost })),
      },
      rows: couponRows,
    };
  }

  const payload = {
    success: true,
    moduleKey,
    window: windowRange,
    lastUpdated: getBstNowFormatted(),
    permissions: {
      canViewAnalytics: hasAnalyticsPermission(user),
      canViewFinancial,
    },
    data,
  };

  analyticsCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
  return payload;
}

export interface DashboardOverview {
  /** Real figures by dashboard card id; only the cards this user may see. */
  cards: Record<string, { count: number; amount?: number }>;
  /** Line charts by card id. changePercent is null when there is no earlier figure to compare with. */
  charts: Record<string, { total: number; changePercent: number | null; points: Array<{ label: string; value: number }> }>;
  alerts?: { pendingSellers: number; lowStockProducts: number };
}

const TOP_RATED_MIN_RATING = 4.8;

/** Figures for the admin dashboard. Without dates it covers all time; the charts always show recent periods. */
export async function getDashboardOverview(user: User, filters: { startDate?: string; endDate?: string } = {}): Promise<DashboardOverview> {
  const { users, sellers, customers, orders, products, reviews, events, commSettings, sellerById, productById } =
    await loadRawSnapshot();
  const isDate = (value?: string) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const filtered = isDate(filters.startDate) || isDate(filters.endDate);
  const start = isDate(filters.startDate) ? filters.startDate! : '0000-01-01';
  const end = isDate(filters.endDate) ? filters.endDate! : '9999-12-31';
  const inWindow = (date?: string | null) => !filtered || inBstRange(date, start, end);

  const saleValue = (o: Order) => resolveOrderFinancials(o, commSettings, sellerById, productById).grossTotal;
  const totalOf = (list: Order[]) => ({ count: list.length, amount: round2(list.reduce((sum, o) => sum + saleValue(o), 0)) });

  const windowSellers = sellers.filter((s) => inWindow(s.created_at));
  const windowProducts = products.filter((p) => inWindow(p.created_at));
  const windowOrders = orders.filter((o) => inWindow(o.created_at));
  const bySegment = (segment: string) =>
    windowOrders.filter((o) => resolveOrderSegment(o, sellerById, productById) === segment);
  const byStatus = (...statuses: string[]) => windowOrders.filter((o) => statuses.includes(normalizeOrderStatus(o)));
  const sellerType = (type: string) => windowSellers.filter((s) => normalizeSellerType(s) === type).length;
  const isOpen = (o: Order) => !isCancelledOrder(o) && !isReturnedOrder(o) && !isDeliveredOrder(o);
  const paymentStatus = (o: Order) => String(o.payment_status || '').toLowerCase();

  const ratings = new Map<string, number[]>();
  for (const review of reviews) {
    if (review.status === 'unpublished') continue;
    const sellerId = review.seller_id || productById.get(review.product_id)?.seller_id;
    if (sellerId) ratings.set(sellerId, [...(ratings.get(sellerId) || []), Number(review.rating || 0)]);
  }
  const topRated = windowSellers.filter((s) => {
    const list = ratings.get(s.id);
    return list && list.reduce((a, b) => a + b, 0) / list.length >= TOP_RATED_MIN_RATING;
  });

  const groups = (
    await database.prepare("SELECT created_at FROM feed_groups WHERE status = 'active' AND is_blocked = 0").all() as Array<{ created_at: string }>
  ).filter((g) => inWindow(g.created_at));
  const groupPosts = (
    await database
      .prepare("SELECT created_at FROM feed_posts WHERE group_id IS NOT NULL AND group_id != '' AND status = 'published'")
      .all() as Array<{ created_at: string }>
  ).filter((p) => inWindow(p.created_at));

  const pendingAdvance = windowOrders.filter((o) => isOpen(o) && o.requires_advance && paymentStatus(o) === 'advance_pending');
  const advancePaid = windowOrders.filter(
    (o) => isOpen(o) && (o.is_advance_paid || ['advance_verified', 'full_verified'].includes(paymentStatus(o)))
  );
  const waitingForStock = windowOrders.filter(
    (o) =>
      ['pending', 'confirmed'].includes(normalizeOrderStatus(o)) &&
      (o.items || []).some((item) => {
        const product = productById.get(item.product_id);
        return product && ['low_stock', 'out_of_stock'].includes(getInventoryHealthStatus(product));
      })
  );
  const advanceTotal = (list: Order[]) => ({
    count: list.length,
    amount: round2(list.reduce((sum, o) => sum + Number(o.advance_amount || 0), 0)),
  });

  const cards: DashboardOverview['cards'] = {
    total_customers: { count: customers.filter((c) => inWindow(c.created_at)).length },
    total_sellers: { count: windowSellers.length },
    total_retailers: { count: sellerType('Retailer') },
    total_wholesalers: { count: sellerType('Wholesaler') },
    total_importers: { count: sellerType('Importer') },
    active_sellers: { count: new Set(windowProducts.filter((p) => p.status === 'active').map((p) => p.seller_id)).size },
    verified_sellers: { count: windowSellers.filter((s) => s.seller_status === 'approved').length },
    top_rated_sellers: { count: topRated.length },
    live_products: { count: windowProducts.filter((p) => isProductPubliclyLive(p)).length },
    out_of_stock_products: { count: windowProducts.filter((p) => getInventoryHealthStatus(p) === 'out_of_stock').length },
    total_orders: { count: windowOrders.length },
    wholesale_orders: { count: bySegment('wholesale').length },
    importer_orders: { count: bySegment('import').length },
    total_revenue: totalOf(windowOrders),
    direct_sales: totalOf(bySegment('retail')),
    total_groups: { count: groups.length },
    group_posts: { count: groupPosts.length },
    pending_advance: advanceTotal(pendingAdvance),
    advance_paid: advanceTotal(advancePaid),
    hold_low_stock: { count: waitingForStock.length },
    processing: totalOf(byStatus('processing', 'packing', 'import_processing')),
    shipped: totalOf(byStatus('shipped', 'ready_for_shipment', 'awaiting_bangladesh_shipment', 'ready_for_bangladesh_delivery')),
    delivered: totalOf(windowOrders.filter(isDeliveredOrder)),
    cancelled_orders: { count: windowOrders.filter(isCancelledOrder).length },
    returns_refunds: { count: windowOrders.filter((o) => isReturnedOrder(o) || paymentStatus(o) === 'refunded').length },
  };

  // Charts: the last 7 days against the 7 before, and the last 6 months.
  const today = toBstDateStr(new Date());
  const days = Array.from({ length: 14 }, (_, i) => addDaysBst(today, i - 13));
  const [year, month] = today.split('-').map(Number);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(year, month - 6 + i, 1)).toISOString().slice(0, 7));
  const label = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
  const change = (current: number, previous: number) =>
    previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;
  const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));

  const daily = (valueOn: (day: string) => number) => {
    const values = days.map(valueOn);
    const total = sum(values.slice(7));
    return {
      total,
      changePercent: change(total, sum(values.slice(0, 7))),
      points: days.slice(7).map((day, i) => ({ label: label(day, { weekday: 'short' }), value: values[i + 7] })),
    };
  };
  const monthly = (valueIn: (monthKey: string) => number) => {
    const values = months.map(valueIn);
    return {
      total: values[5],
      changePercent: change(values[5], values[4]),
      points: months.map((key, i) => ({ label: label(`${key}-01`, { month: 'short' }), value: values[i] })),
    };
  };
  const views = events.filter((e) => e.event_type === 'page_view' || e.event_type === 'product_view');
  const members = users.filter((u) => u.role === 'buyer' || u.role === 'seller');

  const charts: DashboardOverview['charts'] = {
    chart_daily_sales: daily((day) => sum(orders.filter((o) => toBstDateStr(o.created_at) === day).map(saleValue))),
    chart_monthly_revenue: monthly((key) => sum(orders.filter((o) => toBstMonthStr(o.created_at) === key).map(saleValue))),
    chart_user_growth: monthly((key) => members.filter((u) => toBstMonthStr(u.created_at) <= key).length),
    chart_platform_activity: daily((day) => views.filter((e) => toBstDateStr(e.created_at) === day).length),
  };

  const permitted = <T>(items: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(items).filter(([cardId]) => hasOverviewCardPermission(user, cardId)));

  return {
    cards: permitted(cards),
    charts: permitted(charts),
    ...(hasOverviewCardPermission(user, 'realtime_alerts')
      ? {
          alerts: {
            pendingSellers: sellers.filter((s) => s.seller_status === 'pending').length,
            lowStockProducts: products.filter((p) => isProductLowStock(p)).length,
          },
        }
      : {}),
  };
}
