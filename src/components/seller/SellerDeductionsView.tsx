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
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';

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
      <div className="flex items-center justify-between flex-wrap gap-4 bg-card p-5 rounded-2xl border border-border shadow-2xs">
        <div>
          <h2 className="text-lg font-bold text-foreground font-display flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-primary" />
            Deductions, Penalties &amp; Invoices
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Transparent record of automatic fees, manual penalties, automatic balance adjustments, and downloadable official invoices.
          </p>
        </div>

        <Button
          type="button"
          onClick={loadMyDeductions}
          disabled={loading}
          variant="secondary"
        >
          <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
          Refresh
        </Button>
      </div>

      {/* Outstanding Warning Banner */}
      {fin && fin.totalOutstandingDeduction > 0 && (
        <div className="p-4 rounded-2xl bg-warning/8 border border-warning/30 flex items-start gap-3 text-xs text-warning">
          <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm text-warning">
              Outstanding Deduction Due: <span className="font-mono">{formatBDT(fin.totalOutstandingDeduction)}</span>
            </p>
            <p className="mt-1 text-warning leading-relaxed">
              Your available balance will never go negative. Future delivered order earnings will automatically settle this outstanding balance first, and withdrawals are paused until your outstanding balance reaches ৳0.
            </p>
          </div>
        </div>
      )}

      {/* 4 Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold uppercase text-muted-foreground">Available Balance</span>
            <Wallet className="w-4 h-4 text-primary" />
          </div>
          <p className="text-xl font-extrabold text-primary font-mono tabular-nums">
            {formatBDT(fin?.currentAvailableBalance)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Escrow Locked: <span className="font-mono">{formatBDT(fin?.escrowLockedAmount)}</span>
          </p>
        </div>

        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase text-muted-foreground">Total Deducted</span>
          <p className="text-xl font-extrabold text-foreground font-mono tabular-nums mt-1.5">
            {formatBDT(totalDeductedCombined)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Auto: <span className="font-mono">{formatBDT(fin?.totalAutomaticDeductions)}</span> • Manual:{' '}
            <span className="font-mono">{formatBDT(fin?.totalManualPenalties)}</span>
          </p>
        </div>

        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase text-muted-foreground">Total Outstanding Due</span>
          <p className="text-xl font-extrabold text-warning font-mono tabular-nums mt-1.5">
            {formatBDT(fin?.totalOutstandingDeduction)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">Auto-settles on delivered orders</p>
        </div>

        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase text-muted-foreground">Total Adjusted</span>
          <p className="text-xl font-extrabold text-success font-mono tabular-nums mt-1.5">
            {formatBDT(fin?.totalAdjustedAmount)}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">Cleared from subsequent earnings</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border">
        <Button
          type="button"
          onClick={() => setActiveTab('deductions')}
          variant={activeTab === 'deductions' ? 'outline' : 'ghost'} size="lg"
        >
          Deductions &amp; Penalties ({details?.deductionsList?.length || 0})
        </Button>
        <Button
          type="button"
          onClick={() => setActiveTab('adjustments')}
          variant={activeTab === 'adjustments' ? 'outline' : 'ghost'} size="lg"
        >
          Outstanding Adjustments ({details?.adjustmentsList?.length || 0})
        </Button>
        <Button
          type="button"
          onClick={() => setActiveTab('invoices')}
          variant={activeTab === 'invoices' ? 'outline' : 'ghost'} size="lg"
        >
          Official Invoices ({details?.invoices?.length || 0})
        </Button>
      </div>

      {activeTab === 'deductions' && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date / Txn ID</TableHead>
                  <TableHead>Type &amp; Reason</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Paid / Adjusted</TableHead>
                  <TableHead className="text-right">Remaining Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Invoice</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                      Loading your deduction history...
                    </TableCell>
                  </TableRow>
                ) : !details || details.deductionsList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                      No deductions or penalties recorded on your account.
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
                        <TableCell className="whitespace-nowrap">
                          <p className="font-mono font-bold text-foreground">{d.transaction_id}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {new Date(d.deduction_date || d.created_at).toLocaleDateString('en-GB')}
                          </p>
                        </TableCell>
                        <TableCell className="max-w-xs whitespace-normal">
                          <p className="font-semibold text-foreground capitalize">
                            {d.deduction_type} • {d.setting_name || d.category}
                          </p>
                          <p className="text-[11px] text-muted-foreground">{d.reason}</p>
                          {d.related_order_id && (
                            <p className="text-[10px] font-mono text-muted-foreground mt-0.5">
                              Order #{d.related_order_id}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-foreground whitespace-normal">
                          {formatBDT(d.total_amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono whitespace-normal">
                          <p>Bal: {formatBDT(d.deducted_from_balance)}</p>
                          {d.adjusted_amount_applied > 0 && (
                            <p className="text-[11px] text-success">
                              Adj: {formatBDT(d.adjusted_amount_applied)}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-warning whitespace-normal">
                          {formatBDT(remaining)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {d.status === 'reversed' ? (
                            <span className="inline-flex items-center gap-1 text-muted-foreground font-semibold">
                              <RotateCcw className="w-3.5 h-3.5" /> Reversed
                            </span>
                          ) : d.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1 text-success font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-warning font-semibold capitalize">
                              <AlertTriangle className="w-3.5 h-3.5" /> {d.status.replace('_', ' ')}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right whitespace-normal">
                          <Button
                            type="button"
                            onClick={() => handleOpenInvoice(d.invoice_number)}
                            variant="secondary" size="xs"
                          >
                            <FileText data-icon="inline-start" />
                            View / PDF
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {activeTab === 'adjustments' && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date / Adjustment Code</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead className="text-right">Settled Amount</TableHead>
                  <TableHead className="text-right">Remaining Due</TableHead>
                  <TableHead className="text-right">Statement</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!details || details.adjustmentsList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground whitespace-normal">
                      No outstanding balance adjustments recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  details.adjustmentsList.map((adj) => (
                    <TableRow key={adj.id}>
                      <TableCell className="whitespace-normal">
                        <p className="font-mono font-bold text-foreground">{adj.adjustment_code}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {new Date(adj.created_at).toLocaleString('en-GB')}
                        </p>
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <p className="capitalize font-medium text-foreground">
                          {adj.trigger_type.replace('_', ' ')}
                        </p>
                        {adj.source_order_id && (
                          <p className="text-[11px] font-mono text-muted-foreground">Order #{adj.source_order_id}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-success whitespace-normal">
                        -{formatBDT(adj.adjusted_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-foreground whitespace-normal">
                        {formatBDT(adj.remaining_outstanding)}
                      </TableCell>
                      <TableCell className="text-right whitespace-normal">
                        <Button
                          type="button"
                          onClick={() => handleOpenInvoice(adj.statement_invoice_number)}
                          variant="secondary" size="xs"
                        >
                          <FileText data-icon="inline-start" />
                          Statement
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {activeTab === 'invoices' && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice Number</TableHead>
                  <TableHead>Issued Date</TableHead>
                  <TableHead>Document Type</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!details || details.invoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground whitespace-normal">
                      No deduction invoices issued on your account.
                    </TableCell>
                  </TableRow>
                ) : (
                  details.invoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono font-bold text-foreground whitespace-normal">{inv.invoiceNumber}</TableCell>
                      <TableCell className="text-muted-foreground whitespace-normal">
                        {new Date(inv.createdAt).toLocaleString('en-GB')}
                      </TableCell>
                      <TableCell className="capitalize font-medium text-foreground whitespace-normal">
                        {inv.invoiceType.replace('_', ' ')}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-foreground whitespace-normal">
                        {formatBDT(inv.amount)}
                      </TableCell>
                      <TableCell className="text-right whitespace-normal">
                        <Button
                          type="button"
                          onClick={() => setActiveInvoice(inv)}
                          size="sm"
                        >
                          <FileText data-icon="inline-start" />
                          View / Download
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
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
