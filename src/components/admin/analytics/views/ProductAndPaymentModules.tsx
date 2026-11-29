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
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#008080]">Top Selling Products</h3>
          <div className="divide-y divide-slate-100 text-xs">
            {topSelling.slice(0, 5).map((p, idx) => (
              <div key={`top-prod-${p.productId || 'p'}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspect({ type: 'product', title: p.productName, data: p })}
                  className="font-semibold text-slate-800 hover:text-[#008080] truncate text-left cursor-pointer"
                >
                  {p.productName}
                </button>
                <span className="font-bold tabular-nums text-slate-900 shrink-0">{formatBdt(p.totalSales)}</span>
              </div>
            ))}
            {topSelling.length === 0 && <p className="text-slate-400 py-3">No sales data yet.</p>}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600">Most Viewed Products</h3>
          <div className="divide-y divide-slate-100 text-xs">
            {mostViewed.slice(0, 5).map((p, idx) => (
              <div key={`view-prod-${p.productId || 'p'}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspect({ type: 'product', title: p.productName, data: p })}
                  className="font-semibold text-slate-800 hover:text-[#008080] truncate text-left cursor-pointer"
                >
                  {p.productName}
                </button>
                <span className="font-bold tabular-nums text-indigo-600 shrink-0">{formatNumber(p.viewsCount)} views</span>
              </div>
            ))}
            {mostViewed.length === 0 && <p className="text-slate-400 py-3">No view telemetry recorded.</p>}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-600">Low Selling Products</h3>
          <div className="divide-y divide-slate-100 text-xs">
            {lowSelling.slice(0, 5).map((p, idx) => (
              <div key={`low-prod-${p.productId || 'p'}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspect({ type: 'product', title: p.productName, data: p })}
                  className="font-semibold text-slate-800 hover:text-[#008080] truncate text-left cursor-pointer"
                >
                  {p.productName}
                </button>
                <span className="font-bold tabular-nums text-slate-600 shrink-0">{formatNumber(p.totalUnitsSold)} sold</span>
              </div>
            ))}
            {lowSelling.length === 0 && <p className="text-slate-400 py-3">No products found.</p>}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-600">Best Performing Categories</h3>
          <div className="divide-y divide-slate-100 text-xs">
            {bestCats.slice(0, 5).map((c, idx) => (
              <div key={`best-cat-${c.name || 'cat'}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 truncate">{c.name}</span>
                <span className="font-bold tabular-nums text-emerald-700 shrink-0">{formatBdt(c.sales)}</span>
              </div>
            ))}
            {bestCats.length === 0 && <p className="text-slate-400 py-3">No category sales yet.</p>}
          </div>
        </div>
      </div>

      {/* 4 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Top Product Sales" subtitle="Revenue generated by top-selling SKUs (৳)" isEmpty={(charts.topProductSales || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.topProductSales || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="sales" name="Product Sales (৳)" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Category Performance" subtitle="Top 10 categories by order revenue (৳)" isEmpty={(charts.categoryPerformance || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.categoryPerformance || []} layout="vertical" margin={{ left: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: '#334155' }} />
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
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Line type="monotone" dataKey="sales" name="Monthly Sales (৳)" stroke={CHART_COLORS.emerald} strokeWidth={2.5} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Product Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Product & Category Performance Table</h3>
            <p className="text-xs text-[#64748B]">Click any Product Name to inspect pricing, stock, views & conversion rate</p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">{rows.length} Products</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-3 px-4 font-semibold">Product</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Seller</th>
                <th className="py-3 px-4 font-semibold">Product Type</th>
                <th className="py-3 px-4 font-semibold text-right">Views</th>
                <th className="py-3 px-4 font-semibold text-right">Units Sold</th>
                <th className="py-3 px-4 font-semibold text-right">Total Sales</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No products match the selected filters.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => (
                  <tr key={`prod-row-${r.productId || 'p'}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        {r.productImage ? (
                          <img
                            src={r.productImage}
                            alt={r.productName}
                            className="w-8 h-8 rounded-md object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-md bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                            <Package className="w-4 h-4" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => onInspect({ type: 'product', title: r.productName, data: r })}
                          className="font-bold text-[#008080] hover:underline cursor-pointer text-left truncate max-w-[200px]"
                        >
                          {r.productName}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{r.category}</td>
                    <td className="py-3 px-4 text-slate-700 truncate max-w-[140px]">{r.sellerName}</td>
                    <td className="py-3 px-4 text-slate-700">{r.productType}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-700">{formatNumber(r.viewsCount)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-800">{formatNumber(r.totalUnitsSold)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900">{formatBdt(r.totalSales)}</td>
                    <td className="py-3 px-4 capitalize font-semibold text-slate-700">{r.productStatus}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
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
      </div>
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
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Payment Method Breakdown</h3>
          <div className="space-y-2.5">
            {methods.map((m, idx) => (
              <div
                key={`pm-card-${m.method || 'method'}-${idx}`}
                className="p-3 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-800">{m.method}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">{formatNumber(m.count)} transactions</p>
                </div>
                <span className="font-bold text-[#008080] tabular-nums text-sm">{formatBdt(m.amount)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7">
          <ChartCard
            title="Volume by Payment Gateway"
            subtitle="bKash, Nagad, Rocket, Bank Transfer & COD (৳)"
            isEmpty={methods.every((m) => Number(m.amount || 0) === 0)}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={methods}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="method" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
                <Bar dataKey="amount" name="Amount (৳)" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>

      {/* 7 Financial Report Sub-Tabs + Ledger Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap gap-1.5">
          {PAYMENT_REPORT_TABS.map((tab) => {
            const count = Array.isArray(reports[tab.key]) ? reports[tab.key].length : 0;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#008080] text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-[#008080] hover:text-[#008080]'
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          {activeTab === 'sellerSettlements' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-3 px-4 font-semibold">Request ID</th>
                  <th className="py-3 px-4 font-semibold">Seller</th>
                  <th className="py-3 px-4 font-semibold">Method</th>
                  <th className="py-3 px-4 font-semibold">Account</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3 px-4 font-semibold">Requested Date</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      No seller withdrawal settlements in selected date window.
                    </td>
                  </tr>
                ) : (
                  paginatedActiveRows.map((w: any, idx: number) => (
                    <tr key={`wd-row-${w.id || 'wd'}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-[#008080]">{w.request_code || w.id}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{w.seller_name}</td>
                      <td className="py-3 px-4 text-slate-700">{w.payout_method_label || w.payout_method}</td>
                      <td className="py-3 px-4 font-mono text-slate-600">{w.account_number}</td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">{formatBdt(w.amount)}</td>
                      <td className="py-3 px-4 tabular-nums text-slate-600">{String(w.created_at || '').slice(0, 10)}</td>
                      <td className="py-3 px-4 capitalize font-semibold text-slate-800">{w.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-3 px-4 font-semibold">Transaction ID</th>
                  <th className="py-3 px-4 font-semibold">Order ID</th>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Payment Method</th>
                  <th className="py-3 px-4 font-semibold text-right">Payment Amount</th>
                  <th className="py-3 px-4 font-semibold">Payment Date</th>
                  <th className="py-3 px-4 font-semibold">Payment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      No payment records under this report tab.
                    </td>
                  </tr>
                ) : (
                  paginatedActiveRows.map((t, idx) => (
                    <tr key={`tx-row-${t.orderId || 'ord'}-${t.transactionId || 'tx'}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold">
                        <button
                          type="button"
                          onClick={() =>
                            onInspect({
                              type: 'transaction',
                              title: `Transaction ${t.transactionId}`,
                              data: t,
                            })
                          }
                          className="text-[#008080] hover:underline cursor-pointer"
                        >
                          {t.transactionId}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">#{t.orderId}</td>
                      <td className="py-3 px-4 text-slate-800">{t.customerName}</td>
                      <td className="py-3 px-4 font-medium text-slate-700">{t.paymentMethod}</td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">{formatBdt(t.paymentAmount)}</td>
                      <td className="py-3 px-4 tabular-nums text-slate-600">{t.paymentDate}</td>
                      <td className="py-3 px-4 font-semibold text-slate-700">{t.paymentStatus}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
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
      </div>
    </div>
  );
};
