import React, { useState, useRef, useEffect } from 'react';
import {
  Activity,
  TrendingUp,
  TrendingDown,
  Minus,
  DollarSign,
  ShoppingBag,
  Store,
  Users,
  Package,
  CreditCard,
  Truck,
  Megaphone,
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ArrowLeft,
  ChevronRight,
  Lock,
  AlertCircle,
  Filter,
  RotateCcw,
  X,
  BarChart3,
  Clock,
} from 'lucide-react';
import {
  AnalyticsFilterState,
  AnalyticsModuleKey,
  AnalyticsOverviewResponse,
  DatePreset,
} from '../../../services/analyticsApi';

export interface AnalyticsModuleMeta {
  key: AnalyticsModuleKey;
  number: string;
  title: string;
  shortDescription: string;
  icon: React.ComponentType<{ className?: string }>;
  requiresFinancial?: boolean;
}

export const ANALYTICS_MODULES_META: AnalyticsModuleMeta[] = [
  {
    key: 'business-overview',
    number: '01',
    title: 'Business Overview',
    shortDescription: 'Executive KPIs, health score, segment split & live alerts.',
    icon: Activity,
  },
  {
    key: 'sales',
    number: '02',
    title: 'Sales Analytics',
    shortDescription: 'Retail, Wholesale & Import sales trends and order ledger.',
    icon: TrendingUp,
  },
  {
    key: 'revenue-profit',
    number: '03',
    title: 'Revenue & Profit Analytics',
    shortDescription: 'Platform commission, COD charges, expenses & net profit.',
    icon: DollarSign,
    requiresFinancial: true,
  },
  {
    key: 'orders',
    number: '04',
    title: 'Order Analytics',
    shortDescription: 'Order status pipeline, cancellation trends & success rates.',
    icon: ShoppingBag,
  },
  {
    key: 'sellers',
    number: '05',
    title: 'Seller Analytics',
    shortDescription: 'Retailer, Wholesaler & Importer rankings and activation.',
    icon: Store,
  },
  {
    key: 'customers',
    number: '06',
    title: 'Customer Analytics',
    shortDescription: 'Customer acquisition, retention, repeat rate & top buyers.',
    icon: Users,
  },
  {
    key: 'products-categories',
    number: '07',
    title: 'Product & Category Analytics',
    shortDescription: 'Top sellers, views, conversion rates & category revenue.',
    icon: Package,
  },
  {
    key: 'payment-financial',
    number: '08',
    title: 'Payment & Financial Reports',
    shortDescription: 'Advance payments, COD collections, payouts & refunds.',
    icon: CreditCard,
    requiresFinancial: true,
  },
  {
    key: 'delivery-operations',
    number: '09',
    title: 'Delivery & Operations Analytics',
    shortDescription: 'Courier performance, district sales, RTO & delivery time.',
    icon: Truck,
  },
  {
    key: 'marketing-traffic',
    number: '10',
    title: 'Marketing & Traffic Analytics',
    shortDescription: 'Traffic sources, conversion funnel, coupons & campaign ROI.',
    icon: Megaphone,
  },
];

export const DATE_PRESET_OPTIONS: Array<{ value: DatePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export const CHART_COLORS = {
  teal: '#008080',
  tealLight: '#14B8A6',
  emerald: '#16A34A',
  indigo: '#4F46E5',
  amber: '#D97706',
  crimson: '#DC2626',
  slate: '#64748B',
};

export const PIE_PALETTE = ['#008080', '#4F46E5', '#D97706', '#16A34A', '#DC2626', '#0EA5E9'];

export function formatBdt(amount: number | null | undefined): string {
  const num = Number(amount || 0);
  const absFormatted = Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-৳${absFormatted}` : `৳${absFormatted}`;
}

export function formatNumber(n: number | null | undefined): string {
  return Number(n || 0).toLocaleString('en-US');
}

export function formatPercent(n: number | null | undefined): string {
  const v = Number(n || 0);
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}

// --- Header Bar ---
interface AnalyticsHeaderBarProps {
  title: string;
  subtitle: string;
  filters: AnalyticsFilterState;
  onFiltersChange: (next: Partial<AnalyticsFilterState>) => void;
  lastUpdated?: string;
  dateWindowLabel?: string;
  onRefresh: () => void;
  isRefreshing?: boolean;
  onExportCsv: () => void;
  onExportPdf: () => void;
  isExportingPdf?: boolean;
  canExport?: boolean;
  onBackToMain?: () => void;
}

export const AnalyticsHeaderBar: React.FC<AnalyticsHeaderBarProps> = ({
  title,
  subtitle,
  filters,
  onFiltersChange,
  lastUpdated,
  dateWindowLabel,
  onRefresh,
  isRefreshing = false,
  onExportCsv,
  onExportPdf,
  isExportingPdf = false,
  canExport = true,
  onBackToMain,
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          {onBackToMain && (
            <button
              type="button"
              onClick={onBackToMain}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#008080] hover:text-[#006666] mb-2 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Analytics &amp; Reports</span>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <span className="text-slate-600">{title}</span>
            </button>
          )}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#008080]/10 text-[#008080] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight truncate">
                {title}
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B] truncate">{subtitle}</p>
            </div>
          </div>
        </div>

        {/* Right Controls: Date Filter, Refresh, Export */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700">
            <Calendar className="w-3.5 h-3.5 text-[#008080] shrink-0" />
            <select
              aria-label="Global date filter"
              value={filters.preset}
              onChange={(e) => onFiltersChange({ preset: e.target.value as DatePreset })}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none cursor-pointer pr-1"
            >
              {DATE_PRESET_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {filters.preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                aria-label="Custom start date"
                value={filters.startDate}
                onChange={(e) => onFiltersChange({ startDate: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#008080]"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                aria-label="Custom end date"
                value={filters.endDate}
                onChange={(e) => onFiltersChange({ endDate: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#008080]"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh live analytics"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#008080]' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {canExport && (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setExportOpen((p) => !p)}
                disabled={isExportingPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008080] hover:bg-[#006666] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingPdf ? 'Exporting PDF...' : 'Export Reports'}</span>
              </button>

              {exportOpen && (
                <div className="absolute right-0 mt-1.5 w-44 rounded-xl bg-white border border-slate-200 shadow-lg py-1 z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      onExportPdf();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#008080] flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-rose-600" />
                    <span>Export PDF Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      onExportCsv();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#008080] flex items-center gap-2 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Export CSV Data</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Metadata Strip (Zero-pill clean unboxed typography) */}
      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          <span>Active Range:</span>
          <span className="font-semibold text-slate-800">{dateWindowLabel || 'Last 30 Days'}</span>
          <span aria-hidden="true">·</span>
          <span>Timezone: Asia/Dhaka (UTC+6)</span>
        </div>
        {lastUpdated && (
          <div className="inline-flex items-center gap-1.5 tabular-nums text-slate-500">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Last Updated: {lastUpdated}</span>
          </div>
        )}
      </div>
    </div>
  );
};

// --- Contextual Global Filter Bar ---
export type AllowedFilterKey =
  | 'orderType'
  | 'sellerType'
  | 'paymentMethod'
  | 'orderStatus'
  | 'category'
  | 'district'
  | 'sellerId';

interface GlobalFilterBarProps {
  allowedFilters: AllowedFilterKey[];
  filters: AnalyticsFilterState;
  filterOptions?: AnalyticsOverviewResponse['filterOptions'];
  onFiltersChange: (next: Partial<AnalyticsFilterState>) => void;
  onReset: () => void;
}

export const GlobalFilterBar: React.FC<GlobalFilterBarProps> = ({
  allowedFilters,
  filters,
  filterOptions,
  onFiltersChange,
  onReset,
}) => {
  if (allowedFilters.length === 0) return null;

  const hasActiveFilter = allowedFilters.some((k) => filters[k] && filters[k] !== 'all');

  return (
    <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-wrap items-center gap-2.5">
      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mr-1">
        <Filter className="w-3.5 h-3.5 text-[#008080]" />
        <span>Filters</span>
      </div>

      {allowedFilters.includes('orderType') && (
        <select
          aria-label="Order Type filter"
          value={filters.orderType}
          onChange={(e) => onFiltersChange({ orderType: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#008080]"
        >
          <option value="all">All Order Types</option>
          <option value="retail">Retail</option>
          <option value="wholesale">Wholesale</option>
          <option value="import">Import</option>
        </select>
      )}

      {allowedFilters.includes('sellerType') && (
        <select
          aria-label="Seller Type filter"
          value={filters.sellerType}
          onChange={(e) => onFiltersChange({ sellerType: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#008080]"
        >
          <option value="all">All Seller Types</option>
          <option value="Retailer">Retailer</option>
          <option value="Wholesaler">Wholesaler</option>
          <option value="Importer">Importer</option>
        </select>
      )}

      {allowedFilters.includes('sellerId') && (
        <select
          aria-label="Seller filter"
          value={filters.sellerId}
          onChange={(e) => onFiltersChange({ sellerId: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#008080] max-w-[180px]"
        >
          <option value="all">All Sellers</option>
          {(filterOptions?.sellers || []).map((s, idx) => (
            <option key={`filter-seller-${s.id || 'unknown'}-${idx}`} value={s.id}>
              {s.name} ({s.type})
            </option>
          ))}
        </select>
      )}

      {allowedFilters.includes('category') && (
        <select
          aria-label="Product Category filter"
          value={filters.category}
          onChange={(e) => onFiltersChange({ category: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#008080]"
        >
          <option value="all">All Categories</option>
          {(filterOptions?.categories || []).map((c, idx) => (
            <option key={`filter-cat-${c}-${idx}`} value={c}>
              {c}
            </option>
          ))}
        </select>
      )}

      {allowedFilters.includes('paymentMethod') && (
        <select
          aria-label="Payment Method filter"
          value={filters.paymentMethod}
          onChange={(e) => onFiltersChange({ paymentMethod: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#008080]"
        >
          <option value="all">All Payment Methods</option>
          {(filterOptions?.paymentMethods || ['bKash', 'Nagad', 'Rocket', 'Bank Transfer', 'Cash on Delivery']).map(
            (pm, idx) => (
              <option key={`filter-pm-${pm}-${idx}`} value={pm}>
                {pm}
              </option>
            )
          )}
        </select>
      )}

      {allowedFilters.includes('orderStatus') && (
        <select
          aria-label="Order Status filter"
          value={filters.orderStatus}
          onChange={(e) => onFiltersChange({ orderStatus: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#008080]"
        >
          <option value="all">All Order Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      )}

      {allowedFilters.includes('district') && (
        <select
          aria-label="District filter"
          value={filters.district}
          onChange={(e) => onFiltersChange({ district: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#008080]"
        >
          <option value="all">All Districts</option>
          {(filterOptions?.districts || ['Dhaka']).map((d, idx) => (
            <option key={`filter-dist-${d}-${idx}`} value={d}>
              {d}
            </option>
          ))}
        </select>
      )}

      {hasActiveFilter && (
        <button
          type="button"
          onClick={onReset}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#008080] hover:bg-[#008080]/5 cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      )}
    </div>
  );
};

// --- Minimal KPI Metric Card ---
interface KpiMetricCardProps {
  label: string;
  value: string;
  previousLabel?: string;
  growthPercent?: number | null;
  direction?: 'up' | 'down' | 'flat';
  invertColors?: boolean; // e.g., Cancellation Rate down is good
  icon: React.ComponentType<{ className?: string }>;
  restricted?: boolean;
  footnote?: string;
}

export const KpiMetricCard: React.FC<KpiMetricCardProps> = ({
  label,
  value,
  previousLabel,
  growthPercent,
  direction = 'flat',
  invertColors = false,
  icon: Icon,
  restricted = false,
  footnote,
}) => {
  const isPositiveOutcome = invertColors ? direction === 'down' : direction === 'up';
  const isNegativeOutcome = invertColors ? direction === 'up' : direction === 'down';

  const trendColor =
    direction === 'flat' || growthPercent === 0
      ? 'text-slate-500'
      : isPositiveOutcome
      ? 'text-[#16A34A]'
      : isNegativeOutcome
      ? 'text-[#DC2626]'
      : 'text-slate-500';

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 leading-snug">{label}</span>
        <div className="w-8 h-8 rounded-lg bg-[#008080]/8 text-[#008080] flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" />
        </div>
      </div>

      {restricted ? (
        <div className="py-1 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500">
            <Lock className="w-3.5 h-3.5 text-amber-600" />
            <span>Financial Restricted</span>
          </div>
          <p className="text-[11px] text-slate-400">Requires Financial Analytics access</p>
        </div>
      ) : (
        <div>
          <div className="text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums tracking-tight">
            {value}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-500 tabular-nums truncate">
              {footnote || previousLabel || 'Current period'}
            </span>
            {growthPercent !== undefined && growthPercent !== null && (
              <span className={`inline-flex items-center gap-0.5 font-semibold tabular-nums shrink-0 ${trendColor}`}>
                {direction === 'up' ? (
                  <TrendingUp className="w-3 h-3" />
                ) : direction === 'down' ? (
                  <TrendingDown className="w-3 h-3" />
                ) : (
                  <Minus className="w-3 h-3" />
                )}
                <span>{formatPercent(growthPercent)}</span>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// --- Chart Card Wrapper ---
interface ChartCardProps {
  title: string;
  subtitle?: string;
  isEmpty?: boolean;
  emptyMessage?: string;
  children: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  isEmpty = false,
  emptyMessage = 'No recorded database activity in the selected range.',
  children,
  rightSlot,
}) => (
  <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex flex-col">
    <div className="flex items-start justify-between gap-2 mb-4">
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-[#0F172A] truncate">{title}</h3>
        {subtitle && <p className="text-xs text-[#64748B] mt-0.5 truncate">{subtitle}</p>}
      </div>
      {rightSlot}
    </div>
    {isEmpty ? (
      <div className="h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50 px-4">
        <BarChart3 className="w-7 h-7 text-slate-300 mb-2" />
        <p className="text-xs font-medium text-slate-500">{emptyMessage}</p>
      </div>
    ) : (
      <div className="w-full h-[250px] min-w-0">{children}</div>
    )}
  </div>
);

// --- Loading Skeleton / Error / Financial Restricted ---
export const AnalyticsSkeleton: React.FC = () => (
  <div className="space-y-5 animate-pulse" aria-label="Loading analytics">
    <div className="h-24 bg-white rounded-xl border border-slate-200" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-28 bg-white rounded-xl border border-slate-200" />
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="h-72 bg-white rounded-xl border border-slate-200" />
      <div className="h-72 bg-white rounded-xl border border-slate-200" />
    </div>
  </div>
);

export const AnalyticsErrorState: React.FC<{
  message: string;
  onRetry: () => void;
}> = ({ message, onRetry }) => (
  <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-3">
    <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
      <AlertCircle className="w-6 h-6" />
    </div>
    <h3 className="text-base font-bold text-slate-900">Unable to load analytics report</h3>
    <p className="text-xs text-slate-600 max-w-md mx-auto">{message}</p>
    <button
      type="button"
      onClick={onRetry}
      className="px-4 py-2 rounded-lg bg-[#008080] hover:bg-[#006666] text-white text-xs font-semibold cursor-pointer transition-colors"
    >
      Retry Loading
    </button>
  </div>
);

export const FinancialRestrictedNotice: React.FC<{
  onBack: () => void;
}> = ({ onBack }) => (
  <div className="bg-white rounded-xl border border-amber-200 p-8 text-center space-y-3">
    <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
      <Lock className="w-6 h-6" />
    </div>
    <h3 className="text-base font-bold text-slate-900">Sensitive Financial Access Required</h3>
    <p className="text-xs text-slate-600 max-w-md mx-auto">
      Your employee account does not have the Financial Analytics permission required to view Net Profit, Platform Commission, or Payment Ledger details. Contact a Super Admin to grant access.
    </p>
    <button
      type="button"
      onClick={onBack}
      className="px-4 py-2 rounded-lg bg-[#008080] hover:bg-[#006666] text-white text-xs font-semibold cursor-pointer transition-colors"
    >
      Return to Analytics Hub
    </button>
  </div>
);

// --- Entity Detail Inspector Modal (Order / Seller / Customer / Product / Transaction) ---
export interface InspectedEntity {
  type: 'order' | 'seller' | 'customer' | 'product' | 'transaction';
  title: string;
  data: Record<string, any>;
}

export const EntityInspectorModal: React.FC<{
  entity: InspectedEntity | null;
  onClose: () => void;
}> = ({ entity, onClose }) => {
  if (!entity) return null;
  const d = entity.data || {};

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={entity.title}
        className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full max-h-[85vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#008080]">
              {entity.type} Details
            </span>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">{entity.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {entity.type === 'order' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3 border border-slate-200/70">
              <div>
                <span className="text-slate-500 block">Order ID</span>
                <span className="font-mono font-bold text-slate-900">{d.id || d.orderId}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Order Segment</span>
                <span className="font-semibold text-slate-900 capitalize">{d.order_segment || d.orderType || 'retail'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Customer</span>
                <span className="font-semibold text-slate-900">{d.buyer_name || d.customerName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Total Amount</span>
                <span className="font-bold text-[#008080] tabular-nums">{formatBdt(d.total_amount ?? d.orderAmount)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Payment Status</span>
                <span className="font-semibold text-slate-800">{d.payment_status || d.paymentStatus || '—'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Order Status</span>
                <span className="font-semibold text-slate-800 capitalize">{d.status || d.orderStatus || '—'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">District</span>
                <span className="font-semibold text-slate-800">{d.buyer_district || 'Dhaka'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Courier</span>
                <span className="font-semibold text-slate-800">{d.courier_dispatch?.provider || d.delivery_partner || 'Unassigned'}</span>
              </div>
            </div>
            {Array.isArray(d.items) && d.items.length > 0 && (
              <div>
                <h4 className="font-bold text-slate-800 mb-2">Line Items</h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {d.items.map((it: any, idx: number) => (
                    <div key={`inspector-item-${it.product_id || 'item'}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{it.title}</p>
                        <p className="text-[11px] text-slate-500">Qty: {it.quantity}</p>
                      </div>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatBdt(Number(it.price || 0) * Number(it.quantity || 0))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {entity.type === 'seller' && (
          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200/70">
            <div>
              <span className="text-slate-500 block">Shop / Business Name</span>
              <span className="font-bold text-slate-900">{d.sellerName}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Seller Type</span>
              <span className="font-semibold text-slate-900">{d.sellerType}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Shop ID</span>
              <span className="font-mono text-slate-800">{d.shopId || d.sellerId}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Verification Status</span>
              <span className="font-semibold capitalize text-slate-900">{d.verificationStatus}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Owner / Contact</span>
              <span className="font-semibold text-slate-800">{d.ownerName || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Email</span>
              <span className="text-slate-800 break-all">{d.email || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Orders (Period)</span>
              <span className="font-bold text-slate-900 tabular-nums">{formatNumber(d.totalOrders)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Sales (Period)</span>
              <span className="font-bold text-[#008080] tabular-nums">{formatBdt(d.totalSales)}</span>
            </div>
            {d.platformCommission !== null && d.platformCommission !== undefined && (
              <div>
                <span className="text-slate-500 block">Platform Commission</span>
                <span className="font-bold text-slate-900 tabular-nums">{formatBdt(d.platformCommission)}</span>
              </div>
            )}
            <div>
              <span className="text-slate-500 block">Account Status</span>
              <span className="font-semibold capitalize text-slate-900">{d.sellerStatus}</span>
            </div>
          </div>
        )}

        {entity.type === 'customer' && (
          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200/70">
            <div>
              <span className="text-slate-500 block">Customer Name</span>
              <span className="font-bold text-slate-900">{d.customerName}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Customer ID</span>
              <span className="font-mono text-slate-800">{d.customerCode || d.customerId}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Email</span>
              <span className="text-slate-800 break-all">{d.email || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Phone</span>
              <span className="font-mono text-slate-800">{d.phone || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Registered Date</span>
              <span className="tabular-nums text-slate-800">{d.registrationDate || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Last Order Date</span>
              <span className="tabular-nums text-slate-800">{d.lastOrderDate || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Orders (Period / Lifetime)</span>
              <span className="font-bold tabular-nums text-slate-900">
                {formatNumber(d.totalOrders)} / {formatNumber(d.lifetimeOrders)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Total Purchase</span>
              <span className="font-bold text-[#008080] tabular-nums">{formatBdt(d.totalPurchase)}</span>
            </div>
          </div>
        )}

        {entity.type === 'product' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
              {d.productImage ? (
                <img
                  src={d.productImage}
                  alt={d.productName}
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                  <Package className="w-6 h-6" />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-bold text-slate-900 text-sm">{d.productName}</p>
                <p className="text-slate-500 mt-0.5">
                  {d.category} · {d.productType} · {d.sellerName}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 rounded-xl p-3 border border-slate-200/70">
              <div>
                <span className="text-slate-500 block">Unit Price</span>
                <span className="font-bold tabular-nums text-slate-900">{formatBdt(d.price)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Stock</span>
                <span className="font-bold tabular-nums text-slate-900">{formatNumber(d.stock)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Product Views</span>
                <span className="font-bold tabular-nums text-slate-900">{formatNumber(d.viewsCount)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Units Sold</span>
                <span className="font-bold tabular-nums text-slate-900">{formatNumber(d.totalUnitsSold)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Total Sales</span>
                <span className="font-bold tabular-nums text-[#008080]">{formatBdt(d.totalSales)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Conversion Rate</span>
                <span className="font-bold tabular-nums text-slate-900">{Number(d.conversionRate || 0).toFixed(1)}%</span>
              </div>
            </div>
          </div>
        )}

        {entity.type === 'transaction' && (
          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200/70">
            <div>
              <span className="text-slate-500 block">Transaction ID</span>
              <span className="font-mono font-bold text-slate-900">{d.transactionId}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Order ID</span>
              <span className="font-mono font-semibold text-[#008080]">{d.orderId}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Customer</span>
              <span className="font-semibold text-slate-900">{d.customerName}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Payment Method</span>
              <span className="font-semibold text-slate-900">{d.paymentMethod}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Payment Amount</span>
              <span className="font-bold text-[#008080] tabular-nums">{formatBdt(d.paymentAmount)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Due Amount</span>
              <span className="font-semibold tabular-nums text-slate-900">{formatBdt(d.dueAmount)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Sender Number</span>
              <span className="font-mono text-slate-800">{d.senderNumber || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Payment Status</span>
              <span className="font-semibold capitalize text-slate-900">{d.paymentStatus}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Payment Date</span>
              <span className="tabular-nums text-slate-800">{d.paymentDate || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Verified By</span>
              <span className="text-slate-800">{d.verifiedBy || '—'}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
