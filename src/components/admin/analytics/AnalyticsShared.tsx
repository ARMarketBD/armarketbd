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
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { cn } from '../../../lib/utils';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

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
    <div className="bg-card rounded-xl border border-border p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          {onBackToMain && (
            <Button
              type="button"
              onClick={onBackToMain}
              variant="ghost" size="sm" className="mb-2"
            >
              <ArrowLeft data-icon="inline-start" />
              <span>Analytics &amp; Reports</span>
              <ChevronRight />
              <span className="text-muted-foreground">{title}</span>
            </Button>
          )}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight truncate">
                {title}
              </h1>
              <p className="text-xs sm:text-sm text-info truncate">{subtitle}</p>
            </div>
          </div>
        </div>

        {/* Right Controls: Date Filter, Refresh, Export */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-muted text-xs text-foreground">
            <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
            <select
              aria-label="Global date filter"
              value={filters.preset}
              onChange={(e) => onFiltersChange({ preset: e.target.value as DatePreset })}
              className="bg-transparent font-semibold text-foreground focus:outline-none cursor-pointer pr-1"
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
              <Input
                type="date"
                aria-label="Custom start date"
                value={filters.startDate}
                onChange={(e) => onFiltersChange({ startDate: e.target.value })}
              />
              <span className="text-xs text-muted-foreground">to</span>
              <Input
                type="date"
                aria-label="Custom end date"
                value={filters.endDate}
                onChange={(e) => onFiltersChange({ endDate: e.target.value })}
              />
            </div>
          )}

          <Button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh live analytics"
            variant="outline"
          >
            <RefreshCw data-icon="inline-start" className={cn(isRefreshing ? 'animate-spin' : '')} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>

          {canExport && (
            <div className="relative" ref={menuRef}>
              <Button
                type="button"
                onClick={() => setExportOpen((p) => !p)}
                disabled={isExportingPdf}
              >
                <Download data-icon="inline-start" />
                <span>{isExportingPdf ? 'Exporting PDF...' : 'Export Reports'}</span>
              </Button>

              {exportOpen && (
                <div className="absolute right-0 mt-1.5 w-44 rounded-xl bg-card border border-border shadow-lg py-1 z-30">
                  <Button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      onExportPdf();
                    }}
                    variant="ghost" className="w-full justify-start"
                  >
                    <FileText data-icon="inline-start" />
                    <span>Export PDF Report</span>
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      onExportCsv();
                    }}
                    variant="ghost" className="w-full justify-start"
                  >
                    <FileSpreadsheet data-icon="inline-start" />
                    <span>Export CSV Data</span>
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Metadata Strip (Zero-pill clean unboxed typography) */}
      <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          <span>Active Range:</span>
          <span className="font-semibold text-foreground">{dateWindowLabel || 'Last 30 Days'}</span>
          <span aria-hidden="true">·</span>
          <span>Timezone: Asia/Dhaka (UTC+6)</span>
        </div>
        {lastUpdated && (
          <div className="inline-flex items-center gap-1.5 tabular-nums text-muted-foreground">
            <Clock className="w-3.5 h-3.5 text-muted-foreground" />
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
    <div className="bg-card rounded-xl border border-border px-4 py-3 flex flex-wrap items-center gap-2.5">
      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground mr-1">
        <Filter className="w-3.5 h-3.5 text-primary" />
        <span>Filters</span>
      </div>

      {allowedFilters.includes('orderType') && (
        <NativeSelect
          aria-label="Order Type filter"
          value={filters.orderType}
          onChange={(e) => onFiltersChange({ orderType: e.target.value })}
        >
          <NativeSelectOption value="all">All Order Types</NativeSelectOption>
          <NativeSelectOption value="retail">Retail</NativeSelectOption>
          <NativeSelectOption value="wholesale">Wholesale</NativeSelectOption>
          <NativeSelectOption value="import">Import</NativeSelectOption>
        </NativeSelect>
      )}

      {allowedFilters.includes('sellerType') && (
        <NativeSelect
          aria-label="Seller Type filter"
          value={filters.sellerType}
          onChange={(e) => onFiltersChange({ sellerType: e.target.value })}
        >
          <NativeSelectOption value="all">All Seller Types</NativeSelectOption>
          <NativeSelectOption value="Retailer">Retailer</NativeSelectOption>
          <NativeSelectOption value="Wholesaler">Wholesaler</NativeSelectOption>
          <NativeSelectOption value="Importer">Importer</NativeSelectOption>
        </NativeSelect>
      )}

      {allowedFilters.includes('sellerId') && (
        <NativeSelect
          aria-label="Seller filter"
          value={filters.sellerId}
          onChange={(e) => onFiltersChange({ sellerId: e.target.value })}
          className="max-w-[180px]"
        >
          <NativeSelectOption value="all">All Sellers</NativeSelectOption>
          {(filterOptions?.sellers || []).map((s, idx) => (
            <NativeSelectOption key={`filter-seller-${s.id || 'unknown'}-${idx}`} value={s.id}>
              {s.name} ({s.type})
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}

      {allowedFilters.includes('category') && (
        <NativeSelect
          aria-label="Product Category filter"
          value={filters.category}
          onChange={(e) => onFiltersChange({ category: e.target.value })}
        >
          <NativeSelectOption value="all">All Categories</NativeSelectOption>
          {(filterOptions?.categories || []).map((c, idx) => (
            <NativeSelectOption key={`filter-cat-${c}-${idx}`} value={c}>
              {c}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}

      {allowedFilters.includes('paymentMethod') && (
        <NativeSelect
          aria-label="Payment Method filter"
          value={filters.paymentMethod}
          onChange={(e) => onFiltersChange({ paymentMethod: e.target.value })}
        >
          <NativeSelectOption value="all">All Payment Methods</NativeSelectOption>
          {(filterOptions?.paymentMethods || ['bKash', 'Nagad', 'Rocket', 'Bank Transfer', 'Cash on Delivery']).map(
            (pm, idx) => (
              <NativeSelectOption key={`filter-pm-${pm}-${idx}`} value={pm}>
                {pm}
              </NativeSelectOption>
            )
          )}
        </NativeSelect>
      )}

      {allowedFilters.includes('orderStatus') && (
        <NativeSelect
          aria-label="Order Status filter"
          value={filters.orderStatus}
          onChange={(e) => onFiltersChange({ orderStatus: e.target.value })}
        >
          <NativeSelectOption value="all">All Order Statuses</NativeSelectOption>
          <NativeSelectOption value="pending">Pending</NativeSelectOption>
          <NativeSelectOption value="confirmed">Confirmed</NativeSelectOption>
          <NativeSelectOption value="processing">Processing</NativeSelectOption>
          <NativeSelectOption value="shipped">Shipped</NativeSelectOption>
          <NativeSelectOption value="delivered">Delivered</NativeSelectOption>
          <NativeSelectOption value="completed">Completed</NativeSelectOption>
          <NativeSelectOption value="cancelled">Cancelled</NativeSelectOption>
        </NativeSelect>
      )}

      {allowedFilters.includes('district') && (
        <NativeSelect
          aria-label="District filter"
          value={filters.district}
          onChange={(e) => onFiltersChange({ district: e.target.value })}
        >
          <NativeSelectOption value="all">All Districts</NativeSelectOption>
          {(filterOptions?.districts || ['Dhaka']).map((d, idx) => (
            <NativeSelectOption key={`filter-dist-${d}-${idx}`} value={d}>
              {d}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}

      {hasActiveFilter && (
        <Button
          type="button"
          onClick={onReset}
          variant="ghost" size="sm" className="ml-auto"
        >
          <RotateCcw data-icon="inline-start" />
          <span>Reset</span>
        </Button>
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
      ? 'text-muted-foreground'
      : isPositiveOutcome
      ? 'text-primary'
      : isNegativeOutcome
      ? 'text-destructive'
      : 'text-muted-foreground';

  return (
    <div className="bg-card rounded-xl border border-border p-4 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground leading-snug">{label}</span>
        <div className="w-8 h-8 rounded-lg bg-primary/8 text-primary flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" />
        </div>
      </div>

      {restricted ? (
        <div className="py-1 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
            <Lock className="w-3.5 h-3.5 text-warning" />
            <span>Financial Restricted</span>
          </div>
          <p className="text-[11px] text-muted-foreground">Requires Financial Analytics access</p>
        </div>
      ) : (
        <div>
          <div className="text-xl sm:text-2xl font-bold text-foreground tabular-nums tracking-tight">
            {value}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-muted-foreground tabular-nums truncate">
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
  <div className="bg-card rounded-xl border border-border p-4 sm:p-5 flex flex-col">
    <div className="flex items-start justify-between gap-2 mb-4">
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-foreground truncate">{title}</h3>
        {subtitle && <p className="text-xs text-info mt-0.5 truncate">{subtitle}</p>}
      </div>
      {rightSlot}
    </div>
    {isEmpty ? (
      <div className="h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-border rounded-lg bg-muted/50 px-4">
        <BarChart3 className="w-7 h-7 text-muted-foreground mb-2" />
        <p className="text-xs font-medium text-muted-foreground">{emptyMessage}</p>
      </div>
    ) : (
      <div className="w-full h-[250px] min-w-0">{children}</div>
    )}
  </div>
);

// --- Loading Skeleton / Error / Financial Restricted ---
export const AnalyticsSkeleton: React.FC = () => (
  <div className="space-y-5 animate-pulse" aria-label="Loading analytics">
    <div className="h-24 bg-card rounded-xl border border-border" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-28 bg-card rounded-xl border border-border" />
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="h-72 bg-card rounded-xl border border-border" />
      <div className="h-72 bg-card rounded-xl border border-border" />
    </div>
  </div>
);

export const AnalyticsErrorState: React.FC<{
  message: string;
  onRetry: () => void;
}> = ({ message, onRetry }) => (
  <div className="bg-card rounded-xl border border-destructive/30 p-8 text-center space-y-3">
    <div className="w-11 h-11 rounded-full bg-destructive/8 text-destructive flex items-center justify-center mx-auto">
      <AlertCircle className="w-6 h-6" />
    </div>
    <h3 className="text-base font-bold text-foreground">Unable to load analytics report</h3>
    <p className="text-xs text-muted-foreground max-w-md mx-auto">{message}</p>
    <Button
      type="button"
      onClick={onRetry}
    >
      Retry Loading
    </Button>
  </div>
);

export const FinancialRestrictedNotice: React.FC<{
  onBack: () => void;
}> = ({ onBack }) => (
  <div className="bg-card rounded-xl border border-warning/30 p-8 text-center space-y-3">
    <div className="w-11 h-11 rounded-full bg-warning/8 text-warning flex items-center justify-center mx-auto">
      <Lock className="w-6 h-6" />
    </div>
    <h3 className="text-base font-bold text-foreground">Sensitive Financial Access Required</h3>
    <p className="text-xs text-muted-foreground max-w-md mx-auto">
      Your employee account does not have the Financial Analytics permission required to view Net Profit, Platform Commission, or Payment Ledger details. Contact a Super Admin to grant access.
    </p>
    <Button
      type="button"
      onClick={onBack}
    >
      Return to Analytics Hub
    </Button>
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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="block sm:max-w-lg max-h-[85vh] overflow-y-auto p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              {entity.type} Details
            </span>
            <DialogTitle className="text-lg font-bold text-foreground mt-0.5">{entity.title}</DialogTitle>
          </div>
          <Button
            type="button"
            onClick={onClose}
            aria-label="Close detail modal"
            variant="ghost" size="icon-sm"
          >
            <X />
          </Button>
        </div>

        {entity.type === 'order' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-muted rounded-xl p-3 border border-border">
              <div>
                <span className="text-muted-foreground block">Order ID</span>
                <span className="font-mono font-bold text-foreground">{d.id || d.orderId}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Order Segment</span>
                <span className="font-semibold text-foreground capitalize">{d.order_segment || d.orderType || 'retail'}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Customer</span>
                <span className="font-semibold text-foreground">{d.buyer_name || d.customerName}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Total Amount</span>
                <span className="font-bold text-primary tabular-nums">{formatBdt(d.total_amount ?? d.orderAmount)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Payment Status</span>
                <span className="font-semibold text-foreground">{d.payment_status || d.paymentStatus || '—'}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Order Status</span>
                <span className="font-semibold text-foreground capitalize">{d.status || d.orderStatus || '—'}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">District</span>
                <span className="font-semibold text-foreground">{d.buyer_district || 'Dhaka'}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Courier</span>
                <span className="font-semibold text-foreground">{d.courier_dispatch?.provider || d.delivery_partner || 'Unassigned'}</span>
              </div>
            </div>
            {Array.isArray(d.items) && d.items.length > 0 && (
              <div>
                <h4 className="font-bold text-foreground mb-2">Line Items</h4>
                <div className="divide-y divide-border border border-border rounded-xl overflow-hidden">
                  {d.items.map((it: any, idx: number) => (
                    <div key={`inspector-item-${it.product_id || 'item'}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2 bg-card">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">{it.title}</p>
                        <p className="text-[11px] text-muted-foreground">Qty: {it.quantity}</p>
                      </div>
                      <span className="font-semibold text-foreground tabular-nums">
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
          <div className="grid grid-cols-2 gap-3 text-xs bg-muted rounded-xl p-4 border border-border">
            <div>
              <span className="text-muted-foreground block">Shop / Business Name</span>
              <span className="font-bold text-foreground">{d.sellerName}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Seller Type</span>
              <span className="font-semibold text-foreground">{d.sellerType}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Shop ID</span>
              <span className="font-mono text-foreground">{d.shopId || d.sellerId}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Verification Status</span>
              <span className="font-semibold capitalize text-foreground">{d.verificationStatus}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Owner / Contact</span>
              <span className="font-semibold text-foreground">{d.ownerName || '—'}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Email</span>
              <span className="text-foreground break-all">{d.email || '—'}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Orders (Period)</span>
              <span className="font-bold text-foreground tabular-nums">{formatNumber(d.totalOrders)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Sales (Period)</span>
              <span className="font-bold text-primary tabular-nums">{formatBdt(d.totalSales)}</span>
            </div>
            {d.platformCommission !== null && d.platformCommission !== undefined && (
              <div>
                <span className="text-muted-foreground block">Platform Commission</span>
                <span className="font-bold text-foreground tabular-nums">{formatBdt(d.platformCommission)}</span>
              </div>
            )}
            <div>
              <span className="text-muted-foreground block">Account Status</span>
              <span className="font-semibold capitalize text-foreground">{d.sellerStatus}</span>
            </div>
          </div>
        )}

        {entity.type === 'customer' && (
          <div className="grid grid-cols-2 gap-3 text-xs bg-muted rounded-xl p-4 border border-border">
            <div>
              <span className="text-muted-foreground block">Customer Name</span>
              <span className="font-bold text-foreground">{d.customerName}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Customer ID</span>
              <span className="font-mono text-foreground">{d.customerCode || d.customerId}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Email</span>
              <span className="text-foreground break-all">{d.email || '—'}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Phone</span>
              <span className="font-mono text-foreground">{d.phone || '—'}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Registered Date</span>
              <span className="tabular-nums text-foreground">{d.registrationDate || '—'}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Last Order Date</span>
              <span className="tabular-nums text-foreground">{d.lastOrderDate || '—'}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Orders (Period / Lifetime)</span>
              <span className="font-bold tabular-nums text-foreground">
                {formatNumber(d.totalOrders)} / {formatNumber(d.lifetimeOrders)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Total Purchase</span>
              <span className="font-bold text-primary tabular-nums">{formatBdt(d.totalPurchase)}</span>
            </div>
          </div>
        )}

        {entity.type === 'product' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-3 bg-muted p-3 rounded-xl border border-border">
              {d.productImage ? (
                <img
                  src={d.productImage}
                  alt={d.productName}
                  className="w-14 h-14 rounded-lg object-cover border border-border shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-accent flex items-center justify-center text-muted-foreground shrink-0">
                  <Package className="w-6 h-6" />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-bold text-foreground text-sm">{d.productName}</p>
                <p className="text-muted-foreground mt-0.5">
                  {d.category} · {d.productType} · {d.sellerName}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-muted rounded-xl p-3 border border-border">
              <div>
                <span className="text-muted-foreground block">Unit Price</span>
                <span className="font-bold tabular-nums text-foreground">{formatBdt(d.price)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Stock</span>
                <span className="font-bold tabular-nums text-foreground">{formatNumber(d.stock)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Product Views</span>
                <span className="font-bold tabular-nums text-foreground">{formatNumber(d.viewsCount)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Units Sold</span>
                <span className="font-bold tabular-nums text-foreground">{formatNumber(d.totalUnitsSold)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Total Sales</span>
                <span className="font-bold tabular-nums text-primary">{formatBdt(d.totalSales)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Conversion Rate</span>
                <span className="font-bold tabular-nums text-foreground">{Number(d.conversionRate || 0).toFixed(1)}%</span>
              </div>
            </div>
          </div>
        )}

        {entity.type === 'transaction' && (
          <div className="grid grid-cols-2 gap-3 text-xs bg-muted rounded-xl p-4 border border-border">
            <div>
              <span className="text-muted-foreground block">Transaction ID</span>
              <span className="font-mono font-bold text-foreground">{d.transactionId}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Order ID</span>
              <span className="font-mono font-semibold text-primary">{d.orderId}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Customer</span>
              <span className="font-semibold text-foreground">{d.customerName}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Payment Method</span>
              <span className="font-semibold text-foreground">{d.paymentMethod}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Payment Amount</span>
              <span className="font-bold text-primary tabular-nums">{formatBdt(d.paymentAmount)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Due Amount</span>
              <span className="font-semibold tabular-nums text-foreground">{formatBdt(d.dueAmount)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Sender Number</span>
              <span className="font-mono text-foreground">{d.senderNumber || '—'}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Payment Status</span>
              <span className="font-semibold capitalize text-foreground">{d.paymentStatus}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Payment Date</span>
              <span className="tabular-nums text-foreground">{d.paymentDate || '—'}</span>
            </div>
            <div>
              <span className="text-muted-foreground block">Verified By</span>
              <span className="text-foreground">{d.verifiedBy || '—'}</span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
