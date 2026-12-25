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
import { Button } from '../../../ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../ui/table';
import { Textarea } from '../../../ui/textarea';
import { Input } from '../../../ui/input';
import { Checkbox } from '../../../ui/checkbox';
import { cn } from '../../../../lib/utils';
import { NativeSelect, NativeSelectOption } from '../../../ui/native-select';
import { Dialog, DialogContent, DialogTitle } from '../../../ui/dialog';
import { Card } from '../../../ui/card';
import { Label } from '../../../ui/label';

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
            <Button aria-label="Back"
              type="button"
              onClick={() => {
                setSelectedSellerId(null);
                setDetails(null);
              }}
              variant="outline" size="icon"
            >
              <ArrowLeft />
            </Button>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {details.sellerInfo.businessName}
              </h2>
              <p className="text-xs text-muted-foreground font-mono">
                {details.sellerInfo.shopId} • Owner: {details.sellerInfo.name} • {details.sellerInfo.type}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEditExemption && (
              <Button
                type="button"
                onClick={() => setExemptionModalOpen(true)}
                variant="outline"
              >
                <Sliders data-icon="inline-start" />
                {details.exemption?.is_exempt || details.exemption?.is_held
                  ? 'Exemption / Hold Active'
                  : 'Exemption / Hold'}
              </Button>
            )}
            {canManageOutstanding && fin.totalOutstandingDeduction > 0 && (
              <Button
                type="button"
                onClick={() => {
                  setAdjustAmount(String(fin.totalOutstandingDeduction));
                  setAdjustModalOpen(true);
                }}
              >
                Manage Outstanding Adjustment
              </Button>
            )}
          </div>
        </div>

        {(details.exemption?.is_exempt || details.exemption?.is_held) && (
          <div className="p-3.5 rounded-xl bg-warning/8 border border-warning/30 text-xs text-warning flex items-center justify-between">
            <div>
              <span className="font-bold">
                {details.exemption.is_exempt ? 'Automatic Deductions Exempted' : 'Automatic Deductions Held'}
              </span>
              {details.exemption.reason && <span className="ml-2 text-warning">— {details.exemption.reason}</span>}
            </div>
          </div>
        )}

        {/* 5 Seller Financial Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="block p-4 gap-0 overflow-visible">
            <span className="text-2xs font-bold uppercase text-muted-foreground">Current Available Balance</span>
            <p className="text-lg font-bold text-primary font-mono tabular-nums mt-1">
              {formatBDT(fin.currentAvailableBalance)}
            </p>
            <p className="text-2xs text-muted-foreground mt-0.5">
              Escrow: <span className="font-mono">{formatBDT(fin.escrowLockedAmount)}</span>
            </p>
          </Card>
          <Card className="block p-4 gap-0 overflow-visible">
            <span className="text-2xs font-bold uppercase text-muted-foreground">Total Automatic Deductions</span>
            <p className="text-lg font-bold text-foreground font-mono tabular-nums mt-1">
              {formatBDT(fin.totalAutomaticDeductions)}
            </p>
          </Card>
          <Card className="block p-4 gap-0 overflow-visible">
            <span className="text-2xs font-bold uppercase text-muted-foreground">Total Manual Penalties</span>
            <p className="text-lg font-bold text-foreground font-mono tabular-nums mt-1">
              {formatBDT(fin.totalManualPenalties)}
            </p>
          </Card>
          <Card className="block p-4 gap-0 overflow-visible">
            <span className="text-2xs font-bold uppercase text-muted-foreground">Total Outstanding Due</span>
            <p className="text-lg font-bold text-warning font-mono tabular-nums mt-1">
              {formatBDT(fin.totalOutstandingDeduction)}
            </p>
          </Card>
          <Card className="block p-4 gap-0 overflow-visible">
            <span className="text-2xs font-bold uppercase text-muted-foreground">Total Adjusted Amount</span>
            <p className="text-lg font-bold text-success font-mono tabular-nums mt-1">
              {formatBDT(fin.totalAdjustedAmount)}
            </p>
          </Card>
        </div>

        {/* Ledger Tabs */}
        <div className="flex items-center gap-2 border-b border-border">
          <Button
            type="button"
            onClick={() => setDetailTab('deductions')}
            variant={detailTab === 'deductions' ? 'outline' : 'ghost'} size="lg"
          >
            Deductions Ledger ({details.deductionsList.length})
          </Button>
          <Button
            type="button"
            onClick={() => setDetailTab('adjustments')}
            variant={detailTab === 'adjustments' ? 'outline' : 'ghost'} size="lg"
          >
            Outstanding Adjustments ({details.adjustmentsList.length})
          </Button>
        </div>

        {detailTab === 'deductions' ? (
          <Card className="block overflow-hidden gap-0 py-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date / Txn ID</TableHead>
                    <TableHead>Type &amp; Reason</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Paid / Adjusted</TableHead>
                    <TableHead className="text-right">Remaining Due</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingDetails ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                        Loading ledger...
                      </TableCell>
                    </TableRow>
                  ) : details.deductionsList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                        No deduction entries recorded.
                      </TableCell>
                    </TableRow>
                  ) : (
                    details.deductionsList.map((d) => {
                      const remaining =
                        d.status === 'reversed'
                          ? 0
                          : Math.max(0, d.outstanding_amount_created - d.adjusted_amount_applied);
                      return (
                        <TableRow key={d.id}>
                          <TableCell className="whitespace-normal">
                            <p className="font-mono font-bold text-foreground">{d.transaction_id}</p>
                            <p className="text-2xs text-muted-foreground">
                              {new Date(d.deduction_date || d.created_at).toLocaleDateString('en-GB')}
                            </p>
                          </TableCell>
                          <TableCell className="max-w-xs whitespace-normal">
                            <p className="font-semibold text-foreground capitalize">
                              {d.deduction_type} • {d.setting_name || d.category}
                            </p>
                            <p className="text-2xs text-muted-foreground">{d.reason}</p>
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold whitespace-normal">
                            {formatBDT(d.total_amount)}
                          </TableCell>
                          <TableCell className="text-right font-mono whitespace-normal">
                            <p>Bal: {formatBDT(d.deducted_from_balance)}</p>
                            {d.adjusted_amount_applied > 0 && (
                              <p className="text-2xs text-success">
                                Adj: {formatBDT(d.adjusted_amount_applied)}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-warning whitespace-normal">
                            {formatBDT(remaining)}
                          </TableCell>
                          <TableCell className="capitalize font-semibold text-foreground whitespace-normal">
                            {d.status.replace('_', ' ')}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canViewInvoices && (
                                <Button
                                  type="button"
                                  onClick={() => handleOpenInvoice(d.invoice_number)}
                                  variant="secondary" size="xs"
                                >
                                  <FileText data-icon="inline-start" />
                                  Invoice
                                </Button>
                              )}
                              {canReverse && d.status !== 'reversed' && (
                                <Button
                                  type="button"
                                  onClick={() => {
                                    setReverseTarget(d);
                                    setReverseReason('');
                                  }}
                                  variant="destructive" size="xs"
                                >
                                  <RotateCcw data-icon="inline-start" />
                                  Reverse
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        ) : (
          <Card className="block overflow-hidden gap-0 py-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date / Code</TableHead>
                    <TableHead>Trigger</TableHead>
                    <TableHead>Note / Order</TableHead>
                    <TableHead className="text-right">Adjusted</TableHead>
                    <TableHead className="text-right">Remaining Due</TableHead>
                    <TableHead className="text-right">Statement</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {details.adjustmentsList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                        No outstanding adjustments recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    details.adjustmentsList.map((adj) => (
                      <TableRow key={adj.id}>
                        <TableCell className="whitespace-normal">
                          <p className="font-mono font-bold text-foreground">{adj.adjustment_code}</p>
                          <p className="text-2xs text-muted-foreground">
                            {new Date(adj.created_at).toLocaleString('en-GB')}
                          </p>
                        </TableCell>
                        <TableCell className="capitalize font-medium text-foreground whitespace-normal">
                          {adj.trigger_type.replace('_', ' ')}
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <p className="text-foreground">{adj.note || 'Automatic settlement'}</p>
                          {adj.source_order_id && (
                            <p className="text-2xs font-mono text-muted-foreground">
                              Order #{adj.source_order_id}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-success whitespace-normal">
                          -{formatBDT(adj.adjusted_amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-foreground whitespace-normal">
                          {formatBDT(adj.remaining_outstanding)}
                        </TableCell>
                        <TableCell className="text-right whitespace-normal">
                          {canViewInvoices && (
                            <Button
                              type="button"
                              onClick={() => handleOpenInvoice(adj.statement_invoice_number)}
                              variant="secondary" size="xs"
                            >
                              {adj.statement_invoice_number}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        )}

        {/* Reversal Modal */}
        {reverseTarget && (
          <Dialog open onOpenChange={(open) => !open && setReverseTarget(null)}>
            <DialogContent
              showCloseButton={false}
              aria-describedby={undefined}
              onInteractOutside={(e) => e.preventDefault()}
              className="block sm:max-w-md p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto"
            >
              <form onSubmit={handleReverseSubmit} className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-destructive">
                  <RotateCcw className="w-4 h-4" />
                  <DialogTitle className="text-sm font-bold text-foreground">Reverse Deduction</DialogTitle>
                </div>
                <Button aria-label="Close"
                  type="button"
                  onClick={() => setReverseTarget(null)}
                  variant="ghost" size="icon"
                >
                  <X />
                </Button>
              </div>
              <p className="text-muted-foreground">
                Reversing <strong className="font-mono">{reverseTarget.transaction_id}</strong> ({formatBDT(reverseTarget.total_amount)}) will restore deducted and adjusted amounts back to the seller&apos;s balance and waive any remaining unpaid due, without deleting the ledger record.
              </p>
              <div>
                <label className="block font-bold text-foreground mb-1">Mandatory Reversal Reason *</label>
                <Textarea
                  rows={2}
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  required
                  placeholder="Provide clear audit reason for reversing this deduction..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => setReverseTarget(null)}
                  variant="outline"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={reversing}
                  variant="destructive"
                >
                  {reversing ? 'Reversing...' : 'Confirm Reversal'}
                </Button>
              </div>
            </form>
            </DialogContent>
          </Dialog>
        )}

        {/* Manual Outstanding Adjustment Modal */}
        {adjustModalOpen && (
          <Dialog open onOpenChange={(open) => !open && setAdjustModalOpen(false)}>
            <DialogContent
              showCloseButton={false}
              aria-describedby={undefined}
              onInteractOutside={(e) => e.preventDefault()}
              className="block sm:max-w-md p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto"
            >
              <form onSubmit={handleAdjustSubmit} className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <DialogTitle className="text-sm font-bold text-foreground">Settle / Adjust Outstanding Balance</DialogTitle>
                <Button aria-label="Close"
                  type="button"
                  onClick={() => setAdjustModalOpen(false)}
                  variant="ghost" size="icon"
                >
                  <X />
                </Button>
              </div>
              <p className="text-muted-foreground">
                Remaining Outstanding: <strong className="font-mono text-warning">{formatBDT(fin.totalOutstandingDeduction)}</strong>. Adjustment will be capped automatically at remaining outstanding.
              </p>
              <div>
                <Label htmlFor="seller-deduction-records-adjustment-amount-bdt" className="block font-bold text-foreground mb-1">Adjustment Amount (BDT) *</Label>
                <Input id="seller-deduction-records-adjustment-amount-bdt"
                  type="number"
                  min="1"
                  max={fin.totalOutstandingDeduction}
                  step="0.01"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  required
                  className="font-mono"
                />
              </div>
              <div>
                <Label htmlFor="seller-deduction-records-settlement-note" className="block font-bold text-foreground mb-1">Settlement Note</Label>
                <Input id="seller-deduction-records-settlement-note"
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="e.g., Settled via manual bank deposit verification"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => setAdjustModalOpen(false)}
                  variant="outline"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={adjusting}
                >
                  {adjusting ? 'Settling...' : 'Apply Settlement'}
                </Button>
              </div>
            </form>
            </DialogContent>
          </Dialog>
        )}

        {/* Exemption / Hold Modal */}
        {exemptionModalOpen && (
          <Dialog open onOpenChange={(open) => !open && setExemptionModalOpen(false)}>
            <DialogContent
              showCloseButton={false}
              aria-describedby={undefined}
              onInteractOutside={(e) => e.preventDefault()}
              className="block sm:max-w-md p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto"
            >
              <form onSubmit={handleExemptionSubmit} className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <DialogTitle className="text-sm font-bold text-foreground">Seller Deduction Exemption &amp; Hold</DialogTitle>
                <Button aria-label="Close"
                  type="button"
                  onClick={() => setExemptionModalOpen(false)}
                  variant="ghost" size="icon"
                >
                  <X />
                </Button>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={isExempt}
                  onCheckedChange={(checked) => setIsExempt(checked === true)}
                />
                <span className="font-semibold text-foreground">Exempt seller from automatic deductions</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={isHeld}
                  onCheckedChange={(checked) => setIsHeld(checked === true)}
                />
                <span className="font-semibold text-foreground">Pause / hold pending scheduled deductions</span>
              </label>
              <div>
                <Label htmlFor="seller-deduction-records-reason-audit-note" className="block font-bold text-foreground mb-1">Reason / Audit Note</Label>
                <Input id="seller-deduction-records-reason-audit-note"
                  type="text"
                  value={exemptionReason}
                  onChange={(e) => setExemptionReason(e.target.value)}
                  placeholder="Optional administrative reason"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => setExemptionModalOpen(false)}
                  variant="outline"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingExemption}
                >
                  {savingExemption ? 'Saving...' : 'Save Controls'}
                </Button>
              </div>
            </form>
            </DialogContent>
          </Dialog>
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
          <h2 className="text-xl font-bold text-foreground tracking-tight">
            Seller Deduction Records
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Lists only sellers with active deductions or outstanding balances. Click View Details to inspect complete financial history.
          </p>
        </div>

        <Button
          type="button"
          onClick={loadDirectory}
          disabled={loading}
          variant="outline" className="self-start sm:self-auto"
        >
          <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3 overflow-visible">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Seller Name, Store Name, Seller ID, or Phone..."
            className="pl-8"
          />
        </div>
        <NativeSelect aria-label="All Affected Sellers"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <NativeSelectOption value="">All Affected Sellers</NativeSelectOption>
          <NativeSelectOption value="outstanding_due">Has Outstanding Due</NativeSelectOption>
          <NativeSelectOption value="settled">Fully Settled</NativeSelectOption>
        </NativeSelect>
      </Card>

      {/* Directory Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Seller Name &amp; ID</TableHead>
                <TableHead>Business Type</TableHead>
                <TableHead className="text-right">Available Balance</TableHead>
                <TableHead className="text-right">Total Deducted</TableHead>
                <TableHead className="text-right">Total Outstanding</TableHead>
                <TableHead className="text-right">Total Adjusted</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground whitespace-normal">
                    Loading affected sellers...
                  </TableCell>
                </TableRow>
              ) : records.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground whitespace-normal">
                    No sellers currently have deduction records or outstanding balances.
                  </TableCell>
                </TableRow>
              ) : (
                records.map((r) => (
                  <TableRow key={r.sellerId}>
                    <TableCell className="whitespace-normal">
                      <p className="font-bold text-foreground">{r.businessName || r.sellerName}</p>
                      <p className="text-2xs font-mono text-muted-foreground">
                        {r.shopId} • {r.sellerName}
                      </p>
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-normal">{r.sellerType}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-primary whitespace-normal">
                      {formatBDT(r.currentAvailableBalance)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-foreground whitespace-normal">
                      {formatBDT(r.totalDeduction)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-warning whitespace-normal">
                      {formatBDT(r.totalOutstanding)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-success whitespace-normal">
                      {formatBDT(r.totalAdjusted)}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {r.totalOutstanding > 0 ? (
                        <span className="inline-flex items-center gap-1 text-warning font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" /> Outstanding Due
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-success font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Settled
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right whitespace-normal">
                      {canViewDetails ? (
                        <Button
                          type="button"
                          onClick={() => loadSellerDetails(r.sellerId)}
                          size="sm"
                        >
                          <Eye data-icon="inline-start" />
                          View Details
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-2xs text-muted-foreground">
                          <ShieldCheck className="w-3.5 h-3.5" /> Restricted
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
};
