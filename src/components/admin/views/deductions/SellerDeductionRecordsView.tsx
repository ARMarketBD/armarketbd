import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Eye,
  ArrowLeft,
  ShieldCheck,
  AlertTriangle,
  FileText,
  RotateCcw,
  CheckCircle2,
  Sliders,
  X,
  RefreshCw,
} from 'lucide-react';
import {
  deductionApi,
  SellerDeductionSummaryRow,
  SellerFinancialDetailsDto,
  DeductionRecordDto,
  DeductionInvoiceDto,
} from '../../../../services/deductionApi';
import { useAuth } from '../../../../context/AuthContext';
import { hasDeductionPermission } from '../../../../utils/rbacCatalog';
import { DeductionInvoiceModal } from '../../../DeductionInvoiceModal';

interface SellerDeductionRecordsViewProps {
  onShowToast: (msg: string) => void;
}

const formatBDT = (amount: number | undefined | null) =>
  `৳${Number(amount || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const SellerDeductionRecordsView: React.FC<SellerDeductionRecordsViewProps> = ({
  onShowToast,
}) => {
  const { user } = useAuth();
  const canViewDetails =
    hasDeductionPermission(user, 'deduction:financial_details:view') ||
    hasDeductionPermission(user, 'deduction:outstanding:view');
  const canManageOutstanding = hasDeductionPermission(user, 'deduction:outstanding:manage');
  const canEditExemption =
    hasDeductionPermission(user, 'deduction:auto_settings:edit') || canManageOutstanding;
  const canReverse = hasDeductionPermission(user, 'deduction:reverse');
  const canViewInvoices = hasDeductionPermission(user, 'deduction:invoices:view');
  const canDownloadInvoices = hasDeductionPermission(user, 'deduction:invoices:download');

  const [records, setRecords] = useState<SellerDeductionSummaryRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Drilldown Detail State
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);
  const [details, setDetails] = useState<SellerFinancialDetailsDto | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailTab, setDetailTab] = useState<'deductions' | 'adjustments'>('deductions');

  // Reversal Modal
  const [reverseTarget, setReverseTarget] = useState<DeductionRecordDto | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);

  // Outstanding Adjustment Modal
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  // Exemption / Hold Modal
  const [exemptionModalOpen, setExemptionModalOpen] = useState(false);
  const [isExempt, setIsExempt] = useState(false);
  const [isHeld, setIsHeld] = useState(false);
  const [exemptionReason, setExemptionReason] = useState('');
  const [savingExemption, setSavingExemption] = useState(false);

  // Invoice Viewer
  const [activeInvoice, setActiveInvoice] = useState<DeductionInvoiceDto | null>(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deductionApi.getSellerRecords({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      if (res.success && Array.isArray(res.records)) {
        setRecords(res.records);
      } else {
        onShowToast(res.error || 'Failed to load seller deduction records.');
      }
    } catch {
      onShowToast('Failed to load seller deduction records.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, onShowToast]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const loadSellerDetails = useCallback(
    async (sellerId: string) => {
      if (!canViewDetails) {
        onShowToast('Access Denied: Missing financial details view permission.');
        return;
      }
      setSelectedSellerId(sellerId);
      setLoadingDetails(true);
      try {
        const res = await deductionApi.getSellerDetails(sellerId);
        if (res.success && res.details) {
          setDetails(res.details);
          setIsExempt(Boolean(res.details.exemption?.is_exempt));
          setIsHeld(Boolean(res.details.exemption?.is_held));
          setExemptionReason(res.details.exemption?.reason || '');
        } else {
          onShowToast(res.error || 'Failed to load seller financial details.');
        }
      } catch {
        onShowToast('Failed to load seller financial details.');
      } finally {
        setLoadingDetails(false);
      }
    },
    [canViewDetails, onShowToast]
  );

  const handleOpenInvoice = async (invoiceNumber: string) => {
    if (!canViewInvoices) {
      onShowToast('Access Denied: Missing invoice view permission.');
      return;
    }
    const localMatch = details?.invoices?.find((i) => i.invoiceNumber === invoiceNumber);
    if (localMatch) {
      setActiveInvoice(localMatch);
      return;
    }
    const res = await deductionApi.getInvoice(invoiceNumber);
    if (res.success && res.invoice) {
      setActiveInvoice(res.invoice);
    } else {
      onShowToast(res.error || 'Invoice not found.');
    }
  };

  const handleReverseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget || !reverseReason.trim()) {
      onShowToast('Reversal reason is mandatory.');
      return;
    }
    setReversing(true);
    try {
      const res = await deductionApi.reverseDeduction(reverseTarget.id, reverseReason.trim());
      if (res.success) {
        onShowToast(`Deduction ${reverseTarget.transaction_id} reversed cleanly.`);
        setReverseTarget(null);
        setReverseReason('');
        if (selectedSellerId) await loadSellerDetails(selectedSellerId);
        await loadDirectory();
        if (res.reversalInvoice) setActiveInvoice(res.reversalInvoice);
      } else {
        onShowToast(res.error || 'Failed to reverse deduction.');
      }
    } catch {
      onShowToast('Failed to reverse deduction.');
    } finally {
      setReversing(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSellerId) return;
    const numeric = Number(adjustAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      onShowToast('Settlement amount must be greater than ৳0.');
      return;
    }
    setAdjusting(true);
    try {
      const res = await deductionApi.manageOutstandingAdjustment(selectedSellerId, {
        amount: numeric,
        note: adjustNote.trim() || undefined,
      });
      if (res.success) {
        onShowToast(`Adjusted ${formatBDT(res.adjustedAmount)} against outstanding balance.`);
        setAdjustModalOpen(false);
        setAdjustAmount('');
        setAdjustNote('');
        await loadSellerDetails(selectedSellerId);
        await loadDirectory();
        if (res.adjustmentInvoice) setActiveInvoice(res.adjustmentInvoice);
      } else {
        onShowToast(res.error || 'Failed to adjust outstanding balance.');
      }
    } catch {
      onShowToast('Failed to manage outstanding adjustment.');
    } finally {
      setAdjusting(false);
    }
  };

  const handleExemptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSellerId) return;
    setSavingExemption(true);
    try {
      const res = await deductionApi.setSellerExemption(selectedSellerId, {
        isExempt,
        isHeld,
        reason: exemptionReason.trim(),
      });
      if (res.success) {
        onShowToast('Seller deduction exemption / hold controls updated.');
        setExemptionModalOpen(false);
        await loadSellerDetails(selectedSellerId);
      } else {
        onShowToast(res.error || 'Failed to save exemption.');
      }
    } catch {
      onShowToast('Failed to update seller exemption.');
    } finally {
      setSavingExemption(false);
    }
  };

  if (selectedSellerId && details) {
    const fin = details.financialSummary;
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedSellerId(null);
                setDetails(null);
              }}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {details.sellerInfo.businessName}
              </h2>
              <p className="text-xs text-slate-500 font-mono">
                {details.sellerInfo.shopId} • Owner: {details.sellerInfo.name} • {details.sellerInfo.type}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEditExemption && (
              <button
                type="button"
                onClick={() => setExemptionModalOpen(true)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[#008080]" />
                {details.exemption?.is_exempt || details.exemption?.is_held
                  ? 'Exemption / Hold Active'
                  : 'Exemption / Hold'}
              </button>
            )}
            {canManageOutstanding && fin.totalOutstandingDeduction > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAdjustAmount(String(fin.totalOutstandingDeduction));
                  setAdjustModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                Manage Outstanding Adjustment
              </button>
            )}
          </div>
        </div>

        {(details.exemption?.is_exempt || details.exemption?.is_held) && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between">
            <div>
              <span className="font-bold">
                {details.exemption.is_exempt ? 'Automatic Deductions Exempted' : 'Automatic Deductions Held'}
              </span>
              {details.exemption.reason && <span className="ml-2 text-amber-700">— {details.exemption.reason}</span>}
            </div>
          </div>
        )}

        {/* 5 Seller Financial Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <span className="text-[11px] font-bold uppercase text-slate-500">Current Available Balance</span>
            <p className="text-lg font-extrabold text-[#008080] font-mono tabular-nums mt-1">
              {formatBDT(fin.currentAvailableBalance)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Escrow: <span className="font-mono">{formatBDT(fin.escrowLockedAmount)}</span>
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <span className="text-[11px] font-bold uppercase text-slate-500">Total Automatic Deductions</span>
            <p className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-1">
              {formatBDT(fin.totalAutomaticDeductions)}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <span className="text-[11px] font-bold uppercase text-slate-500">Total Manual Penalties</span>
            <p className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-1">
              {formatBDT(fin.totalManualPenalties)}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <span className="text-[11px] font-bold uppercase text-slate-500">Total Outstanding Due</span>
            <p className="text-lg font-extrabold text-amber-700 font-mono tabular-nums mt-1">
              {formatBDT(fin.totalOutstandingDeduction)}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <span className="text-[11px] font-bold uppercase text-slate-500">Total Adjusted Amount</span>
            <p className="text-lg font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
              {formatBDT(fin.totalAdjustedAmount)}
            </p>
          </div>
        </div>

        {/* Ledger Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setDetailTab('deductions')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
              detailTab === 'deductions'
                ? 'border-[#008080] text-[#008080]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Deductions Ledger ({details.deductionsList.length})
          </button>
          <button
            type="button"
            onClick={() => setDetailTab('adjustments')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 cursor-pointer ${
              detailTab === 'adjustments'
                ? 'border-[#008080] text-[#008080]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Outstanding Adjustments ({details.adjustmentsList.length})
          </button>
        </div>

        {detailTab === 'deductions' ? (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3 font-bold">Date / Txn ID</th>
                    <th className="px-4 py-3 font-bold">Type &amp; Reason</th>
                    <th className="px-4 py-3 font-bold text-right">Total</th>
                    <th className="px-4 py-3 font-bold text-right">Paid / Adjusted</th>
                    <th className="px-4 py-3 font-bold text-right">Remaining Due</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingDetails ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        Loading ledger...
                      </td>
                    </tr>
                  ) : details.deductionsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No deduction entries recorded.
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
                          <td className="px-4 py-3">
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
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold">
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
                          <td className="px-4 py-3 capitalize font-semibold text-slate-700">
                            {d.status.replace('_', ' ')}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canViewInvoices && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenInvoice(d.invoice_number)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#008080] hover:text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  <FileText className="w-3 h-3 inline mr-1" />
                                  Invoice
                                </button>
                              )}
                              {canReverse && d.status !== 'reversed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReverseTarget(d);
                                    setReverseReason('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3 inline mr-1" />
                                  Reverse
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3 font-bold">Date / Code</th>
                    <th className="px-4 py-3 font-bold">Trigger</th>
                    <th className="px-4 py-3 font-bold">Note / Order</th>
                    <th className="px-4 py-3 font-bold text-right">Adjusted</th>
                    <th className="px-4 py-3 font-bold text-right">Remaining Due</th>
                    <th className="px-4 py-3 font-bold text-right">Statement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {details.adjustmentsList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No outstanding adjustments recorded yet.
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
                        <td className="px-4 py-3 capitalize font-medium text-slate-700">
                          {adj.trigger_type.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-slate-700">{adj.note || 'Automatic settlement'}</p>
                          {adj.source_order_id && (
                            <p className="text-[11px] font-mono text-slate-500">
                              Order #{adj.source_order_id}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                          -{formatBDT(adj.adjusted_amount)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                          {formatBDT(adj.remaining_outstanding)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canViewInvoices && (
                            <button
                              type="button"
                              onClick={() => handleOpenInvoice(adj.statement_invoice_number)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#008080] hover:text-white text-[11px] font-semibold cursor-pointer"
                            >
                              {adj.statement_invoice_number}
                            </button>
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

        {/* Reversal Modal */}
        {reverseTarget && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleReverseSubmit}
              className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-rose-600">
                  <RotateCcw className="w-4 h-4" />
                  <h3 className="text-sm font-bold text-slate-900">Reverse Deduction</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReverseTarget(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-slate-600">
                Reversing <strong className="font-mono">{reverseTarget.transaction_id}</strong> ({formatBDT(reverseTarget.total_amount)}) will restore deducted and adjusted amounts back to the seller&apos;s balance and waive any remaining unpaid due, without deleting the ledger record.
              </p>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mandatory Reversal Reason *</label>
                <textarea
                  rows={2}
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  required
                  placeholder="Provide clear audit reason for reversing this deduction..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReverseTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reversing}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                >
                  {reversing ? 'Reversing...' : 'Confirm Reversal'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Manual Outstanding Adjustment Modal */}
        {adjustModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleAdjustSubmit}
              className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Settle / Adjust Outstanding Balance</h3>
                <button
                  type="button"
                  onClick={() => setAdjustModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-slate-600">
                Remaining Outstanding: <strong className="font-mono text-amber-700">{formatBDT(fin.totalOutstandingDeduction)}</strong>. Adjustment will be capped automatically at remaining outstanding.
              </p>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Adjustment Amount (BDT) *</label>
                <input
                  type="number"
                  min="1"
                  max={fin.totalOutstandingDeduction}
                  step="0.01"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold focus:outline-none focus:border-[#008080]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Settlement Note</label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="e.g., Settled via manual bank deposit verification"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white font-bold cursor-pointer"
                >
                  {adjusting ? 'Settling...' : 'Apply Settlement'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Exemption / Hold Modal */}
        {exemptionModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleExemptionSubmit}
              className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Seller Deduction Exemption &amp; Hold</h3>
                <button
                  type="button"
                  onClick={() => setExemptionModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isExempt}
                  onChange={(e) => setIsExempt(e.target.checked)}
                  className="rounded border-slate-300 text-[#008080]"
                />
                <span className="font-semibold text-slate-800">Exempt seller from automatic deductions</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isHeld}
                  onChange={(e) => setIsHeld(e.target.checked)}
                  className="rounded border-slate-300 text-[#008080]"
                />
                <span className="font-semibold text-slate-800">Pause / hold pending scheduled deductions</span>
              </label>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Reason / Audit Note</label>
                <input
                  type="text"
                  value={exemptionReason}
                  onChange={(e) => setExemptionReason(e.target.value)}
                  placeholder="Optional administrative reason"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setExemptionModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingExemption}
                  className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white font-bold cursor-pointer"
                >
                  {savingExemption ? 'Saving...' : 'Save Controls'}
                </button>
              </div>
            </form>
          </div>
        )}

        <DeductionInvoiceModal
          invoice={activeInvoice}
          canDownload={canDownloadInvoices}
          onClose={() => setActiveInvoice(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Seller Deduction Records
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Lists only sellers with active deductions or outstanding balances. Click View Details to inspect complete financial history.
          </p>
        </div>

        <button
          type="button"
          onClick={loadDirectory}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 shadow-2xs">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Seller Name, Store Name, Seller ID, or Phone..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
        >
          <option value="">All Affected Sellers</option>
          <option value="outstanding_due">Has Outstanding Due</option>
          <option value="settled">Fully Settled</option>
        </select>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3 font-bold">Seller Name &amp; ID</th>
                <th className="px-4 py-3 font-bold">Business Type</th>
                <th className="px-4 py-3 font-bold text-right">Available Balance</th>
                <th className="px-4 py-3 font-bold text-right">Total Deducted</th>
                <th className="px-4 py-3 font-bold text-right">Total Outstanding</th>
                <th className="px-4 py-3 font-bold text-right">Total Adjusted</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Loading affected sellers...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    No sellers currently have deduction records or outstanding balances.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.sellerId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{r.businessName || r.sellerName}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {r.shopId} • {r.sellerName}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.sellerType}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#008080]">
                      {formatBDT(r.currentAvailableBalance)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                      {formatBDT(r.totalDeduction)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-amber-700">
                      {formatBDT(r.totalOutstanding)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700">
                      {formatBDT(r.totalAdjusted)}
                    </td>
                    <td className="px-4 py-3">
                      {r.totalOutstanding > 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" /> Outstanding Due
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Settled
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canViewDetails ? (
                        <button
                          type="button"
                          onClick={() => loadSellerDetails(r.sellerId)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-[11px] font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Details
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <ShieldCheck className="w-3.5 h-3.5" /> Restricted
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
    </div>
  );
};
