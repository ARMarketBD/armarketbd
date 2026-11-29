import React from 'react';
import {
  ResponsiveContainer,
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
  Truck,
  CheckCircle2,
  Clock,
  XCircle,
  RotateCcw,
  Eye,
  MousePointerClick,
  TicketPercent,
  Megaphone,
  Percent,
  Users,
  DollarSign,
} from 'lucide-react';
import {
  CHART_COLORS,
  PIE_PALETTE,
  KpiMetricCard,
  ChartCard,
  formatBdt,
  formatNumber,
} from '../AnalyticsShared';
import { usePagination } from '../../../../hooks/usePagination';
import PaginationControl from '../../../PaginationControl';

// ============================================================================
// MODULE 9: DELIVERY & OPERATIONS ANALYTICS
// ============================================================================

export const DeliveryOperationsDetailView: React.FC<{ data: any }> = ({ data }) => {
  const k = data?.kpis || {};
  const m = data?.metrics || {};
  const charts = data?.charts || {};
  const rows: any[] = data?.rows || [];
  const deliveryPagination = usePagination({ totalItems: rows.length });
  const paginatedRows = deliveryPagination.paginateItems(rows);

  const statusData = (charts.statusBreakdown || []).filter((x: any) => Number(x.value || 0) > 0);

  return (
    <div className="space-y-6">
      {/* 6 Shipment KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <KpiMetricCard label="Total Shipments" value={formatNumber(k.totalShipments)} icon={Truck} />
        <KpiMetricCard label="Delivered" value={formatNumber(k.deliveredShipments)} icon={CheckCircle2} />
        <KpiMetricCard label="Pending / Transit" value={formatNumber(k.pendingShipments)} icon={Clock} />
        <KpiMetricCard label="Failed Deliveries" value={formatNumber(k.failedDeliveries)} icon={XCircle} />
        <KpiMetricCard label="Returned Orders" value={formatNumber(k.returnedOrders)} icon={RotateCcw} />
        <KpiMetricCard
          label="Avg Delivery Time"
          value={k.averageDeliveryHours ? `${k.averageDeliveryHours}h` : '0h'}
          footnote="Dispatched to delivered"
          icon={Clock}
        />
      </div>

      {/* Operational Rates Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Delivery Success Rate</span>
          <p className="text-xl font-bold text-[#16A34A] tabular-nums mt-1">{Number(m.deliverySuccessRate || 0).toFixed(1)}%</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Delivery Failure Rate</span>
          <p className="text-xl font-bold text-rose-600 tabular-nums mt-1">{Number(m.deliveryFailureRate || 0).toFixed(1)}%</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Return-to-Origin (RTO) Rate</span>
          <p className="text-xl font-bold text-amber-600 tabular-nums mt-1">{Number(m.rtoRate || 0).toFixed(1)}%</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <span className="text-xs font-semibold text-slate-500">Delivery Charge Collected</span>
          <p className="text-xl font-bold text-[#008080] tabular-nums mt-1">{formatBdt(m.deliveryChargeCollected)}</p>
        </div>
      </div>

      {/* 4 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Delivery Status Breakdown" subtitle="Delivered vs In-Transit vs Failed vs Returned" isEmpty={statusData.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={84} paddingAngle={3}>
                {statusData.map((entry: any, i: number) => (
                  <Cell key={`del-status-cell-${entry?.name || 'st'}-${i}`} fill={PIE_PALETTE[i % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Courier-wise Performance" subtitle="Total vs Delivered vs Failed shipments per courier" isEmpty={(charts.courierPerformance || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.courierPerformance || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="delivered" name="Delivered" fill={CHART_COLORS.emerald} radius={[4, 4, 0, 0]} />
              <Bar dataKey="failed" name="Failed" fill={CHART_COLORS.crimson} radius={[4, 4, 0, 0]} />
              <Bar dataKey="returned" name="Returned" fill={CHART_COLORS.amber} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="District-wise Sales & Orders" subtitle="Top Bangladesh delivery districts by GMV (৳)" isEmpty={(charts.districtSales || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.districtSales || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="district" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any, name: any) => (String(name).includes('Sales') ? formatBdt(Number(v)) : v)} />
              <Bar dataKey="sales" name="District Sales (৳)" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Average Delivery Time Trend" subtitle="Average transit hours from dispatch to completion" isEmpty={(charts.deliveryTimeTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.deliveryTimeTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Line type="monotone" dataKey="avgHours" name="Avg Hours" stroke={CHART_COLORS.indigo} strokeWidth={2.5} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Shipments Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Delivery & Courier Shipment Ledger</h3>
            <p className="text-xs text-[#64748B]">Courier tracking, district routing, timestamps & delivery fees</p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">{rows.length} Shipments</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-3 px-4 font-semibold">Order ID</th>
                <th className="py-3 px-4 font-semibold">Courier Name</th>
                <th className="py-3 px-4 font-semibold">District</th>
                <th className="py-3 px-4 font-semibold">Shipment Date</th>
                <th className="py-3 px-4 font-semibold">Delivery Date</th>
                <th className="py-3 px-4 font-semibold">Delivery Status</th>
                <th className="py-3 px-4 font-semibold text-right">Delivery Charge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No shipments match the selected criteria.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => (
                  <tr key={`ship-row-${r.orderId || 'ord'}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-[#008080]">#{r.orderId}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{r.courierName}</td>
                    <td className="py-3 px-4 text-slate-700">{r.district}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">{r.shipmentDate}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">{r.deliveryDate}</td>
                    <td className="py-3 px-4 capitalize font-semibold text-slate-800">{r.deliveryStatus}</td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">{formatBdt(r.deliveryCharge)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={deliveryPagination.page}
          totalPages={deliveryPagination.totalPages}
          totalItems={deliveryPagination.totalItems}
          pageSize={deliveryPagination.pageSize}
          onPageChange={deliveryPagination.setPage}
          onPageSizeChange={deliveryPagination.setPageSize}
          itemLabel="shipments"
          hideWhenEmpty
        />
      </div>
    </div>
  );
};

// ============================================================================
// MODULE 10: MARKETING & TRAFFIC ANALYTICS
// ============================================================================

export const MarketingTrafficDetailView: React.FC<{ data: any }> = ({ data }) => {
  const k = data?.kpis || {};
  const eng = data?.engagement || {};
  const charts = data?.charts || {};
  const rows: any[] = data?.rows || [];
  const marketingPagination = usePagination({ totalItems: rows.length });
  const paginatedRows = marketingPagination.paginateItems(rows);

  const sourceData = (charts.trafficSources || []).filter((x: any) => Number(x.value || 0) > 0);
  const deviceData = (charts.deviceDistribution || []).filter((x: any) => Number(x.value || 0) > 0);

  return (
    <div className="space-y-6">
      {/* 8 Traffic & Campaign KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <KpiMetricCard
          label="Total Storefront Views"
          value={formatNumber(k.totalViews?.current)}
          previousLabel={`Prev: ${formatNumber(k.totalViews?.previous)}`}
          growthPercent={k.totalViews?.growthPercent}
          direction={k.totalViews?.direction}
          icon={Eye}
        />
        <KpiMetricCard label="Product Views" value={formatNumber(k.productViews)} footnote="Tracked product detail visits" icon={MousePointerClick} />
        <KpiMetricCard label="Unique Sessions" value={formatNumber(k.uniqueSessions)} footnote={`Checkout starts: ${formatNumber(k.checkoutStarts)}`} icon={Users} />
        <KpiMetricCard label="Traffic Conversion Rate" value={`${Number(k.conversionRate || 0).toFixed(2)}%`} footnote="Orders / storefront views" icon={Percent} />
        <KpiMetricCard label="Coupon Orders" value={formatNumber(k.couponOrdersCount)} icon={TicketPercent} />
        <KpiMetricCard label="Coupon Discounts Given" value={formatBdt(k.totalCouponDiscounts)} icon={Megaphone} />
        <KpiMetricCard label="Coupon-Driven Revenue" value={formatBdt(k.couponRevenue)} icon={DollarSign} />
        <KpiMetricCard
          label="Active Offers & Blogs"
          value={`${formatNumber(eng.activeSpecialOffers)} / ${formatNumber(eng.publishedBlogs)}`}
          footnote={`Period reviews: ${formatNumber(eng.reviewsInPeriod)}`}
          icon={Megaphone}
        />
      </div>

      {/* 4 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Traffic & Conversion Trend"
          subtitle="Page Views, Product Views & Completed Orders"
          isEmpty={(charts.trafficTrend || []).length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.trafficTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line type="monotone" dataKey="pageViews" name="Page Views" stroke={CHART_COLORS.teal} strokeWidth={2} />
              <Line type="monotone" dataKey="productViews" name="Product Views" stroke={CHART_COLORS.indigo} strokeWidth={2} />
              <Line type="monotone" dataKey="orders" name="Orders" stroke={CHART_COLORS.emerald} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Traffic Sources Breakdown"
          subtitle="Direct, Search, Social, Referral & Campaign visits"
          isEmpty={sourceData.length === 0}
          emptyMessage="No storefront traffic events recorded yet for this window."
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={sourceData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={84} paddingAngle={3}>
                {sourceData.map((entry: any, i: number) => (
                  <Cell key={`src-cell-${entry?.name || 'src'}-${i}`} fill={PIE_PALETTE[i % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Device Distribution"
          subtitle="Desktop vs Mobile vs Tablet storefront sessions"
          isEmpty={deviceData.length === 0}
          emptyMessage="No device telemetry captured yet."
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={deviceData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={84} paddingAngle={3}>
                {deviceData.map((entry: any, i: number) => (
                  <Cell key={`dev-cell-${entry?.name || 'dev'}-${i}`} fill={PIE_PALETTE[i % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Coupon Campaign ROI"
          subtitle="Revenue generated vs Discount cost per promo code (৳)"
          isEmpty={(charts.couponPerformance || []).length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.couponPerformance || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="revenue" name="Revenue (৳)" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
              <Bar dataKey="discount" name="Discount (৳)" fill={CHART_COLORS.amber} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Coupon ROI Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Coupon & Campaign Performance</h3>
            <p className="text-xs text-[#64748B]">Real-time coupon attribution from SQLite orders & vouchers</p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">{rows.length} Coupons</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-3 px-4 font-semibold">Coupon Code</th>
                <th className="py-3 px-4 font-semibold">Strategy</th>
                <th className="py-3 px-4 font-semibold">Discount</th>
                <th className="py-3 px-4 font-semibold">Funded By</th>
                <th className="py-3 px-4 font-semibold text-right">Period Uses</th>
                <th className="py-3 px-4 font-semibold text-right">Revenue Generated</th>
                <th className="py-3 px-4 font-semibold text-right">Discount Cost</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No coupons created yet.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => (
                  <tr key={`coupon-row-${r.code || 'coupon'}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-[#008080]">{r.code}</td>
                    <td className="py-3 px-4 text-slate-700">{r.strategy}</td>
                    <td className="py-3 px-4 tabular-nums font-semibold text-slate-800">
                      {r.discountType === 'percentage' ? `${r.value}%` : formatBdt(r.value)}
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-700">{r.fundedBy}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-700">{formatNumber(r.timesUsedInPeriod)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900">{formatBdt(r.revenueGenerated)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-amber-700">{formatBdt(r.discountCost)}</td>
                    <td className="py-3 px-4 capitalize font-semibold text-slate-700">{r.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={marketingPagination.page}
          totalPages={marketingPagination.totalPages}
          totalItems={marketingPagination.totalItems}
          pageSize={marketingPagination.pageSize}
          onPageChange={marketingPagination.setPage}
          onPageSizeChange={marketingPagination.setPageSize}
          itemLabel="coupons"
          hideWhenEmpty
        />
      </div>
    </div>
  );
};
