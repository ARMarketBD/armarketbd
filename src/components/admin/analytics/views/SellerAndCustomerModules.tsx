import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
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
  Store,
  BadgeCheck,
  Clock,
  Activity,
  Ban,
  Users,
  UserPlus,
  Repeat,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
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
// MODULE 5: SELLER ANALYTICS
// ============================================================================

interface SellerAnalyticsProps {
  data: any;
  canViewFinancial: boolean;
  onInspect: (entity: InspectedEntity) => void;
}

export const SellerAnalyticsDetailView: React.FC<SellerAnalyticsProps> = ({
  data,
  canViewFinancial,
  onInspect,
}) => {
  const k = data?.kpis || {};
  const types = data?.sellerTypes || {};
  const charts = data?.charts || {};
  const topSellers: any[] = data?.topPerformingSellers || [];
  const lowSellers: any[] = data?.lowestPerformingSellers || [];
  const rows: any[] = data?.rows || [];

  const sellerPagination = usePagination({ totalItems: rows.length });
  const paginatedRows = sellerPagination.paginateItems(rows);

  const typeDistData = (charts.typeDistribution || []).filter((x: any) => Number(x.value || 0) > 0);

  return (
    <div className="space-y-6">
      {/* 5 Seller Status KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiMetricCard label="Total Sellers" value={formatNumber(k.totalSellers)} icon={Store} />
        <KpiMetricCard label="Verified Sellers" value={formatNumber(k.verifiedSellers)} icon={BadgeCheck} />
        <KpiMetricCard label="Pending Verification" value={formatNumber(k.pendingVerification)} icon={Clock} />
        <KpiMetricCard label="Active Sellers (Orders)" value={formatNumber(k.activeSellers)} footnote={`Activation: ${k.activationRate || 0}%`} icon={Activity} />
        <KpiMetricCard label="Suspended / Banned" value={formatNumber(k.suspendedSellers)} icon={Ban} />
      </div>

      {/* Seller Type Split + Activation */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Retailers</span>
          <p className="text-xl font-bold text-[#008080] tabular-nums mt-1">{formatNumber(types.Retailer)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Wholesalers</span>
          <p className="text-xl font-bold text-indigo-600 tabular-nums mt-1">{formatNumber(types.Wholesaler)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Importers</span>
          <p className="text-xl font-bold text-amber-600 tabular-nums mt-1">{formatNumber(types.Importer)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Seller Activation Rate</span>
          <p className="text-xl font-bold text-emerald-600 tabular-nums mt-1">{Number(k.activationRate || 0).toFixed(1)}%</p>
        </div>
      </div>

      {/* Top vs Lowest Performing Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Top Performing Sellers</h3>
          <div className="divide-y divide-slate-100">
            {topSellers.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No sellers available.</p>
            ) : (
              topSellers.map((s, idx) => (
                <div key={`top-seller-${s.sellerId || 'unknown'}-${idx}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onInspect({ type: 'seller', title: s.sellerName, data: s })}
                    className="font-semibold text-[#008080] hover:underline text-left truncate cursor-pointer"
                  >
                    {s.sellerName} <span className="text-slate-400 font-normal">({s.sellerType})</span>
                  </button>
                  <div className="text-right tabular-nums shrink-0">
                    <span className="font-bold text-slate-900">{formatBdt(s.totalSales)}</span>
                    <span className="text-slate-400 ml-2">{s.totalOrders} orders</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Lowest Performing Sellers</h3>
          <div className="divide-y divide-slate-100">
            {lowSellers.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No sellers available.</p>
            ) : (
              lowSellers.map((s, idx) => (
                <div key={`low-seller-${s.sellerId || 'unknown'}-${idx}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onInspect({ type: 'seller', title: s.sellerName, data: s })}
                    className="font-semibold text-slate-800 hover:text-[#008080] hover:underline text-left truncate cursor-pointer"
                  >
                    {s.sellerName} <span className="text-slate-400 font-normal">({s.sellerType})</span>
                  </button>
                  <div className="text-right tabular-nums shrink-0">
                    <span className="font-bold text-slate-700">{formatBdt(s.totalSales)}</span>
                    <span className="text-slate-400 ml-2">{s.totalOrders} orders</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 4 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Seller Registration Trend" subtitle="New vendor signups across time" isEmpty={(charts.registrationTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.registrationTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Area type="monotone" dataKey="count" name="New Sellers" stroke={CHART_COLORS.teal} fill={CHART_COLORS.teal} fillOpacity={0.15} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Seller Type Distribution" subtitle="Retailers vs Wholesalers vs Importers" isEmpty={typeDistData.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={typeDistData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={84} paddingAngle={3}>
                {typeDistData.map((entry: any, i: number) => (
                  <Cell key={`seller-type-cell-${entry?.name || 'type'}-${i}`} fill={PIE_PALETTE[i % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Top Seller Performance (GMV)" subtitle="Sales volume by top marketplace vendors" isEmpty={(charts.topSellerPerformance || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.topSellerPerformance || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="sales" name="Total Sales (৳)" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Seller-wise Commission Contribution"
          subtitle={canViewFinancial ? 'Platform commission earned per seller (৳)' : 'Financial access required for commission data'}
          isEmpty={!canViewFinancial || (charts.revenueContribution || []).length === 0}
          emptyMessage={!canViewFinancial ? 'Restricted to admins with Financial Analytics access.' : 'No commission activity recorded.'}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.revenueContribution || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="commission" name="Commission (৳)" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Seller Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Seller Directory & Performance Table</h3>
            <p className="text-xs text-[#64748B]">Click any Seller Name to inspect vendor details</p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">{rows.length} Sellers</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-3 px-4 font-semibold">Seller Name</th>
                <th className="py-3 px-4 font-semibold">Seller Type</th>
                <th className="py-3 px-4 font-semibold">Verification</th>
                <th className="py-3 px-4 font-semibold text-right">Total Orders</th>
                <th className="py-3 px-4 font-semibold text-right">Total Sales</th>
                <th className="py-3 px-4 font-semibold text-right">Platform Commission</th>
                <th className="py-3 px-4 font-semibold">Seller Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No sellers match the selected filter.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => (
                  <tr key={`seller-row-${r.sellerId || 'unknown'}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold">
                      <button
                        type="button"
                        onClick={() => onInspect({ type: 'seller', title: r.sellerName, data: r })}
                        className="text-[#008080] hover:underline cursor-pointer text-left"
                      >
                        {r.sellerName}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{r.sellerType}</td>
                    <td className="py-3 px-4 capitalize text-slate-700">{r.verificationStatus}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-800">{formatNumber(r.totalOrders)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900">{formatBdt(r.totalSales)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#008080]">
                      {r.platformCommission !== null ? formatBdt(r.platformCommission) : 'Restricted'}
                    </td>
                    <td className="py-3 px-4 capitalize font-semibold text-slate-700">{r.sellerStatus}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={sellerPagination.page}
          totalPages={sellerPagination.totalPages}
          totalItems={sellerPagination.totalItems}
          pageSize={sellerPagination.pageSize}
          onPageChange={sellerPagination.setPage}
          onPageSizeChange={sellerPagination.setPageSize}
          itemLabel="sellers"
          hideWhenEmpty
        />
      </div>
    </div>
  );
};

// ============================================================================
// MODULE 6: CUSTOMER ANALYTICS
// ============================================================================

interface CustomerAnalyticsProps {
  data: any;
  onInspect: (entity: InspectedEntity) => void;
}

export const CustomerAnalyticsDetailView: React.FC<CustomerAnalyticsProps> = ({ data, onInspect }) => {
  const k = data?.kpis || {};
  const m = data?.metrics || {};
  const charts = data?.charts || {};
  const topCustomers: any[] = data?.topCustomers || [];
  const rows: any[] = data?.rows || [];

  const customerPagination = usePagination({ totalItems: rows.length });
  const paginatedRows = customerPagination.paginateItems(rows);

  const retentionData = (charts.retentionBreakdown || []).filter((x: any) => Number(x.value || 0) > 0);

  return (
    <div className="space-y-6">
      {/* 5 Customer KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiMetricCard label="Total Customers" value={formatNumber(k.totalCustomers)} icon={Users} />
        <KpiMetricCard
          label="New Customers"
          value={formatNumber(k.newCustomers?.current)}
          previousLabel={`Prev: ${formatNumber(k.newCustomers?.previous)}`}
          growthPercent={k.newCustomers?.growthPercent}
          direction={k.newCustomers?.direction}
          icon={UserPlus}
        />
        <KpiMetricCard label="Active Customers" value={formatNumber(k.activeCustomers)} footnote="Ordered in window" icon={Activity} />
        <KpiMetricCard label="Returning Customers" value={formatNumber(k.returningCustomers)} footnote="2+ lifetime orders" icon={Repeat} />
        <KpiMetricCard label="First-Time Buyers" value={formatNumber(k.firstTimeBuyers)} footnote="1 lifetime order" icon={ShoppingBag} />
      </div>

      {/* 4 Behavioral Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Repeat Purchase Rate</span>
          <p className="text-xl font-bold text-[#008080] tabular-nums mt-1">{Number(m.repeatPurchaseRate || 0).toFixed(1)}%</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Customer Retention</span>
          <p className="text-xl font-bold text-indigo-600 tabular-nums mt-1">{Number(m.customerRetention || 0).toFixed(1)}%</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Average Purchase Value</span>
          <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">{formatBdt(m.averagePurchaseValue)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Customer Order Frequency</span>
          <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">{Number(m.customerOrderFrequency || 0).toFixed(2)}x</p>
        </div>
      </div>

      {/* Top Customers Leaderboard */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#008080]" />
            <span>Top Customers by Purchase Spend</span>
          </h3>
          <span className="text-xs text-slate-400">Active Period</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {topCustomers.length === 0 ? (
            <p className="text-xs text-slate-500 col-span-full py-4 text-center">No customer spend recorded yet.</p>
          ) : (
            topCustomers.map((c, idx) => (
              <button
                key={`top-customer-${c.customerId || 'unknown'}-${idx}`}
                type="button"
                onClick={() => onInspect({ type: 'customer', title: c.customerName, data: c })}
                className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-[#008080] bg-slate-50/70 transition-colors cursor-pointer"
              >
                <p className="text-xs font-bold text-[#008080] truncate">{c.customerName}</p>
                <p className="text-base font-bold text-slate-900 tabular-nums mt-1">{formatBdt(c.totalPurchase)}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">{c.totalOrders} orders in window</p>
              </button>
            ))
          )}
        </div>
      </div>

      {/* 3 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <ChartCard title="Customer Registration Trend" subtitle="New buyer signups over time" isEmpty={(charts.registrationTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.registrationTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Area type="monotone" dataKey="count" name="Customers" stroke={CHART_COLORS.teal} fill={CHART_COLORS.teal} fillOpacity={0.16} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Top Customer Sales" subtitle="Highest-spending customers (৳)" isEmpty={(charts.topCustomerSales || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.topCustomerSales || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="purchase" name="Total Purchase (৳)" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Retention Breakdown" subtitle="Returning vs First-Time Buyers" isEmpty={retentionData.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={retentionData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={46} outerRadius={80} paddingAngle={3}>
                {retentionData.map((entry: any, i: number) => (
                  <Cell key={`retention-cell-${entry?.name || 'bucket'}-${i}`} fill={PIE_PALETTE[i % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Customer Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Customer Analytics Table</h3>
            <p className="text-xs text-[#64748B]">Click any Customer Name to inspect profile & order summary</p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">{rows.length} Customers</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-3 px-4 font-semibold">Customer Name</th>
                <th className="py-3 px-4 font-semibold">Registration Date</th>
                <th className="py-3 px-4 font-semibold text-right">Total Orders</th>
                <th className="py-3 px-4 font-semibold text-right">Total Purchase</th>
                <th className="py-3 px-4 font-semibold">Last Order Date</th>
                <th className="py-3 px-4 font-semibold">Customer Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No customers registered yet.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => (
                  <tr key={`customer-row-${r.customerId || 'unknown'}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold">
                      <button
                        type="button"
                        onClick={() => onInspect({ type: 'customer', title: r.customerName, data: r })}
                        className="text-[#008080] hover:underline cursor-pointer text-left"
                      >
                        {r.customerName}
                      </button>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">{r.registrationDate}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-800">{formatNumber(r.totalOrders)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900">{formatBdt(r.totalPurchase)}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">{r.lastOrderDate}</td>
                    <td className="py-3 px-4 capitalize font-semibold text-slate-700">{r.customerStatus}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={customerPagination.page}
          totalPages={customerPagination.totalPages}
          totalItems={customerPagination.totalItems}
          pageSize={customerPagination.pageSize}
          onPageChange={customerPagination.setPage}
          onPageSizeChange={customerPagination.setPageSize}
          itemLabel="customers"
          hideWhenEmpty
        />
      </div>
    </div>
  );
};
