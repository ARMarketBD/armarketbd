import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  FileText,
  X,
  Lock,
} from 'lucide-react';
import {
  deductionApi,
  DeductionSellerOption,
  DeductionInvoiceDto,
} from '../../../../services/deductionApi';
import { useAuth } from '../../../../context/AuthContext';
import { hasDeductionPermission } from '../../../../utils/rbacCatalog';
import { DeductionInvoiceModal } from '../../../DeductionInvoiceModal';

interface ManualPenaltySettingsViewProps {
  onShowToast: (msg: string) => void;
}

const PENALTY_CATEGORIES = [
  'Policy Violation',
  'Fake / Counterfeit Product',
  'Late Dispatch / Fulfillment Failure',
  'Order Cancellation Penalty',
  'Customer Dispute Adjustment',
  'Damaged / Wrong Item Dispatch',
  'Platform Fee / Other Penalty',
];

const formatBDT = (amount: number | undefined | null) =>
  `৳${Number(amount || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const ManualPenaltySettingsView: React.FC<ManualPenaltySettingsViewProps> = ({
  onShowToast,
}) => {
  const { user } = useAuth();
  const canCreate = hasDeductionPermission(user, 'deduction:manual:create');
  const canDownloadInvoice = hasDeductionPermission(user, 'deduction:invoices:download');

  const [sellers, setSellers] = useState<DeductionSellerOption[]>([]);
  const [sellerSearch, setSellerSearch] = useState('');
  const [selectedSellerId, setSelectedSellerId] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(PENALTY_CATEGORIES[0]);
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [relatedOrderId, setRelatedOrderId] = useState('');
  const [referenceDoc, setReferenceDoc] = useState('');
  const [deductionDate, setDeductionDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [preview, setPreview] = useState<{
    sellerName: string;
    storeName: string;
    shopId: string;
    currentAvailableBalance: number;
    currentOutstanding: number;
    deductionAmount: number;
    deductedFromBalance: number;
    shortfallOutstanding: number;
    newAvailableBalance: number;
    newTotalOutstanding: number;
  } | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdInvoice, setCreatedInvoice] = useState<DeductionInvoiceDto | null>(null);

  const loadSellers = useCallback(async () => {
    try {
      const res = await deductionApi.getSellers();
      if (res.success && Array.isArray(res.sellers)) {
        setSellers(res.sellers);
      }
    } catch {
      onShowToast('Failed to load seller directory.');
    }
  }, [onShowToast]);

  useEffect(() => {
    loadSellers();
  }, [loadSellers]);

  const selectedSeller = sellers.find((s) => s.id === selectedSellerId) || null;

  useEffect(() => {
    let cancelled = false;
    if (!selectedSellerId) {
      setPreview(null);
      return;
    }
    const numericAmount = Number(amount) > 0 ? Number(amount) : 0;
    deductionApi.getSellerPreview(selectedSellerId, numericAmount).then((res) => {
      if (!cancelled && res.success && res.preview) {
        setPreview(res.preview);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedSellerId, amount]);

  const filteredSellers = sellers.filter((s) => {
    const q = sellerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.storeName.toLowerCase().includes(q) ||
      s.shopId.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q)
    );
  });

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) {
      onShowToast('Access Denied: Missing permission to create manual penalties.');
      return;
    }
    if (!selectedSellerId) {
      onShowToast('Please select a Seller.');
      return;
    }
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      onShowToast('Deduction amount must be greater than ৳0.');
      return;
    }
    if (!reason.trim()) {
      onShowToast('Deduction reason is mandatory.');
      return;
    }
    const key =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `manual_${crypto.randomUUID()}`
        : `manual_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    setIdempotencyKey(key);
    setConfirmOpen(true);
  };

  const handleConfirmExecute = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await deductionApi.createManualPenalty({
        sellerId: selectedSellerId,
        amount: Number(amount),
        category,
        reason: reason.trim(),
        description: description.trim() || undefined,
        relatedOrderId: relatedOrderId.trim() || undefined,
        referenceDoc: referenceDoc.trim() || undefined,
        deductionDate: deductionDate || undefined,
        idempotencyKey,
      });

      if (!res.success) {
        onShowToast(res.error || 'Failed to execute manual penalty.');
        return;
      }

      setConfirmOpen(false);
      onShowToast(
        `Penalty ${formatBDT(res.deduction?.total_amount)} processed. Invoice ${res.deduction?.invoice_number} generated.`
      );

      // Reset form & refresh seller snapshot
      setAmount('');
      setReason('');
      setDescription('');
      setRelatedOrderId('');
      setReferenceDoc('');
      await loadSellers();

      if (res.invoice) {
        setCreatedInvoice(res.invoice);
      }
    } catch {
      onShowToast('Failed to process manual penalty.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
          Manual Penalty Deduction
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Apply a direct manual penalty to a seller account with two-step financial preview and automatic negative-balance protection.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form */}
        <form
          onSubmit={handleOpenConfirm}
          className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xs text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block font-bold text-slate-700">Find &amp; Select Seller *</label>
              <input
                type="text"
                value={sellerSearch}
                onChange={(e) => setSellerSearch(e.target.value)}
                placeholder="Filter seller list by Store Name, Shop ID, Owner, or Phone..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#008080]"
              />
              <select
                value={selectedSellerId}
                onChange={(e) => setSelectedSellerId(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080] font-semibold text-slate-800"
              >
                <option value="">-- Select Seller --</option>
                {filteredSellers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.storeName} ({s.shopId}) — Avail: {formatBDT(s.availableBalance)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Seller ID (Auto-filled)</label>
              <input
                type="text"
                readOnly
                value={selectedSeller ? `${selectedSeller.shopId} (${selectedSeller.id})` : ''}
                placeholder="Select a seller above"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-slate-600"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Deduction Amount (BDT) *</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g., 500"
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold text-slate-900 focus:outline-none focus:border-[#008080]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Penalty Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
              >
                {PENALTY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Deduction Date</label>
              <input
                type="date"
                value={deductionDate}
                onChange={(e) => setDeductionDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Deduction Reason *</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Mandatory specific reason shown to seller & recorded on official invoice..."
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Additional Description (Optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Internal or compliance context..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Related Order ID (Optional)</label>
              <input
                type="text"
                value={relatedOrderId}
                onChange={(e) => setRelatedOrderId(e.target.value)}
                placeholder="e.g., ORD-12345"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:border-[#008080]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Supporting Reference / Ticket (Optional)
              </label>
              <input
                type="text"
                value={referenceDoc}
                onChange={(e) => setReferenceDoc(e.target.value)}
                placeholder="Ticket # or evidence URL"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#008080]" />
              Two-step confirmation required before any balance is modified.
            </span>

            {canCreate ? (
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white font-bold flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <ShieldAlert className="w-4 h-4" />
                Review &amp; Confirm Deduction
              </button>
            ) : (
              <span className="text-xs font-semibold text-rose-600">
                Missing manual penalty create permission
              </span>
            )}
          </div>
        </form>

        {/* Live Balance & Impact Preview */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xs h-fit">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <FileText className="w-4 h-4 text-[#008080]" />
            <h3 className="text-sm font-bold text-slate-900">Live Financial Impact Preview</h3>
          </div>

          {!preview ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Select a seller and enter an amount to preview exact balance and outstanding calculation.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-bold text-slate-900">{preview.storeName}</p>
                <p className="text-[11px] text-slate-500 font-mono">ID: {preview.shopId}</p>
              </div>

              <div className="space-y-2 divide-y divide-slate-100">
                <div className="flex justify-between pt-1">
                  <span className="text-slate-600">Current Available Balance</span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatBDT(preview.currentAvailableBalance)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-slate-600">Current Outstanding Due</span>
                  <span className="font-mono font-semibold text-amber-700">
                    {formatBDT(preview.currentOutstanding)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-slate-700 font-semibold">Penalty Amount</span>
                  <span className="font-mono font-bold text-rose-700">
                    {formatBDT(preview.deductionAmount)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-slate-600">Deducted from Available Balance</span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatBDT(preview.deductedFromBalance)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-slate-600">Shortfall Added to Outstanding</span>
                  <span className="font-mono font-bold text-amber-700">
                    {formatBDT(preview.shortfallOutstanding)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 font-bold">
                  <span className="text-slate-900">Resulting Available Balance</span>
                  <span className="font-mono text-[#008080]">
                    {formatBDT(preview.newAvailableBalance)}
                  </span>
                </div>
              </div>

              {preview.shortfallOutstanding > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Available balance cannot go below ৳0. The remaining{' '}
                    <strong className="font-mono">{formatBDT(preview.shortfallOutstanding)}</strong>{' '}
                    will be recorded as Outstanding Deduction and settled automatically from future delivered order earnings.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Two-Step Confirmation Summary Modal */}
      {confirmOpen && preview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-600" />
                <h3 className="text-sm font-bold text-slate-900">Confirm Manual Penalty Deduction</h3>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setConfirmOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-bold text-slate-900 text-sm">{preview.storeName}</p>
                <p className="text-slate-600">
                  Category: <span className="font-semibold">{category}</span>
                </p>
                <p className="text-slate-600">
                  Reason: <span className="font-semibold text-slate-900">{reason}</span>
                </p>
                {relatedOrderId && (
                  <p className="text-slate-500 font-mono">Related Order: #{relatedOrderId}</p>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-slate-600">Current Available Balance</span>
                  <span className="font-mono font-semibold">{formatBDT(preview.currentAvailableBalance)}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-slate-800 font-bold">Total Penalty Amount</span>
                  <span className="font-mono font-bold text-rose-700">{formatBDT(preview.deductionAmount)}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-slate-600">Deducted Immediately</span>
                  <span className="font-mono font-bold text-slate-900">{formatBDT(preview.deductedFromBalance)}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-slate-600">New Outstanding Added</span>
                  <span className="font-mono font-bold text-amber-700">{formatBDT(preview.shortfallOutstanding)}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between bg-teal-50/60">
                  <span className="font-bold text-slate-900">Available Balance After Deduction</span>
                  <span className="font-mono font-extrabold text-[#008080]">{formatBDT(preview.newAvailableBalance)}</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Idempotency Key: <span className="font-mono">{idempotencyKey}</span>. An official invoice and seller notification will be issued immediately.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Back &amp; Edit
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmExecute}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting ? 'Processing...' : 'Confirm & Deduct'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <DeductionInvoiceModal
        invoice={createdInvoice}
        canDownload={canDownloadInvoice}
        onClose={() => setCreatedInvoice(null)}
      />
    </div>
  );
};
