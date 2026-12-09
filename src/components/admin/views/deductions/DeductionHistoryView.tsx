import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Download,
  FileText,
  RefreshCw,
  ScrollText,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import {
  deductionApi,
  DeductionRecordDto,
  DeductionAdjustmentDto,
  DeductionAuditLogDto,
  DeductionSellerOption,
  DeductionInvoiceDto,
} from '../../../../services/deductionApi';
import { useAuth } from '../../../../context/AuthContext';
import { hasDeductionPermission } from '../../../../utils/rbacCatalog';
import { DeductionInvoiceModal } from '../../../DeductionInvoiceModal';

interface DeductionHistoryViewProps {
  onShowToast: (msg: string) => void;
}

const formatBDT = (amount: number | undefined | null) =>
  `৳${Number(amount || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const DeductionHistoryView: React.FC<DeductionHistoryViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canViewInvoices = hasDeductionPermission(user, 'deduction:invoices:view');
  const canDownloadInvoices = hasDeductionPermission(user, 'deduction:invoices:download');

  const [tab, setTab] = useState<'transactions' | 'adjustments' | 'audit'>('transactions');
  const [transactions, setTransactions] = useState<DeductionRecordDto[]>([]);
  const [adjustments, setAdjustments] = useState<DeductionAdjustmentDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<DeductionAuditLogDto[]>([]);
  const [sellers, setSellers] = useState<DeductionSellerOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sellerId, setSellerId] = useState('');
  const [deductionType, setDeductionType] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');

  const [activeInvoice, setActiveInvoice] = useState<DeductionInvoiceDto | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const [histRes, sellersRes] = await Promise.all([
        deductionApi.getHistory({
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          sellerId: sellerId || undefined,
          deductionType: deductionType || undefined,
          status: status || undefined,
          search: search.trim() || undefined,
        }),
        deductionApi.getSellers(),
      ]);

      if (histRes.success) {
        setTransactions(Array.isArray(histRes.transactions) ? histRes.transactions : []);
        setAdjustments(Array.isArray(histRes.adjustments) ? histRes.adjustments : []);
        setAuditLogs(Array.isArray(histRes.auditLogs) ? histRes.auditLogs : []);
      } else {
        onShowToast(histRes.error || 'Failed to load deduction history.');
      }
      if (sellersRes.success && Array.isArray(sellersRes.sellers)) {
        setSellers(sellersRes.sellers);
      }
    } catch {
      onShowToast('Failed to load deduction history.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, sellerId, deductionType, status, search, onShowToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleOpenInvoice = async (invoiceNumber: string) => {
    if (!canViewInvoices) {
      onShowToast('Access Denied: Missing permission to view deduction invoices.');
      return;
    }
    const res = await deductionApi.getInvoice(invoiceNumber);
    if (res.success && res.invoice) {
      setActiveInvoice(res.invoice);
    } else {
      onShowToast(res.error || 'Invoice not found.');
    }
  };

  const handleExportCsv = () => {
    if (transactions.length === 0) {
      onShowToast('No deduction records to export.');
      return;
    }
    const headers = [
      'Transaction ID',
      'Date',
      'Seller',
      'Seller ID',
      'Type',
      'Category/Rule',
      'Total Amount',
      'Paid From Balance',
      'Outstanding Created',
      'Adjusted Applied',
      'Status',
      'Invoice Number',
      'Reason',
      'Processed By',
    ];
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = transactions.map((t) =>
      [
        t.transaction_id,
        t.deduction_date || t.created_at,
        t.seller_store_name || t.seller_name,
        t.seller_shop_id || t.seller_id,
        t.deduction_type,
        t.setting_name || t.category,
        t.total_amount,
        t.deducted_from_balance,
        t.outstanding_amount_created,
        t.adjusted_amount_applied,
        t.status,
        t.invoice_number,
        t.reason,
        t.created_by_name,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ar-market-deduction-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Deduction History &amp; Audit Trail
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete chronological history of all automatic deductions, manual penalties, balance adjustments, and immutable audit events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#008080]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={loadHistory}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 shadow-2xs">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Txn ID, Invoice, Seller, Reason..."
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
          <option value="manual">Manual</option>
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
        >
          <option value="">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="partially_deducted">Partially Deducted</option>
          <option value="outstanding_only">Outstanding Only</option>
          <option value="reversed">Reversed</option>
        </select>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-1/2 px-2 py-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-1/2 px-2 py-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('transactions')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
            tab === 'transactions'
              ? 'border-[#008080] text-[#008080]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Deduction Transactions ({transactions.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('adjustments')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
            tab === 'adjustments'
              ? 'border-[#008080] text-[#008080]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Outstanding Adjustments ({adjustments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
            tab === 'audit'
              ? 'border-[#008080] text-[#008080]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Audit Logs ({auditLogs.length})
        </button>
      </div>

      {tab === 'transactions' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Date / Txn ID</th>
                  <th className="px-4 py-3 font-bold">Seller</th>
                  <th className="px-4 py-3 font-bold">Details</th>
                  <th className="px-4 py-3 font-bold text-right">Amount</th>
                  <th className="px-4 py-3 font-bold text-right">Balance Impact</th>
                  <th className="px-4 py-3 font-bold">Status &amp; Actor</th>
                  <th className="px-4 py-3 font-bold text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No deduction history found.
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono font-bold text-slate-800">{tx.transaction_id}</p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(tx.created_at).toLocaleString('en-GB')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{tx.seller_store_name || tx.seller_name}</p>
                        <p className="text-[11px] font-mono text-slate-500">{tx.seller_shop_id || tx.seller_id}</p>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="font-semibold text-slate-800 capitalize">
                          {tx.deduction_type} • {tx.setting_name || tx.category}
                        </p>
                        <p className="text-[11px] text-slate-600">{tx.reason}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatBDT(tx.total_amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px]">
                        <p>
                          {formatBDT(tx.previous_balance)} → <strong>{formatBDT(tx.new_balance)}</strong>
                        </p>
                        {tx.outstanding_amount_created > 0 && (
                          <p className="text-amber-700">Due: {formatBDT(tx.outstanding_amount_created)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="inline-flex items-center gap-1 font-semibold text-slate-700 capitalize">
                          {tx.status === 'reversed' ? (
                            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                          ) : tx.status === 'completed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          )}
                          {tx.status.replace('_', ' ')}
                        </p>
                        <p className="text-[11px] text-slate-400">By: {tx.created_by_name}</p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canViewInvoices ? (
                          <button
                            type="button"
                            onClick={() => handleOpenInvoice(tx.invoice_number)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#008080] hover:text-white text-[11px] font-semibold cursor-pointer"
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
      )}

      {tab === 'adjustments' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Date / Adjustment Code</th>
                  <th className="px-4 py-3 font-bold">Seller</th>
                  <th className="px-4 py-3 font-bold">Trigger / Source</th>
                  <th className="px-4 py-3 font-bold text-right">Adjusted Amount</th>
                  <th className="px-4 py-3 font-bold text-right">Remaining Due</th>
                  <th className="px-4 py-3 font-bold text-right">Statement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adjustments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      No outstanding balance adjustments recorded yet.
                    </td>
                  </tr>
                ) : (
                  adjustments.map((adj) => (
                    <tr key={adj.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-mono font-bold text-slate-800">{adj.adjustment_code}</p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(adj.created_at).toLocaleString('en-GB')}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{adj.seller_name}</td>
                      <td className="px-4 py-3">
                        <p className="capitalize font-medium text-slate-700">
                          {adj.trigger_type.replace('_', ' ')}
                        </p>
                        {adj.source_order_id && (
                          <p className="text-[11px] font-mono text-slate-500">Order #{adj.source_order_id}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                        -{formatBDT(adj.adjusted_amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatBDT(adj.remaining_outstanding)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canViewInvoices ? (
                          <button
                            type="button"
                            onClick={() => handleOpenInvoice(adj.statement_invoice_number)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#008080] hover:text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            {adj.statement_invoice_number}
                          </button>
                        ) : (
                          <span className="font-mono text-[11px] text-slate-400">
                            {adj.statement_invoice_number}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Timestamp</th>
                  <th className="px-4 py-3 font-bold">Action</th>
                  <th className="px-4 py-3 font-bold">Actor</th>
                  <th className="px-4 py-3 font-bold">Seller / Order</th>
                  <th className="px-4 py-3 font-bold">Reason &amp; State Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No deduction audit events logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap text-[11px] text-slate-500">
                        {new Date(log.created_at).toLocaleString('en-GB')}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#008080]">
                        <ScrollText className="w-3.5 h-3.5 inline mr-1" />
                        {log.action_type}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{log.actor_name}</td>
                      <td className="px-4 py-3">
                        {log.seller_name && <p className="font-semibold text-slate-800">{log.seller_name}</p>}
                        {log.order_id && <p className="text-[11px] font-mono text-slate-500">#{log.order_id}</p>}
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        {log.reason && <p className="text-slate-700 font-medium">{log.reason}</p>}
                        {log.new_value && (
                          <p className="text-[10px] font-mono text-slate-400 truncate">
                            {JSON.stringify(log.new_value)}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <DeductionInvoiceModal
        invoice={activeInvoice}
        canDownload={canDownloadInvoices}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
};
