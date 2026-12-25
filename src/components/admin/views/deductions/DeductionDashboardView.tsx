import React, { useEffect, useState, useCallback } from 'react';
import {
  Wallet,
  Clock,
  ShieldAlert,
  AlertTriangle,
  Users,
  Search,
  RefreshCw,
  FileText,
  Filter,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import {
  deductionApi,
  DeductionDashboardStats,
  DeductionRecordDto,
  DeductionSellerOption,
  DeductionInvoiceDto,
} from '../../../../services/deductionApi';
import { useAuth } from '../../../../context/AuthContext';
import { hasDeductionPermission } from '../../../../utils/rbacCatalog';
import { DeductionInvoiceModal } from '../../../DeductionInvoiceModal';
import { AdminViewKey } from '../../AdminSidebar';
import { Button } from '../../../ui/button';
import { cn } from '../../../../lib/utils';
import { Input } from '../../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../../ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../ui/table';

interface DeductionDashboardViewProps {
  onShowToast: (msg: string) => void;
  onNavigateView?: (view: AdminViewKey) => void;
}

const formatBDT = (amount: number | undefined | null) =>
  `৳${Number(amount || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const DeductionDashboardView: React.FC<DeductionDashboardViewProps> = ({
  onShowToast,
  onNavigateView,
}) => {
  const { user } = useAuth();
  const canViewInvoices = hasDeductionPermission(user, 'deduction:invoices:view');
  const canDownloadInvoices = hasDeductionPermission(user, 'deduction:invoices:download');
  const canViewRecords = hasDeductionPermission(user, 'deduction:records:view');

  const [stats, setStats] = useState<DeductionDashboardStats>({
    totalDeductionAmount: 0,
    totalAutomaticDeductions: 0,
    totalManualPenalties: 0,
    totalOutstandingAmount: 0,
    totalAdjustedAmount: 0,
    totalAffectedSellers: 0,
    pendingScheduledCount: 0,
  });
  const [transactions, setTransactions] = useState<DeductionRecordDto[]>([]);
  const [sellers, setSellers] = useState<DeductionSellerOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sellerId, setSellerId] = useState('');
  const [deductionType, setDeductionType] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');

  const [activeInvoice, setActiveInvoice] = useState<DeductionInvoiceDto | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, sellersRes] = await Promise.all([
        deductionApi.getDashboard({
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          sellerId: sellerId || undefined,
          deductionType: deductionType || undefined,
          status: status || undefined,
          search: search.trim() || undefined,
        }),
        deductionApi.getSellers(),
      ]);
      if (dashRes.success) {
        setStats(dashRes.stats);
        setTransactions(Array.isArray(dashRes.transactions) ? dashRes.transactions : []);
      } else {
        onShowToast(dashRes.error || 'Failed to load deduction dashboard.');
      }
      if (sellersRes.success && Array.isArray(sellersRes.sellers)) {
        setSellers(sellersRes.sellers);
      }
    } catch {
      onShowToast('Failed to load deduction dashboard.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, sellerId, deductionType, status, search, onShowToast]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleOpenInvoice = async (invoiceNumber: string) => {
    if (!canViewInvoices) {
      onShowToast('You do not have permission to view deduction invoices.');
      return;
    }
    setLoadingInvoice(true);
    try {
      const res = await deductionApi.getInvoice(invoiceNumber);
      if (res.success && res.invoice) {
        setActiveInvoice(res.invoice);
      } else {
        onShowToast(res.error || 'Invoice not found.');
      }
    } catch {
      onShowToast('Failed to fetch deduction invoice.');
    } finally {
      setLoadingInvoice(false);
    }
  };

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setSellerId('');
    setDeductionType('');
    setStatus('');
    setSearch('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-foreground tracking-tight">
            Seller Deduction &amp; Penalty Overview
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time financial governance across automatic rules, manual penalties, and outstanding settlements.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {stats.pendingScheduledCount > 0 && (
            <span className="text-xs font-semibold text-primary bg-primary/8 border border-primary/30 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {stats.pendingScheduledCount} Pending Auto Schedules
            </span>
          )}
          <Button
            type="button"
            onClick={fetchDashboard}
            disabled={loading}
            variant="outline"
          >
            <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
            Refresh
          </Button>
        </div>
      </div>

      {/* 5 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total Deduction Amount
            </span>
            <div className="w-8 h-8 rounded-xl bg-primary/8 text-primary flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-foreground font-mono tabular-nums">
            {formatBDT(stats.totalDeductionAmount)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">Net active deductions charged</p>
        </div>

        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total Automatic Deductions
            </span>
            <div className="w-8 h-8 rounded-xl bg-info/8 text-info flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-foreground font-mono tabular-nums">
            {formatBDT(stats.totalAutomaticDeductions)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">Triggered by order schedules</p>
        </div>

        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total Manual Penalties
            </span>
            <div className="w-8 h-8 rounded-xl bg-destructive/8 text-destructive flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-foreground font-mono tabular-nums">
            {formatBDT(stats.totalManualPenalties)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">Direct admin-applied penalties</p>
        </div>

        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total Outstanding Amount
            </span>
            <div className="w-8 h-8 rounded-xl bg-warning/8 text-warning flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-warning font-mono tabular-nums">
            {formatBDT(stats.totalOutstandingAmount)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Adjusted so far: <span className="font-mono font-semibold">{formatBDT(stats.totalAdjustedAmount)}</span>
          </p>
        </div>

        <div
          onClick={() => canViewRecords && onNavigateView?.('seller-deduction-records')}
          className={`bg-card rounded-2xl border border-border p-4 shadow-2xs ${
            canViewRecords ? 'cursor-pointer hover:border-primary/50 transition-colors' : ''
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total Affected Sellers
            </span>
            <div className="w-8 h-8 rounded-xl bg-muted text-foreground flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-foreground font-mono tabular-nums">
            {stats.totalAffectedSellers}
          </p>
          <p className="text-[11px] text-primary font-semibold mt-1">
            {canViewRecords ? 'View Seller Records →' : 'Sellers with active ledgers'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <Filter className="w-3.5 h-3.5 text-primary" />
            <span>Filter Recent Transactions</span>
          </div>
          {(dateFrom || dateTo || sellerId || deductionType || status || search) && (
            <Button
              type="button"
              onClick={resetFilters}
              variant="link" size="sm"
            >
              Clear Filters
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search seller, Txn ID, Invoice, Order ID, reason..."
              className="pl-8"
            />
          </div>

          <NativeSelect
            value={sellerId}
            onChange={(e) => setSellerId(e.target.value)}
          >
            <NativeSelectOption value="">All Sellers</NativeSelectOption>
            {sellers.map((s) => (
              <NativeSelectOption key={s.id} value={s.id}>
                {s.storeName} ({s.shopId})
              </NativeSelectOption>
            ))}
          </NativeSelect>

          <NativeSelect
            value={deductionType}
            onChange={(e) => setDeductionType(e.target.value)}
          >
            <NativeSelectOption value="">All Types</NativeSelectOption>
            <NativeSelectOption value="automatic">Automatic</NativeSelectOption>
            <NativeSelectOption value="manual">Manual Penalty</NativeSelectOption>
          </NativeSelect>

          <NativeSelect
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <NativeSelectOption value="">All Statuses</NativeSelectOption>
            <NativeSelectOption value="completed">Deducted (Completed)</NativeSelectOption>
            <NativeSelectOption value="partially_deducted">Partially Deducted</NativeSelectOption>
            <NativeSelectOption value="outstanding_only">Outstanding Only</NativeSelectOption>
            <NativeSelectOption value="reversed">Reversed</NativeSelectOption>
          </NativeSelect>

          <div className="flex items-center gap-1.5">
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Date From"
              className="w-1/2"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Date To"
              className="w-1/2"
            />
          </div>
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-2xs">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground">Recent Deduction Transactions</h3>
            <p className="text-[11px] text-muted-foreground">
              Immutable ledger entries with automatic balance protection and invoice references.
            </p>
          </div>
          <span className="text-xs font-mono text-muted-foreground">{transactions.length} records</span>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date / Txn ID</TableHead>
                <TableHead>Seller</TableHead>
                <TableHead>Type &amp; Reason</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Deducted / Due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Invoice</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                    Loading deduction transactions...
                  </TableCell>
                </TableRow>
              ) : transactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                    No deduction transactions match the current filter.
                  </TableCell>
                </TableRow>
              ) : (
                transactions.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="whitespace-nowrap">
                      <p className="font-mono font-bold text-foreground">{tx.transaction_id}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {new Date(tx.deduction_date || tx.created_at).toLocaleDateString('en-GB')}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <p className="font-bold text-foreground">{tx.seller_store_name || tx.seller_name}</p>
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {tx.seller_shop_id || tx.seller_id}
                      </p>
                    </TableCell>
                    <TableCell className="max-w-xs whitespace-normal">
                      <p className="font-semibold text-foreground capitalize">
                        {tx.deduction_type} • {tx.setting_name || tx.category}
                      </p>
                      <p className="text-[11px] text-muted-foreground line-clamp-2">{tx.reason}</p>
                      {tx.related_order_id && (
                        <p className="text-[10px] font-mono text-muted-foreground mt-0.5">
                          Order #{tx.related_order_id}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums font-bold text-foreground whitespace-normal">
                      {formatBDT(tx.total_amount)}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums whitespace-normal">
                      <p className="text-foreground">Paid: {formatBDT(tx.deducted_from_balance)}</p>
                      {tx.outstanding_amount_created > 0 && (
                        <p className="text-[11px] text-warning font-semibold">
                          Due: {formatBDT(tx.outstanding_amount_created)}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {tx.status === 'reversed' ? (
                        <span className="inline-flex items-center gap-1 text-muted-foreground font-semibold">
                          <RotateCcw className="w-3.5 h-3.5" /> Reversed
                        </span>
                      ) : tx.status === 'outstanding_only' ? (
                        <span className="inline-flex items-center gap-1 text-warning font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" /> Outstanding Due
                        </span>
                      ) : tx.status === 'partially_deducted' ? (
                        <span className="inline-flex items-center gap-1 text-warning font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" /> Partial
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-success font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {canViewInvoices ? (
                        <Button
                          type="button"
                          disabled={loadingInvoice}
                          onClick={() => handleOpenInvoice(tx.invoice_number)}
                          variant="secondary" size="xs"
                        >
                          <FileText data-icon="inline-start" />
                          {tx.invoice_number}
                        </Button>
                      ) : (
                        <span className="font-mono text-[11px] text-muted-foreground">{tx.invoice_number}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <DeductionInvoiceModal
        invoice={activeInvoice}
        canDownload={canDownloadInvoices}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
};
