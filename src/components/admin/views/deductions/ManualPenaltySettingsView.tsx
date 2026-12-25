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
import { Input } from '../../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../../ui/native-select';
import { Textarea } from '../../../ui/textarea';
import { Button } from '../../../ui/button';
import { Dialog, DialogContent, DialogTitle } from '../../../ui/dialog';
import { Card } from '../../../ui/card';
import { Label } from '../../../ui/label';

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
        <h2 className="text-xl font-bold text-foreground tracking-tight">
          Manual Penalty Deduction
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Apply a direct manual penalty to a seller account with two-step financial preview and automatic negative-balance protection.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form */}
        <form
          onSubmit={handleOpenConfirm}
          className="lg:col-span-2 bg-card rounded-2xl border border-border p-6 space-y-4 shadow-2xs text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block font-bold text-foreground">Find &amp; Select Seller *</label>
              <Input
                type="text"
                value={sellerSearch}
                onChange={(e) => setSellerSearch(e.target.value)}
                placeholder="Filter seller list by Store Name, Shop ID, Owner, or Phone..."
              />
              <NativeSelect aria-label="-- Select Seller --"
                value={selectedSellerId}
                onChange={(e) => setSelectedSellerId(e.target.value)}
                required
                className="w-full"
              >
                <NativeSelectOption value="">-- Select Seller --</NativeSelectOption>
                {filteredSellers.map((s) => (
                  <NativeSelectOption key={s.id} value={s.id}>
                    {s.storeName} ({s.shopId}) — Avail: {formatBDT(s.availableBalance)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>

            <div>
              <Label htmlFor="manual-penalty-settings-seller-id-auto-filled" className="block font-bold text-foreground mb-1">Seller ID (Auto-filled)</Label>
              <Input id="manual-penalty-settings-seller-id-auto-filled"
                type="text"
                readOnly
                value={selectedSeller ? `${selectedSeller.shopId} (${selectedSeller.id})` : ''}
                placeholder="Select a seller above"
                className="font-mono"
              />
            </div>

            <div>
              <Label htmlFor="manual-penalty-settings-deduction-amount-bdt" className="block font-bold text-foreground mb-1">Deduction Amount (BDT) *</Label>
              <Input id="manual-penalty-settings-deduction-amount-bdt"
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g., 500"
                required
                className="font-mono"
              />
            </div>

            <div>
              <Label htmlFor="manual-penalty-settings-penalty-category" className="block font-bold text-foreground mb-1">Penalty Category *</Label>
              <NativeSelect id="manual-penalty-settings-penalty-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full"
              >
                {PENALTY_CATEGORIES.map((c) => (
                  <NativeSelectOption key={c} value={c}>
                    {c}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>

            <div>
              <Label htmlFor="manual-penalty-settings-deduction-date" className="block font-bold text-foreground mb-1">Deduction Date</Label>
              <Input id="manual-penalty-settings-deduction-date"
                type="date"
                value={deductionDate}
                onChange={(e) => setDeductionDate(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-foreground mb-1">Deduction Reason *</label>
              <Input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Mandatory specific reason shown to seller & recorded on official invoice..."
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-foreground mb-1">
                Additional Description (Optional)
              </label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Internal or compliance context..."
              />
            </div>

            <div>
              <Label htmlFor="manual-penalty-settings-related-order-id-optional" className="block font-bold text-foreground mb-1">Related Order ID (Optional)</Label>
              <Input id="manual-penalty-settings-related-order-id-optional"
                type="text"
                value={relatedOrderId}
                onChange={(e) => setRelatedOrderId(e.target.value)}
                placeholder="e.g., ORD-12345"
                className="font-mono"
              />
            </div>

            <div>
              <Label htmlFor="manual-penalty-settings-supporting-reference-ticket-optional" className="block font-bold text-foreground mb-1">
                Supporting Reference / Ticket (Optional)
              </Label>
              <Input id="manual-penalty-settings-supporting-reference-ticket-optional"
                type="text"
                value={referenceDoc}
                onChange={(e) => setReferenceDoc(e.target.value)}
                placeholder="Ticket # or evidence URL"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-between gap-3">
            <span className="text-2xs text-muted-foreground flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-primary" />
              Two-step confirmation required before any balance is modified.
            </span>

            {canCreate ? (
              <Button
                type="submit"
                size="lg"
              >
                <ShieldAlert data-icon="inline-start" />
                Review &amp; Confirm Deduction
              </Button>
            ) : (
              <span className="text-xs font-semibold text-destructive">
                Missing manual penalty create permission
              </span>
            )}
          </div>
        </form>

        {/* Live Balance & Impact Preview */}
        <Card className="block p-6 space-y-4 h-fit gap-0 overflow-visible">
          <div className="flex items-center gap-2 pb-3 border-b border-border">
            <FileText className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Live Financial Impact Preview</h3>
          </div>

          {!preview ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              Select a seller and enter an amount to preview exact balance and outstanding calculation.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-muted border border-border">
                <p className="font-bold text-foreground">{preview.storeName}</p>
                <p className="text-2xs text-muted-foreground font-mono">ID: {preview.shopId}</p>
              </div>

              <div className="space-y-2 divide-y divide-border">
                <div className="flex justify-between pt-1">
                  <span className="text-muted-foreground">Current Available Balance</span>
                  <span className="font-mono font-bold text-foreground">
                    {formatBDT(preview.currentAvailableBalance)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-muted-foreground">Current Outstanding Due</span>
                  <span className="font-mono font-semibold text-warning">
                    {formatBDT(preview.currentOutstanding)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-foreground font-semibold">Penalty Amount</span>
                  <span className="font-mono font-bold text-destructive">
                    {formatBDT(preview.deductionAmount)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-muted-foreground">Deducted from Available Balance</span>
                  <span className="font-mono font-bold text-foreground">
                    {formatBDT(preview.deductedFromBalance)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-muted-foreground">Shortfall Added to Outstanding</span>
                  <span className="font-mono font-bold text-warning">
                    {formatBDT(preview.shortfallOutstanding)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 font-bold">
                  <span className="text-foreground">Resulting Available Balance</span>
                  <span className="font-mono text-primary">
                    {formatBDT(preview.newAvailableBalance)}
                  </span>
                </div>
              </div>

              {preview.shortfallOutstanding > 0 && (
                <div className="p-3 rounded-xl bg-warning/8 border border-warning/30 text-2xs text-warning flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-warning" />
                  <span>
                    Available balance cannot go below ৳0. The remaining{' '}
                    <strong className="font-mono">{formatBDT(preview.shortfallOutstanding)}</strong>{' '}
                    will be recorded as Outstanding Deduction and settled automatically from future delivered order earnings.
                  </span>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Two-Step Confirmation Summary Modal */}
      {confirmOpen && preview && (
        <Dialog open onOpenChange={(open) => !open && !submitting && setConfirmOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="px-6 py-4 bg-muted border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-destructive" />
                <DialogTitle className="text-sm font-bold text-foreground">Confirm Manual Penalty Deduction</DialogTitle>
              </div>
              <Button aria-label="Close"
                type="button"
                onClick={() => !submitting && setConfirmOpen(false)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-muted border border-border space-y-1">
                <p className="font-bold text-foreground text-sm">{preview.storeName}</p>
                <p className="text-muted-foreground">
                  Category: <span className="font-semibold">{category}</span>
                </p>
                <p className="text-muted-foreground">
                  Reason: <span className="font-semibold text-foreground">{reason}</span>
                </p>
                {relatedOrderId && (
                  <p className="text-muted-foreground font-mono">Related Order: #{relatedOrderId}</p>
                )}
              </div>

              <div className="border border-border rounded-xl divide-y divide-border">
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-muted-foreground">Current Available Balance</span>
                  <span className="font-mono font-semibold">{formatBDT(preview.currentAvailableBalance)}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-foreground font-bold">Total Penalty Amount</span>
                  <span className="font-mono font-bold text-destructive">{formatBDT(preview.deductionAmount)}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-muted-foreground">Deducted Immediately</span>
                  <span className="font-mono font-bold text-foreground">{formatBDT(preview.deductedFromBalance)}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-muted-foreground">New Outstanding Added</span>
                  <span className="font-mono font-bold text-warning">{formatBDT(preview.shortfallOutstanding)}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between bg-primary/5">
                  <span className="font-bold text-foreground">Available Balance After Deduction</span>
                  <span className="font-mono font-bold text-primary">{formatBDT(preview.newAvailableBalance)}</span>
                </div>
              </div>

              <p className="text-2xs text-muted-foreground">
                Idempotency Key: <span className="font-mono">{idempotencyKey}</span>. An official invoice and seller notification will be issued immediately.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmOpen(false)}
                  variant="outline"
                >
                  Back &amp; Edit
                </Button>
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmExecute}
                  variant="destructive"
                >
                  <CheckCircle2 data-icon="inline-start" />
                  {submitting ? 'Processing...' : 'Confirm & Deduct'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <DeductionInvoiceModal
        invoice={createdInvoice}
        canDownload={canDownloadInvoice}
        onClose={() => setCreatedInvoice(null)}
      />
    </div>
  );
};
