import React, { useState } from 'react';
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
  Package,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Percent,
  CreditCard,
  Wallet,
  Clock,
  ShieldCheck,
  Banknote,
  RotateCcw,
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
// MODULE 7: PRODUCT & CATEGORY ANALYTICS
// ============================================================================

interface ProductCategoryProps {
  data: any;
  onInspect: (entity: InspectedEntity) => void;
}

export const ProductCategoryDetailView: React.FC<ProductCategoryProps> = ({ data, onInspect }) => {
  const k = data?.kpis || {};
  const charts = data?.charts || {};
  const topSelling: any[] = data?.topSellingProducts || [];
  const mostViewed: any[] = data?.mostViewedProducts || [];
  const lowSelling: any[] = data?.lowSellingProducts || [];
  const bestCats: any[] = data?.bestPerformingCategories || [];
  const rows: any[] = data?.rows || [];
  const productPagination = usePagination({ totalItems: rows.length });
  const paginatedRows = productPagination.paginateItems(rows);

  const typeCompData = (charts.productTypeComparison || []).filter((x: any) => Number(x.sales || 0) > 0);

  return (
    <div className="space-y-6">
      {/* 5 Product KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiMetricCard label="Total Products" value={formatNumber(k.totalProducts)} icon={Package} />
        <KpiMetricCard label="Active Products" value={formatNumber(k.activeProducts)} icon={CheckCircle2} />
        <KpiMetricCard label="Rejected / Archived" value={formatNumber(k.rejectedProducts)} icon={XCircle} />
        <KpiMetricCard label="Out of Stock" value={formatNumber(k.outOfStockProducts)} icon={AlertTriangle} />
        <KpiMetricCard
          label="Conversion Rate"
          value={`${Number(k.overallConversionRate || 0).toFixed(1)}%`}
          footnote="Orders vs tracked views"
          icon={Percent}
        />
      </div>

      {/* 4 Summary Leaderboards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="block p-4 space-y-2.5 gap-0 overflow-visible">
          <h3 className="text-xs font-bold uppercase tracking-wider text-primary">Top Selling Products</h3>
          <div className="divide-y divide-border text-xs">
            {topSelling.slice(0, 5).map((p, idx) => (
              <div key={`top-prod-${p.productId || 'p'}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                <Button
                  type="button"
                  onClick={() => onInspect({ type: 'product', title: p.productName, data: p })}
                  variant="ghost" size="sm" className="truncate justify-start"
                >
                  {p.productName}
                </Button>
                <span className="font-bold tabular-nums text-foreground shrink-0">{formatBdt(p.totalSales)}</span>
              </div>
            ))}
            {topSelling.length === 0 && <p className="text-muted-foreground py-3">No sales data yet.</p>}
          </div>
        </Card>

        <Card className="block p-4 space-y-2.5 gap-0 overflow-visible">
          <h3 className="text-xs font-bold uppercase tracking-wider text-info">Most Viewed Products</h3>
          <div className="divide-y divide-border text-xs">
            {mostViewed.slice(0, 5).map((p, idx) => (
              <div key={`view-prod-${p.productId || 'p'}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                <Button
                  type="button"
                  onClick={() => onInspect({ type: 'product', title: p.productName, data: p })}
                  variant="ghost" size="sm" className="truncate justify-start"
                >
                  {p.productName}
                </Button>
                <span className="font-bold tabular-nums text-info shrink-0">{formatNumber(p.viewsCount)} views</span>
              </div>
            ))}
            {mostViewed.length === 0 && <p className="text-muted-foreground py-3">No view telemetry recorded.</p>}
          </div>
        </Card>

        <Card className="block p-4 space-y-2.5 gap-0 overflow-visible">
          <h3 className="text-xs font-bold uppercase tracking-wider text-warning">Low Selling Products</h3>
          <div className="divide-y divide-border text-xs">
            {lowSelling.slice(0, 5).map((p, idx) => (
              <div key={`low-prod-${p.productId || 'p'}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                <Button
                  type="button"
                  onClick={() => onInspect({ type: 'product', title: p.productName, data: p })}
                  variant="ghost" size="sm" className="truncate justify-start"
                >
                  {p.productName}
                </Button>
                <span className="font-bold tabular-nums text-muted-foreground shrink-0">{formatNumber(p.totalUnitsSold)} sold</span>
              </div>
            ))}
            {lowSelling.length === 0 && <p className="text-muted-foreground py-3">No products found.</p>}
          </div>
        </Card>

        <Card className="block p-4 space-y-2.5 gap-0 overflow-visible">
          <h3 className="text-xs font-bold uppercase tracking-wider text-success">Best Performing Categories</h3>
          <div className="divide-y divide-border text-xs">
            {bestCats.slice(0, 5).map((c, idx) => (
              <div key={`best-cat-${c.name || 'cat'}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground truncate">{c.name}</span>
                <span className="font-bold tabular-nums text-success shrink-0">{formatBdt(c.sales)}</span>
              </div>
            ))}
            {bestCats.length === 0 && <p className="text-muted-foreground py-3">No category sales yet.</p>}
          </div>
        </Card>
      </div>

      {/* 4 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Top Product Sales" subtitle="Revenue generated by top-selling SKUs (৳)" isEmpty={(charts.topProductSales || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.topProductSales || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="sales" name="Product Sales (৳)" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Category Performance" subtitle="Top 10 categories by order revenue (৳)" isEmpty={(charts.categoryPerformance || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.categoryPerformance || []} layout="vertical" margin={{ left: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: 'var(--foreground)' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="sales" name="Category Sales (৳)" fill={CHART_COLORS.indigo} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Product Type Comparison" subtitle="Retailer vs Wholesaler vs Importer product sales" isEmpty={typeCompData.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={typeCompData} dataKey="sales" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={84} paddingAngle={3}>
                {typeCompData.map((entry: any, i: number) => (
                  <Cell key={`prod-type-cell-${entry?.name || 'type'}-${i}`} fill={PIE_PALETTE[i % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Monthly Product Sales" subtitle="Monthly marketplace catalog sales volume (৳)" isEmpty={(charts.monthlyProductSales || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.monthlyProductSales || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Line type="monotone" dataKey="sales" name="Monthly Sales (৳)" stroke={CHART_COLORS.emerald} strokeWidth={2.5} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Product Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Product & Category Performance Table</h3>
            <p className="text-xs text-info">Click any Product Name to inspect pricing, stock, views & conversion rate</p>
          </div>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">{rows.length} Products</span>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Seller</TableHead>
                <TableHead>Product Type</TableHead>
                <TableHead className="text-right">Views</TableHead>
                <TableHead className="text-right">Units Sold</TableHead>
                <TableHead className="text-right">Total Sales</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground whitespace-normal">
                    No products match the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRows.map((r, idx) => (
                  <TableRow key={`prod-row-${r.productId || 'p'}-${idx}`}>
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-2.5">
                        {r.productImage ? (
                          <img
                            src={r.productImage}
                            alt={r.productName}
                            className="w-8 h-8 rounded-md object-cover border border-border shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                            <Package className="w-4 h-4" />
                          </div>
                        )}
                        <Button
                          type="button"
                          onClick={() => onInspect({ type: 'product', title: r.productName, data: r })}
                          variant="link" size="sm" className="truncate max-w-[200px] justify-start"
                        >
                          {r.productName}
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="text-foreground whitespace-normal">{r.category}</TableCell>
                    <TableCell className="text-foreground truncate max-w-[140px]">{r.sellerName}</TableCell>
                    <TableCell className="text-foreground whitespace-normal">{r.productType}</TableCell>
                    <TableCell className="text-right tabular-nums text-foreground whitespace-normal">{formatNumber(r.viewsCount)}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold text-foreground whitespace-normal">{formatNumber(r.totalUnitsSold)}</TableCell>
                    <TableCell className="text-right tabular-nums font-bold text-foreground whitespace-normal">{formatBdt(r.totalSales)}</TableCell>
                    <TableCell className="capitalize font-semibold text-foreground whitespace-normal">{r.productStatus}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <PaginationControl
          page={productPagination.page}
          totalPages={productPagination.totalPages}
          totalItems={productPagination.totalItems}
          pageSize={productPagination.pageSize}
          onPageChange={productPagination.setPage}
          onPageSizeChange={productPagination.setPageSize}
          itemLabel="products"
          hideWhenEmpty
        />
      </Card>
    </div>
  );
};

// ============================================================================
// MODULE 8: PAYMENT & FINANCIAL REPORTS
// ============================================================================

type PaymentReportTabKey =
  | 'allTransactions'
  | 'advancePayments'
  | 'codCollections'
  | 'sellerSettlements'
  | 'refunds'
  | 'failedTransactions'
  | 'pendingTransactions';

const PAYMENT_REPORT_TABS: Array<{ key: PaymentReportTabKey; label: string }> = [
  { key: 'allTransactions', label: 'Payment Transactions' },
  { key: 'advancePayments', label: 'Advance Payment Reports' },
  { key: 'codCollections', label: 'COD Collection Reports' },
  { key: 'sellerSettlements', label: 'Seller Settlement Reports' },
  { key: 'refunds', label: 'Refund Reports' },
  { key: 'failedTransactions', label: 'Failed Transactions' },
  { key: 'pendingTransactions', label: 'Pending Transactions' },
];

interface PaymentFinancialProps {
  data: any;
  onInspect: (entity: InspectedEntity) => void;
}

export const PaymentFinancialDetailView: React.FC<PaymentFinancialProps> = ({ data, onInspect }) => {
  const [activeTab, setActiveTab] = useState<PaymentReportTabKey>('allTransactions');
  const k = data?.kpis || {};
  const methods: Array<{ method: string; count: number; amount: number }> = data?.paymentMethods || [];
  const reports = data?.reports || {};
  const activeRows: any[] = reports[activeTab] || [];
  const paymentPagination = usePagination({
    totalItems: activeRows.length,
    resetKey: [activeTab],
  });
  const paginatedActiveRows = paymentPagination.paginateItems(activeRows);

  return (
    <div className="space-y-6">
      {/* 7 Payment KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
        <KpiMetricCard label="Total Payment Collected" value={formatBdt(k.totalPaymentCollected)} icon={CreditCard} />
        <KpiMetricCard label="Advance Collected" value={formatBdt(k.totalAdvanceCollected)} icon={ShieldCheck} />
        <KpiMetricCard label="Pending Advance" value={formatBdt(k.pendingAdvance)} icon={Clock} />
        <KpiMetricCard label="Confirmed Advance" value={formatBdt(k.confirmedAdvance)} icon={CheckCircle2} />
        <KpiMetricCard label="COD Collection" value={formatBdt(k.totalCodCollection)} icon={Banknote} />
        <KpiMetricCard label="Seller Payouts" value={formatBdt(k.sellerPayout)} icon={Wallet} />
        <KpiMetricCard label="Refund Amount" value={formatBdt(k.refundAmount)} icon={RotateCcw} />
      </div>

      {/* Payment Method Breakdown Cards + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="block lg:col-span-5 p-5 space-y-3 gap-0 overflow-visible">
          <h3 className="text-sm font-bold text-foreground">Payment Method Breakdown</h3>
          <div className="space-y-2.5">
            {methods.map((m, idx) => (
              <div
                key={`pm-card-${m.method || 'method'}-${idx}`}
                className="p-3 rounded-lg bg-muted border border-border flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-foreground">{m.method}</p>
                  <p className="text-2xs text-muted-foreground tabular-nums">{formatNumber(m.count)} transactions</p>
                </div>
                <span className="font-bold text-primary tabular-nums text-sm">{formatBdt(m.amount)}</span>
              </div>
            ))}
          </div>
        </Card>

        <div className="lg:col-span-7">
          <ChartCard
            title="Volume by Payment Gateway"
            subtitle="bKash, Nagad, Rocket, Bank Transfer & COD (৳)"
            isEmpty={methods.every((m) => Number(m.amount || 0) === 0)}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={methods}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="method" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
                <Bar dataKey="amount" name="Amount (৳)" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>

      {/* 7 Financial Report Sub-Tabs + Ledger Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="px-4 py-3 border-b border-border bg-muted flex flex-wrap gap-1.5">
          {PAYMENT_REPORT_TABS.map((tab) => {
            const count = Array.isArray(reports[tab.key]) ? reports[tab.key].length : 0;
            const active = activeTab === tab.key;
            return (
              <Button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                variant={active ? 'default' : 'outline'} size="sm"
              >
                {tab.label} ({count})
              </Button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          {activeTab === 'sellerSettlements' ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Request ID</TableHead>
                  <TableHead>Seller</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Requested Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                      No seller withdrawal settlements in selected date window.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedActiveRows.map((w: any, idx: number) => (
                    <TableRow key={`wd-row-${w.id || 'wd'}-${idx}`}>
                      <TableCell className="font-mono font-bold text-primary whitespace-normal">{w.request_code || w.id}</TableCell>
                      <TableCell className="font-semibold text-foreground whitespace-normal">{w.seller_name}</TableCell>
                      <TableCell className="text-foreground whitespace-normal">{w.payout_method_label || w.payout_method}</TableCell>
                      <TableCell className="font-mono text-muted-foreground whitespace-normal">{w.account_number}</TableCell>
                      <TableCell className="text-right font-bold tabular-nums text-foreground whitespace-normal">{formatBdt(w.amount)}</TableCell>
                      <TableCell className="tabular-nums text-muted-foreground whitespace-normal">{String(w.created_at || '').slice(0, 10)}</TableCell>
                      <TableCell className="capitalize font-semibold text-foreground whitespace-normal">{w.status}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Transaction ID</TableHead>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Payment Method</TableHead>
                  <TableHead className="text-right">Payment Amount</TableHead>
                  <TableHead>Payment Date</TableHead>
                  <TableHead>Payment Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                      No payment records under this report tab.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedActiveRows.map((t, idx) => (
                    <TableRow key={`tx-row-${t.orderId || 'ord'}-${t.transactionId || 'tx'}-${idx}`}>
                      <TableCell className="font-mono font-bold whitespace-normal">
                        <Button
                          type="button"
                          onClick={() =>
                            onInspect({
                              type: 'transaction',
                              title: `Transaction ${t.transactionId}`,
                              data: t,
                            })
                          }
                          variant="link" size="sm"
                        >
                          {t.transactionId}
                        </Button>
                      </TableCell>
                      <TableCell className="font-mono text-foreground whitespace-normal">#{t.orderId}</TableCell>
                      <TableCell className="text-foreground whitespace-normal">{t.customerName}</TableCell>
                      <TableCell className="font-medium text-foreground whitespace-normal">{t.paymentMethod}</TableCell>
                      <TableCell className="text-right font-bold tabular-nums text-foreground whitespace-normal">{formatBdt(t.paymentAmount)}</TableCell>
                      <TableCell className="tabular-nums text-muted-foreground whitespace-normal">{t.paymentDate}</TableCell>
                      <TableCell className="font-semibold text-foreground whitespace-normal">{t.paymentStatus}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
        <PaginationControl
          page={paymentPagination.page}
          totalPages={paymentPagination.totalPages}
          totalItems={paymentPagination.totalItems}
          pageSize={paymentPagination.pageSize}
          onPageChange={paymentPagination.setPage}
          onPageSizeChange={paymentPagination.setPageSize}
          itemLabel={activeTab === 'sellerSettlements' ? 'settlements' : 'transactions'}
          hideWhenEmpty
        />
      </Card>
    </div>
  );
};
