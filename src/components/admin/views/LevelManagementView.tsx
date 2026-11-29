import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Trophy,
  Store,
  Users,
  RefreshCw,
  Save,
  Upload,
  RotateCcw,
  ShieldAlert,
  Search,
  Edit3,
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
  History,
  BarChart3,
  Award,
  Sliders,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import {
  levelApi,
  LevelOverviewResponse,
  SellerLevelConfig,
  CustomerLevelConfig,
  AdminSellerLevelRow,
  AdminCustomerLevelRow,
  LevelHistoryItem,
  QualifiedLevelTierKey,
  LevelRoleScope,
} from '../../../services/levelApi';
import { LevelTierKey } from '../../../types/marketplace';
import { AdminViewKey } from '../AdminSidebar';
import { PaginationControl } from '../../PaginationControl';
import { usePagination } from '../../../hooks/usePagination';
import { DEFAULT_PAGE_SIZE, PageSizeOption } from '../../../types/pagination';

interface LevelManagementViewProps {
  mode: 'overview' | 'seller' | 'customer' | 'settings';
  onNavigateView: (view: AdminViewKey) => void;
  onShowToast: (msg: string) => void;
}

const DEFAULT_BADGE_URLS: Record<QualifiedLevelTierKey, string> = {
  bronze: '/assets/badges/seller-bronze.jfif',
  silver: '/assets/badges/seller-silver.jfif',
  gold: '/assets/badges/seller-gold.jfif',
};

const TIER_LABELS: Record<LevelRoleScope, Record<LevelTierKey, string>> = {
  seller: {
    unqualified: 'Bronze – Not Qualified',
    bronze: 'Bronze Seller',
    silver: 'Silver Seller',
    gold: 'Gold Seller',
  },
  customer: {
    unqualified: 'Bronze – Not Qualified',
    bronze: 'Bronze Customer',
    silver: 'Silver Customer',
    gold: 'Gold Customer',
  },
};

const TIER_RANK: Record<LevelTierKey, number> = {
  unqualified: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
};

function getNextTierKey(tier: LevelTierKey): QualifiedLevelTierKey | null {
  if (tier === 'unqualified') return 'bronze';
  if (tier === 'bronze') return 'silver';
  if (tier === 'silver') return 'gold';
  return null;
}

function computeProgressPct(current: number, target: number): number {
  if (target <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((current / target) * 100)));
}

function getTierPillClasses(level: LevelTierKey): string {
  switch (level) {
    case 'gold':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'silver':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    case 'bronze':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    default:
      return 'bg-slate-50 text-slate-500 border-slate-200';
  }
}

export const LevelManagementView: React.FC<LevelManagementViewProps> = ({
  mode,
  onNavigateView,
  onShowToast,
}) => {
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);

  // Overview state
  const [overview, setOverview] = useState<LevelOverviewResponse | null>(null);
  const [historyFilterRole, setHistoryFilterRole] = useState<'all' | LevelRoleScope>('all');
  const [historyFilterType, setHistoryFilterType] = useState<
    'all' | 'auto_upgrade' | 'auto_downgrade' | 'manual_change'
  >('all');
  const [historySearch, setHistorySearch] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [historyRows, setHistoryRows] = useState<LevelHistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Scoped Seller & Customer History pagination state
  const [sellerHistoryPage, setSellerHistoryPage] = useState(1);
  const [sellerHistoryPageSize, setSellerHistoryPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [sellerHistoryTotal, setSellerHistoryTotal] = useState(0);
  const [sellerHistoryTotalPages, setSellerHistoryTotalPages] = useState(1);
  const [sellerHistoryLoading, setSellerHistoryLoading] = useState(false);

  const [customerHistoryPage, setCustomerHistoryPage] = useState(1);
  const [customerHistoryPageSize, setCustomerHistoryPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [customerHistoryTotal, setCustomerHistoryTotal] = useState(0);
  const [customerHistoryTotalPages, setCustomerHistoryTotalPages] = useState(1);
  const [customerHistoryLoading, setCustomerHistoryLoading] = useState(false);
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);

  // Seller state
  const [sellerConfig, setSellerConfig] = useState<SellerLevelConfig | null>(null);
  const [sellerRows, setSellerRows] = useState<AdminSellerLevelRow[]>([]);
  const [sellerHistory, setSellerHistory] = useState<LevelHistoryItem[]>([]);
  const [sellerSearch, setSellerSearch] = useState('');
  const [sellerTierFilter, setSellerTierFilter] = useState<'all' | LevelTierKey | 'eligible_near'>('all');
  const [sellerGraceDays, setSellerGraceDays] = useState<number>(30);
  const [savingSellerReq, setSavingSellerReq] = useState(false);
  const [uploadingTier, setUploadingTier] = useState<QualifiedLevelTierKey | null>(null);

  // Customer state
  const [customerConfig, setCustomerConfig] = useState<CustomerLevelConfig | null>(null);
  const [customerRows, setCustomerRows] = useState<AdminCustomerLevelRow[]>([]);
  const [customerHistory, setCustomerHistory] = useState<LevelHistoryItem[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerTierFilter, setCustomerTierFilter] = useState<'all' | LevelTierKey | 'eligible_near'>('all');
  const [customerGraceDays, setCustomerGraceDays] = useState<number>(30);
  const [savingCustomerReq, setSavingCustomerReq] = useState(false);

  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [accessError, setAccessError] = useState<string | null>(null);

  // Manual change modal
  const [manualModal, setManualModal] = useState<{
    isOpen: boolean;
    userId: string;
    userName: string;
    roleScope: LevelRoleScope;
    currentLevel: LevelTierKey;
    newLevel: LevelTierKey;
    reason: string;
    submitting: boolean;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setAccessError(null);
    try {
      if (mode === 'overview') {
        const res = await levelApi.getOverview();
        if (!res.success) {
          setAccessError((res as any).error || 'You do not have permission to view Level Overview.');
        } else {
          setOverview(res);
          setPermissions(res.permissions || {});
        }
      } else if (mode === 'seller') {
        const res = await levelApi.getSellerData();
        if (!res.success) {
          setAccessError(res.error || 'You do not have permission to view Seller Level Management.');
        } else {
          setSellerConfig(res.config);
          setSellerGraceDays(res.config.grace_period_days ?? 30);
          setSellerRows(res.sellers || []);
          setSellerHistory(res.history || []);
          setPermissions(res.permissions || {});
        }
      } else if (mode === 'settings') {
        const res = await levelApi.getSettingsData();
        if (!res.success) {
          setAccessError(res.error || 'You do not have permission to view Level Settings.');
        } else {
          setSellerConfig(res.sellerConfig);
          setSellerGraceDays(res.sellerConfig.grace_period_days ?? 30);
          setCustomerConfig(res.customerConfig);
          setCustomerGraceDays(res.customerConfig.grace_period_days ?? 30);
          setPermissions(res.permissions || {});
        }
      } else {
        const res = await levelApi.getCustomerData();
        if (!res.success) {
          setAccessError(res.error || 'You do not have permission to view Customer Level Management.');
        } else {
          setCustomerConfig(res.config);
          setCustomerGraceDays(res.config.grace_period_days ?? 30);
          setCustomerRows(res.customers || []);
          setCustomerHistory(res.history || []);
          setPermissions(res.permissions || {});
        }
      }
      setHistoryRefreshTick((t) => t + 1);
    } catch {
      setAccessError('Failed to load Level Management data.');
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Server-side paginated Level History & Audit Log (Overview)
  useEffect(() => {
    if (mode !== 'overview' || loading || permissions['level:view_history'] === false) return;
    let active = true;
    setHistoryLoading(true);
    levelApi
      .getHistory({
        roleScope: historyFilterRole,
        changeType: historyFilterType,
        search: historySearch.trim() || undefined,
        page: historyPage,
        limit: historyPageSize,
      })
      .then((res) => {
        if (!active) return;
        if (res.success && Array.isArray(res.history)) {
          setHistoryRows(res.history);
          const total = res.pagination?.total ?? res.history.length;
          const totalPages = res.pagination?.totalPages ?? Math.max(1, Math.ceil(total / historyPageSize));
          setHistoryTotal(total);
          setHistoryTotalPages(totalPages);
          if (res.pagination?.page && res.pagination.page !== historyPage) {
            setHistoryPage(res.pagination.page);
          }
        }
      })
      .catch(() => {
        // Fallback silently to existing state
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    mode,
    loading,
    permissions,
    historyFilterRole,
    historyFilterType,
    historySearch,
    historyPage,
    historyPageSize,
    historyRefreshTick,
  ]);

  // Server-side paginated Seller Level Change History
  useEffect(() => {
    if (mode !== 'seller' || loading || permissions['level:view_history'] === false) return;
    let active = true;
    setSellerHistoryLoading(true);
    levelApi
      .getHistory({
        roleScope: 'seller',
        changeType: 'all',
        page: sellerHistoryPage,
        limit: sellerHistoryPageSize,
      })
      .then((res) => {
        if (!active) return;
        if (res.success && Array.isArray(res.history)) {
          setSellerHistory(res.history);
          const total = res.pagination?.total ?? res.history.length;
          const totalPages =
            res.pagination?.totalPages ?? Math.max(1, Math.ceil(total / sellerHistoryPageSize));
          setSellerHistoryTotal(total);
          setSellerHistoryTotalPages(totalPages);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSellerHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, loading, permissions, sellerHistoryPage, sellerHistoryPageSize, historyRefreshTick]);

  // Server-side paginated Customer Level Change History
  useEffect(() => {
    if (mode !== 'customer' || loading || permissions['level:view_history'] === false) return;
    let active = true;
    setCustomerHistoryLoading(true);
    levelApi
      .getHistory({
        roleScope: 'customer',
        changeType: 'all',
        page: customerHistoryPage,
        limit: customerHistoryPageSize,
      })
      .then((res) => {
        if (!active) return;
        if (res.success && Array.isArray(res.history)) {
          setCustomerHistory(res.history);
          const total = res.pagination?.total ?? res.history.length;
          const totalPages =
            res.pagination?.totalPages ?? Math.max(1, Math.ceil(total / customerHistoryPageSize));
          setCustomerHistoryTotal(total);
          setCustomerHistoryTotalPages(totalPages);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCustomerHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, loading, permissions, customerHistoryPage, customerHistoryPageSize, historyRefreshTick]);

  const handleRecalculateAll = async () => {
    setRecalculating(true);
    try {
      const res = await levelApi.recalculateAll();
      if (res.success) {
        onShowToast(
          `Levels recalculated (${res.sellersEvaluated ?? 0} sellers, ${res.customersEvaluated ?? 0} customers).`
        );
        await loadData();
      } else {
        onShowToast(res.error || 'Unable to recalculate levels.');
      }
    } catch {
      onShowToast('Failed to recalculate levels.');
    } finally {
      setRecalculating(false);
    }
  };

  const handleSaveSellerRequirements = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellerConfig) return;
    setSavingSellerReq(true);
    try {
      const res = await levelApi.updateSellerRequirements({
        bronze: sellerConfig.bronze,
        silver: sellerConfig.silver,
        gold: sellerConfig.gold,
      });
      if (res.success) {
        onShowToast('Seller Level requirements saved & applied.');
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to save Seller Level requirements.');
      }
    } catch {
      onShowToast('Error saving Seller Level requirements.');
    } finally {
      setSavingSellerReq(false);
    }
  };

  const handleSaveCustomerRequirements = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerConfig) return;
    setSavingCustomerReq(true);
    try {
      const res = await levelApi.updateCustomerRequirements({
        bronze: customerConfig.bronze,
        silver: customerConfig.silver,
        gold: customerConfig.gold,
      });
      if (res.success) {
        onShowToast('Customer Level requirements saved & applied.');
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to save Customer Level requirements.');
      }
    } catch {
      onShowToast('Error saving Customer Level requirements.');
    } finally {
      setSavingCustomerReq(false);
    }
  };

  const handleSaveGracePeriod = async (scope: LevelRoleScope, days: number) => {
    const cleanDays = Math.max(0, Math.min(365, Math.round(Number(days) || 0)));
    try {
      const res = await levelApi.updateGracePeriod(scope, cleanDays);
      if (res.success) {
        onShowToast(
          `${scope === 'seller' ? 'Seller' : 'Customer'} downgrade grace period set to ${cleanDays} days.`
        );
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to update grace period.');
      }
    } catch {
      onShowToast('Error updating grace period.');
    }
  };

  const handleBadgeUpload = async (tier: QualifiedLevelTierKey, file?: File | null) => {
    if (!file) return;
    setUploadingTier(tier);
    try {
      const res = await levelApi.uploadSellerBadge(tier, file);
      if (res.success && res.badgeUrl) {
        onShowToast(`Original ${tier} badge asset updated without modification.`);
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to upload badge asset.');
      }
    } catch {
      onShowToast('Badge upload error.');
    } finally {
      setUploadingTier(null);
    }
  };

  const handleBadgeReset = async (tier: QualifiedLevelTierKey) => {
    try {
      const res = await levelApi.resetSellerBadge(tier, DEFAULT_BADGE_URLS[tier]);
      if (res.success) {
        onShowToast(`Restored original ${tier} 3D badge image.`);
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to reset badge asset.');
      }
    } catch {
      onShowToast('Failed to reset badge asset.');
    }
  };

  const handleSubmitManualChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualModal) return;
    if (!manualModal.reason.trim()) {
      onShowToast('Please provide a mandatory reason for manual level change.');
      return;
    }
    setManualModal((prev) => (prev ? { ...prev, submitting: true } : null));
    try {
      const res = await levelApi.manualChangeLevel({
        userId: manualModal.userId,
        roleScope: manualModal.roleScope,
        newLevel: manualModal.newLevel,
        reason: manualModal.reason.trim(),
      });
      if (res.success) {
        onShowToast(`Updated ${manualModal.userName}'s level successfully.`);
        setManualModal(null);
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to update user level.');
        setManualModal((prev) => (prev ? { ...prev, submitting: false } : null));
      }
    } catch {
      onShowToast('Error performing manual level change.');
      setManualModal((prev) => (prev ? { ...prev, submitting: false } : null));
    }
  };

  const isSellerEligibleOrNear = useCallback(
    (s: AdminSellerLevelRow): { eligibleNow: boolean; nearNext: boolean } => {
      const eligibleNow = TIER_RANK[s.eligible_level] > TIER_RANK[s.current_level];
      if (eligibleNow) return { eligibleNow: true, nearNext: false };
      if (s.current_level === 'gold' || !sellerConfig) return { eligibleNow: false, nearNext: false };
      const nextTier = getNextTierKey(s.current_level);
      if (!nextTier) return { eligibleNow: false, nearNext: false };
      const req = sellerConfig[nextTier];
      const overallPct = Math.round(
        (computeProgressPct(s.metrics.completedOrders, req.minCompletedOrders) +
          computeProgressPct(s.metrics.completionRate, req.minCompletionRate) +
          computeProgressPct(s.metrics.averageRating, req.minAverageRating) +
          computeProgressPct(s.metrics.accountAgeDays, req.minAccountAgeDays)) /
          4
      );
      return { eligibleNow: false, nearNext: overallPct >= 75 };
    },
    [sellerConfig]
  );

  const sellerSummary = useMemo(() => {
    let unqualified = 0;
    let bronze = 0;
    let silver = 0;
    let gold = 0;
    let eligibleNow = 0;
    let nearNext = 0;

    for (const s of sellerRows) {
      if (s.current_level === 'bronze') bronze += 1;
      else if (s.current_level === 'silver') silver += 1;
      else if (s.current_level === 'gold') gold += 1;
      else unqualified += 1;

      const status = isSellerEligibleOrNear(s);
      if (status.eligibleNow) eligibleNow += 1;
      else if (status.nearNext) nearNext += 1;
    }

    return {
      total: sellerRows.length,
      unqualified,
      bronze,
      silver,
      gold,
      eligibleNow,
      nearNext,
      eligibleOrNear: eligibleNow + nearNext,
    };
  }, [sellerRows, isSellerEligibleOrNear]);

  const isCustomerEligibleOrNear = useCallback(
    (c: AdminCustomerLevelRow): { eligibleNow: boolean; nearNext: boolean } => {
      const eligibleNow = TIER_RANK[c.eligible_level] > TIER_RANK[c.current_level];
      if (eligibleNow) return { eligibleNow: true, nearNext: false };
      if (c.current_level === 'gold' || !customerConfig) return { eligibleNow: false, nearNext: false };
      const nextTier = getNextTierKey(c.current_level);
      if (!nextTier) return { eligibleNow: false, nearNext: false };
      const req = customerConfig[nextTier];
      const overallPct = Math.round(
        (computeProgressPct(c.metrics.completedOrders, req.minCompletedOrders) +
          computeProgressPct(c.metrics.totalPurchaseSubtotal, req.minTotalPurchase)) /
          2
      );
      return { eligibleNow: false, nearNext: overallPct >= 75 };
    },
    [customerConfig]
  );

  const customerSummary = useMemo(() => {
    let unqualified = 0;
    let bronze = 0;
    let silver = 0;
    let gold = 0;
    let eligibleNow = 0;
    let nearNext = 0;

    for (const c of customerRows) {
      if (c.current_level === 'bronze') bronze += 1;
      else if (c.current_level === 'silver') silver += 1;
      else if (c.current_level === 'gold') gold += 1;
      else unqualified += 1;

      const status = isCustomerEligibleOrNear(c);
      if (status.eligibleNow) eligibleNow += 1;
      else if (status.nearNext) nearNext += 1;
    }

    return {
      total: customerRows.length,
      unqualified,
      bronze,
      silver,
      gold,
      eligibleNow,
      nearNext,
      eligibleOrNear: eligibleNow + nearNext,
    };
  }, [customerRows, isCustomerEligibleOrNear]);

  const filteredSellers = useMemo(() => {
    const q = sellerSearch.trim().toLowerCase();
    return sellerRows.filter((s) => {
      if (sellerTierFilter === 'eligible_near') {
        const st = isSellerEligibleOrNear(s);
        if (!st.eligibleNow && !st.nearNext) return false;
      } else if (sellerTierFilter !== 'all' && s.current_level !== sellerTierFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.owner_name.toLowerCase().includes(q) ||
        s.shop_id.toLowerCase().includes(q)
      );
    });
  }, [sellerRows, sellerSearch, sellerTierFilter, isSellerEligibleOrNear]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customerRows.filter((c) => {
      if (customerTierFilter === 'eligible_near') {
        const st = isCustomerEligibleOrNear(c);
        if (!st.eligibleNow && !st.nearNext) return false;
      } else if (customerTierFilter !== 'all' && c.current_level !== customerTierFilter) {
        return false;
      }
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.customer_id.toLowerCase().includes(q);
    });
  }, [customerRows, customerSearch, customerTierFilter, isCustomerEligibleOrNear]);

  const filteredOverviewHistory = useMemo(() => {
    if (historyRows.length > 0 || historyTotal > 0 || historySearch.trim()) {
      return historyRows;
    }
    const rows = overview?.reports?.levelHistory || [];
    return rows.filter((item) => {
      if (historyFilterRole !== 'all' && item.user_role !== historyFilterRole) return false;
      if (historyFilterType !== 'all' && item.change_type !== historyFilterType) return false;
      return true;
    });
  }, [historyRows, historyTotal, historySearch, overview, historyFilterRole, historyFilterType]);

  const sellerRosterPagination = usePagination({
    totalItems: filteredSellers.length,
    resetKey: [sellerSearch, sellerTierFilter],
  });
  const paginatedSellers = useMemo(
    () => sellerRosterPagination.paginateItems(filteredSellers),
    [sellerRosterPagination, filteredSellers]
  );

  const customerRosterPagination = usePagination({
    totalItems: filteredCustomers.length,
    resetKey: [customerSearch, customerTierFilter],
  });
  const paginatedCustomers = useMemo(
    () => customerRosterPagination.paginateItems(filteredCustomers),
    [customerRosterPagination, filteredCustomers]
  );

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3 shadow-xs">
        <RefreshCw className="w-7 h-7 text-[#008080] animate-spin" />
        <p className="text-xs font-bold text-slate-500">Loading Level Management System...</p>
      </div>
    );
  }

  if (accessError) {
    return (
      <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center max-w-xl mx-auto shadow-xs">
        <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto mb-3" />
        <h3 className="text-base font-extrabold text-slate-900">Access Restricted</h3>
        <p className="text-xs text-slate-600 mt-1">{accessError}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Navigation Tabs */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#008080]/10 text-[#008080] flex items-center justify-center shrink-0">
            {mode === 'settings' ? <Sliders className="w-6 h-6" /> : <Trophy className="w-6 h-6" />}
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display tracking-tight">
              {mode === 'overview'
                ? 'Level Management Overview'
                : mode === 'seller'
                ? 'Seller Level Management'
                : mode === 'settings'
                ? 'Level Settings & Configuration'
                : 'Customer Level Management'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'overview'
                ? 'Automated Bronze, Silver & Gold tier distribution, upgrades, grace monitoring & audit logs.'
                : mode === 'seller'
                ? 'Monitor Seller Level distribution, eligible upgrade candidates, store roster & audit history.'
                : mode === 'settings'
                ? 'Configure Seller & Customer level requirements, original 3D badge assets and downgrade grace periods.'
                : 'Monitor private Customer loyalty tiers, eligible upgrade candidates, customer roster & audit history.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={recalculating}
            onClick={handleRecalculateAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`} />
            <span>{recalculating ? 'Recalculating...' : 'Recalculate All'}</span>
          </button>
        </div>
      </div>

      {/* ================= MODE 1: OVERVIEW ================= */}
      {mode === 'overview' && overview && (
        <div className="space-y-6">
          {/* Seller & Customer Level Summary Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Seller Summary */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#008080]" />
                  <h2 className="text-sm font-extrabold text-slate-900">Seller Level Summary</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateView('level-management-seller')}
                  className="text-xs font-bold text-[#008080] hover:underline cursor-pointer"
                >
                  Manage Seller Levels →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-orange-50/70 border border-orange-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-orange-800">Bronze</span>
                    <img
                      src={overview.badges.bronze}
                      alt="Bronze Seller"
                      className="w-5 h-5 object-contain"
                    />
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                    {overview.sellerAnalytics.totalBronzeSellers}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">Silver</span>
                    <img
                      src={overview.badges.silver}
                      alt="Silver Seller"
                      className="w-5 h-5 object-contain"
                    />
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                    {overview.sellerAnalytics.totalSilverSellers}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-amber-800">Gold</span>
                    <img
                      src={overview.badges.gold}
                      alt="Gold Seller"
                      className="w-5 h-5 object-contain"
                    />
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                    {overview.sellerAnalytics.totalGoldSellers}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-200">
                  <span className="text-[11px] font-bold text-[#008080]">Recently Upgraded</span>
                  <div className="text-2xl font-black text-[#008080] mt-1 tabular-nums">
                    {overview.sellerAnalytics.recentlyUpgradedSellers}
                  </div>
                  <span className="text-[10px] text-slate-500">
                    +{overview.sellerAnalytics.totalUnqualifiedSellers} Not Qualified
                  </span>
                </div>
              </div>
            </div>

            {/* Customer Summary */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#008080]" />
                  <h2 className="text-sm font-extrabold text-slate-900">Customer Level Summary (Private)</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateView('level-management-customer')}
                  className="text-xs font-bold text-[#008080] hover:underline cursor-pointer"
                >
                  Manage Customer Levels →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-orange-50/70 border border-orange-200">
                  <span className="text-[11px] font-bold text-orange-800">Bronze</span>
                  <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                    {overview.customerAnalytics.totalBronzeCustomers}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-700">Silver</span>
                  <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                    {overview.customerAnalytics.totalSilverCustomers}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200">
                  <span className="text-[11px] font-bold text-amber-800">Gold</span>
                  <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                    {overview.customerAnalytics.totalGoldCustomers}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-200">
                  <span className="text-[11px] font-bold text-[#008080]">Recently Upgraded</span>
                  <div className="text-2xl font-black text-[#008080] mt-1 tabular-nums">
                    {overview.customerAnalytics.recentlyUpgradedCustomers}
                  </div>
                  <span className="text-[10px] text-slate-500">
                    +{overview.customerAnalytics.totalUnqualifiedCustomers} Not Qualified
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Analytics Charts (Gated by level:view_reports) */}
          {permissions['level:view_reports'] !== false && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center gap-2 mb-4">
                  <BarChart3 className="w-4 h-4 text-[#008080]" />
                  <h3 className="text-sm font-extrabold text-slate-900">Level Distribution Chart</h3>
                </div>
                <div className="w-full h-64 min-h-[256px]">
                  <ResponsiveContainer width="100%" height={256}>
                    <BarChart data={overview.reports.levelDistribution || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="tier" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="sellers" name="Sellers" fill="#008080" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="customers" name="Customers" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center gap-2 mb-4">
                  <Award className="w-4 h-4 text-[#008080]" />
                  <h3 className="text-sm font-extrabold text-slate-900">Monthly Level Upgrades</h3>
                </div>
                <div className="w-full h-64 min-h-[256px]">
                  <ResponsiveContainer width="100%" height={256}>
                    <LineChart data={overview.reports.monthlyUpgrades || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line
                        type="monotone"
                        dataKey="sellerUpgrades"
                        name="Seller Upgrades"
                        stroke="#008080"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="customerUpgrades"
                        name="Customer Upgrades"
                        stroke="#0ea5e9"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* Eligible But Not Upgraded + Manual Changes Log */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-extrabold text-slate-900 mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span>Eligible But Not Upgraded Users</span>
              </h3>
              {(overview.reports.eligibleNotUpgraded || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  All eligible sellers & customers are synchronized with their earned tiers.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {overview.reports.eligibleNotUpgraded.map((u) => (
                    <div
                      key={`${u.role_scope}-${u.id}`}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {u.name}{' '}
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                            {u.role_scope}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{u.reason}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-slate-500">Current: {u.current_level_label}</div>
                        <div className="text-[11px] font-bold text-[#008080]">Eligible: {u.eligible_level_label}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-extrabold text-slate-900 mb-3 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-[#008080]" />
                <span>Recent Manual Changes Log</span>
              </h3>
              {(overview.reports.manualChanges || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">No manual level overrides recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {overview.reports.manualChanges.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs flex items-start justify-between gap-3"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {item.user_name}{' '}
                          <span className="text-[10px] uppercase text-slate-500">({item.user_role})</span>
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {item.previous_level} → <strong className="text-[#008080]">{item.new_level}</strong>
                        </p>
                        <p className="text-[11px] text-slate-500 italic mt-0.5">“{item.reason}”</p>
                      </div>
                      <div className="text-right text-[10px] text-slate-400 shrink-0">
                        <div>{item.changed_by_name}</div>
                        <div>{new Date(item.created_at).toLocaleDateString()}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Complete Level History Audit Table */}
          {permissions['level:view_history'] !== false && (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4 overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-[#008080]" />
                  <span>Level History & Audit Log</span>
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => {
                        setHistorySearch(e.target.value);
                        setHistoryPage(1);
                      }}
                      placeholder="Search account, reason, admin..."
                      className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 w-52"
                    />
                  </div>
                  <select
                    value={historyFilterRole}
                    onChange={(e) => {
                      setHistoryFilterRole(e.target.value as any);
                      setHistoryPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  >
                    <option value="all">All Roles</option>
                    <option value="seller">Sellers Only</option>
                    <option value="customer">Customers Only</option>
                  </select>
                  <select
                    value={historyFilterType}
                    onChange={(e) => {
                      setHistoryFilterType(e.target.value as any);
                      setHistoryPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                  >
                    <option value="all">All Change Types</option>
                    <option value="auto_upgrade">Auto Upgrade</option>
                    <option value="auto_downgrade">Auto Downgrade</option>
                    <option value="manual_change">Manual Change</option>
                  </select>
                </div>
              </div>
              <div className={historyLoading ? 'opacity-60 transition-opacity' : ''}>
                <HistoryTable rows={filteredOverviewHistory} />
              </div>
              <PaginationControl
                page={historyPage}
                pageSize={historyPageSize}
                totalItems={historyTotal || filteredOverviewHistory.length}
                totalPages={historyTotalPages}
                loading={historyLoading}
                itemLabel="audit logs"
                className="-mx-5 -mb-5 rounded-b-3xl"
                onPageChange={(nextPage) => setHistoryPage(nextPage)}
                onPageSizeChange={(nextSize) => {
                  setHistoryPageSize(nextSize as PageSizeOption);
                  setHistoryPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* ================= MODE 2: SELLER LEVEL MANAGEMENT ================= */}
      {mode === 'seller' && sellerConfig && (
        <div className="space-y-6">
          {/* Seller Summary Cards */}
          <div
            data-testid="seller-level-summary-cards"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5"
          >
            <button
              type="button"
              onClick={() =>
                setSellerTierFilter((prev) => (prev === 'unqualified' ? 'all' : 'unqualified'))
              }
              className={`text-left p-4 rounded-2xl border bg-white shadow-xs transition-all cursor-pointer ${
                sellerTierFilter === 'unqualified'
                  ? 'border-[#008080] ring-2 ring-[#008080]/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-600">Not Qualified</span>
                <Store className="w-4 h-4 text-slate-400" />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {sellerSummary.unqualified}
              </div>
              <span className="text-[10px] text-slate-500">Bronze – Not Qualified</span>
            </button>

            <button
              type="button"
              onClick={() => setSellerTierFilter((prev) => (prev === 'bronze' ? 'all' : 'bronze'))}
              className={`text-left p-4 rounded-2xl border bg-orange-50/70 shadow-xs transition-all cursor-pointer ${
                sellerTierFilter === 'bronze'
                  ? 'border-[#008080] ring-2 ring-[#008080]/20'
                  : 'border-orange-200 hover:border-orange-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-orange-800">Bronze Seller</span>
                <img
                  src={sellerConfig.badges.bronze || DEFAULT_BADGE_URLS.bronze}
                  alt="Bronze Seller"
                  className="w-5 h-5 object-contain"
                />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {sellerSummary.bronze}
              </div>
              <span className="text-[10px] text-orange-700">Active Bronze Tier</span>
            </button>

            <button
              type="button"
              onClick={() => setSellerTierFilter((prev) => (prev === 'silver' ? 'all' : 'silver'))}
              className={`text-left p-4 rounded-2xl border bg-slate-50 shadow-xs transition-all cursor-pointer ${
                sellerTierFilter === 'silver'
                  ? 'border-[#008080] ring-2 ring-[#008080]/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">Silver Seller</span>
                <img
                  src={sellerConfig.badges.silver || DEFAULT_BADGE_URLS.silver}
                  alt="Silver Seller"
                  className="w-5 h-5 object-contain"
                />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {sellerSummary.silver}
              </div>
              <span className="text-[10px] text-slate-500">Active Silver Tier</span>
            </button>

            <button
              type="button"
              onClick={() => setSellerTierFilter((prev) => (prev === 'gold' ? 'all' : 'gold'))}
              className={`text-left p-4 rounded-2xl border bg-amber-50/70 shadow-xs transition-all cursor-pointer ${
                sellerTierFilter === 'gold'
                  ? 'border-[#008080] ring-2 ring-[#008080]/20'
                  : 'border-amber-200 hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-amber-800">Gold Seller</span>
                <img
                  src={sellerConfig.badges.gold || DEFAULT_BADGE_URLS.gold}
                  alt="Gold Seller"
                  className="w-5 h-5 object-contain"
                />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {sellerSummary.gold}
              </div>
              <span className="text-[10px] text-amber-700">Active Gold Tier</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setSellerTierFilter((prev) => (prev === 'eligible_near' ? 'all' : 'eligible_near'))
              }
              className={`col-span-2 sm:col-span-1 text-left p-4 rounded-2xl border bg-teal-50/70 shadow-xs transition-all cursor-pointer ${
                sellerTierFilter === 'eligible_near'
                  ? 'border-[#008080] ring-2 ring-[#008080]/25'
                  : 'border-teal-200 hover:border-[#008080]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#008080]">Eligible / Next Level</span>
                <TrendingUp className="w-4 h-4 text-[#008080]" />
              </div>
              <div className="text-2xl font-black text-[#008080] mt-1.5 tabular-nums">
                {sellerSummary.eligibleOrNear}
              </div>
              <span className="text-[10px] text-slate-600">
                {sellerSummary.eligibleNow} Eligible · {sellerSummary.nearNext} Near (≥75%)
              </span>
            </button>
          </div>

          {/* Seller Level Roster */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Seller Level Roster ({filteredSellers.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Showing {filteredSellers.length} of {sellerSummary.total} marketplace sellers
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={sellerSearch}
                    onChange={(e) => setSellerSearch(e.target.value)}
                    placeholder="Search store, owner, shop ID..."
                    className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 w-56"
                  />
                </div>
                <select
                  value={sellerTierFilter}
                  onChange={(e) => setSellerTierFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                >
                  <option value="all">All Levels</option>
                  <option value="unqualified">Bronze – Not Qualified</option>
                  <option value="bronze">Bronze Seller</option>
                  <option value="silver">Silver Seller</option>
                  <option value="gold">Gold Seller</option>
                  <option value="eligible_near">Eligible / Near Next Level</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-2.5 px-3">Seller</th>
                    <th className="py-2.5 px-3">Orders</th>
                    <th className="py-2.5 px-3">Completion</th>
                    <th className="py-2.5 px-3">Rating</th>
                    <th className="py-2.5 px-3">Age</th>
                    <th className="py-2.5 px-3">Current Level</th>
                    <th className="py-2.5 px-3">Eligible / Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedSellers.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{s.name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {s.shop_id} · {s.owner_name}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-bold tabular-nums">{s.metrics.completedOrders}</td>
                      <td className="py-3 px-3 font-bold tabular-nums">{s.metrics.completionRate}%</td>
                      <td className="py-3 px-3 font-bold tabular-nums">
                        {s.metrics.averageRating.toFixed(1)} ({s.metrics.reviewsCount})
                      </td>
                      <td className="py-3 px-3 tabular-nums">{s.metrics.accountAgeDays}d</td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${getTierPillClasses(
                            s.current_level
                          )}`}
                        >
                          {s.badge_url && (
                            <img src={s.badge_url} alt={s.current_level_label} className="w-4 h-4 object-contain" />
                          )}
                          <span>{s.current_level_label}</span>
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[11px] font-semibold text-slate-700">{s.eligible_level_label}</div>
                        {s.is_manual_override && (
                          <span className="text-[10px] font-bold text-indigo-600">Manual Override</span>
                        )}
                        {s.in_grace_period && s.grace_expires_at && (
                          <div className="text-[10px] font-bold text-amber-700">
                            Grace ends {new Date(s.grace_expires_at).toLocaleDateString()}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {permissions['level:manual_seller_change'] && (
                          <button
                            type="button"
                            onClick={() =>
                              setManualModal({
                                isOpen: true,
                                userId: s.id,
                                userName: s.name,
                                roleScope: 'seller',
                                currentLevel: s.current_level,
                                newLevel: s.current_level,
                                reason: '',
                                submitting: false,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-[#008080] text-[11px] font-bold text-slate-700 hover:text-[#008080] cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Manual Change</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredSellers.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No sellers match your search criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationControl
              page={sellerRosterPagination.page}
              pageSize={sellerRosterPagination.pageSize}
              totalItems={filteredSellers.length}
              totalPages={sellerRosterPagination.totalPages}
              itemLabel="sellers"
              className="-mx-5 -mb-5 rounded-b-3xl"
              onPageChange={sellerRosterPagination.setPage}
              onPageSizeChange={sellerRosterPagination.setPageSize}
            />
          </div>

          {/* Seller History */}
          {permissions['level:view_history'] !== false && (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3 overflow-hidden">
              <h3 className="text-sm font-extrabold text-slate-900">Seller Level Change History</h3>
              <div className={sellerHistoryLoading ? 'opacity-60 transition-opacity' : ''}>
                <HistoryTable rows={sellerHistory} />
              </div>
              <PaginationControl
                page={sellerHistoryPage}
                pageSize={sellerHistoryPageSize}
                totalItems={sellerHistoryTotal || sellerHistory.length}
                totalPages={sellerHistoryTotalPages}
                loading={sellerHistoryLoading}
                itemLabel="history records"
                className="-mx-5 -mb-5 rounded-b-3xl"
                onPageChange={(nextPage) => setSellerHistoryPage(nextPage)}
                onPageSizeChange={(nextSize) => {
                  setSellerHistoryPageSize(nextSize as PageSizeOption);
                  setSellerHistoryPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* ================= MODE 3: CUSTOMER LEVEL MANAGEMENT ================= */}
      {mode === 'customer' && customerConfig && (
        <div className="space-y-6">
          {/* Customer Summary Cards */}
          <div
            data-testid="customer-level-summary-cards"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5"
          >
            <button
              type="button"
              onClick={() =>
                setCustomerTierFilter((prev) => (prev === 'unqualified' ? 'all' : 'unqualified'))
              }
              className={`text-left p-4 rounded-2xl border bg-white shadow-xs transition-all cursor-pointer ${
                customerTierFilter === 'unqualified'
                  ? 'border-[#008080] ring-2 ring-[#008080]/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-600">Not Qualified</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {customerSummary.unqualified}
              </div>
              <span className="text-[10px] text-slate-500">Bronze – Not Qualified</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomerTierFilter((prev) => (prev === 'bronze' ? 'all' : 'bronze'))}
              className={`text-left p-4 rounded-2xl border bg-orange-50/70 shadow-xs transition-all cursor-pointer ${
                customerTierFilter === 'bronze'
                  ? 'border-[#008080] ring-2 ring-[#008080]/20'
                  : 'border-orange-200 hover:border-orange-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-orange-800">Bronze Customer</span>
                <Award className="w-4 h-4 text-orange-600" />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {customerSummary.bronze}
              </div>
              <span className="text-[10px] text-orange-700">Private Bronze Tier</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomerTierFilter((prev) => (prev === 'silver' ? 'all' : 'silver'))}
              className={`text-left p-4 rounded-2xl border bg-slate-50 shadow-xs transition-all cursor-pointer ${
                customerTierFilter === 'silver'
                  ? 'border-[#008080] ring-2 ring-[#008080]/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">Silver Customer</span>
                <Award className="w-4 h-4 text-slate-500" />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {customerSummary.silver}
              </div>
              <span className="text-[10px] text-slate-500">Private Silver Tier</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomerTierFilter((prev) => (prev === 'gold' ? 'all' : 'gold'))}
              className={`text-left p-4 rounded-2xl border bg-amber-50/70 shadow-xs transition-all cursor-pointer ${
                customerTierFilter === 'gold'
                  ? 'border-[#008080] ring-2 ring-[#008080]/20'
                  : 'border-amber-200 hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-amber-800">Gold Customer</span>
                <Award className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
                {customerSummary.gold}
              </div>
              <span className="text-[10px] text-amber-700">Private Gold Tier</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setCustomerTierFilter((prev) => (prev === 'eligible_near' ? 'all' : 'eligible_near'))
              }
              className={`col-span-2 sm:col-span-1 text-left p-4 rounded-2xl border bg-teal-50/70 shadow-xs transition-all cursor-pointer ${
                customerTierFilter === 'eligible_near'
                  ? 'border-[#008080] ring-2 ring-[#008080]/25'
                  : 'border-teal-200 hover:border-[#008080]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#008080]">Eligible / Next Level</span>
                <TrendingUp className="w-4 h-4 text-[#008080]" />
              </div>
              <div className="text-2xl font-black text-[#008080] mt-1.5 tabular-nums">
                {customerSummary.eligibleOrNear}
              </div>
              <span className="text-[10px] text-slate-600">
                {customerSummary.eligibleNow} Eligible · {customerSummary.nearNext} Near (≥75%)
              </span>
            </button>
          </div>

          {/* Customer Level Roster */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Customer Level Roster ({filteredCustomers.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Showing {filteredCustomers.length} of {customerSummary.total} customers (Private Loyalty Tiers)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customer name or ID..."
                    className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 w-56"
                  />
                </div>
                <select
                  value={customerTierFilter}
                  onChange={(e) => setCustomerTierFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                >
                  <option value="all">All Levels</option>
                  <option value="unqualified">Bronze – Not Qualified</option>
                  <option value="bronze">Bronze Customer</option>
                  <option value="silver">Silver Customer</option>
                  <option value="gold">Gold Customer</option>
                  <option value="eligible_near">Eligible / Near Next Level</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Completed Orders</th>
                    <th className="py-2.5 px-3">Total Purchase (Subtotal)</th>
                    <th className="py-2.5 px-3">Current Level</th>
                    <th className="py-2.5 px-3">Eligible / Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedCustomers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{c.name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{c.customer_id}</div>
                      </td>
                      <td className="py-3 px-3 font-bold tabular-nums">{c.metrics.completedOrders}</td>
                      <td className="py-3 px-3 font-bold tabular-nums text-[#008080]">
                        ৳{Math.round(c.metrics.totalPurchaseSubtotal).toLocaleString()}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-bold ${getTierPillClasses(
                            c.current_level
                          )}`}
                        >
                          {c.current_level_label}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[11px] font-semibold text-slate-700">{c.eligible_level_label}</div>
                        {c.is_manual_override && (
                          <span className="text-[10px] font-bold text-indigo-600">Manual Override</span>
                        )}
                        {c.in_grace_period && c.grace_expires_at && (
                          <div className="text-[10px] font-bold text-amber-700">
                            Grace ends {new Date(c.grace_expires_at).toLocaleDateString()}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {permissions['level:manual_customer_change'] && (
                          <button
                            type="button"
                            onClick={() =>
                              setManualModal({
                                isOpen: true,
                                userId: c.id,
                                userName: c.name,
                                roleScope: 'customer',
                                currentLevel: c.current_level,
                                newLevel: c.current_level,
                                reason: '',
                                submitting: false,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-[#008080] text-[11px] font-bold text-slate-700 hover:text-[#008080] cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Manual Change</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredCustomers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No customers match your search criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationControl
              page={customerRosterPagination.page}
              pageSize={customerRosterPagination.pageSize}
              totalItems={filteredCustomers.length}
              totalPages={customerRosterPagination.totalPages}
              itemLabel="customers"
              className="-mx-5 -mb-5 rounded-b-3xl"
              onPageChange={customerRosterPagination.setPage}
              onPageSizeChange={customerRosterPagination.setPageSize}
            />
          </div>

          {/* Customer History */}
          {permissions['level:view_history'] !== false && (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3 overflow-hidden">
              <h3 className="text-sm font-extrabold text-slate-900">Customer Level Change History</h3>
              <div className={customerHistoryLoading ? 'opacity-60 transition-opacity' : ''}>
                <HistoryTable rows={customerHistory} />
              </div>
              <PaginationControl
                page={customerHistoryPage}
                pageSize={customerHistoryPageSize}
                totalItems={customerHistoryTotal || customerHistory.length}
                totalPages={customerHistoryTotalPages}
                loading={customerHistoryLoading}
                itemLabel="history records"
                className="-mx-5 -mb-5 rounded-b-3xl"
                onPageChange={(nextPage) => setCustomerHistoryPage(nextPage)}
                onPageSizeChange={(nextSize) => {
                  setCustomerHistoryPageSize(nextSize as PageSizeOption);
                  setCustomerHistoryPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* ================= MODE 4: LEVEL SETTING ================= */}
      {mode === 'settings' && sellerConfig && customerConfig && (
        <div className="space-y-6">
          {/* SELLER SETTINGS SECTION */}
          <div className="space-y-5">
              {/* Seller Requirements Configuration */}
              <form
                onSubmit={handleSaveSellerRequirements}
                className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <Store className="w-4 h-4 text-[#008080]" />
                      <span>Seller Level Requirements (Bronze / Silver / Gold)</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      New sellers start at <strong>Bronze – Not Qualified</strong>. Upgrades occur automatically once all 4 metrics meet thresholds.
                    </p>
                  </div>
                  {permissions['level:manage_seller_requirements'] && (
                    <button
                      type="submit"
                      disabled={savingSellerReq}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingSellerReq ? 'Saving...' : 'Save Requirements'}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(['bronze', 'silver', 'gold'] as QualifiedLevelTierKey[]).map((tier) => {
                    const req = sellerConfig[tier];
                    const disabled = !permissions['level:manage_seller_requirements'];
                    return (
                      <div key={tier} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                            {TIER_LABELS.seller[tier]}
                          </span>
                          <img
                            src={sellerConfig.badges[tier] || DEFAULT_BADGE_URLS[tier]}
                            alt={TIER_LABELS.seller[tier]}
                            className="w-6 h-6 object-contain"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <label className="space-y-1">
                            <span className="text-[11px] font-semibold text-slate-600">Min Completed Orders</span>
                            <input
                              type="number"
                              min={0}
                              disabled={disabled}
                              value={req.minCompletedOrders}
                              onChange={(e) =>
                                setSellerConfig((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        [tier]: { ...prev[tier], minCompletedOrders: Number(e.target.value) || 0 },
                                      }
                                    : prev
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] font-semibold text-slate-600">Completion Rate (%)</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              disabled={disabled}
                              value={req.minCompletionRate}
                              onChange={(e) =>
                                setSellerConfig((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        [tier]: { ...prev[tier], minCompletionRate: Number(e.target.value) || 0 },
                                      }
                                    : prev
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] font-semibold text-slate-600">Min Avg Rating (0-5)</span>
                            <input
                              type="number"
                              min={0}
                              max={5}
                              step={0.1}
                              disabled={disabled}
                              value={req.minAverageRating}
                              onChange={(e) =>
                                setSellerConfig((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        [tier]: { ...prev[tier], minAverageRating: Number(e.target.value) || 0 },
                                      }
                                    : prev
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] font-semibold text-slate-600">Account Age (Days)</span>
                            <input
                              type="number"
                              min={0}
                              disabled={disabled}
                              value={req.minAccountAgeDays}
                              onChange={(e) =>
                                setSellerConfig((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        [tier]: { ...prev[tier], minAccountAgeDays: Number(e.target.value) || 0 },
                                      }
                                    : prev
                                )
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </form>

              {/* Original 3D Badge Assets & Seller Grace Period */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Original 3D Seller Badge Assets (Unmodified)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Uploaded badge images are stored verbatim without altering shape, star, wing, color, or 3D effect.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {(['bronze', 'silver', 'gold'] as QualifiedLevelTierKey[]).map((tier) => {
                      const badgeUrl = sellerConfig.badges[tier] || DEFAULT_BADGE_URLS[tier];
                      const canManageBadges = Boolean(permissions['level:manage_badges']);
                      return (
                        <div
                          key={tier}
                          className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col items-center text-center gap-3"
                        >
                          <span className="text-xs font-extrabold text-slate-800">{TIER_LABELS.seller[tier]}</span>
                          <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 flex items-center justify-center p-2 shadow-2xs">
                            <img
                              src={badgeUrl}
                              alt={`${TIER_LABELS.seller[tier]} Badge`}
                              className="w-12 h-12 object-contain"
                            />
                          </div>
                          {canManageBadges && (
                            <div className="flex flex-col w-full gap-1.5">
                              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-[11px] font-bold cursor-pointer">
                                <Upload className="w-3 h-3" />
                                <span>{uploadingTier === tier ? 'Uploading...' : 'Upload Badge'}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  disabled={uploadingTier === tier}
                                  onChange={(e) => handleBadgeUpload(tier, e.target.files?.[0])}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => handleBadgeReset(tier)}
                                className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-600 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Restore Original</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Seller Grace Period Settings */}
                <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#008080]" />
                      <span>Downgrade Grace Period</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      If a qualified seller falls below their current tier metrics, they keep their badge for this grace window before automatic downgrade.
                    </p>
                  </div>
                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-slate-700">Grace Period (Days)</span>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        disabled={!permissions['level:manage_grace_period']}
                        value={sellerGraceDays}
                        onChange={(e) => setSellerGraceDays(Number(e.target.value) || 1)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-extrabold text-slate-900"
                      />
                    </label>
                    {permissions['level:manage_grace_period'] && (
                      <button
                        type="button"
                        onClick={() => handleSaveGracePeriod('seller', sellerGraceDays)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Grace Period</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
          </div>

          {/* CUSTOMER SETTINGS SECTION */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Customer Requirements Form */}
              <form
                onSubmit={handleSaveCustomerRequirements}
                className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#008080]" />
                      <span>Customer Level Requirements (Private Loyalty Tiers)</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Counts only completed orders and actual product subtotal (excluding delivery fees, discounts & refunds).
                    </p>
                  </div>
                  {permissions['level:manage_customer_requirements'] && (
                    <button
                      type="submit"
                      disabled={savingCustomerReq}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingCustomerReq ? 'Saving...' : 'Save Requirements'}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {(['bronze', 'silver', 'gold'] as QualifiedLevelTierKey[]).map((tier) => {
                    const req = customerConfig[tier];
                    const disabled = !permissions['level:manage_customer_requirements'];
                    return (
                      <div key={tier} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                        <span className="text-xs font-extrabold uppercase tracking-wide text-slate-900 block">
                          {TIER_LABELS.customer[tier]}
                        </span>
                        <label className="block space-y-1 text-xs">
                          <span className="text-[11px] font-semibold text-slate-600">Min Completed Orders</span>
                          <input
                            type="number"
                            min={0}
                            disabled={disabled}
                            value={req.minCompletedOrders}
                            onChange={(e) =>
                              setCustomerConfig((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      [tier]: { ...prev[tier], minCompletedOrders: Number(e.target.value) || 0 },
                                    }
                                  : prev
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800"
                          />
                        </label>
                        <label className="block space-y-1 text-xs">
                          <span className="text-[11px] font-semibold text-slate-600">Min Total Purchase (৳)</span>
                          <input
                            type="number"
                            min={0}
                            step={100}
                            disabled={disabled}
                            value={req.minTotalPurchase}
                            onChange={(e) =>
                              setCustomerConfig((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      [tier]: { ...prev[tier], minTotalPurchase: Number(e.target.value) || 0 },
                                    }
                                  : prev
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800"
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </form>

              {/* Customer Grace Period */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#008080]" />
                    <span>Customer Grace Period</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Grace window in days before an automatic downgrade is triggered when metrics drop.
                  </p>
                </div>
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-slate-700">Grace Period (Days)</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      disabled={!permissions['level:manage_grace_period']}
                      value={customerGraceDays}
                      onChange={(e) => setCustomerGraceDays(Number(e.target.value) || 1)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-extrabold text-slate-900"
                    />
                  </label>
                  {permissions['level:manage_grace_period'] && (
                    <button
                      type="button"
                      onClick={() => handleSaveGracePeriod('customer', customerGraceDays)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Grace Period</span>
                    </button>
                  )}
                </div>
              </div>
          </div>
        </div>
      )}

      {/* ================= MANUAL LEVEL CHANGE MODAL ================= */}
      {manualModal && manualModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Manual Level Override</h3>
                <p className="text-[11px] text-slate-500">
                  {manualModal.userName} ({manualModal.roleScope === 'seller' ? 'Seller' : 'Customer'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitManualChange} className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200 text-teal-900">
                Current Level: <strong>{TIER_LABELS[manualModal.roleScope][manualModal.currentLevel]}</strong>
              </div>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">New Level</span>
                <select
                  value={manualModal.newLevel}
                  onChange={(e) =>
                    setManualModal((prev) =>
                      prev ? { ...prev, newLevel: e.target.value as LevelTierKey } : null
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-900"
                >
                  <option value="unqualified">{TIER_LABELS[manualModal.roleScope].unqualified}</option>
                  <option value="bronze">{TIER_LABELS[manualModal.roleScope].bronze}</option>
                  <option value="silver">{TIER_LABELS[manualModal.roleScope].silver}</option>
                  <option value="gold">{TIER_LABELS[manualModal.roleScope].gold}</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Mandatory Reason</span>
                <textarea
                  required
                  rows={3}
                  value={manualModal.reason}
                  onChange={(e) =>
                    setManualModal((prev) => (prev ? { ...prev, reason: e.target.value } : null))
                  }
                  placeholder="Enter reason for audit log & user notification..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </label>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={manualModal.submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{manualModal.submitting ? 'Applying...' : 'Confirm Change'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const HistoryTable: React.FC<{ rows: LevelHistoryItem[] }> = ({ rows }) => {
  if (!rows || rows.length === 0) {
    return <p className="text-xs text-slate-400 py-6 text-center">No level change history recorded yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
            <th className="py-2 px-3">Date</th>
            <th className="py-2 px-3">Account</th>
            <th className="py-2 px-3">Transition</th>
            <th className="py-2 px-3">Type</th>
            <th className="py-2 px-3">Reason</th>
            <th className="py-2 px-3">Changed By</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((h) => (
            <tr key={h.id} className="hover:bg-slate-50/60">
              <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                {new Date(h.created_at).toLocaleString()}
              </td>
              <td className="py-2.5 px-3">
                <div className="font-bold text-slate-900">{h.user_name}</div>
                <div className="text-[10px] uppercase text-slate-400">{h.user_role}</div>
              </td>
              <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                {h.previous_level} → <span className="text-[#008080] font-bold">{h.new_level}</span>
              </td>
              <td className="py-2.5 px-3 whitespace-nowrap">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    h.change_type === 'auto_upgrade'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : h.change_type === 'auto_downgrade'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                  }`}
                >
                  {h.change_type.replace('_', ' ')}
                </span>
              </td>
              <td className="py-2.5 px-3 text-slate-600 max-w-xs">{h.reason}</td>
              <td className="py-2.5 px-3 text-slate-700 font-semibold whitespace-nowrap">{h.changed_by_name}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
