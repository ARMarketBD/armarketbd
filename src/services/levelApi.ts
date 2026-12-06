import { secureFetch } from './authApi';
import { LevelTierKey } from '../types/marketplace';

export type QualifiedLevelTierKey = 'bronze' | 'silver' | 'gold';
export type LevelRoleScope = 'seller' | 'customer';
export type LevelChangeType = 'auto_upgrade' | 'auto_downgrade' | 'manual_change';

export interface PublicSellerLevelInfo {
  level: LevelTierKey;
  label: string;
  badgeUrl: string | null;
}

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

export interface RequirementProgressItem {
  label: string;
  current: number;
  target: number;
  percent: number;
  completed: boolean;
  remaining: number;
}

export interface SellerLevelProgress {
  role_scope: 'seller';
  current_level: LevelTierKey;
  current_level_label: string;
  badge_url: string | null;
  next_level: QualifiedLevelTierKey | null;
  next_level_label: string;
  next_badge_url: string;
  overall_progress: number;
  eligible_level: LevelTierKey;
  eligible_level_label: string;
  is_manual_override: boolean;
  in_grace_period: boolean;
  grace_expires_at: string | null;
  grace_period_days: number;
  kyc_verified: boolean;
  seller_status: string;
  requirements: {
    completedOrders: RequirementProgressItem;
    completionRate: RequirementProgressItem;
    averageRating: RequirementProgressItem;
    accountAgeDays: RequirementProgressItem;
  };
  badges: Record<QualifiedLevelTierKey, string>;
}

export interface CustomerLevelProgress {
  role_scope: 'customer';
  current_level: LevelTierKey;
  current_level_label: string;
  next_level: QualifiedLevelTierKey | null;
  next_level_label: string;
  overall_progress: number;
  eligible_level: LevelTierKey;
  eligible_level_label: string;
  is_manual_override: boolean;
  in_grace_period: boolean;
  grace_expires_at: string | null;
  grace_period_days: number;
  requirements: {
    completedOrders: RequirementProgressItem;
    totalPurchase: RequirementProgressItem;
  };
}

export interface LevelHistoryItem {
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

export interface AdminSellerLevelRow {
  id: string;
  name: string;
  owner_name: string;
  shop_id: string;
  business_type: string;
  avatar: string;
  seller_status: string;
  is_verified: boolean;
  current_level: LevelTierKey;
  current_level_label: string;
  eligible_level: LevelTierKey;
  eligible_level_label: string;
  badge_url: string | null;
  is_manual_override: boolean;
  manual_reason: string | null;
  in_grace_period: boolean;
  grace_expires_at: string | null;
  metrics: {
    completedOrders: number;
    cancelledOrReturnedOrders: number;
    totalFinishedOrders: number;
    completionRate: number;
    averageRating: number;
    reviewsCount: number;
    accountAgeDays: number;
  };
}

export interface AdminCustomerLevelRow {
  id: string;
  name: string;
  customer_id: string;
  avatar: string;
  current_level: LevelTierKey;
  current_level_label: string;
  eligible_level: LevelTierKey;
  eligible_level_label: string;
  is_manual_override: boolean;
  manual_reason: string | null;
  in_grace_period: boolean;
  grace_expires_at: string | null;
  metrics: {
    completedOrders: number;
    totalPurchaseSubtotal: number;
  };
}

export interface LevelOverviewResponse {
  success: boolean;
  sellerAnalytics: {
    totalBronzeSellers: number;
    totalSilverSellers: number;
    totalGoldSellers: number;
    totalUnqualifiedSellers: number;
    recentlyUpgradedSellers: number;
  };
  customerAnalytics: {
    totalBronzeCustomers: number;
    totalSilverCustomers: number;
    totalGoldCustomers: number;
    totalUnqualifiedCustomers: number;
    recentlyUpgradedCustomers: number;
  };
  reports: {
    levelDistribution: Array<{ tier: string; sellers: number; customers: number }>;
    monthlyUpgrades: Array<{ month: string; sellerUpgrades: number; customerUpgrades: number }>;
    recentUpgrades: LevelHistoryItem[];
    manualChanges: LevelHistoryItem[];
    eligibleNotUpgraded: Array<{
      id: string;
      name: string;
      role_scope: LevelRoleScope;
      current_level_label: string;
      eligible_level_label: string;
      reason: string;
    }>;
    levelHistory: LevelHistoryItem[];
  };
  badges: Record<QualifiedLevelTierKey, string>;
  gracePeriod: {
    sellerDays: number;
    customerDays: number;
  };
  permissions: Record<string, boolean>;
}

export interface EmployeeAdminRecord {
  id: string;
  name: string;
  email: string;
  phone?: string;
  admin_type: 'super_admin' | 'general_admin' | 'employee';
  designation?: string;
  permissions: string[];
  created_at: string;
}

export interface PermissionCatalogItem {
  key: string;
  label: string;
  group: string;
}

// Shared public Seller Level cache so badges show instantly across all 12+ public locations
let cachedPublicSellerMap: Record<string, PublicSellerLevelInfo> = {};
let cachedBadges: Record<QualifiedLevelTierKey, string> = {
  bronze: '/assets/badges/seller-bronze.jfif',
  silver: '/assets/badges/seller-silver.jfif',
  gold: '/assets/badges/seller-gold.jfif',
};
let publicFetchPromise: Promise<Record<string, PublicSellerLevelInfo>> | null = null;
let lastPublicFetchMs = 0;

export function getDefaultBadgeUrl(level?: LevelTierKey | null): string | null {
  if (level === 'bronze' || level === 'silver' || level === 'gold') {
    return cachedBadges[level];
  }
  return null;
}

export function getCachedPublicSellerLevel(sellerId?: string | null): PublicSellerLevelInfo | null {
  if (!sellerId) return null;
  return cachedPublicSellerMap[sellerId] || null;
}

export async function fetchPublicSellerBadges(force = false): Promise<Record<string, PublicSellerLevelInfo>> {
  const now = Date.now();
  if (!force && now - lastPublicFetchMs < 15000 && Object.keys(cachedPublicSellerMap).length > 0) {
    return cachedPublicSellerMap;
  }
  if (!force && publicFetchPromise) {
    return publicFetchPromise;
  }
  publicFetchPromise = (async () => {
    try {
      const res = await fetch('/api/levels/public-badges');
      if (res.ok) {
        const data = await res.json();
        if (data?.success && data.sellerLevels) {
          cachedPublicSellerMap = data.sellerLevels;
          if (data.badges) {
            cachedBadges = data.badges;
          }
          lastPublicFetchMs = Date.now();
        }
      }
    } catch {
      // Keep existing cache on network error
    } finally {
      publicFetchPromise = null;
    }
    return cachedPublicSellerMap;
  })();
  return publicFetchPromise;
}

export function invalidatePublicSellerBadgesCache() {
  lastPublicFetchMs = 0;
  publicFetchPromise = null;
}

export const levelApi = {
  // Seller & Customer private progress endpoints
  async getSellerProgress(): Promise<{ success: boolean; progress?: SellerLevelProgress }> {
    const res = await secureFetch('/api/seller/level-progress');
    return res.json();
  },

  async getCustomerProgress(): Promise<{ success: boolean; progress?: CustomerLevelProgress }> {
    const res = await secureFetch('/api/user/level-progress');
    return res.json();
  },

  // Admin Level Management endpoints
  async getAdminPermissions(): Promise<{
    success: boolean;
    canSeeMenu: boolean;
    permissions: Record<string, boolean>;
    definitions: Array<{ key: string; label: string }>;
  }> {
    const res = await secureFetch('/api/admin/levels/permissions', {
      headers: { 'x-admin-request': 'true' },
    });
    return res.json();
  },

  async getOverview(): Promise<LevelOverviewResponse> {
    const res = await secureFetch('/api/admin/levels/overview', {
      headers: { 'x-admin-request': 'true' },
    });
    return res.json();
  },

  async getSellerData(): Promise<{
    success: boolean;
    config: SellerLevelConfig;
    sellers: AdminSellerLevelRow[];
    history: LevelHistoryItem[];
    permissions: Record<string, boolean>;
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/levels/seller', {
      headers: { 'x-admin-request': 'true' },
    });
    return res.json();
  },

  async getCustomerData(): Promise<{
    success: boolean;
    config: CustomerLevelConfig;
    customers: AdminCustomerLevelRow[];
    history: LevelHistoryItem[];
    permissions: Record<string, boolean>;
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/levels/customer', {
      headers: { 'x-admin-request': 'true' },
    });
    return res.json();
  },

  async getSettingsData(): Promise<{
    success: boolean;
    sellerConfig: SellerLevelConfig;
    customerConfig: CustomerLevelConfig;
    permissions: Record<string, boolean>;
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/levels/settings', {
      headers: { 'x-admin-request': 'true' },
    });
    return res.json();
  },

  async updateSellerRequirements(payload: {
    bronze: SellerTierRequirements;
    silver: SellerTierRequirements;
    gold: SellerTierRequirements;
  }): Promise<{ success: boolean; config?: SellerLevelConfig; message?: string; error?: string }> {
    const res = await secureFetch('/api/admin/levels/seller/requirements', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-request': 'true' },
      body: JSON.stringify(payload),
    });
    invalidatePublicSellerBadgesCache();
    return res.json();
  },

  async updateCustomerRequirements(payload: {
    bronze: CustomerTierRequirements;
    silver: CustomerTierRequirements;
    gold: CustomerTierRequirements;
  }): Promise<{ success: boolean; config?: CustomerLevelConfig; message?: string; error?: string }> {
    const res = await secureFetch('/api/admin/levels/customer/requirements', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-request': 'true' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async updateGracePeriod(roleScope: LevelRoleScope, days: number): Promise<{
    success: boolean;
    days?: number;
    message?: string;
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/levels/grace-period', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-request': 'true' },
      body: JSON.stringify({ roleScope, days }),
    });
    return res.json();
  },

  async uploadSellerBadge(tier: QualifiedLevelTierKey, file: File): Promise<{
    success: boolean;
    badgeUrl?: string;
    config?: SellerLevelConfig;
    message?: string;
    error?: string;
  }> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await secureFetch(`/api/admin/levels/badges/${tier}/upload`, {
      method: 'POST',
      headers: { 'x-admin-request': 'true' },
      body: formData,
    });
    invalidatePublicSellerBadgesCache();
    return res.json();
  },

  async resetSellerBadge(tier: QualifiedLevelTierKey, badgeUrl: string): Promise<{
    success: boolean;
    config?: SellerLevelConfig;
    message?: string;
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/levels/badges', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-request': 'true' },
      body: JSON.stringify({ tier, badgeUrl }),
    });
    invalidatePublicSellerBadgesCache();
    return res.json();
  },

  async manualChangeLevel(payload: {
    userId: string;
    roleScope: LevelRoleScope;
    newLevel: LevelTierKey;
    reason: string;
  }): Promise<{ success: boolean; message?: string; error?: string }> {
    const res = await secureFetch('/api/admin/levels/manual-change', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-request': 'true' },
      body: JSON.stringify(payload),
    });
    invalidatePublicSellerBadgesCache();
    return res.json();
  },

  async getHistory(filters?: {
    roleScope?: LevelRoleScope | 'all';
    changeType?: LevelChangeType | 'all';
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    history: LevelHistoryItem[];
    pagination?: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      hasNext: boolean;
      hasPrev: boolean;
    };
  }> {
    const params = new URLSearchParams();
    if (filters?.roleScope) params.set('roleScope', filters.roleScope);
    if (filters?.changeType) params.set('changeType', filters.changeType);
    if (filters?.search) params.set('q', filters.search);
    if (filters?.page) params.set('page', String(filters.page));
    if (filters?.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    const res = await secureFetch(`/api/admin/levels/history${qs ? `?${qs}` : ''}`, {
      headers: { 'x-admin-request': 'true' },
    });
    return res.json();
  },

  async recalculateAll(): Promise<{
    success: boolean;
    sellersEvaluated?: number;
    customersEvaluated?: number;
    message?: string;
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/levels/recalculate', {
      method: 'POST',
      headers: { 'x-admin-request': 'true' },
    });
    invalidatePublicSellerBadgesCache();
    return res.json();
  },

  // Employee Smart Access Control RBAC endpoints
  async getEmployees(): Promise<{
    success: boolean;
    employees: EmployeeAdminRecord[];
    permissionCatalog: PermissionCatalogItem[];
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/employees', {
      headers: { 'x-admin-request': 'true' },
    });
    return res.json();
  },

  async createEmployee(payload: {
    name: string;
    email: string;
    password: string;
    designation?: string;
    permissions: string[];
  }): Promise<{ success: boolean; employee?: EmployeeAdminRecord; message?: string; error?: string }> {
    const res = await secureFetch('/api/admin/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-request': 'true' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async updateEmployeePermissions(
    id: string,
    payload: { permissions: string[]; admin_type?: 'super_admin' | 'employee'; designation?: string }
  ): Promise<{ success: boolean; employee?: EmployeeAdminRecord; message?: string; error?: string }> {
    const res = await secureFetch(`/api/admin/employees/${encodeURIComponent(id)}/permissions`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-request': 'true' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async deleteEmployee(id: string): Promise<{ success: boolean; message?: string; error?: string }> {
    const res = await secureFetch(`/api/admin/employees/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-admin-request': 'true' },
    });
    return res.json();
  },
};
