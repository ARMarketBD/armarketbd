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
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Seller Deduction &amp; Penalty Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time financial governance across automatic rules, manual penalties, and outstanding settlements.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {stats.pendingScheduledCount > 0 && (
            <span className="text-xs font-semibold text-[#008080] bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {stats.pendingScheduledCount} Pending Auto Schedules
            </span>
          )}
          <button
            type="button"
            onClick={fetchDashboard}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* 5 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Deduction Amount
            </span>
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-slate-900 font-mono tabular-nums">
            {formatBDT(stats.totalDeductionAmount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Net active deductions charged</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Automatic Deductions
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-slate-900 font-mono tabular-nums">
            {formatBDT(stats.totalAutomaticDeductions)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Triggered by order schedules</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Manual Penalties
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-slate-900 font-mono tabular-nums">
            {formatBDT(stats.totalManualPenalties)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Direct admin-applied penalties</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Outstanding Amount
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-amber-700 font-mono tabular-nums">
            {formatBDT(stats.totalOutstandingAmount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Adjusted so far: <span className="font-mono font-semibold">{formatBDT(stats.totalAdjustedAmount)}</span>
          </p>
        </div>

        <div
          onClick={() => canViewRecords && onNavigateView?.('seller-deduction-records')}
          className={`bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs ${
            canViewRecords ? 'cursor-pointer hover:border-[#008080]/50 transition-colors' : ''
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Affected Sellers
            </span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-slate-900 font-mono tabular-nums">
            {stats.totalAffectedSellers}
          </p>
          <p className="text-[11px] text-[#008080] font-semibold mt-1">
            {canViewRecords ? 'View Seller Records →' : 'Sellers with active ledgers'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Filter className="w-3.5 h-3.5 text-[#008080]" />
            <span>Filter Recent Transactions</span>
          </div>
          {(dateFrom || dateTo || sellerId || deductionType || status || search) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#008080] hover:underline cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search seller, Txn ID, Invoice, Order ID, reason..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
            />
          </div>

          <select
            value={sellerId}
            onChange={(e) => setSellerId(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
          >
            <option value="">All Sellers</option>
            {sellers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.storeName} ({s.shopId})
              </option>
            ))}
          </select>

          <select
            value={deductionType}
            onChange={(e) => setDeductionType(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
          >
            <option value="">All Types</option>
            <option value="automatic">Automatic</option>
            <option value="manual">Manual Penalty</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
          >
            <option value="">All Statuses</option>
            <option value="completed">Deducted (Completed)</option>
            <option value="partially_deducted">Partially Deducted</option>
            <option value="outstanding_only">Outstanding Only</option>
            <option value="reversed">Reversed</option>
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Date From"
              className="w-1/2 px-2 py-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Date To"
              className="w-1/2 px-2 py-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
            />
          </div>
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Recent Deduction Transactions</h3>
            <p className="text-[11px] text-slate-500">
              Immutable ledger entries with automatic balance protection and invoice references.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">{transactions.length} records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3 font-bold">Date / Txn ID</th>
                <th className="px-4 py-3 font-bold">Seller</th>
                <th className="px-4 py-3 font-bold">Type &amp; Reason</th>
                <th className="px-4 py-3 font-bold text-right">Amount</th>
                <th className="px-4 py-3 font-bold text-right">Deducted / Due</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold text-right">Invoice</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Loading deduction transactions...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No deduction transactions match the current filter.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono font-bold text-slate-800">{tx.transaction_id}</p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(tx.deduction_date || tx.created_at).toLocaleDateString('en-GB')}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{tx.seller_store_name || tx.seller_name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {tx.seller_shop_id || tx.seller_id}
                      </p>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="font-semibold text-slate-800 capitalize">
                        {tx.deduction_type} • {tx.setting_name || tx.category}
                      </p>
                      <p className="text-[11px] text-slate-600 line-clamp-2">{tx.reason}</p>
                      {tx.related_order_id && (
                        <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                          Order #{tx.related_order_id}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatBDT(tx.total_amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <p className="text-slate-800">Paid: {formatBDT(tx.deducted_from_balance)}</p>
                      {tx.outstanding_amount_created > 0 && (
                        <p className="text-[11px] text-amber-700 font-semibold">
                          Due: {formatBDT(tx.outstanding_amount_created)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {tx.status === 'reversed' ? (
                        <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                          <RotateCcw className="w-3.5 h-3.5" /> Reversed
                        </span>
                      ) : tx.status === 'outstanding_only' ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" /> Outstanding Due
                        </span>
                      ) : tx.status === 'partially_deducted' ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" /> Partial
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {canViewInvoices ? (
                        <button
                          type="button"
                          disabled={loadingInvoice}
                          onClick={() => handleOpenInvoice(tx.invoice_number)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#008080] hover:text-white text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          {tx.invoice_number}
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-400">{tx.invoice_number}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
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
