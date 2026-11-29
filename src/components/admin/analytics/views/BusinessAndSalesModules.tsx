import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  DollarSign,
  TrendingUp,
  ShoppingBag,
  Store,
  Users,
  Package,
  Truck,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  Info,
  ArrowRight,
  Layers,
  Award,
  CheckCircle2,
} from 'lucide-react';
import { AnalyticsModuleKey } from '../../../../services/analyticsApi';
import {
  CHART_COLORS,
  PIE_PALETTE,
  KpiMetricCard,
  ChartCard,
  InspectedEntity,
  formatBdt,
  formatNumber,
} from '../AnalyticsShared';
import { usePagination } from '../../../../hooks/usePagination';
import PaginationControl from '../../../PaginationControl';

// ============================================================================
// MODULE 1: BUSINESS OVERVIEW
// ============================================================================

interface BusinessOverviewProps {
  data: any;
  canViewFinancial: boolean;
  onNavigateModule: (moduleKey: AnalyticsModuleKey) => void;
}

export const BusinessOverviewDetailView: React.FC<BusinessOverviewProps> = ({
  data,
  canViewFinancial,
  onNavigateModule,
}) => {
  const k = data?.kpis || {};
  const charts = data?.charts || {};
  const healthScore = Number(data?.healthScore ?? 0);
  const healthFactors: Array<{
    key: string;
    label: string;
    weight: number;
    value: string;
    score: number;
  }> = data?.healthFactors || [];
  const alerts: Array<{
    id: string;
    title: string;
    severity: 'critical' | 'warning' | 'info';
    metricValue: string;
    description: string;
    targetModule: AnalyticsModuleKey;
  }> = data?.alerts || [];

  const healthTier =
    healthScore >= 80
      ? { label: 'Excellent Health', color: 'text-[#16A34A]', bar: 'bg-[#16A34A]', ring: 'border-emerald-200 bg-emerald-50' }
      : healthScore >= 60
      ? { label: 'Stable Operations', color: 'text-[#008080]', bar: 'bg-[#008080]', ring: 'border-teal-200 bg-teal-50' }
      : healthScore >= 40
      ? { label: 'Needs Attention', color: 'text-[#D97706]', bar: 'bg-[#D97706]', ring: 'border-amber-200 bg-amber-50' }
      : { label: 'Critical Risk', color: 'text-[#DC2626]', bar: 'bg-[#DC2626]', ring: 'border-rose-200 bg-rose-50' };

  const trendData = charts.salesRevenueTrend || [];
  const orderGrowthData = charts.orderGrowth || [];
  const customerGrowthData = charts.customerGrowth || [];
  const sellerGrowthData = charts.sellerGrowth || [];
  const segmentData = (charts.segmentSales || []).filter((s: any) => Number(s.value || 0) > 0);

  return (
    <div className="space-y-6">
      {/* 8 Executive KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetricCard
          label="Total GMV (Gross Sales)"
          value={formatBdt(k.totalGmv?.current)}
          previousLabel={`Prev: ${formatBdt(k.totalGmv?.previous)}`}
          growthPercent={k.totalGmv?.growthPercent}
          direction={k.totalGmv?.direction}
          icon={TrendingUp}
        />
        <KpiMetricCard
          label="Platform Revenue"
          value={formatBdt(k.platformRevenue?.current)}
          previousLabel={`Prev: ${formatBdt(k.platformRevenue?.previous)}`}
          growthPercent={k.platformRevenue?.growthPercent}
          direction={k.platformRevenue?.direction}
          restricted={!canViewFinancial || k.platformRevenue?.restricted}
          icon={DollarSign}
        />
        <KpiMetricCard
          label="Net Profit"
          value={formatBdt(k.netProfit?.current)}
          previousLabel={`Prev: ${formatBdt(k.netProfit?.previous)}`}
          growthPercent={k.netProfit?.growthPercent}
          direction={k.netProfit?.direction}
          restricted={!canViewFinancial || k.netProfit?.restricted}
          icon={Award}
        />
        <KpiMetricCard
          label="Total Orders"
          value={formatNumber(k.totalOrders?.current)}
          previousLabel={`Prev: ${formatNumber(k.totalOrders?.previous)}`}
          growthPercent={k.totalOrders?.growthPercent}
          direction={k.totalOrders?.direction}
          icon={ShoppingBag}
        />
        <KpiMetricCard
          label="Total Sellers"
          value={formatNumber(k.totalSellers?.totalCount)}
          footnote={`+${formatNumber(k.totalSellers?.current)} joined in period`}
          growthPercent={k.totalSellers?.growthPercent}
          direction={k.totalSellers?.direction}
          icon={Store}
        />
        <KpiMetricCard
          label="Total Customers"
          value={formatNumber(k.totalCustomers?.totalCount)}
          footnote={`+${formatNumber(k.totalCustomers?.current)} joined in period`}
          growthPercent={k.totalCustomers?.growthPercent}
          direction={k.totalCustomers?.direction}
          icon={Users}
        />
        <KpiMetricCard
          label="Total Products"
          value={formatNumber(k.totalProducts?.totalCount)}
          footnote={`+${formatNumber(k.totalProducts?.current)} added in period`}
          growthPercent={k.totalProducts?.growthPercent}
          direction={k.totalProducts?.direction}
          icon={Package}
        />
        <KpiMetricCard
          label="Active Deliveries"
          value={formatNumber(k.activeDeliveries?.current)}
          previousLabel={`Prev: ${formatNumber(k.activeDeliveries?.previous)}`}
          growthPercent={k.activeDeliveries?.growthPercent}
          direction={k.activeDeliveries?.direction}
          icon={Truck}
        />
      </div>

      {/* Business Health Score + Business Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Weighted Business Health Score */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#008080]" />
                <span>Business Health Score</span>
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Weighted 8-factor marketplace performance index (0–100 scale)
              </p>
            </div>
            <div className={`px-3 py-1.5 rounded-lg border text-right shrink-0 ${healthTier.ring}`}>
              <span className={`text-xl font-bold tabular-nums block leading-none ${healthTier.color}`}>
                {healthScore}/100
              </span>
              <span className={`text-[10px] font-semibold uppercase tracking-wide ${healthTier.color}`}>
                {healthTier.label}
              </span>
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${healthTier.bar}`}
              style={{ width: `${Math.max(2, Math.min(100, healthScore))}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {healthFactors.map((f, idx) => (
              <div
                key={`hf-${f.key || 'factor'}-${idx}`}
                className="px-3 py-2.5 rounded-lg border border-slate-100 bg-slate-50/70 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700 truncate">{f.label}</span>
                  <span className="font-bold text-slate-900 tabular-nums shrink-0">{f.value}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span>Weight: {f.weight}%</span>
                  <span className="tabular-nums font-semibold text-slate-600">Score {f.score}/100</span>
                </div>
                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#008080] rounded-full"
                    style={{ width: `${Math.max(0, Math.min(100, f.score))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Business Alerts Panel */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Live Business Alerts</span>
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Real-time operational & financial anomalies detected in SQLite
              </p>
            </div>
            <span className="text-xs font-bold tabular-nums text-slate-600">
              {alerts.length} Active
            </span>
          </div>

          {alerts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
              <p className="text-sm font-bold text-slate-800">All Marketplace Thresholds Healthy</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                No abnormal cancellation spikes, overdue shipments, or revenue drops detected in the active window.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-[360px] pr-1">
              {alerts.map((al, idx) => {
                const badgeStyle =
                  al.severity === 'critical'
                    ? 'border-rose-200 bg-rose-50/70'
                    : al.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-slate-200 bg-slate-50';
                const IconComp =
                  al.severity === 'critical'
                    ? AlertCircle
                    : al.severity === 'warning'
                    ? AlertTriangle
                    : Info;
                const iconColor =
                  al.severity === 'critical'
                    ? 'text-rose-600'
                    : al.severity === 'warning'
                    ? 'text-amber-600'
                    : 'text-[#008080]';

                return (
                  <div
                    key={`alert-${al.id || 'item'}-${idx}`}
                    className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${badgeStyle}`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <IconComp className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{al.title}</span>
                          <span className="text-[11px] font-bold tabular-nums text-slate-700">
                            · {al.metricValue}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{al.description}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateModule(al.targetModule)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#008080] text-xs font-semibold text-[#008080] shrink-0 cursor-pointer transition-colors"
                    >
                      <span>View Details</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 5 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Sales & Revenue Trend"
          subtitle={canViewFinancial ? 'Gross GMV vs Platform Revenue (৳ BDT)' : 'Gross GMV (৳ BDT)'}
          isEmpty={trendData.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area
                type="monotone"
                dataKey="gmv"
                name="Total GMV (৳)"
                stroke={CHART_COLORS.teal}
                fill={CHART_COLORS.teal}
                fillOpacity={0.14}
                strokeWidth={2}
              />
              {canViewFinancial && (
                <Area
                  type="monotone"
                  dataKey="platformRevenue"
                  name="Platform Revenue (৳)"
                  stroke={CHART_COLORS.indigo}
                  fill={CHART_COLORS.indigo}
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Retail vs Wholesale vs Import Sales"
          subtitle="Valid GMV contribution across all three vendor segments"
          isEmpty={segmentData.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={segmentData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={88}
                paddingAngle={3}
              >
                {segmentData.map((entry: any, idx: number) => (
                  <Cell key={`seg-cell-${entry?.name || 'seg'}-${idx}`} fill={PIE_PALETTE[idx % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(val: any) => formatBdt(Number(val))} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Order Growth" subtitle="Daily/Monthly orders created in period" isEmpty={orderGrowthData.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={orderGrowthData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Bar dataKey="orders" name="Orders" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Customer & Seller Growth" subtitle="New buyer & merchant registrations" isEmpty={customerGrowthData.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={customerGrowthData.map((c: any, idx: number) => ({
                label: c.label,
                customers: c.customers,
                sellers: sellerGrowthData[idx]?.sellers || 0,
              }))}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line type="monotone" dataKey="customers" name="New Customers" stroke={CHART_COLORS.indigo} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="sellers" name="New Sellers" stroke={CHART_COLORS.amber} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
};

// ============================================================================
// MODULE 2: SALES ANALYTICS
// ============================================================================

interface SalesAnalyticsProps {
  data: any;
  onInspect: (entity: InspectedEntity) => void;
}

export const SalesAnalyticsDetailView: React.FC<SalesAnalyticsProps> = ({ data, onInspect }) => {
  const k = data?.kpis || {};
  const br = data?.breakdown || {};
  const charts = data?.charts || {};
  const rows: any[] = data?.rows || [];
  const salesPagination = usePagination({ totalItems: rows.length });
  const paginatedRows = salesPagination.paginateItems(rows);

  const byOrderType = (charts.byOrderType || []).filter((x: any) => Number(x.sales || 0) > 0);

  return (
    <div className="space-y-6">
      {/* 6 Sales KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiMetricCard
          label="Total Sales (GMV)"
          value={formatBdt(k.totalSales?.current)}
          previousLabel={`Prev: ${formatBdt(k.totalSales?.previous)}`}
          growthPercent={k.totalSales?.growthPercent}
          direction={k.totalSales?.direction}
          icon={TrendingUp}
        />
        <KpiMetricCard
          label="Total Items Sold"
          value={formatNumber(k.totalItemsSold?.current)}
          previousLabel={`Prev: ${formatNumber(k.totalItemsSold?.previous)}`}
          growthPercent={k.totalItemsSold?.growthPercent}
          direction={k.totalItemsSold?.direction}
          icon={Package}
        />
        <KpiMetricCard
          label="Average Order Value"
          value={formatBdt(k.averageOrderValue?.current)}
          previousLabel={`Prev: ${formatBdt(k.averageOrderValue?.previous)}`}
          growthPercent={k.averageOrderValue?.growthPercent}
          direction={k.averageOrderValue?.direction}
          icon={ShoppingBag}
        />
        <KpiMetricCard
          label="Daily Sales (Today BST)"
          value={formatBdt(k.dailySales?.current)}
          footnote="Today Asia/Dhaka"
          icon={DollarSign}
        />
        <KpiMetricCard
          label="Monthly Sales (MTD)"
          value={formatBdt(k.monthlySales?.current)}
          footnote="Current calendar month"
          icon={Layers}
        />
        <KpiMetricCard
          label="Sales Growth"
          value={`${k.salesGrowth?.growthPercent >= 0 ? '+' : ''}${Number(k.salesGrowth?.growthPercent || 0).toFixed(1)}%`}
          previousLabel={`Prev: ${formatBdt(k.salesGrowth?.previous)}`}
          growthPercent={k.salesGrowth?.growthPercent}
          direction={k.salesGrowth?.direction}
          icon={TrendingUp}
        />
      </div>

      {/* Segment Breakdown Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500">Retail Sales</span>
            <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{formatBdt(br.retailSales)}</p>
          </div>
          <span className="text-xs font-bold text-[#008080]">B2C Retail</span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500">Wholesale Sales</span>
            <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{formatBdt(br.wholesaleSales)}</p>
          </div>
          <span className="text-xs font-bold text-indigo-600">B2B Bulk</span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500">Import Sales</span>
            <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{formatBdt(br.importSales)}</p>
          </div>
          <span className="text-xs font-bold text-amber-600">Direct Import</span>
        </div>
      </div>

      {/* 6 Sales Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Daily Sales Trend" subtitle="Sales volume per day in active window (৳)" isEmpty={(charts.dailyTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.dailyTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Area type="monotone" dataKey="sales" name="Sales (৳)" stroke={CHART_COLORS.teal} fill={CHART_COLORS.teal} fillOpacity={0.15} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Weekly Sales Trend" subtitle="Last 12 active weeks (৳)" isEmpty={(charts.weeklyTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.weeklyTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="sales" name="Weekly Sales (৳)" fill={CHART_COLORS.tealLight} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Monthly Sales Trend" subtitle="Month-over-month trajectory (৳)" isEmpty={(charts.monthlyTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.monthlyTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Line type="monotone" dataKey="sales" name="Monthly Sales (৳)" stroke={CHART_COLORS.indigo} strokeWidth={2.5} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Yearly Sales Comparison" subtitle="Annual marketplace sales summary (৳)" isEmpty={(charts.yearlyTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.yearlyTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="sales" name="Annual Sales (৳)" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Sales by Order Type" subtitle="Retail vs Wholesale vs Import share" isEmpty={byOrderType.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={byOrderType} dataKey="sales" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={85} paddingAngle={3}>
                {byOrderType.map((entry: any, i: number) => (
                  <Cell key={`otype-cell-${entry?.name || 'type'}-${i}`} fill={PIE_PALETTE[i % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Sales by Category" subtitle="Top 10 categories by order line sales (৳)" isEmpty={(charts.byCategory || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.byCategory || []} layout="vertical" margin={{ left: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: '#334155' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="sales" name="Category Sales (৳)" fill={CHART_COLORS.teal} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Sales Reports Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Sales Ledger Table</h3>
            <p className="text-xs text-[#64748B]">Click any Order ID to inspect full line-item breakdown</p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">{rows.length} Records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-3 px-4 font-semibold">Date (BST)</th>
                <th className="py-3 px-4 font-semibold">Order ID</th>
                <th className="py-3 px-4 font-semibold">Order Type</th>
                <th className="py-3 px-4 font-semibold">Seller</th>
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">Product</th>
                <th className="py-3 px-4 font-semibold text-right">Sales Amount</th>
                <th className="py-3 px-4 font-semibold">Order Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No sales orders recorded for the selected filters.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => (
                  <tr key={`sales-row-${r.orderId || 'order'}-${idx}`} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 tabular-nums text-slate-600 whitespace-nowrap">{r.date}</td>
                    <td className="py-3 px-4 font-mono font-bold">
                      <button
                        type="button"
                        onClick={() =>
                          onInspect({
                            type: 'order',
                            title: `Order #${r.orderId}`,
                            data: r.rawOrder || r,
                          })
                        }
                        className="text-[#008080] hover:underline cursor-pointer"
                      >
                        #{r.orderId}
                      </button>
                    </td>
                    <td className="py-3 px-4 capitalize font-medium text-slate-700">{r.orderType}</td>
                    <td className="py-3 px-4 text-slate-700 truncate max-w-[160px]">{r.sellerName}</td>
                    <td className="py-3 px-4 text-slate-700 truncate max-w-[140px]">{r.customerName}</td>
                    <td className="py-3 px-4 text-slate-700 truncate max-w-[180px]">{r.productName}</td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">
                      {formatBdt(r.salesAmount)}
                    </td>
                    <td className="py-3 px-4 capitalize font-semibold text-slate-700">{r.orderStatus}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={salesPagination.page}
          totalPages={salesPagination.totalPages}
          totalItems={salesPagination.totalItems}
          pageSize={salesPagination.pageSize}
          onPageChange={salesPagination.setPage}
          onPageSizeChange={salesPagination.setPageSize}
          itemLabel="records"
          hideWhenEmpty
        />
      </div>
    </div>
  );
};
