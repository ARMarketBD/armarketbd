import crypto from 'crypto';
import { database } from '../../database/drizzle';
import { db, getAllReviews, Order, Product, Review, User } from '../Repositories/db';
import { hasModuleActionPermission, isFullAdminSubject } from '../../src/utils/rbacCatalog';

export type LevelTierKey = 'unqualified' | 'bronze' | 'silver' | 'gold';
export type QualifiedLevelTierKey = 'bronze' | 'silver' | 'gold';
export type LevelRoleScope = 'seller' | 'customer';
export type LevelChangeType = 'auto_upgrade' | 'auto_downgrade' | 'manual_change';

export const LEVEL_PERMISSIONS = [
  { key: 'level:view_dashboard', label: 'View Level Dashboard' },
  { key: 'level:view_seller', label: 'View Seller Level' },
  { key: 'level:manage_seller_requirements', label: 'Manage Seller Level Requirements' },
  { key: 'level:manage_customer_requirements', label: 'Manage Customer Level Requirements' },
  { key: 'level:manage_badges', label: 'Manage Badge Assets' },
  { key: 'level:manual_seller_change', label: 'Manual Seller Level Change' },
  { key: 'level:manual_customer_change', label: 'Manual Customer Level Change' },
  { key: 'level:view_history', label: 'View Level History' },
  { key: 'level:view_reports', label: 'View Level Reports' },
  { key: 'level:manage_grace_period', label: 'Manage Grace Period' },
] as const;

export type LevelPermissionKey = (typeof LEVEL_PERMISSIONS)[number]['key'];

export const DEFAULT_SELLER_BADGES: Record<QualifiedLevelTierKey, string> = {
  bronze: '/assets/badges/seller-bronze.jfif',
  silver: '/assets/badges/seller-silver.jfif',
  gold: '/assets/badges/seller-gold.jfif',
};

export interface SellerTierRequirements {
  minCompletedOrders: number;
  minCompletionRate: number;
  minAverageRating: number;
  minAccountAgeDays: number;
}

export interface SellerLevelConfig {
  bronze: SellerTierRequirements;
  silver: SellerTierRequirements;
  gold: SellerTierRequirements;
  grace_period_days: number;
  badges: Record<QualifiedLevelTierKey, string>;
}

export interface CustomerTierRequirements {
  minCompletedOrders: number;
  minTotalPurchase: number;
}

export interface CustomerLevelConfig {
  bronze: CustomerTierRequirements;
  silver: CustomerTierRequirements;
  gold: CustomerTierRequirements;
  grace_period_days: number;
}

export interface SellerMetricsSnapshot {
  completedOrders: number;
  cancelledOrReturnedOrders: number;
  totalFinishedOrders: number;
  completionRate: number;
  averageRating: number;
  reviewsCount: number;
  accountAgeDays: number;
}

export interface CustomerMetricsSnapshot {
  completedOrders: number;
  totalPurchaseSubtotal: number;
}

export interface UserLevelStateRecord {
  user_id: string;
  role_scope: LevelRoleScope;
  current_level: LevelTierKey;
  eligible_level: LevelTierKey;
  is_manual_override: boolean;
  manual_reason?: string;
  grace_started_at?: string | null;
  grace_expires_at?: string | null;
  metrics: SellerMetricsSnapshot | CustomerMetricsSnapshot;
  last_evaluated_at: string;
  updated_at: string;
}

export interface LevelHistoryRecord {
  id: string;
  user_id: string;
  user_name: string;
  user_role: LevelRoleScope;
  previous_level: LevelTierKey;
  new_level: LevelTierKey;
  change_type: LevelChangeType;
  reason: string;
  changed_by_id: string;
  changed_by_name: string;
  created_at: string;
}

export interface PublicSellerLevelInfo {
  level: LevelTierKey;
  label: string;
  badgeUrl: string | null;
}

export const TIER_RANK: Record<LevelTierKey, number> = {
  unqualified: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
};

export function getLevelDisplayLabel(
  roleScope: LevelRoleScope,
  tier: LevelTierKey
): string {
  const roleTitle = roleScope === 'seller' ? 'Seller' : 'Customer';
  if (tier === 'bronze') return `Bronze ${roleTitle}`;
  if (tier === 'silver') return `Silver ${roleTitle}`;
  if (tier === 'gold') return `Gold ${roleTitle}`;
  return 'Bronze – Not Qualified';
}

export function getDefaultSellerLevelConfig(): SellerLevelConfig {
  return {
    bronze: {
      minCompletedOrders: 5,
      minCompletionRate: 80,
      minAverageRating: 0,
      minAccountAgeDays: 15,
    },
    silver: {
      minCompletedOrders: 30,
      minCompletionRate: 90,
      minAverageRating: 4.2,
      minAccountAgeDays: 60,
    },
    gold: {
      minCompletedOrders: 100,
      minCompletionRate: 95,
      minAverageRating: 4.7,
      minAccountAgeDays: 120,
    },
    grace_period_days: 30,
    badges: { ...DEFAULT_SELLER_BADGES },
  };
}

export function getDefaultCustomerLevelConfig(): CustomerLevelConfig {
  return {
    bronze: {
      minCompletedOrders: 2,
      minTotalPurchase: 1000,
    },
    silver: {
      minCompletedOrders: 8,
      minTotalPurchase: 5000,
    },
    gold: {
      minCompletedOrders: 20,
      minTotalPurchase: 20000,
    },
    grace_period_days: 30,
  };
}

export function hasLevelPermission(
  user: Partial<User> | null | undefined,
  permission: LevelPermissionKey
): boolean {
  if (!user || user.role !== 'admin') return false;
  if (isFullAdminSubject(user)) {
    return true;
  }
  const perms = Array.isArray(user.permissions)
    ? user.permissions.map((p) => String(p).toLowerCase().trim())
    : [];
  const meta = LEVEL_PERMISSIONS.find((p) => p.key === permission);
  const labelLower = meta ? meta.label.toLowerCase() : '';
  if (perms.includes(permission.toLowerCase()) || (labelLower ? perms.includes(labelLower) : false)) {
    return true;
  }

  // Granular Level Management module actions
  const hasUnifiedView =
    perms.includes('module:level-management:view') ||
    perms.includes('module:level-management:edit') ||
    perms.includes('module:level-management:create') ||
    perms.includes('module:level-management:delete');
  const hasUnifiedEdit =
    perms.includes('module:level-management:edit') ||
    perms.includes('module:level-management:create');

  if (
    permission === 'level:view_dashboard' ||
    permission === 'level:view_seller' ||
    permission === 'level:view_history' ||
    permission === 'level:view_reports'
  ) {
    return hasUnifiedView;
  }
  return hasUnifiedEdit;
}

export function canSeeLevelMenu(user: Partial<User> | null | undefined): boolean {
  if (!user || user.role !== 'admin') return false;
  if (isFullAdminSubject(user)) {
    return true;
  }
  return (
    hasModuleActionPermission(user, 'level-management', 'view') ||
    LEVEL_PERMISSIONS.some((p) => hasLevelPermission(user, p.key))
  );
}

export function getUserLevelPermissionsMap(
  user: Partial<User> | null | undefined
): Record<LevelPermissionKey, boolean> {
  const result = {} as Record<LevelPermissionKey, boolean>;
  for (const p of LEVEL_PERMISSIONS) {
    result[p.key] = hasLevelPermission(user, p.key);
  }
  return result;
}

function normalizeSellerConfig(raw: any): SellerLevelConfig {
  const def = getDefaultSellerLevelConfig();
  const sanitizeTier = (
    input: any,
    fallback: SellerTierRequirements
  ): SellerTierRequirements => ({
    minCompletedOrders: Math.max(0, Math.round(Number(input?.minCompletedOrders ?? fallback.minCompletedOrders))),
    minCompletionRate: Math.min(100, Math.max(0, Number(input?.minCompletionRate ?? fallback.minCompletionRate))),
    minAverageRating: Math.min(5, Math.max(0, Number(input?.minAverageRating ?? fallback.minAverageRating))),
    minAccountAgeDays: Math.max(0, Math.round(Number(input?.minAccountAgeDays ?? fallback.minAccountAgeDays))),
  });

  const cleanBadge = (val: any, fallback: string) => {
    const s = String(val || '').trim();
    if (!s || s.startsWith('javascript:') || s.startsWith('data:')) return fallback;
    return s;
  };

  return {
    bronze: sanitizeTier(raw?.bronze, def.bronze),
    silver: sanitizeTier(raw?.silver, def.silver),
    gold: sanitizeTier(raw?.gold, def.gold),
    grace_period_days: Math.max(1, Math.min(365, Math.round(Number(raw?.grace_period_days ?? def.grace_period_days)))),
    badges: {
      bronze: cleanBadge(raw?.badges?.bronze, def.badges.bronze),
      silver: cleanBadge(raw?.badges?.silver, def.badges.silver),
      gold: cleanBadge(raw?.badges?.gold, def.badges.gold),
    },
  };
}

function normalizeCustomerConfig(raw: any): CustomerLevelConfig {
  const def = getDefaultCustomerLevelConfig();
  const sanitizeTier = (
    input: any,
    fallback: CustomerTierRequirements
  ): CustomerTierRequirements => ({
    minCompletedOrders: Math.max(0, Math.round(Number(input?.minCompletedOrders ?? fallback.minCompletedOrders))),
    minTotalPurchase: Math.max(0, Math.round(Number(input?.minTotalPurchase ?? fallback.minTotalPurchase))),
  });

  return {
    bronze: sanitizeTier(raw?.bronze, def.bronze),
    silver: sanitizeTier(raw?.silver, def.silver),
    gold: sanitizeTier(raw?.gold, def.gold),
    grace_period_days: Math.max(1, Math.min(365, Math.round(Number(raw?.grace_period_days ?? def.grace_period_days)))),
  };
}

export async function getLevelConfigs(): Promise<{
  seller: SellerLevelConfig;
  customer: CustomerLevelConfig;
}> {
  const rows = await database
    .prepare('SELECT id, config_json FROM level_configs WHERE id IN (?, ?)')
    .all('seller', 'customer') as Array<{ id: string; config_json: string }>;

  let sellerCfg = getDefaultSellerLevelConfig();
  let customerCfg = getDefaultCustomerLevelConfig();

  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.config_json);
      if (row.id === 'seller') sellerCfg = normalizeSellerConfig(parsed);
      if (row.id === 'customer') customerCfg = normalizeCustomerConfig(parsed);
    } catch {
      // Fall back to default
    }
  }

  return { seller: sellerCfg, customer: customerCfg };
}

async function saveLevelConfig(
  id: LevelRoleScope,
  config: SellerLevelConfig | CustomerLevelConfig,
  updatedBy?: string
) {
  const now = new Date().toISOString();
  await database
    .prepare(
      `INSERT INTO level_configs (id, config_json, updated_by, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         config_json = excluded.config_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    )
    .run(id, JSON.stringify(config), updatedBy || 'system', now);
}

export async function updateSellerLevelRequirements(
  input: Partial<Pick<SellerLevelConfig, 'bronze' | 'silver' | 'gold'>>,
  updatedBy?: string
): Promise<SellerLevelConfig> {
  const current = (await getLevelConfigs()).seller;
  const next = normalizeSellerConfig({
    ...current,
    ...(input.bronze ? { bronze: input.bronze } : {}),
    ...(input.silver ? { silver: input.silver } : {}),
    ...(input.gold ? { gold: input.gold } : {}),
  });
  await saveLevelConfig('seller', next, updatedBy);
  await evaluateAllLevels();
  return next;
}

export async function updateCustomerLevelRequirements(
  input: Partial<Pick<CustomerLevelConfig, 'bronze' | 'silver' | 'gold'>>,
  updatedBy?: string
): Promise<CustomerLevelConfig> {
  const current = (await getLevelConfigs()).customer;
  const next = normalizeCustomerConfig({
    ...current,
    ...(input.bronze ? { bronze: input.bronze } : {}),
    ...(input.silver ? { silver: input.silver } : {}),
    ...(input.gold ? { gold: input.gold } : {}),
  });
  await saveLevelConfig('customer', next, updatedBy);
  await evaluateAllLevels();
  return next;
}

export async function updateGracePeriodConfig(
  roleScope: LevelRoleScope,
  days: number,
  updatedBy?: string
): Promise<number> {
  const cleanDays = Math.max(1, Math.min(365, Math.round(Number(days))));
  const configs = await getLevelConfigs();
  if (roleScope === 'seller') {
    const next = normalizeSellerConfig({ ...configs.seller, grace_period_days: cleanDays });
    await saveLevelConfig('seller', next, updatedBy);
    return next.grace_period_days;
  } else {
    const next = normalizeCustomerConfig({ ...configs.customer, grace_period_days: cleanDays });
    await saveLevelConfig('customer', next, updatedBy);
    return next.grace_period_days;
  }
}

export async function updateSellerBadgeAsset(
  tier: QualifiedLevelTierKey,
  badgeUrl: string,
  updatedBy?: string
): Promise<SellerLevelConfig> {
  const current = (await getLevelConfigs()).seller;
  const next = normalizeSellerConfig({
    ...current,
    badges: {
      ...current.badges,
      [tier]: badgeUrl,
    },
  });
  await saveLevelConfig('seller', next, updatedBy);
  return next;
}

function classifyOrderOutcome(order: Order): 'completed' | 'excluded' | 'in_progress' {
  const st = String(order.status || '').trim().toLowerCase();
  const ivr = String((order as any).ivr_status || '').trim().toLowerCase();
  const courierSt = String((order as any).courier_dispatch?.courier_status || '')
    .trim()
    .toLowerCase();
  const paymentSt = String(order.payment_status || '').trim().toLowerCase();

  if (
    st === 'cancelled' ||
    st === 'canceled' ||
    st === 'rejected' ||
    st === 'returned' ||
    st === 'rto' ||
    st === 'refunded' ||
    ivr === 'cancelled' ||
    courierSt === 'cancelled' ||
    paymentSt === 'refunded'
  ) {
    return 'excluded';
  }

  if (st === 'delivered' || st === 'completed') {
    return 'completed';
  }

  return 'in_progress';
}

function computeOrderProductSubtotal(order: Order): number {
  const items = Array.isArray(order.items) ? order.items : [];
  let rawSubtotal = 0;
  if (items.length > 0) {
    rawSubtotal = items.reduce(
      (sum, item) => sum + Math.max(0, Number(item.price || 0)) * Math.max(1, Number(item.quantity || 1)),
      0
    );
  } else if (typeof order.sale_amount === 'number' && Number.isFinite(order.sale_amount)) {
    rawSubtotal = Math.max(0, order.sale_amount);
  } else {
    rawSubtotal = Math.max(
      0,
      Number(order.total_amount || 0) -
        Number(order.shipping_cost || 0) -
        Number(order.cod_fee || 0)
    );
  }

  const discount = Math.max(
    0,
    Number(order.applied_discount ?? order.coupon_discount ?? 0)
  );
  const refunded = Math.max(0, Number((order as any).refunded_amount || 0));
  return Math.max(0, Number((rawSubtotal - discount - refunded).toFixed(2)));
}

export function computeSellerMetrics(
  seller: User,
  allOrders: Order[],
  productsById: Map<string, Product>,
  allReviews: Review[],
  nowMs = Date.now()
): SellerMetricsSnapshot {
  const seenOrderIds = new Set<string>();
  let completedOrders = 0;
  let cancelledOrReturnedOrders = 0;

  for (const order of allOrders) {
    const orderId = String(order.id || '').trim();
    if (!orderId || seenOrderIds.has(orderId)) continue;

    const isDirectSeller = (order as any).seller_id === seller.id;
    const hasSellerItems =
      Array.isArray(order.items) &&
      order.items.some((item) => {
        if (item.seller_id === seller.id) return true;
        const prod = productsById.get(item.product_id);
        return prod?.seller_id === seller.id || (isDirectSeller && !item.seller_id);
      });

    if (!isDirectSeller && !hasSellerItems) continue;
    seenOrderIds.add(orderId);

    const outcome = classifyOrderOutcome(order);
    if (outcome === 'completed') completedOrders += 1;
    else if (outcome === 'excluded') cancelledOrReturnedOrders += 1;
  }

  const totalFinishedOrders = completedOrders + cancelledOrReturnedOrders;
  const completionRate =
    totalFinishedOrders > 0
      ? Number(((completedOrders / totalFinishedOrders) * 100).toFixed(1))
      : 0;

  const sellerReviews = allReviews.filter((rev) => {
    if (rev.status === 'unpublished') return false;
    if (rev.seller_id === seller.id) return true;
    const prod = productsById.get(rev.product_id);
    return prod?.seller_id === seller.id;
  });

  const reviewsCount = sellerReviews.length;
  const averageRating =
    reviewsCount > 0
      ? Number(
          (
            sellerReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
            reviewsCount
          ).toFixed(1)
        )
      : 0;

  const createdMs = Date.parse(seller.created_at || '');
  const accountAgeDays = Number.isFinite(createdMs)
    ? Math.max(0, Math.floor((nowMs - createdMs) / 86400000))
    : 0;

  return {
    completedOrders,
    cancelledOrReturnedOrders,
    totalFinishedOrders,
    completionRate,
    averageRating,
    reviewsCount,
    accountAgeDays,
  };
}

export function computeCustomerMetrics(
  customer: User,
  allOrders: Order[]
): CustomerMetricsSnapshot {
  const seenOrderIds = new Set<string>();
  let completedOrders = 0;
  let totalPurchaseSubtotal = 0;

  for (const order of allOrders) {
    const orderId = String(order.id || '').trim();
    if (!orderId || seenOrderIds.has(orderId)) continue;
    if (order.buyer_id !== customer.id) continue;

    seenOrderIds.add(orderId);

    if (classifyOrderOutcome(order) === 'completed') {
      completedOrders += 1;
      totalPurchaseSubtotal += computeOrderProductSubtotal(order);
    }
  }

  return {
    completedOrders,
    totalPurchaseSubtotal: Number(totalPurchaseSubtotal.toFixed(2)),
  };
}

function meetsSellerRequirements(
  metrics: SellerMetricsSnapshot,
  req: SellerTierRequirements
): boolean {
  return (
    metrics.completedOrders >= req.minCompletedOrders &&
    metrics.completionRate >= req.minCompletionRate &&
    metrics.averageRating >= req.minAverageRating &&
    metrics.accountAgeDays >= req.minAccountAgeDays
  );
}

function meetsCustomerRequirements(
  metrics: CustomerMetricsSnapshot,
  req: CustomerTierRequirements
): boolean {
  return (
    metrics.completedOrders >= req.minCompletedOrders &&
    metrics.totalPurchaseSubtotal >= req.minTotalPurchase
  );
}

export function determineEligibleSellerTier(
  metrics: SellerMetricsSnapshot,
  cfg: SellerLevelConfig
): LevelTierKey {
  if (
    meetsSellerRequirements(metrics, cfg.gold) &&
    meetsSellerRequirements(metrics, cfg.silver) &&
    meetsSellerRequirements(metrics, cfg.bronze)
  ) {
    return 'gold';
  }
  if (
    meetsSellerRequirements(metrics, cfg.silver) &&
    meetsSellerRequirements(metrics, cfg.bronze)
  ) {
    return 'silver';
  }
  if (meetsSellerRequirements(metrics, cfg.bronze)) {
    return 'bronze';
  }
  return 'unqualified';
}

export function determineEligibleCustomerTier(
  metrics: CustomerMetricsSnapshot,
  cfg: CustomerLevelConfig
): LevelTierKey {
  if (
    meetsCustomerRequirements(metrics, cfg.gold) &&
    meetsCustomerRequirements(metrics, cfg.silver) &&
    meetsCustomerRequirements(metrics, cfg.bronze)
  ) {
    return 'gold';
  }
  if (
    meetsCustomerRequirements(metrics, cfg.silver) &&
    meetsCustomerRequirements(metrics, cfg.bronze)
  ) {
    return 'silver';
  }
  if (meetsCustomerRequirements(metrics, cfg.bronze)) {
    return 'bronze';
  }
  return 'unqualified';
}

async function recordLevelHistory(entry: Omit<LevelHistoryRecord, 'id' | 'created_at'> & { created_at?: string }): Promise<LevelHistoryRecord> {
  if (entry.previous_level === entry.new_level) {
    throw new Error('Duplicate level transition cannot be recorded.');
  }

  // Prevent duplicate identical transition within 2 seconds (concurrency safeguard)
  const latest = await database
    .prepare(
      `SELECT previous_level, new_level, change_type, created_at
       FROM level_history
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(entry.user_id) as
    | { previous_level: string; new_level: string; change_type: string; created_at: string }
    | undefined;

  const createdAt = entry.created_at || new Date().toISOString();
  if (
    latest &&
    latest.previous_level === entry.previous_level &&
    latest.new_level === entry.new_level &&
    latest.change_type === entry.change_type &&
    Math.abs(Date.parse(createdAt) - Date.parse(latest.created_at)) < 2000
  ) {
    return {
      id: `lvl_hist_dup`,
      created_at: latest.created_at,
      ...entry,
    };
  }

  const record: LevelHistoryRecord = {
    id: `lvl_hist_${crypto.randomUUID().slice(0, 12)}`,
    user_id: entry.user_id,
    user_name: entry.user_name,
    user_role: entry.user_role,
    previous_level: entry.previous_level,
    new_level: entry.new_level,
    change_type: entry.change_type,
    reason: entry.reason,
    changed_by_id: entry.changed_by_id,
    changed_by_name: entry.changed_by_name,
    created_at: createdAt,
  };

  await database
    .prepare(
      `INSERT INTO level_history
       (id, user_id, user_name, user_role, previous_level, new_level, change_type, reason, changed_by_id, changed_by_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      record.id,
      record.user_id,
      record.user_name,
      record.user_role,
      record.previous_level,
      record.new_level,
      record.change_type,
      record.reason,
      record.changed_by_id,
      record.changed_by_name,
      record.created_at
    );

  return record;
}

async function getStoredStateRow(userId: string): Promise<{
  user_id: string;
  role_scope: LevelRoleScope;
  current_level: LevelTierKey;
  eligible_level: LevelTierKey;
  is_manual_override: number;
  manual_reason: string | null;
  grace_started_at: string | null;
  grace_expires_at: string | null;
  metrics_json: string | null;
  last_evaluated_at: string;
  updated_at: string;
} | undefined> {
  return await database
    .prepare('SELECT * FROM user_level_states WHERE user_id = ?')
    .get(userId) as any;
}

async function upsertStoredStateRow(state: {
  user_id: string;
  role_scope: LevelRoleScope;
  current_level: LevelTierKey;
  eligible_level: LevelTierKey;
  is_manual_override: boolean;
  manual_reason?: string | null;
  grace_started_at?: string | null;
  grace_expires_at?: string | null;
  metrics: SellerMetricsSnapshot | CustomerMetricsSnapshot;
  nowIso: string;
}) {
  await database
    .prepare(
      `INSERT INTO user_level_states
       (user_id, role_scope, current_level, eligible_level, is_manual_override, manual_reason, grace_started_at, grace_expires_at, metrics_json, last_evaluated_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         role_scope = excluded.role_scope,
         current_level = excluded.current_level,
         eligible_level = excluded.eligible_level,
         is_manual_override = excluded.is_manual_override,
         manual_reason = excluded.manual_reason,
         grace_started_at = excluded.grace_started_at,
         grace_expires_at = excluded.grace_expires_at,
         metrics_json = excluded.metrics_json,
         last_evaluated_at = excluded.last_evaluated_at,
         updated_at = excluded.updated_at`
    )
    .run(
      state.user_id,
      state.role_scope,
      state.current_level,
      state.eligible_level,
      state.is_manual_override ? 1 : 0,
      state.manual_reason || null,
      state.grace_started_at || null,
      state.grace_expires_at || null,
      JSON.stringify(state.metrics),
      state.nowIso,
      state.nowIso
    );
}

async function evaluateSingleUserWithContext(
  user: User,
  roleScope: LevelRoleScope,
  configs: { seller: SellerLevelConfig; customer: CustomerLevelConfig },
  allOrders: Order[],
  productsById: Map<string, Product>,
  allReviews: Review[],
  nowMs = Date.now()
): Promise<UserLevelStateRecord> {
  const nowIso = new Date(nowMs).toISOString();
  const existing = await getStoredStateRow(user.id);

  const metrics: SellerMetricsSnapshot | CustomerMetricsSnapshot =
    roleScope === 'seller'
      ? computeSellerMetrics(user, allOrders, productsById, allReviews, nowMs)
      : computeCustomerMetrics(user, allOrders);

  const eligibleLevel: LevelTierKey =
    roleScope === 'seller'
      ? determineEligibleSellerTier(metrics as SellerMetricsSnapshot, configs.seller)
      : determineEligibleCustomerTier(metrics as CustomerMetricsSnapshot, configs.customer);

  const graceDays =
    roleScope === 'seller'
      ? configs.seller.grace_period_days
      : configs.customer.grace_period_days;

  let currentLevel: LevelTierKey = (existing?.current_level as LevelTierKey) || 'unqualified';
  let isManualOverride = Boolean(existing?.is_manual_override);
  let manualReason = existing?.manual_reason || null;
  let graceStartedAt = existing?.grace_started_at || null;
  let graceExpiresAt = existing?.grace_expires_at || null;

  const currentRank = TIER_RANK[currentLevel] ?? 0;
  const eligibleRank = TIER_RANK[eligibleLevel] ?? 0;
  const displayName = roleScope === 'seller' ? user.store_name || user.name : user.name;

  if (eligibleRank > currentRank) {
    // Automatic level upgrade
    const previousLevel = currentLevel;
    currentLevel = eligibleLevel;
    isManualOverride = false;
    manualReason = null;
    graceStartedAt = null;
    graceExpiresAt = null;

    await recordLevelHistory({
      user_id: user.id,
      user_name: displayName,
      user_role: roleScope,
      previous_level: previousLevel,
      new_level: currentLevel,
      change_type: 'auto_upgrade',
      reason: `Automatically upgraded to ${getLevelDisplayLabel(roleScope, currentLevel)} upon meeting all tier requirements.`,
      changed_by_id: 'system',
      changed_by_name: 'Automated Level Engine',
      created_at: nowIso,
    });

    try {
      await db.addUserNotification(
        user.id,
        `Congratulations! Your account has been upgraded to ${getLevelDisplayLabel(roleScope, currentLevel)}.`,
        'success',
        `Level Upgraded: ${getLevelDisplayLabel(roleScope, currentLevel)}`
      );
    } catch {
      // Notification failure should never abort level evaluation
    }
  } else if (eligibleRank === currentRank) {
    // Performance matches or recovered
    graceStartedAt = null;
    graceExpiresAt = null;
  } else if (!isManualOverride && eligibleRank < currentRank) {
    // Below current tier thresholds -> start or check grace period
    if (!graceStartedAt || !graceExpiresAt) {
      graceStartedAt = nowIso;
      graceExpiresAt = new Date(nowMs + graceDays * 86400000).toISOString();
    } else if (nowMs >= Date.parse(graceExpiresAt)) {
      // Grace period expired -> perform automatic downgrade
      const previousLevel = currentLevel;
      currentLevel = eligibleLevel;
      graceStartedAt = null;
      graceExpiresAt = null;

      await recordLevelHistory({
        user_id: user.id,
        user_name: displayName,
        user_role: roleScope,
        previous_level: previousLevel,
        new_level: currentLevel,
        change_type: 'auto_downgrade',
        reason: `Automatic downgrade after ${graceDays}-day grace period elapsed without meeting ${getLevelDisplayLabel(roleScope, previousLevel)} criteria.`,
        changed_by_id: 'system',
        changed_by_name: 'Automated Level Engine',
        created_at: nowIso,
      });

      try {
        await db.addUserNotification(
          user.id,
          `Your account level changed from ${getLevelDisplayLabel(roleScope, previousLevel)} to ${getLevelDisplayLabel(roleScope, currentLevel)} after the ${graceDays}-day grace period.`,
          'warning',
          'Level Status Updated'
        );
      } catch {
        // Ignore notification error
      }
    }
  }

  const serializedMetrics = JSON.stringify(metrics);
  const needsPersist =
    !existing ||
    existing.role_scope !== roleScope ||
    existing.current_level !== currentLevel ||
    existing.eligible_level !== eligibleLevel ||
    Boolean(existing.is_manual_override) !== isManualOverride ||
    (existing.manual_reason || null) !== (manualReason || null) ||
    (existing.grace_started_at || null) !== (graceStartedAt || null) ||
    (existing.grace_expires_at || null) !== (graceExpiresAt || null) ||
    (existing.metrics_json || null) !== serializedMetrics;

  if (needsPersist) {
    await upsertStoredStateRow({
      user_id: user.id,
      role_scope: roleScope,
      current_level: currentLevel,
      eligible_level: eligibleLevel,
      is_manual_override: isManualOverride,
      manual_reason: manualReason,
      grace_started_at: graceStartedAt,
      grace_expires_at: graceExpiresAt,
      metrics,
      nowIso,
    });
  }

  return {
    user_id: user.id,
    role_scope: roleScope,
    current_level: currentLevel,
    eligible_level: eligibleLevel,
    is_manual_override: isManualOverride,
    manual_reason: manualReason || undefined,
    grace_started_at: graceStartedAt,
    grace_expires_at: graceExpiresAt,
    metrics,
    last_evaluated_at: needsPersist ? nowIso : existing?.last_evaluated_at || nowIso,
    updated_at: needsPersist ? nowIso : existing?.updated_at || nowIso,
  };
}

export async function evaluateUserLevel(userId: string, nowMs = Date.now()): Promise<UserLevelStateRecord | null> {
  const user = await db.findUserById(userId);
  if (!user || (user.role !== 'seller' && user.role !== 'buyer')) return null;

  const roleScope: LevelRoleScope = user.role === 'seller' ? 'seller' : 'customer';
  const configs = await getLevelConfigs();
  const allOrders = db.getAllOrders();
  const allProducts = db.getAllProducts();
  const productsById = new Map(allProducts.map((p) => [p.id, p]));
  const allReviews = getAllReviews();

  return await evaluateSingleUserWithContext(
    user,
    roleScope,
    configs,
    allOrders,
    productsById,
    allReviews,
    nowMs
  );
}

export async function evaluateAllLevels(nowMs = Date.now()): Promise<{
  sellersEvaluated: number;
  customersEvaluated: number;
}> {
  const configs = await getLevelConfigs();
  const allUsers = db.getAllUsersSnapshot();
  const allOrders = db.getAllOrders();
  const allProducts = db.getAllProducts();
  const productsById = new Map(allProducts.map((p) => [p.id, p]));
  const allReviews = getAllReviews();

  let sellersEvaluated = 0;
  let customersEvaluated = 0;

  await database.transaction(async () => {
    for (const user of allUsers) {
      if (user.role === 'seller') {
        await evaluateSingleUserWithContext(
          user,
          'seller',
          configs,
          allOrders,
          productsById,
          allReviews,
          nowMs
        );
        sellersEvaluated += 1;
      } else if (user.role === 'buyer') {
        await evaluateSingleUserWithContext(
          user,
          'customer',
          configs,
          allOrders,
          productsById,
          allReviews,
          nowMs
        );
        customersEvaluated += 1;
      }
    }
  });

  return { sellersEvaluated, customersEvaluated };
}

export async function manualChangeUserLevel(params: {
  userId: string;
  roleScope: LevelRoleScope;
  newLevel: LevelTierKey;
  reason: string;
  adminUser: Partial<User>;
}): Promise<UserLevelStateRecord> {
  return database.transaction(async () => {
    const target = await db.findUserById(params.userId);
    if (!target) {
      throw Object.assign(new Error('Target user not found.'), { statusCode: 404 });
    }
    const expectedRole = params.roleScope === 'seller' ? 'seller' : 'buyer';
    if (target.role !== expectedRole) {
      throw Object.assign(new Error(`User is not a ${params.roleScope}.`), { statusCode: 400 });
    }
    if (!['unqualified', 'bronze', 'silver', 'gold'].includes(params.newLevel)) {
      throw Object.assign(new Error('Invalid level tier specified.'), { statusCode: 400 });
    }
    const cleanReason = String(params.reason || '').trim();
    if (cleanReason.length < 3) {
      throw Object.assign(new Error('A clear reason (at least 3 characters) is required for manual level changes.'), {
        statusCode: 400,
      });
    }

    // Ensure current evaluated snapshot exists
    const currentState = await evaluateUserLevel(target.id);
    const previousLevel: LevelTierKey = currentState?.current_level || 'unqualified';
    if (previousLevel === params.newLevel) {
      throw Object.assign(new Error(`Account is already at ${getLevelDisplayLabel(params.roleScope, params.newLevel)}.`), {
        statusCode: 400,
      });
    }

    const nowIso = new Date().toISOString();
    const adminName = params.adminUser.name || params.adminUser.email || 'Super Admin';
    const adminId = params.adminUser.id || 'admin';
    const displayName = params.roleScope === 'seller' ? target.store_name || target.name : target.name;

    const finalMetrics =
      currentState?.metrics ||
      (params.roleScope === 'seller'
        ? {
            completedOrders: 0,
            cancelledOrReturnedOrders: 0,
            totalFinishedOrders: 0,
            completionRate: 0,
            averageRating: 0,
            reviewsCount: 0,
            accountAgeDays: 0,
          }
        : { completedOrders: 0, totalPurchaseSubtotal: 0 });

    await upsertStoredStateRow({
      user_id: target.id,
      role_scope: params.roleScope,
      current_level: params.newLevel,
      eligible_level: currentState?.eligible_level || 'unqualified',
      is_manual_override: true,
      manual_reason: cleanReason,
      grace_started_at: null,
      grace_expires_at: null,
      metrics: finalMetrics,
      nowIso,
    });

    await recordLevelHistory({
      user_id: target.id,
      user_name: displayName,
      user_role: params.roleScope,
      previous_level: previousLevel,
      new_level: params.newLevel,
      change_type: 'manual_change',
      reason: cleanReason,
      changed_by_id: adminId,
      changed_by_name: adminName,
      created_at: nowIso,
    });

    try {
      await db.addUserNotification(
        target.id,
        `An administrator updated your account level from ${getLevelDisplayLabel(params.roleScope, previousLevel)} to ${getLevelDisplayLabel(params.roleScope, params.newLevel)}. Reason: ${cleanReason}`,
        'info',
        `Level Updated: ${getLevelDisplayLabel(params.roleScope, params.newLevel)}`
      );
    } catch {
      // Ignore notification failure
    }

    return {
      user_id: target.id,
      role_scope: params.roleScope,
      current_level: params.newLevel,
      eligible_level: currentState?.eligible_level || 'unqualified',
      is_manual_override: true,
      manual_reason: cleanReason,
      grace_started_at: null,
      grace_expires_at: null,
      metrics: finalMetrics,
      last_evaluated_at: nowIso,
      updated_at: nowIso,
    };
  });
}

export async function getPublicSellerLevelMap(): Promise<{
  sellerLevels: Record<string, PublicSellerLevelInfo>;
  badges: Record<QualifiedLevelTierKey, string>;
}> {
  await evaluateAllLevels();
  const configs = await getLevelConfigs();
  const sellerUsers = db.getAllUsersSnapshot().filter((u) => u.role === 'seller');
  const rows = await database
    .prepare("SELECT user_id, current_level FROM user_level_states WHERE role_scope = 'seller'")
    .all() as Array<{ user_id: string; current_level: LevelTierKey }>;

  const stateMap = new Map(rows.map((r) => [r.user_id, r.current_level]));
  const sellerLevels: Record<string, PublicSellerLevelInfo> = {};

  for (const s of sellerUsers) {
    const level: LevelTierKey = stateMap.get(s.id) || 'unqualified';
    const info: PublicSellerLevelInfo = {
      level,
      label: getLevelDisplayLabel('seller', level),
      badgeUrl:
        level === 'bronze' || level === 'silver' || level === 'gold'
          ? configs.seller.badges[level]
          : null,
    };
    sellerLevels[s.id] = info;
    if (s.shop_id) {
      sellerLevels[s.shop_id] = info;
    }
  }

  return {
    sellerLevels,
    badges: configs.seller.badges,
  };
}

export async function getPublicSellerLevelInfo(sellerId: string): Promise<PublicSellerLevelInfo> {
  const state = await evaluateUserLevel(sellerId);
  const configs = await getLevelConfigs();
  const level: LevelTierKey = state?.role_scope === 'seller' ? state.current_level : 'unqualified';
  return {
    level,
    label: getLevelDisplayLabel('seller', level),
    badgeUrl:
      level === 'bronze' || level === 'silver' || level === 'gold'
        ? configs.seller.badges[level]
        : null,
  };
}

function getNextTierKey(current: LevelTierKey): QualifiedLevelTierKey | null {
  if (current === 'unqualified') return 'bronze';
  if (current === 'bronze') return 'silver';
  if (current === 'silver') return 'gold';
  return null;
}

function computePct(current: number, target: number): number {
  if (target <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((current / target) * 100)));
}

export async function getSellerLevelProgress(sellerId: string) {
  const user = await db.findUserById(sellerId);
  if (!user || user.role !== 'seller') return null;

  const state = (await evaluateUserLevel(sellerId))!;
  const cfg = (await getLevelConfigs()).seller;
  const metrics = state.metrics as SellerMetricsSnapshot;
  const currentLevel = state.current_level;
  const nextTier = getNextTierKey(currentLevel);
  const targetTier: QualifiedLevelTierKey = nextTier || 'gold';
  const targetReq = cfg[targetTier];

  const completedOrdersPct = computePct(metrics.completedOrders, targetReq.minCompletedOrders);
  const completionRatePct = computePct(metrics.completionRate, targetReq.minCompletionRate);
  const ratingPct = computePct(metrics.averageRating, targetReq.minAverageRating);
  const accountAgePct = computePct(metrics.accountAgeDays, targetReq.minAccountAgeDays);

  const overallProgress = nextTier
    ? Math.round((completedOrdersPct + completionRatePct + ratingPct + accountAgePct) / 4)
    : 100;

  return {
    role_scope: 'seller' as const,
    current_level: currentLevel,
    current_level_label: getLevelDisplayLabel('seller', currentLevel),
    badge_url:
      currentLevel === 'bronze' || currentLevel === 'silver' || currentLevel === 'gold'
        ? cfg.badges[currentLevel]
        : null,
    next_level: nextTier,
    next_level_label: nextTier ? getLevelDisplayLabel('seller', nextTier) : 'Maximum Level Reached',
    next_badge_url: nextTier ? cfg.badges[nextTier] : cfg.badges.gold,
    overall_progress: overallProgress,
    eligible_level: state.eligible_level,
    eligible_level_label: getLevelDisplayLabel('seller', state.eligible_level),
    is_manual_override: state.is_manual_override,
    in_grace_period: Boolean(state.grace_started_at && state.grace_expires_at),
    grace_expires_at: state.grace_expires_at || null,
    grace_period_days: cfg.grace_period_days,
    // Private KYC details strictly for Seller's own dashboard
    kyc_verified: Boolean(user.is_verified),
    seller_status: user.seller_status || 'unverified',
    requirements: {
      completedOrders: {
        label: 'Completed Orders',
        current: metrics.completedOrders,
        target: targetReq.minCompletedOrders,
        percent: completedOrdersPct,
        completed: metrics.completedOrders >= targetReq.minCompletedOrders,
        remaining: Math.max(0, targetReq.minCompletedOrders - metrics.completedOrders),
      },
      completionRate: {
        label: 'Order Completion Rate',
        current: metrics.completionRate,
        target: targetReq.minCompletionRate,
        percent: completionRatePct,
        completed: metrics.completionRate >= targetReq.minCompletionRate,
        remaining: Math.max(0, Number((targetReq.minCompletionRate - metrics.completionRate).toFixed(1))),
      },
      averageRating: {
        label: 'Average Rating',
        current: metrics.averageRating,
        target: targetReq.minAverageRating,
        percent: ratingPct,
        completed: metrics.averageRating >= targetReq.minAverageRating,
        remaining: Math.max(0, Number((targetReq.minAverageRating - metrics.averageRating).toFixed(1))),
      },
      accountAgeDays: {
        label: 'Account Age (Days)',
        current: metrics.accountAgeDays,
        target: targetReq.minAccountAgeDays,
        percent: accountAgePct,
        completed: metrics.accountAgeDays >= targetReq.minAccountAgeDays,
        remaining: Math.max(0, targetReq.minAccountAgeDays - metrics.accountAgeDays),
      },
    },
    badges: cfg.badges,
  };
}

export async function getCustomerLevelProgress(customerId: string) {
  const user = await db.findUserById(customerId);
  if (!user || user.role !== 'buyer') return null;

  const state = (await evaluateUserLevel(customerId))!;
  const cfg = (await getLevelConfigs()).customer;
  const metrics = state.metrics as CustomerMetricsSnapshot;
  const currentLevel = state.current_level;
  const nextTier = getNextTierKey(currentLevel);
  const targetTier: QualifiedLevelTierKey = nextTier || 'gold';
  const targetReq = cfg[targetTier];

  const completedOrdersPct = computePct(metrics.completedOrders, targetReq.minCompletedOrders);
  const totalPurchasePct = computePct(metrics.totalPurchaseSubtotal, targetReq.minTotalPurchase);
  const overallProgress = nextTier ? Math.round((completedOrdersPct + totalPurchasePct) / 2) : 100;

  return {
    role_scope: 'customer' as const,
    current_level: currentLevel,
    current_level_label: getLevelDisplayLabel('customer', currentLevel),
    next_level: nextTier,
    next_level_label: nextTier ? getLevelDisplayLabel('customer', nextTier) : 'Maximum Level Reached',
    overall_progress: overallProgress,
    eligible_level: state.eligible_level,
    eligible_level_label: getLevelDisplayLabel('customer', state.eligible_level),
    is_manual_override: state.is_manual_override,
    in_grace_period: Boolean(state.grace_started_at && state.grace_expires_at),
    grace_expires_at: state.grace_expires_at || null,
    grace_period_days: cfg.grace_period_days,
    requirements: {
      completedOrders: {
        label: 'Completed Orders',
        current: metrics.completedOrders,
        target: targetReq.minCompletedOrders,
        percent: completedOrdersPct,
        completed: metrics.completedOrders >= targetReq.minCompletedOrders,
        remaining: Math.max(0, targetReq.minCompletedOrders - metrics.completedOrders),
      },
      totalPurchase: {
        label: 'Total Purchase (Subtotal)',
        current: metrics.totalPurchaseSubtotal,
        target: targetReq.minTotalPurchase,
        percent: totalPurchasePct,
        completed: metrics.totalPurchaseSubtotal >= targetReq.minTotalPurchase,
        remaining: Math.max(0, Math.round(targetReq.minTotalPurchase - metrics.totalPurchaseSubtotal)),
      },
    },
  };
}

export async function getCustomerOrderSummariesMap(customerIds: string[]): Promise<Map<
  string,
  {
    level: LevelTierKey;
    level_label: string;
    completed_orders: number;
    total_purchase: number;
  }
>> {
  const uniqueIds = Array.from(new Set(customerIds.filter(Boolean)));
  const configs = await getLevelConfigs();
  const allOrders = db.getAllOrders();
  const allProducts = db.getAllProducts();
  const productsById = new Map(allProducts.map((p) => [p.id, p]));
  const allReviews = getAllReviews();
  const allUsersById = new Map(db.getAllUsersSnapshot().map((u) => [u.id, u]));

  const map = new Map<
    string,
    {
      level: LevelTierKey;
      level_label: string;
      completed_orders: number;
      total_purchase: number;
    }
  >();

  for (const cid of uniqueIds) {
    const user = allUsersById.get(cid);
    if (!user || user.role !== 'buyer') continue;
    const state = await evaluateSingleUserWithContext(
      user,
      'customer',
      configs,
      allOrders,
      productsById,
      allReviews
    );
    const metrics = state.metrics as CustomerMetricsSnapshot;
    map.set(cid, {
      level: state.current_level,
      level_label: getLevelDisplayLabel('customer', state.current_level),
      completed_orders: metrics.completedOrders,
      total_purchase: metrics.totalPurchaseSubtotal,
    });
  }

  return map;
}

export async function getLevelHistory(filters?: {
  roleScope?: LevelRoleScope | 'all';
  changeType?: LevelChangeType | 'all';
  limit?: number;
}): Promise<LevelHistoryRecord[]> {
  const limit = Math.min(500, Math.max(1, Number(filters?.limit || 100)));
  const clauses: string[] = [];
  const params: any[] = [];

  if (filters?.roleScope && filters.roleScope !== 'all') {
    clauses.push('user_role = ?');
    params.push(filters.roleScope);
  }
  if (filters?.changeType && filters.changeType !== 'all') {
    clauses.push('change_type = ?');
    params.push(filters.changeType);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  return await database
    .prepare(`SELECT * FROM level_history ${whereSql} ORDER BY created_at DESC LIMIT ?`)
    .all(...params, limit) as unknown as LevelHistoryRecord[];
}

export async function getLevelHistoryPaginated(filters?: {
  roleScope?: LevelRoleScope | 'all';
  changeType?: LevelChangeType | 'all';
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{
  history: LevelHistoryRecord[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}> {
  const rawPage = Math.floor(Number(filters?.page || 1));
  const rawLimit = Math.floor(Number(filters?.limit || 25));
  const pageSize = Math.min(100, Math.max(1, Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 25));

  const clauses: string[] = [];
  const params: any[] = [];

  if (filters?.roleScope && filters.roleScope !== 'all') {
    clauses.push('user_role = ?');
    params.push(filters.roleScope);
  }
  if (filters?.changeType && filters.changeType !== 'all') {
    clauses.push('change_type = ?');
    params.push(filters.changeType);
  }

  const searchTerm = String(filters?.search || '').trim().toLowerCase();
  if (searchTerm) {
    const likePattern = `%${searchTerm}%`;
    clauses.push(
      '(LOWER(user_name) LIKE ? OR LOWER(reason) LIKE ? OR LOWER(changed_by_name) LIKE ? OR LOWER(previous_level) LIKE ? OR LOWER(new_level) LIKE ? OR LOWER(user_id) LIKE ?)'
    );
    params.push(likePattern, likePattern, likePattern, likePattern, likePattern, likePattern);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const countRow = await database
    .prepare(`SELECT COUNT(*) as total FROM level_history ${whereSql}`)
    .get(...params) as { total?: number } | undefined;
  const total = Math.max(0, Number(countRow?.total || 0));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1), totalPages);
  const offset = (page - 1) * pageSize;

  const history = await database
    .prepare(`SELECT * FROM level_history ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, offset) as unknown as LevelHistoryRecord[];

  return {
    history,
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

export async function getSellerLevelAdminData() {
  await evaluateAllLevels();
  const configs = await getLevelConfigs();
  const allUsers = db.getAllUsersSnapshot().filter((u) => u.role === 'seller');
  const states = await database
    .prepare("SELECT * FROM user_level_states WHERE role_scope = 'seller'")
    .all() as Array<any>;
  const stateMap = new Map(states.map((s) => [s.user_id, s]));

  const sellers = allUsers.map((s) => {
    const st = stateMap.get(s.id);
    const currentLevel: LevelTierKey = (st?.current_level as LevelTierKey) || 'unqualified';
    const eligibleLevel: LevelTierKey = (st?.eligible_level as LevelTierKey) || 'unqualified';
    let metrics: SellerMetricsSnapshot = {
      completedOrders: 0,
      cancelledOrReturnedOrders: 0,
      totalFinishedOrders: 0,
      completionRate: 0,
      averageRating: 0,
      reviewsCount: 0,
      accountAgeDays: 0,
    };
    if (st?.metrics_json) {
      try {
        metrics = JSON.parse(st.metrics_json);
      } catch {}
    }

    return {
      id: s.id,
      name: s.store_name || s.name,
      owner_name: s.name,
      shop_id: s.shop_id || '',
      business_type: s.business_type || 'Retailer',
      avatar: s.avatar || '',
      seller_status: s.seller_status || 'unverified',
      is_verified: Boolean(s.is_verified),
      current_level: currentLevel,
      current_level_label: getLevelDisplayLabel('seller', currentLevel),
      eligible_level: eligibleLevel,
      eligible_level_label: getLevelDisplayLabel('seller', eligibleLevel),
      badge_url:
        currentLevel === 'bronze' || currentLevel === 'silver' || currentLevel === 'gold'
          ? configs.seller.badges[currentLevel]
          : null,
      is_manual_override: Boolean(st?.is_manual_override),
      manual_reason: st?.manual_reason || null,
      in_grace_period: Boolean(st?.grace_started_at && st?.grace_expires_at),
      grace_expires_at: st?.grace_expires_at || null,
      metrics,
    };
  });

  return {
    config: configs.seller,
    sellers,
    history: await getLevelHistory({ roleScope: 'seller', limit: 100 }),
  };
}

export async function getCustomerLevelAdminData() {
  await evaluateAllLevels();
  const configs = await getLevelConfigs();
  const allUsers = db.getAllUsersSnapshot().filter((u) => u.role === 'buyer');
  const states = await database
    .prepare("SELECT * FROM user_level_states WHERE role_scope = 'customer'")
    .all() as Array<any>;
  const stateMap = new Map(states.map((s) => [s.user_id, s]));

  const customers = allUsers.map((c) => {
    const st = stateMap.get(c.id);
    const currentLevel: LevelTierKey = (st?.current_level as LevelTierKey) || 'unqualified';
    const eligibleLevel: LevelTierKey = (st?.eligible_level as LevelTierKey) || 'unqualified';
    let metrics: CustomerMetricsSnapshot = {
      completedOrders: 0,
      totalPurchaseSubtotal: 0,
    };
    if (st?.metrics_json) {
      try {
        metrics = JSON.parse(st.metrics_json);
      } catch {}
    }

    return {
      id: c.id,
      name: c.name,
      customer_id: c.customer_id || '',
      avatar: c.avatar || '',
      current_level: currentLevel,
      current_level_label: getLevelDisplayLabel('customer', currentLevel),
      eligible_level: eligibleLevel,
      eligible_level_label: getLevelDisplayLabel('customer', eligibleLevel),
      is_manual_override: Boolean(st?.is_manual_override),
      manual_reason: st?.manual_reason || null,
      in_grace_period: Boolean(st?.grace_started_at && st?.grace_expires_at),
      grace_expires_at: st?.grace_expires_at || null,
      metrics,
    };
  });

  return {
    config: configs.customer,
    customers,
    history: await getLevelHistory({ roleScope: 'customer', limit: 100 }),
  };
}

export async function getLevelOverviewData() {
  await evaluateAllLevels();
  const sellerData = await getSellerLevelAdminData();
  const customerData = await getCustomerLevelAdminData();
  const allHistory = await getLevelHistory({ roleScope: 'all', limit: 250 });

  const nowMs = Date.now();
  const thirtyDaysAgoMs = nowMs - 30 * 86400000;

  const sellerCounts = {
    unqualified: sellerData.sellers.filter((s) => s.current_level === 'unqualified').length,
    bronze: sellerData.sellers.filter((s) => s.current_level === 'bronze').length,
    silver: sellerData.sellers.filter((s) => s.current_level === 'silver').length,
    gold: sellerData.sellers.filter((s) => s.current_level === 'gold').length,
  };

  const customerCounts = {
    unqualified: customerData.customers.filter((c) => c.current_level === 'unqualified').length,
    bronze: customerData.customers.filter((c) => c.current_level === 'bronze').length,
    silver: customerData.customers.filter((c) => c.current_level === 'silver').length,
    gold: customerData.customers.filter((c) => c.current_level === 'gold').length,
  };

  const recentSellerUpgrades = allHistory.filter(
    (h) =>
      h.user_role === 'seller' &&
      h.change_type === 'auto_upgrade' &&
      Date.parse(h.created_at) >= thirtyDaysAgoMs
  );

  const recentCustomerUpgrades = allHistory.filter(
    (h) =>
      h.user_role === 'customer' &&
      h.change_type === 'auto_upgrade' &&
      Date.parse(h.created_at) >= thirtyDaysAgoMs
  );

  // Monthly upgrades chart (last 6 months YYYY-MM)
  const monthlyMap = new Map<string, { month: string; sellerUpgrades: number; customerUpgrades: number }>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(nowMs);
    d.setUTCMonth(d.getUTCMonth() - i);
    const key = d.toISOString().slice(0, 7);
    monthlyMap.set(key, { month: key, sellerUpgrades: 0, customerUpgrades: 0 });
  }
  for (const h of allHistory) {
    if (h.change_type !== 'auto_upgrade' && !(h.change_type === 'manual_change' && TIER_RANK[h.new_level] > TIER_RANK[h.previous_level])) {
      continue;
    }
    const key = String(h.created_at || '').slice(0, 7);
    const bucket = monthlyMap.get(key);
    if (bucket) {
      if (h.user_role === 'seller') bucket.sellerUpgrades += 1;
      else bucket.customerUpgrades += 1;
    }
  }

  const manualChanges = allHistory.filter((h) => h.change_type === 'manual_change');

  const eligibleNotUpgraded = [
    ...sellerData.sellers
      .filter((s) => TIER_RANK[s.eligible_level] > TIER_RANK[s.current_level])
      .map((s) => ({
        id: s.id,
        name: s.name,
        role_scope: 'seller' as const,
        current_level_label: s.current_level_label,
        eligible_level_label: s.eligible_level_label,
        reason: s.manual_reason || 'Manual override hold',
      })),
    ...customerData.customers
      .filter((c) => TIER_RANK[c.eligible_level] > TIER_RANK[c.current_level])
      .map((c) => ({
        id: c.id,
        name: c.name,
        role_scope: 'customer' as const,
        current_level_label: c.current_level_label,
        eligible_level_label: c.eligible_level_label,
        reason: c.manual_reason || 'Manual override hold',
      })),
  ];

  return {
    sellerAnalytics: {
      totalBronzeSellers: sellerCounts.bronze,
      totalSilverSellers: sellerCounts.silver,
      totalGoldSellers: sellerCounts.gold,
      totalUnqualifiedSellers: sellerCounts.unqualified,
      recentlyUpgradedSellers: recentSellerUpgrades.length,
    },
    customerAnalytics: {
      totalBronzeCustomers: customerCounts.bronze,
      totalSilverCustomers: customerCounts.silver,
      totalGoldCustomers: customerCounts.gold,
      totalUnqualifiedCustomers: customerCounts.unqualified,
      recentlyUpgradedCustomers: recentCustomerUpgrades.length,
    },
    reports: {
      levelDistribution: [
        { tier: 'Not Qualified', sellers: sellerCounts.unqualified, customers: customerCounts.unqualified },
        { tier: 'Bronze', sellers: sellerCounts.bronze, customers: customerCounts.bronze },
        { tier: 'Silver', sellers: sellerCounts.silver, customers: customerCounts.silver },
        { tier: 'Gold', sellers: sellerCounts.gold, customers: customerCounts.gold },
      ],
      monthlyUpgrades: Array.from(monthlyMap.values()),
      recentUpgrades: [...recentSellerUpgrades, ...recentCustomerUpgrades].slice(0, 20),
      manualChanges: manualChanges.slice(0, 50),
      eligibleNotUpgraded,
      levelHistory: allHistory.slice(0, 100),
    },
    badges: sellerData.config.badges,
    gracePeriod: {
      sellerDays: sellerData.config.grace_period_days,
      customerDays: customerData.config.grace_period_days,
    },
  };
}
