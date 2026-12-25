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
import { NativeSelect, NativeSelectOption } from '../../../ui/native-select';
import { Input } from '../../../ui/input';
import { Button } from '../../../ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../ui/table';
import { Card } from '../../../ui/card';
import { Label } from '../../../ui/label';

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
      <div className="bg-primary/6 border border-primary/30 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-foreground">
        <ShieldAlert className="w-4 h-4 text-primary shrink-0 mt-0.5" />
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
        <Card className="block p-5 space-y-3 gap-0 overflow-visible">
          <h3 className="text-sm font-bold text-foreground">Revenue Sources Breakdown</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-lg bg-muted border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">Platform Commission</span>
              <p className="text-base font-bold text-primary tabular-nums mt-1">{formatBdt(revSrc.platformCommission)}</p>
            </div>
            <div className="p-3 rounded-lg bg-muted border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">COD Charges</span>
              <p className="text-base font-bold text-foreground tabular-nums mt-1">{formatBdt(revSrc.codCharges)}</p>
            </div>
            <div className="p-3 rounded-lg bg-muted border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">Other Charges</span>
              <p className="text-base font-bold text-foreground tabular-nums mt-1">{formatBdt(revSrc.otherCharges)}</p>
            </div>
          </div>
        </Card>

        <Card className="block p-5 space-y-3 gap-0 overflow-visible">
          <h3 className="text-sm font-bold text-foreground">Expenses Breakdown</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-muted border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">Operational</span>
              <p className="text-base font-bold text-foreground tabular-nums mt-1">{formatBdt(expBr.operationalExpenses)}</p>
            </div>
            <div className="p-3 rounded-lg bg-muted border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">Marketing</span>
              <p className="text-base font-bold text-foreground tabular-nums mt-1">{formatBdt(expBr.marketingExpenses)}</p>
            </div>
            <div className="p-3 rounded-lg bg-muted border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">Refunds</span>
              <p className="text-base font-bold text-destructive tabular-nums mt-1">{formatBdt(expBr.refundExpenses)}</p>
            </div>
            <div className="p-3 rounded-lg bg-muted border border-border">
              <span className="text-2xs font-semibold text-muted-foreground">Other</span>
              <p className="text-base font-bold text-foreground tabular-nums mt-1">{formatBdt(expBr.otherExpenses)}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* 5 Financial Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Revenue Trend" subtitle="Platform commission & fees over time (৳)" isEmpty={(charts.trend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.trend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Area type="monotone" dataKey="revenue" name="Platform Revenue (৳)" stroke={CHART_COLORS.teal} fill={CHART_COLORS.teal} fillOpacity={0.16} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Expenses Trend" subtitle="Operational, marketing & refund expenses (৳)" isEmpty={(charts.trend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.trend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
              <Bar dataKey="expenses" name="Expenses (৳)" fill={CHART_COLORS.crimson} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Profit / Loss Trend" subtitle="Net Profit trajectory after all deductions (৳)" isEmpty={(charts.trend || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.trend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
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
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
            <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
            <Tooltip formatter={(v: any) => formatBdt(Number(v))} />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Bar dataKey="revenue" name="Revenue" fill={CHART_COLORS.teal} radius={[4, 4, 0, 0]} />
            <Bar dataKey="expenses" name="Expenses" fill={CHART_COLORS.crimson} radius={[4, 4, 0, 0]} />
            <Bar dataKey="profit" name="Net Profit" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* SQLite Platform Expense Ledger */}
      <Card className="block p-5 space-y-5 gap-0 overflow-visible">
        <div>
          <h3 className="text-sm font-bold text-foreground">Platform Expense Ledger</h3>
          <p className="text-xs text-info">
            Record operational, marketing, refund, or other platform expenses directly into SQLite to maintain accurate Net Profit.
          </p>
        </div>

        <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end bg-muted p-4 rounded-xl border border-border">
          <div>
            <label className="block text-2xs font-semibold text-muted-foreground mb-1">Category</label>
            <NativeSelect
              aria-label="Expense category"
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="w-full"
            >
              <NativeSelectOption value="operational">Operational</NativeSelectOption>
              <NativeSelectOption value="marketing">Marketing</NativeSelectOption>
              <NativeSelectOption value="refund">Refund</NativeSelectOption>
              <NativeSelectOption value="other">Other</NativeSelectOption>
            </NativeSelect>
          </div>
          <div className="lg:col-span-2">
            <Label htmlFor="revenue-and-order-modules-expense-title" className="block text-2xs font-semibold text-muted-foreground mb-1">Expense Title</Label>
            <Input id="revenue-and-order-modules-expense-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Facebook Ad Boost, Server Hosting"
              required
            />
          </div>
          <div>
            <Label htmlFor="revenue-and-order-modules-amount" className="block text-2xs font-semibold text-muted-foreground mb-1">Amount (৳)</Label>
            <Input id="revenue-and-order-modules-amount"
              type="number"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1500"
              className="tabular-nums"
              required
            />
          </div>
          <div>
            <Label htmlFor="revenue-and-order-modules-date-bst" className="block text-2xs font-semibold text-muted-foreground mb-1">Date (BST)</Label>
            <Input id="revenue-and-order-modules-date-bst"
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              required
            />
          </div>
          <div>
            <Button
              type="submit"
              disabled={submitting}
              className="w-full"
            >
              <Plus data-icon="inline-start" />
              <span>{submitting ? 'Saving...' : 'Add Expense'}</span>
            </Button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Recorded By</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenseLedger.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                    No manual platform expenses recorded in this date window.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedExpenseLedger.map((exp, idx) => (
                  <TableRow key={`exp-row-${exp.id || 'exp'}-${idx}`}>
                    <TableCell className="tabular-nums text-muted-foreground whitespace-normal">{exp.expense_date}</TableCell>
                    <TableCell className="capitalize font-semibold text-foreground whitespace-normal">{exp.category}</TableCell>
                    <TableCell className="font-medium text-foreground whitespace-normal">{exp.title}</TableCell>
                    <TableCell className="text-muted-foreground whitespace-normal">{exp.created_by || 'Admin'}</TableCell>
                    <TableCell className="text-right font-bold tabular-nums text-destructive whitespace-normal">{formatBdt(exp.amount)}</TableCell>
                    <TableCell className="text-right whitespace-normal">
                      <Button
                        type="button"
                        onClick={() => handleDeleteExpense(exp.id)}
                        variant="ghost" size="icon-sm" aria-label="Delete expense"
                        title="Delete expense"
                      >
                        <Trash2 />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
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
      </Card>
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
        <Card className="p-4 flex items-center justify-between flex-row gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Retail Orders</span>
          <span className="text-lg font-bold text-primary tabular-nums">{formatNumber(br.retail)}</span>
        </Card>
        <Card className="p-4 flex items-center justify-between flex-row gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Wholesale Orders</span>
          <span className="text-lg font-bold text-info tabular-nums">{formatNumber(br.wholesale)}</span>
        </Card>
        <Card className="p-4 flex items-center justify-between flex-row gap-0 overflow-visible">
          <span className="text-xs font-semibold text-muted-foreground">Import Orders</span>
          <span className="text-lg font-bold text-warning tabular-nums">{formatNumber(br.import)}</span>
        </Card>
      </div>

      {/* 5 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="Order Growth" subtitle="Daily order volume trend" isEmpty={(charts.orderGrowth || []).length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.orderGrowth || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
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
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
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
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line type="monotone" dataKey="cancelled" name="Cancelled Orders" stroke={CHART_COLORS.crimson} strokeWidth={2} />
              <Line type="monotone" dataKey="successRate" name="Delivery Success %" stroke={CHART_COLORS.emerald} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Orders Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Order Execution Report</h3>
            <p className="text-xs text-info">Click any Order ID to view full order & shipping details</p>
          </div>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">{rows.length} Orders</span>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order ID</TableHead>
                <TableHead>Order Type</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Seller</TableHead>
                <TableHead className="text-right">Order Amount</TableHead>
                <TableHead>Order Date</TableHead>
                <TableHead>Payment Status</TableHead>
                <TableHead>Order Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground whitespace-normal">
                    No orders found for selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRows.map((r, idx) => (
                  <TableRow key={`ord-row-${r.orderId || 'order'}-${idx}`}>
                    <TableCell className="font-mono font-bold whitespace-normal">
                      <Button
                        type="button"
                        onClick={() =>
                          onInspect({
                            type: 'order',
                            title: `Order #${r.orderId}`,
                            data: r.rawOrder || r,
                          })
                        }
                        variant="link" size="sm"
                      >
                        #{r.orderId}
                      </Button>
                    </TableCell>
                    <TableCell className="capitalize text-foreground whitespace-normal">{r.orderType}</TableCell>
                    <TableCell className="text-foreground whitespace-normal">{r.customerName}</TableCell>
                    <TableCell className="text-foreground whitespace-normal">{r.sellerName}</TableCell>
                    <TableCell className="text-right font-bold tabular-nums text-foreground whitespace-normal">{formatBdt(r.orderAmount)}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground whitespace-normal">{r.orderDate}</TableCell>
                    <TableCell className="text-foreground whitespace-normal">{r.paymentStatus}</TableCell>
                    <TableCell className="capitalize font-semibold text-foreground whitespace-normal">{r.orderStatus}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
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
      </Card>
    </div>
  );
};
