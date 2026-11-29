import React, { useState } from 'react';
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
  TrendingDown,
  Wallet,
  ShoppingBag,
  Clock,
  CheckCircle2,
  Truck,
  XCircle,
  Plus,
  Trash2,
  ShieldAlert,
  Percent,
} from 'lucide-react';
import { analyticsApi, PlatformExpenseItem } from '../../../../services/analyticsApi';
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
// MODULE 3: REVENUE & PROFIT ANALYTICS
// ============================================================================

interface RevenueProfitProps {
  data: any;
  onRefresh: () => void;
  onShowToast: (msg: string) => void;
}

export const RevenueProfitDetailView: React.FC<RevenueProfitProps> = ({
  data,
  onRefresh,
  onShowToast,
}) => {
  const k = data?.kpis || {};
  const revSrc = data?.revenueSources || {};
  const expBr = data?.expensesBreakdown || {};
  const charts = data?.charts || {};
  const expenseLedger: PlatformExpenseItem[] = data?.expenseLedger || [];
  const expensePagination = usePagination({ totalItems: expenseLedger.length });
  const paginatedExpenseLedger = expensePagination.paginateItems(expenseLedger);

  const [category, setCategory] = useState<'operational' | 'marketing' | 'refund' | 'other'>('operational');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!title.trim() || !Number.isFinite(numAmt) || numAmt <= 0) {
      onShowToast('Please provide an expense title and positive amount.');
      return;
    }
    setSubmitting(true);
    try {
      await analyticsApi.createExpense({
        category,
        title: title.trim(),
        amount: numAmt,
        expense_date: expenseDate,
        notes: notes.trim() || undefined,
      });
      setTitle('');
      setAmount('');
      setNotes('');
      onShowToast('Expense recorded in SQLite ledger. Net Profit updated.');
      onRefresh();
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to record expense.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await analyticsApi.deleteExpense(id);
      onShowToast('Expense entry deleted.');
      onRefresh();
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to delete expense.');
    }
  };

  const revSourceChartData = (charts.revenueSourceBreakdown || []).filter((x: any) => Number(x.value || 0) > 0);

  return (
    <div className="space-y-6">
      {/* Strict Accounting Integrity Callout */}
      <div className="bg-teal-50/70 border border-teal-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
        <ShieldAlert className="w-4 h-4 text-[#008080] shrink-0 mt-0.5" />
        <p>
          <strong>Strict Financial Separation:</strong> Total GMV represents gross marketplace order value.{' '}
          <strong>Platform Revenue</strong> includes only Platform Commission, COD Charges, and Platform Fees (Seller proceeds are excluded).{' '}
          <strong>Net Profit</strong> equals Platform Revenue minus Operational, Marketing, Coupon Subsidy, Refund, and Other expenses.
        </p>
      </div>

      {/* 6 Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiMetricCard
          label="Total GMV (Orders)"
          value={formatBdt(k.totalGmv?.current)}
          previousLabel={`Prev: ${formatBdt(k.totalGmv?.previous)}`}
          growthPercent={k.totalGmv?.growthPercent}
          direction={k.totalGmv?.direction}
          icon={ShoppingBag}
        />
        <KpiMetricCard
          label="Total Platform Revenue"
          value={formatBdt(k.totalPlatformRevenue?.current)}
          previousLabel={`Prev: ${formatBdt(k.totalPlatformRevenue?.previous)}`}
          growthPercent={k.totalPlatformRevenue?.growthPercent}
          direction={k.totalPlatformRevenue?.direction}
          icon={DollarSign}
        />
        <KpiMetricCard
          label="Total Expenses"
          value={formatBdt(k.totalExpenses?.current)}
          previousLabel={`Prev: ${formatBdt(k.totalExpenses?.previous)}`}
          growthPercent={k.totalExpenses?.growthPercent}
          direction={k.totalExpenses?.direction}
          invertColors
          icon={TrendingDown}
        />
        <KpiMetricCard
          label="Gross Platform Income"
          value={formatBdt(k.grossPlatformIncome?.current)}
          previousLabel={`Prev: ${formatBdt(k.grossPlatformIncome?.previous)}`}
          growthPercent={k.grossPlatformIncome?.growthPercent}
          direction={k.grossPlatformIncome?.direction}
          icon={Wallet}
        />
        <KpiMetricCard
          label="Net Profit / Loss"
          value={formatBdt(k.netProfit?.current)}
          previousLabel={`Prev: ${formatBdt(k.netProfit?.previous)}`}
          growthPercent={k.netProfit?.growthPercent}
          direction={k.netProfit?.direction}
          icon={TrendingUp}
        />
        <KpiMetricCard
          label="Net Profit Margin"
          value={`${Number(k.netProfitMargin?.current || 0).toFixed(1)}%`}
          previousLabel={`Prev: ${Number(k.netProfitMargin?.previous || 0).toFixed(1)}%`}
          growthPercent={k.netProfitMargin?.growthPercent}
          direction={k.netProfitMargin?.direction}
          icon={Percent}
        />
      </div>

      {/* Revenue Sources & Expenses Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Revenue Sources Breakdown</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-500">Platform Commission</span>
              <p className="text-base font-bold text-[#008080] tabular-nums mt-1">{formatBdt(revSrc.platformCommission)}</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-500">COD Charges</span>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-1">{formatBdt(revSrc.codCharges)}</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-500">Other Charges</span>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-1">{formatBdt(revSrc.otherCharges)}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Expenses Breakdown</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-500">Operational</span>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-1">{formatBdt(expBr.operationalExpenses)}</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-500">Marketing</span>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-1">{formatBdt(expBr.marketingExpenses)}</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-500">Refunds</span>
              <p className="text-base font-bold text-rose-600 tabular-nums mt-1">{formatBdt(expBr.refundExpenses)}</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-500">Other</span>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-1">{formatBdt(expBr.otherExpenses)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Financial Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Revenue Trend" subtitle="Platform commission & fees over time (৳)" isEmpty={(charts.trend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.trend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Area type="monotone" dataKey="revenue" name="Platform Revenue (৳)" stroke={CHART_COLORS.teal} fill={CHART_COLORS.teal} fillOpacity={0.16} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Expenses Trend" subtitle="Operational, marketing & refund expenses (৳)" isEmpty={(charts.trend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.trend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="expenses" name="Expenses (৳)" fill={CHART_COLORS.crimson} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Profit / Loss Trend" subtitle="Net Profit trajectory after all deductions (৳)" isEmpty={(charts.trend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.trend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Line type="monotone" dataKey="profit" name="Net Profit (৳)" stroke={CHART_COLORS.emerald} strokeWidth={2.5} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Revenue Source Breakdown" subtitle="Share of Commission vs COD & Other Charges" isEmpty={revSourceChartData.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={revSourceChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={86} paddingAngle={3}>
                {revSourceChartData.map((entry: any, i: number) => (
                  <Cell key={`rev-src-cell-${entry?.name || 'src'}-${i}`} fill={PIE_PALETTE[i % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <ChartCard title="Monthly Profit Comparison" subtitle="Monthly Revenue vs Expenses vs Net Profit (৳)" isEmpty={(charts.monthlyProfitComparison || []).length === 0}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={charts.monthlyProfitComparison || []}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
            <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
            <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Bar dataKey="revenue" name="Revenue" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
            <Bar dataKey="expenses" name="Expenses" fill={CHART_COLORS.crimson} radius={[4, 4, 0, 0]} />
            <Bar dataKey="profit" name="Net Profit" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* SQLite Platform Expense Ledger */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A]">Platform Expense Ledger</h3>
          <p className="text-xs text-[#64748B]">
            Record operational, marketing, refund, or other platform expenses directly into SQLite to maintain accurate Net Profit.
          </p>
        </div>

        <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
            <select
              aria-label="Expense category"
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
            >
              <option value="operational">Operational</option>
              <option value="marketing">Marketing</option>
              <option value="refund">Refund</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Expense Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Facebook Ad Boost, Server Hosting"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Amount (৳)</label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1500"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 tabular-nums"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date (BST)</label>
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
              required
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#008080] hover:bg-[#006666] text-white text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{submitting ? 'Saving...' : 'Add Expense'}</span>
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-2.5 px-4 font-semibold">Date</th>
                <th className="py-2.5 px-4 font-semibold">Category</th>
                <th className="py-2.5 px-4 font-semibold">Title</th>
                <th className="py-2.5 px-4 font-semibold">Recorded By</th>
                <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                <th className="py-2.5 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenseLedger.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No manual platform expenses recorded in this date window.
                  </td>
                </tr>
              ) : (
                paginatedExpenseLedger.map((exp, idx) => (
                  <tr key={`exp-row-${exp.id || 'exp'}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 tabular-nums text-slate-600">{exp.expense_date}</td>
                    <td className="py-2.5 px-4 capitalize font-semibold text-slate-700">{exp.category}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{exp.title}</td>
                    <td className="py-2.5 px-4 text-slate-500">{exp.created_by || 'Admin'}</td>
                    <td className="py-2.5 px-4 text-right font-bold tabular-nums text-rose-600">{formatBdt(exp.amount)}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete expense"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={expensePagination.page}
          totalPages={expensePagination.totalPages}
          totalItems={expensePagination.totalItems}
          pageSize={expensePagination.pageSize}
          onPageChange={expensePagination.setPage}
          onPageSizeChange={expensePagination.setPageSize}
          itemLabel="expenses"
          hideWhenEmpty
          className="-mx-5 -mb-5 rounded-b-xl"
        />
      </div>
    </div>
  );
};

// ============================================================================
// MODULE 4: ORDER ANALYTICS
// ============================================================================

interface OrderAnalyticsProps {
  data: any;
  onInspect: (entity: InspectedEntity) => void;
}

export const OrderAnalyticsDetailView: React.FC<OrderAnalyticsProps> = ({ data, onInspect }) => {
  const k = data?.kpis || {};
  const br = data?.orderTypeBreakdown || {};
  const charts = data?.charts || {};
  const rows: any[] = data?.rows || [];
  const orderPagination = usePagination({ totalItems: rows.length });
  const paginatedRows = orderPagination.paginateItems(rows);

  const statusChartData = (charts.statusBreakdown || []).filter((s: any) => Number(s.value || 0) > 0);
  const typeChartData = (charts.typeComparison || []).filter((s: any) => Number(s.value || 0) > 0);

  return (
    <div className="space-y-6">
      {/* 7 Status KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3.5">
        <KpiMetricCard
          label="Total Orders"
          value={formatNumber(k.totalOrders?.current)}
          previousLabel={`Prev: ${formatNumber(k.totalOrders?.previous)}`}
          growthPercent={k.totalOrders?.growthPercent}
          direction={k.totalOrders?.direction}
          icon={ShoppingBag}
        />
        <KpiMetricCard label="Pending" value={formatNumber(k.pendingOrders)} icon={Clock} />
        <KpiMetricCard label="Confirmed" value={formatNumber(k.confirmedOrders)} icon={CheckCircle2} />
        <KpiMetricCard label="Processing" value={formatNumber(k.processingOrders)} icon={TrendingUp} />
        <KpiMetricCard label="Shipped" value={formatNumber(k.shippedOrders)} icon={Truck} />
        <KpiMetricCard label="Delivered" value={formatNumber(k.deliveredOrders)} icon={CheckCircle2} />
        <KpiMetricCard label="Cancelled" value={formatNumber(k.cancelledOrders)} icon={XCircle} />
      </div>

      {/* Order Type Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">Retail Orders</span>
          <span className="text-lg font-bold text-[#008080] tabular-nums">{formatNumber(br.retail)}</span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">Wholesale Orders</span>
          <span className="text-lg font-bold text-indigo-600 tabular-nums">{formatNumber(br.wholesale)}</span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">Import Orders</span>
          <span className="text-lg font-bold text-amber-600 tabular-nums">{formatNumber(br.import)}</span>
        </div>
      </div>

      {/* 5 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Order Growth" subtitle="Daily order volume trend" isEmpty={(charts.orderGrowth || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.orderGrowth || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Area type="monotone" dataKey="orders" name="Orders" stroke={CHART_COLORS.teal} fill={CHART_COLORS.teal} fillOpacity={0.15} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Order Status Breakdown" subtitle="Distribution across lifecycle states" isEmpty={statusChartData.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={statusChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={84} paddingAngle={3}>
                {statusChartData.map((entry: any, i: number) => (
                  <Cell key={`ord-status-cell-${entry?.name || 'status'}-${i}`} fill={PIE_PALETTE[i % PIE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Order Type Comparison" subtitle="Retail vs Wholesale vs Import order counts" isEmpty={typeChartData.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={typeChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Bar dataKey="value" name="Orders" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Cancellation & Delivery Success Rate" subtitle="Cancelled order count vs Delivered success %" isEmpty={(charts.cancellationTrend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={(charts.cancellationTrend || []).map((c: any, idx: number) => ({
                label: c.label,
                cancelled: c.cancelled,
                successRate: charts.deliverySuccessRateTrend?.[idx]?.rate ?? 0,
              }))}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line type="monotone" dataKey="cancelled" name="Cancelled Orders" stroke={CHART_COLORS.crimson} strokeWidth={2} />
              <Line type="monotone" dataKey="successRate" name="Delivery Success %" stroke={CHART_COLORS.emerald} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Order Execution Report</h3>
            <p className="text-xs text-[#64748B]">Click any Order ID to view full order & shipping details</p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">{rows.length} Orders</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th className="py-3 px-4 font-semibold">Order ID</th>
                <th className="py-3 px-4 font-semibold">Order Type</th>
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">Seller</th>
                <th className="py-3 px-4 font-semibold text-right">Order Amount</th>
                <th className="py-3 px-4 font-semibold">Order Date</th>
                <th className="py-3 px-4 font-semibold">Payment Status</th>
                <th className="py-3 px-4 font-semibold">Order Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No orders found for selected filters.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => (
                  <tr key={`ord-row-${r.orderId || 'order'}-${idx}`} className="hover:bg-slate-50/70">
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
                    <td className="py-3 px-4 capitalize text-slate-700">{r.orderType}</td>
                    <td className="py-3 px-4 text-slate-800">{r.customerName}</td>
                    <td className="py-3 px-4 text-slate-700">{r.sellerName}</td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">{formatBdt(r.orderAmount)}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">{r.orderDate}</td>
                    <td className="py-3 px-4 text-slate-700">{r.paymentStatus}</td>
                    <td className="py-3 px-4 capitalize font-semibold text-slate-800">{r.orderStatus}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={orderPagination.page}
          totalPages={orderPagination.totalPages}
          totalItems={orderPagination.totalItems}
          pageSize={orderPagination.pageSize}
          onPageChange={orderPagination.setPage}
          onPageSizeChange={orderPagination.setPageSize}
          itemLabel="orders"
          hideWhenEmpty
        />
      </div>
    </div>
  );
};
