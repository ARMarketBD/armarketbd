import React, { useRef } from 'react';
import { X, Printer, Download, FileText, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { DeductionInvoiceDto } from '../services/deductionApi';
import { useSiteBranding } from '../hooks/useSiteBranding';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';

interface DeductionInvoiceModalProps {
  invoice: DeductionInvoiceDto | null;
  canDownload?: boolean;
  onClose: () => void;
}

export const DeductionInvoiceModal: React.FC<DeductionInvoiceModalProps> = ({
  invoice,
  canDownload = true,
  onClose,
}) => {
  const { invoiceLogoUrl, storefrontLogoUrl } = useSiteBranding();
  const brandLogo = invoiceLogoUrl || storefrontLogoUrl;
  const printAreaRef = useRef<HTMLDivElement>(null);

  if (!invoice) return null;

  const details = invoice.details || {};
  const seller = details.seller || {};
  const isAdjustment = invoice.invoiceType === 'adjustment_statement';
  const isReversal = invoice.invoiceType === 'reversal';

  const formatBDT = (val: number | undefined | null) =>
    `৳${Number(val || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    const el = printAreaRef.current;
    if (!el) {
      window.print();
      return;
    }
    try {
      const html2pdfMod: any = await import('html2pdf.js');
      const html2pdf = html2pdfMod.default || html2pdfMod;
      await html2pdf()
        .set({
          margin: 10,
          filename: `${invoice.invoiceNumber}.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        })
        .from(el)
        .save();
    } catch {
      window.print();
    }
  };

  const docTitle = isAdjustment
    ? 'OUTSTANDING ADJUSTMENT STATEMENT'
    : isReversal
    ? 'DEDUCTION REVERSAL CREDIT NOTE'
    : 'SELLER DEDUCTION INVOICE';

  const statusBadge = isAdjustment
    ? 'Adjusted'
    : isReversal
    ? 'Reversed'
    : details.invoiceStatus === 'outstanding_only'
    ? 'Outstanding Due'
    : details.invoiceStatus === 'partially_deducted'
    ? 'Partially Deducted'
    : 'Paid from Balance';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        onInteractOutside={(e) => e.preventDefault()}
        className="block p-0 sm:max-w-3xl print:shadow-none print:border-0 max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        {/* Top Action Bar (hidden during print) */}
        <div className="px-6 py-4 bg-muted border-b border-border flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle className="text-sm font-bold text-foreground">{invoice.invoiceNumber}</DialogTitle>
              <p className="text-2xs text-muted-foreground">Official Financial Document • AR Market BD</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canDownload && (
              <>
                <Button variant="plain" size="plain"
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-1.5 rounded-lg bg-card border border-border hover:bg-muted text-xs font-semibold text-foreground flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </Button>
                <Button variant="plain" size="plain"
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </Button>
              </>
            )}
            <Button variant="plain" size="plain"
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
              aria-label="Close invoice"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Printable Document Content */}
        <div ref={printAreaRef} className="light p-6 sm:p-8 space-y-6 bg-card text-foreground">
          {/* Header Branding */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-border">
            <div className="space-y-1.5">
              {brandLogo ? (
                <img
                  src={brandLogo}
                  alt="AR Market BD"
                  className="h-9 w-auto object-contain"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground font-bold text-sm flex items-center justify-center">
                    AR
                  </div>
                  <span className="text-lg font-bold text-foreground tracking-tight">AR Market BD</span>
                </div>
              )}
              <p className="text-xs text-muted-foreground">Marketplace Financial Governance &amp; Seller Ledger</p>
            </div>

            <div className="sm:text-right space-y-1">
              <p className="text-2xs font-bold uppercase tracking-wider text-primary">{docTitle}</p>
              <p className="text-base font-bold text-foreground font-mono">{invoice.invoiceNumber}</p>
              <p className="text-xs text-muted-foreground">
                Issued: {new Date(invoice.createdAt).toLocaleString('en-GB')}
              </p>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold pt-1">
                {isReversal ? (
                  <RotateCcw className="w-3.5 h-3.5 text-muted-foreground" />
                ) : statusBadge === 'Outstanding Due' || statusBadge === 'Partially Deducted' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-warning" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                )}
                <span className="text-foreground">Status: {statusBadge}</span>
              </div>
            </div>
          </div>

          {/* Seller & Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-muted p-4 rounded-xl border border-border">
            <div className="space-y-1">
              <p className="text-2xs font-bold uppercase tracking-wider text-muted-foreground">Seller Account Details</p>
              <p className="text-sm font-bold text-foreground">{seller.storeName || seller.name || invoice.sellerName}</p>
              <p className="text-xs text-muted-foreground">Owner: {seller.name || invoice.sellerName}</p>
              <p className="text-xs text-muted-foreground font-mono">
                Seller ID: {seller.shopId || invoice.sellerShopId || invoice.sellerId}
              </p>
              {seller.type && <p className="text-xs text-muted-foreground">Business Type: {seller.type}</p>}
              {(seller.email || seller.phone) && (
                <p className="text-xs text-muted-foreground">
                  {seller.phone} {seller.email ? `• ${seller.email}` : ''}
                </p>
              )}
            </div>

            <div className="space-y-1 sm:text-right">
              <p className="text-2xs font-bold uppercase tracking-wider text-muted-foreground">Transaction Reference</p>
              {details.transactionId && (
                <p className="text-xs text-foreground font-mono">
                  Transaction ID: <span className="font-bold">{details.transactionId}</span>
                </p>
              )}
              {details.adjustmentCode && (
                <p className="text-xs text-foreground font-mono">
                  Adjustment Code: <span className="font-bold">{details.adjustmentCode}</span>
                </p>
              )}
              {details.originalInvoiceNumber && (
                <p className="text-xs text-foreground font-mono">
                  Original Invoice: <span className="font-bold">{details.originalInvoiceNumber}</span>
                </p>
              )}
              <p className="text-xs text-foreground capitalize">
                Type: <span className="font-semibold">{details.deductionType || invoice.invoiceType.replace('_', ' ')}</span>
              </p>
              {(details.settingName || details.category) && (
                <p className="text-xs text-foreground">
                  Rule / Category: <span className="font-semibold">{details.settingName || details.category}</span>
                </p>
              )}
              {(details.relatedOrderId || details.sourceOrderId) && (
                <p className="text-xs text-foreground font-mono">
                  Related Order: <span className="font-bold">#{details.relatedOrderId || details.sourceOrderId}</span>
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Processed By: {details.createdBy || details.reversedBy || 'System'}
              </p>
            </div>
          </div>

          {/* Reason / Narrative */}
          {(details.reason || details.description || details.note) && (
            <div className="p-4 rounded-xl border border-border bg-card space-y-1.5">
              <p className="text-2xs font-bold uppercase tracking-wider text-muted-foreground">
                {isReversal ? 'Reversal Reason' : isAdjustment ? 'Adjustment Note' : 'Deduction Reason'}
              </p>
              <p className="text-xs font-semibold text-foreground">{details.reason || details.note}</p>
              {details.description && (
                <p className="text-xs text-muted-foreground">{details.description}</p>
              )}
              {details.referenceDoc && (
                <p className="text-2xs text-muted-foreground font-mono">Reference: {details.referenceDoc}</p>
              )}
            </div>
          )}

          {/* Financial Breakdown Table */}
          {!isAdjustment && !isReversal && (
            <div className="border border-border rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-muted border-b border-border text-muted-foreground">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-bold">Ledger Breakdown</th>
                    <th className="text-right px-4 py-2.5 font-bold">Amount (BDT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="px-4 py-2.5 text-muted-foreground">Previous Available Balance</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      {formatBDT(details.previousBalance)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-foreground font-semibold">Total Deduction Amount</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-destructive">
                      -{formatBDT(details.totalAmount ?? invoice.amount)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-muted-foreground">Actual Deducted from Available Balance</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-foreground">
                      {formatBDT(details.deductedFromBalance)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-muted-foreground">Outstanding Due Created</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-warning">
                      {formatBDT(details.outstandingCreated)}
                    </td>
                  </tr>
                  <tr className="bg-primary/4">
                    <td className="px-4 py-3 font-bold text-foreground">New Available Balance</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-primary">
                      {formatBDT(details.newBalance)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {isAdjustment && (
            <div className="border border-border rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-muted border-b border-border text-muted-foreground">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-bold">Outstanding Settlement Summary</th>
                    <th className="text-right px-4 py-2.5 font-bold">Amount (BDT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="px-4 py-2.5 text-muted-foreground">Previous Outstanding Balance</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      {formatBDT(details.previousOutstanding)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-success font-semibold">Adjusted Amount Settled</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-success">
                      -{formatBDT(details.settleAmount ?? invoice.amount)}
                    </td>
                  </tr>
                  <tr className="bg-primary/4">
                    <td className="px-4 py-3 font-bold text-foreground">Remaining Outstanding Balance</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-primary">
                      {formatBDT(details.remainingOutstanding)}
                    </td>
                  </tr>
                </tbody>
              </table>
              {Array.isArray(details.linkedDeductions) && details.linkedDeductions.length > 0 && (
                <div className="p-3 bg-muted border-t border-border text-2xs text-muted-foreground">
                  <span className="font-bold text-foreground">Applied Against Invoices: </span>
                  {details.linkedDeductions
                    .map((ld: any) => `${ld.invoiceNumber} (${formatBDT(ld.allocated)})`)
                    .join(', ')}
                </div>
              )}
            </div>
          )}

          {isReversal && (
            <div className="border border-border rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-muted border-b border-border text-muted-foreground">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-bold">Reversal Credit Breakdown</th>
                    <th className="text-right px-4 py-2.5 font-bold">Amount (BDT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="px-4 py-2.5 text-foreground font-semibold">Original Deduction Reversed</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">
                      {formatBDT(details.totalReversedAmount ?? invoice.amount)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-success">Credited Back to Available Balance</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-success">
                      +{formatBDT(details.refundedToBalance)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-muted-foreground">Outstanding Balance Waived</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      {formatBDT(details.outstandingWaived)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Footer Note */}
          <div className="pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-2xs text-muted-foreground">
            <span>System-generated official accounting record • AR Market BD</span>
            <span className="font-mono">Document ID: {invoice.id}</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
