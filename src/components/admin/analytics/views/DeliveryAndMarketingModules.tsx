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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../ui/table';
import { Card } from '../../../ui/card';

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
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Delivery Success Rate</span>
          <p className="text-xl font-bold text-primary tabular-nums mt-1">{Number(m.deliverySuccessRate || 0).toFixed(1)}%</p>
        </Card>
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Delivery Failure Rate</span>
          <p className="text-xl font-bold text-destructive tabular-nums mt-1">{Number(m.deliveryFailureRate || 0).toFixed(1)}%</p>
        </Card>
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Return-to-Origin (RTO) Rate</span>
          <p className="text-xl font-bold text-warning tabular-nums mt-1">{Number(m.rtoRate || 0).toFixed(1)}%</p>
        </Card>
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Delivery Charge Collected</span>
          <p className="text-xl font-bold text-primary tabular-nums mt-1">{formatBdt(m.deliveryChargeCollected)}</p>
        </Card>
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
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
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
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="district" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip formatter={(v: any, name: any) => (String(name).includes('Sales') ? formatBdt(Number(v)) : v)} />
              <Bar dataKey="sales" name="District Sales (৳)" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Average Delivery Time Trend" subtitle="Average transit hours from dispatch to completion" isEmpty={(charts.deliveryTimeTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.deliveryTimeTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip />
              <Line type="monotone" dataKey="avgHours" name="Avg Hours" stroke={CHART_COLORS.indigo} strokeWidth={2.5} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Shipments Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Delivery & Courier Shipment Ledger</h3>
            <p className="text-xs text-info">Courier tracking, district routing, timestamps & delivery fees</p>
          </div>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">{rows.length} Shipments</span>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order ID</TableHead>
                <TableHead>Courier Name</TableHead>
                <TableHead>District</TableHead>
                <TableHead>Shipment Date</TableHead>
                <TableHead>Delivery Date</TableHead>
                <TableHead>Delivery Status</TableHead>
                <TableHead className="text-right">Delivery Charge</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                    No shipments match the selected criteria.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRows.map((r, idx) => (
                  <TableRow key={`ship-row-${r.orderId || 'ord'}-${idx}`}>
                    <TableCell className="font-mono font-bold text-primary whitespace-normal">#{r.orderId}</TableCell>
                    <TableCell className="font-medium text-foreground whitespace-normal">{r.courierName}</TableCell>
                    <TableCell className="text-foreground whitespace-normal">{r.district}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground whitespace-normal">{r.shipmentDate}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground whitespace-normal">{r.deliveryDate}</TableCell>
                    <TableCell className="capitalize font-semibold text-foreground whitespace-normal">{r.deliveryStatus}</TableCell>
                    <TableCell className="text-right font-bold tabular-nums text-foreground whitespace-normal">{formatBdt(r.deliveryCharge)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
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
      </Card>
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
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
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
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="revenue" name="Revenue (৳)" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
              <Bar dataKey="discount" name="Discount (৳)" fill={CHART_COLORS.amber} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Coupon ROI Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Coupon & Campaign Performance</h3>
            <p className="text-xs text-info">Real-time coupon attribution from SQLite orders & vouchers</p>
          </div>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">{rows.length} Coupons</span>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Coupon Code</TableHead>
                <TableHead>Strategy</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead>Funded By</TableHead>
                <TableHead className="text-right">Period Uses</TableHead>
                <TableHead className="text-right">Revenue Generated</TableHead>
                <TableHead className="text-right">Discount Cost</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground whitespace-normal">
                    No coupons created yet.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRows.map((r, idx) => (
                  <TableRow key={`coupon-row-${r.code || 'coupon'}-${idx}`}>
                    <TableCell className="font-mono font-bold text-primary whitespace-normal">{r.code}</TableCell>
                    <TableCell className="text-foreground whitespace-normal">{r.strategy}</TableCell>
                    <TableCell className="tabular-nums font-semibold text-foreground whitespace-normal">
                      {r.discountType === 'percentage' ? `${r.value}%` : formatBdt(r.value)}
                    </TableCell>
                    <TableCell className="capitalize text-foreground whitespace-normal">{r.fundedBy}</TableCell>
                    <TableCell className="text-right tabular-nums text-foreground whitespace-normal">{formatNumber(r.timesUsedInPeriod)}</TableCell>
                    <TableCell className="text-right tabular-nums font-bold text-foreground whitespace-normal">{formatBdt(r.revenueGenerated)}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold text-warning whitespace-normal">{formatBdt(r.discountCost)}</TableCell>
                    <TableCell className="capitalize font-semibold text-foreground whitespace-normal">{r.status}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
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
      </Card>
    </div>
  );
};
