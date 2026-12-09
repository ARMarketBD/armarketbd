import React, { useEffect, useState, useCallback } from 'react';
import {
  Wallet,
  AlertTriangle,
  FileText,
  CheckCircle2,
  RotateCcw,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  deductionApi,
  SellerFinancialDetailsDto,
  DeductionInvoiceDto,
} from '../../services/deductionApi';
import { DeductionInvoiceModal } from '../DeductionInvoiceModal';

interface SellerDeductionsViewProps {
  initialInvoiceNumber?: string | null;
  onClearInitialInvoice?: () => void;
  onShowToast: (msg: string) => void;
}

const formatBDT = (amount: number | undefined | null) =>
  `৳${Number(amount || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const SellerDeductionsView: React.FC<SellerDeductionsViewProps> = ({
  initialInvoiceNumber,
  onClearInitialInvoice,
  onShowToast,
}) => {
  const [details, setDetails] = useState<SellerFinancialDetailsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'deductions' | 'adjustments' | 'invoices'>('deductions');
  const [activeInvoice, setActiveInvoice] = useState<DeductionInvoiceDto | null>(null);

  const loadMyDeductions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deductionApi.getMySellerDeductions();
      if (res.success && res.details) {
        setDetails(res.details);
      } else {
        onShowToast(res.error || 'Failed to load seller deduction history.');
      }
    } catch {
      onShowToast('Failed to load seller deduction history.');
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    loadMyDeductions();
  }, [loadMyDeductions]);

  useEffect(() => {
    if (!initialInvoiceNumber) return;
    let cancelled = false;
    deductionApi.getMySellerInvoice(initialInvoiceNumber).then((res) => {
      if (!cancelled && res.success && res.invoice) {
        setActiveInvoice(res.invoice);
      }
      onClearInitialInvoice?.();
    });
    return () => {
      cancelled = true;
    };
  }, [initialInvoiceNumber, onClearInitialInvoice]);

  const handleOpenInvoice = async (invoiceNumber: string) => {
    const localMatch = details?.invoices?.find((inv) => inv.invoiceNumber === invoiceNumber);
    if (localMatch) {
      setActiveInvoice(localMatch);
      return;
    }
    const res = await deductionApi.getMySellerInvoice(invoiceNumber);
    if (res.success && res.invoice) {
      setActiveInvoice(res.invoice);
    } else {
      onShowToast(res.error || 'Unable to load invoice.');
    }
  };

  const fin = details?.financialSummary;
  const totalDeductedCombined =
    Number(fin?.totalAutomaticDeductions || 0) + Number(fin?.totalManualPenalties || 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#008080]" />
            Deductions, Penalties &amp; Invoices
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Transparent record of automatic fees, manual penalties, automatic balance adjustments, and downloadable official invoices.
          </p>
        </div>

        <button
          type="button"
          onClick={loadMyDeductions}
          disabled={loading}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Outstanding Warning Banner */}
      {fin && fin.totalOutstandingDeduction > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm text-amber-950">
              Outstanding Deduction Due: <span className="font-mono">{formatBDT(fin.totalOutstandingDeduction)}</span>
            </p>
            <p className="mt-1 text-amber-800 leading-relaxed">
              Your available balance will never go negative. Future delivered order earnings will automatically settle this outstanding balance first, and withdrawals are paused until your outstanding balance reaches ৳0.
            </p>
          </div>
        </div>
      )}

      {/* 4 Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold uppercase text-slate-500">Available Balance</span>
            <Wallet className="w-4 h-4 text-[#008080]" />
          </div>
          <p className="text-xl font-extrabold text-[#008080] font-mono tabular-nums">
            {formatBDT(fin?.currentAvailableBalance)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Escrow Locked: <span className="font-mono">{formatBDT(fin?.escrowLockedAmount)}</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase text-slate-500">Total Deducted</span>
          <p className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatBDT(totalDeductedCombined)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Auto: <span className="font-mono">{formatBDT(fin?.totalAutomaticDeductions)}</span> • Manual:{' '}
            <span className="font-mono">{formatBDT(fin?.totalManualPenalties)}</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase text-slate-500">Total Outstanding Due</span>
          <p className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-1.5">
            {formatBDT(fin?.totalOutstandingDeduction)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Auto-settles on delivered orders</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase text-slate-500">Total Adjusted</span>
          <p className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1.5">
            {formatBDT(fin?.totalAdjustedAmount)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Cleared from subsequent earnings</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('deductions')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
            activeTab === 'deductions'
              ? 'border-[#008080] text-[#008080]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Deductions &amp; Penalties ({details?.deductionsList?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('adjustments')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
            activeTab === 'adjustments'
              ? 'border-[#008080] text-[#008080]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Outstanding Adjustments ({details?.adjustmentsList?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('invoices')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
            activeTab === 'invoices'
              ? 'border-[#008080] text-[#008080]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Official Invoices ({details?.invoices?.length || 0})
        </button>
      </div>

      {activeTab === 'deductions' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Date / Txn ID</th>
                  <th className="px-4 py-3 font-bold">Type &amp; Reason</th>
                  <th className="px-4 py-3 font-bold text-right">Amount</th>
                  <th className="px-4 py-3 font-bold text-right">Paid / Adjusted</th>
                  <th className="px-4 py-3 font-bold text-right">Remaining Due</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      Loading your deduction history...
                    </td>
                  </tr>
                ) : !details || details.deductionsList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No deductions or penalties recorded on your account.
                    </td>
                  </tr>
                ) : (
                  details.deductionsList.map((d) => {
                    const remaining =
                      d.status === 'reversed'
                        ? 0
                        : Math.max(0, d.outstanding_amount_created - d.adjusted_amount_applied);
                    return (
                      <tr key={d.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-mono font-bold text-slate-800">{d.transaction_id}</p>
                          <p className="text-[11px] text-slate-500">
                            {new Date(d.deduction_date || d.created_at).toLocaleDateString('en-GB')}
                          </p>
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <p className="font-semibold text-slate-800 capitalize">
                            {d.deduction_type} • {d.setting_name || d.category}
                          </p>
                          <p className="text-[11px] text-slate-600">{d.reason}</p>
                          {d.related_order_id && (
                            <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                              Order #{d.related_order_id}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                          {formatBDT(d.total_amount)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          <p>Bal: {formatBDT(d.deducted_from_balance)}</p>
                          {d.adjusted_amount_applied > 0 && (
                            <p className="text-[11px] text-emerald-700">
                              Adj: {formatBDT(d.adjusted_amount_applied)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-amber-700">
                          {formatBDT(remaining)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {d.status === 'reversed' ? (
                            <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                              <RotateCcw className="w-3.5 h-3.5" /> Reversed
                            </span>
                          ) : d.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-semibold capitalize">
                              <AlertTriangle className="w-3.5 h-3.5" /> {d.status.replace('_', ' ')}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenInvoice(d.invoice_number)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#008080] hover:text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            View / PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'adjustments' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Date / Adjustment Code</th>
                  <th className="px-4 py-3 font-bold">Source</th>
                  <th className="px-4 py-3 font-bold text-right">Settled Amount</th>
                  <th className="px-4 py-3 font-bold text-right">Remaining Due</th>
                  <th className="px-4 py-3 font-bold text-right">Statement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!details || details.adjustmentsList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No outstanding balance adjustments recorded yet.
                    </td>
                  </tr>
                ) : (
                  details.adjustmentsList.map((adj) => (
                    <tr key={adj.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-mono font-bold text-slate-800">{adj.adjustment_code}</p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(adj.created_at).toLocaleString('en-GB')}
                        </p>
                      </td>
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
                        <button
                          type="button"
                          onClick={() => handleOpenInvoice(adj.statement_invoice_number)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#008080] hover:text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          Statement
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'invoices' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Invoice Number</th>
                  <th className="px-4 py-3 font-bold">Issued Date</th>
                  <th className="px-4 py-3 font-bold">Document Type</th>
                  <th className="px-4 py-3 font-bold text-right">Amount</th>
                  <th className="px-4 py-3 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!details || details.invoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No deduction invoices issued on your account.
                    </td>
                  </tr>
                ) : (
                  details.invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {new Date(inv.createdAt).toLocaleString('en-GB')}
                      </td>
                      <td className="px-4 py-3 capitalize font-medium text-slate-700">
                        {inv.invoiceType.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatBDT(inv.amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveInvoice(inv)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-[11px] font-bold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          View / Download
                        </button>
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
        canDownload={true}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
};
