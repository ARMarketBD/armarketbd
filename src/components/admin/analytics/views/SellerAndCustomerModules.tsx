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
import { Button } from '../../../ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../ui/table';
import { Card } from '../../../ui/card';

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
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Retailers</span>
          <p className="text-xl font-bold text-primary tabular-nums mt-1">{formatNumber(types.Retailer)}</p>
        </Card>
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Wholesalers</span>
          <p className="text-xl font-bold text-info tabular-nums mt-1">{formatNumber(types.Wholesaler)}</p>
        </Card>
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Importers</span>
          <p className="text-xl font-bold text-warning tabular-nums mt-1">{formatNumber(types.Importer)}</p>
        </Card>
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Seller Activation Rate</span>
          <p className="text-xl font-bold text-success tabular-nums mt-1">{Number(k.activationRate || 0).toFixed(1)}%</p>
        </Card>
      </div>

      {/* Top vs Lowest Performing Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="block p-5 space-y-3 gap-0 overflow-visible">
          <h3 className="text-sm font-bold text-foreground">Top Performing Sellers</h3>
          <div className="divide-y divide-border">
            {topSellers.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">No sellers available.</p>
            ) : (
              topSellers.map((s, idx) => (
                <div key={`top-seller-${s.sellerId || 'unknown'}-${idx}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <Button
                    type="button"
                    onClick={() => onInspect({ type: 'seller', title: s.sellerName, data: s })}
                    variant="link" size="sm" className="truncate justify-start"
                  >
                    {s.sellerName} <span className="text-muted-foreground font-normal">({s.sellerType})</span>
                  </Button>
                  <div className="text-right tabular-nums shrink-0">
                    <span className="font-bold text-foreground">{formatBdt(s.totalSales)}</span>
                    <span className="text-muted-foreground ml-2">{s.totalOrders} orders</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="block p-5 space-y-3 gap-0 overflow-visible">
          <h3 className="text-sm font-bold text-foreground">Lowest Performing Sellers</h3>
          <div className="divide-y divide-border">
            {lowSellers.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">No sellers available.</p>
            ) : (
              lowSellers.map((s, idx) => (
                <div key={`low-seller-${s.sellerId || 'unknown'}-${idx}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <Button
                    type="button"
                    onClick={() => onInspect({ type: 'seller', title: s.sellerName, data: s })}
                    variant="link" size="sm" className="truncate justify-start"
                  >
                    {s.sellerName} <span className="text-muted-foreground font-normal">({s.sellerType})</span>
                  </Button>
                  <div className="text-right tabular-nums shrink-0">
                    <span className="font-bold text-foreground">{formatBdt(s.totalSales)}</span>
                    <span className="text-muted-foreground ml-2">{s.totalOrders} orders</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* 4 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Seller Registration Trend" subtitle="New vendor signups across time" isEmpty={(charts.registrationTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.registrationTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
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
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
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
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="commission" name="Commission (৳)" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Seller Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Seller Directory & Performance Table</h3>
            <p className="text-xs text-info">Click any Seller Name to inspect vendor details</p>
          </div>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">{rows.length} Sellers</span>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Seller Name</TableHead>
                <TableHead>Seller Type</TableHead>
                <TableHead>Verification</TableHead>
                <TableHead className="text-right">Total Orders</TableHead>
                <TableHead className="text-right">Total Sales</TableHead>
                <TableHead className="text-right">Platform Commission</TableHead>
                <TableHead>Seller Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                    No sellers match the selected filter.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRows.map((r, idx) => (
                  <TableRow key={`seller-row-${r.sellerId || 'unknown'}-${idx}`}>
                    <TableCell className="font-bold whitespace-normal">
                      <Button
                        type="button"
                        onClick={() => onInspect({ type: 'seller', title: r.sellerName, data: r })}
                        variant="link" size="sm" className="justify-start"
                      >
                        {r.sellerName}
                      </Button>
                    </TableCell>
                    <TableCell className="text-foreground whitespace-normal">{r.sellerType}</TableCell>
                    <TableCell className="capitalize text-foreground whitespace-normal">{r.verificationStatus}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold text-foreground whitespace-normal">{formatNumber(r.totalOrders)}</TableCell>
                    <TableCell className="text-right tabular-nums font-bold text-foreground whitespace-normal">{formatBdt(r.totalSales)}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold text-primary whitespace-normal">
                      {r.platformCommission !== null ? formatBdt(r.platformCommission) : 'Restricted'}
                    </TableCell>
                    <TableCell className="capitalize font-semibold text-foreground whitespace-normal">{r.sellerStatus}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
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
      </Card>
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
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Repeat Purchase Rate</span>
          <p className="text-xl font-bold text-primary tabular-nums mt-1">{Number(m.repeatPurchaseRate || 0).toFixed(1)}%</p>
        </Card>
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Customer Retention</span>
          <p className="text-xl font-bold text-info tabular-nums mt-1">{Number(m.customerRetention || 0).toFixed(1)}%</p>
        </Card>
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Average Purchase Value</span>
          <p className="text-xl font-bold text-foreground tabular-nums mt-1">{formatBdt(m.averagePurchaseValue)}</p>
        </Card>
        <Card className="block p-4 gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Customer Order Frequency</span>
          <p className="text-xl font-bold text-foreground tabular-nums mt-1">{Number(m.customerOrderFrequency || 0).toFixed(2)}x</p>
        </Card>
      </div>

      {/* Top Customers Leaderboard */}
      <Card className="block p-5 space-y-3 gap-0 overflow-visible">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            <span>Top Customers by Purchase Spend</span>
          </h3>
          <span className="text-xs text-muted-foreground">Active Period</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {topCustomers.length === 0 ? (
            <p className="text-xs text-muted-foreground col-span-full py-4 text-center">No customer spend recorded yet.</p>
          ) : (
            topCustomers.map((c, idx) => (
              <Button variant="plain" size="plain"
                key={`top-customer-${c.customerId || 'unknown'}-${idx}`}
                type="button"
                onClick={() => onInspect({ type: 'customer', title: c.customerName, data: c })}
                className="text-left p-3.5 rounded-xl border border-border hover:border-primary bg-muted transition-colors cursor-pointer"
              >
                <p className="text-xs font-bold text-primary truncate">{c.customerName}</p>
                <p className="text-base font-bold text-foreground tabular-nums mt-1">{formatBdt(c.totalPurchase)}</p>
                <p className="text-2xs text-muted-foreground mt-0.5 tabular-nums">{c.totalOrders} orders in window</p>
              </Button>
            ))
          )}
        </div>
      </Card>

      {/* 3 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <ChartCard title="Customer Registration Trend" subtitle="New buyer signups over time" isEmpty={(charts.registrationTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.registrationTrend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip />
              <Area type="monotone" dataKey="count" name="Customers" stroke={CHART_COLORS.teal} fill={CHART_COLORS.teal} fillOpacity={0.16} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Top Customer Sales" subtitle="Highest-spending customers (৳)" isEmpty={(charts.topCustomerSales || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.topCustomerSales || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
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
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Customer Analytics Table</h3>
            <p className="text-xs text-info">Click any Customer Name to inspect profile & order summary</p>
          </div>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">{rows.length} Customers</span>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer Name</TableHead>
                <TableHead>Registration Date</TableHead>
                <TableHead className="text-right">Total Orders</TableHead>
                <TableHead className="text-right">Total Purchase</TableHead>
                <TableHead>Last Order Date</TableHead>
                <TableHead>Customer Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                    No customers registered yet.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRows.map((r, idx) => (
                  <TableRow key={`customer-row-${r.customerId || 'unknown'}-${idx}`}>
                    <TableCell className="font-bold whitespace-normal">
                      <Button
                        type="button"
                        onClick={() => onInspect({ type: 'customer', title: r.customerName, data: r })}
                        variant="link" size="sm" className="justify-start"
                      >
                        {r.customerName}
                      </Button>
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground whitespace-normal">{r.registrationDate}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold text-foreground whitespace-normal">{formatNumber(r.totalOrders)}</TableCell>
                    <TableCell className="text-right tabular-nums font-bold text-foreground whitespace-normal">{formatBdt(r.totalPurchase)}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground whitespace-normal">{r.lastOrderDate}</TableCell>
                    <TableCell className="capitalize font-semibold text-foreground whitespace-normal">{r.customerStatus}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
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
      </Card>
    </div>
  );
};
