import React, { useRef } from 'react';
import { X, Printer, Download, FileText, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { DeductionInvoiceDto } from '../services/deductionApi';
import { useSiteBranding } from '../hooks/useSiteBranding';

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
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:bg-white print:p-0">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto print:shadow-none print:border-0">
        {/* Top Action Bar (hidden during print) */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#008080]/10 text-[#008080] flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{invoice.invoiceNumber}</h3>
              <p className="text-[11px] text-slate-500">Official Financial Document • AR Market BD</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canDownload && (
              <>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-3.5 py-1.5 rounded-lg bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
              aria-label="Close invoice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Content */}
        <div ref={printAreaRef} className="p-6 sm:p-8 space-y-6 bg-white text-slate-800">
          {/* Header Branding */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200">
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
                  <div className="w-9 h-9 rounded-xl bg-[#008080] text-white font-black text-sm flex items-center justify-center">
                    AR
                  </div>
                  <span className="text-lg font-extrabold text-slate-900 tracking-tight">AR Market BD</span>
                </div>
              )}
              <p className="text-xs text-slate-500">Marketplace Financial Governance &amp; Seller Ledger</p>
            </div>

            <div className="sm:text-right space-y-1">
              <p className="text-[11px] font-black uppercase tracking-wider text-[#008080]">{docTitle}</p>
              <p className="text-base font-extrabold text-slate-900 font-mono">{invoice.invoiceNumber}</p>
              <p className="text-xs text-slate-500">
                Issued: {new Date(invoice.createdAt).toLocaleString('en-GB')}
              </p>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold pt-1">
                {isReversal ? (
                  <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                ) : statusBadge === 'Outstanding Due' || statusBadge === 'Partially Deducted' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span className="text-slate-800">Status: {statusBadge}</span>
              </div>
            </div>
          </div>

          {/* Seller & Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
            <div className="space-y-1">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Seller Account Details</p>
              <p className="text-sm font-bold text-slate-900">{seller.storeName || seller.name || invoice.sellerName}</p>
              <p className="text-xs text-slate-600">Owner: {seller.name || invoice.sellerName}</p>
              <p className="text-xs text-slate-600 font-mono">
                Seller ID: {seller.shopId || invoice.sellerShopId || invoice.sellerId}
              </p>
              {seller.type && <p className="text-xs text-slate-500">Business Type: {seller.type}</p>}
              {(seller.email || seller.phone) && (
                <p className="text-xs text-slate-500">
                  {seller.phone} {seller.email ? `• ${seller.email}` : ''}
                </p>
              )}
            </div>

            <div className="space-y-1 sm:text-right">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Transaction Reference</p>
              {details.transactionId && (
                <p className="text-xs text-slate-700 font-mono">
                  Transaction ID: <span className="font-bold">{details.transactionId}</span>
                </p>
              )}
              {details.adjustmentCode && (
                <p className="text-xs text-slate-700 font-mono">
                  Adjustment Code: <span className="font-bold">{details.adjustmentCode}</span>
                </p>
              )}
              {details.originalInvoiceNumber && (
                <p className="text-xs text-slate-700 font-mono">
                  Original Invoice: <span className="font-bold">{details.originalInvoiceNumber}</span>
                </p>
              )}
              <p className="text-xs text-slate-700 capitalize">
                Type: <span className="font-semibold">{details.deductionType || invoice.invoiceType.replace('_', ' ')}</span>
              </p>
              {(details.settingName || details.category) && (
                <p className="text-xs text-slate-700">
                  Rule / Category: <span className="font-semibold">{details.settingName || details.category}</span>
                </p>
              )}
              {(details.relatedOrderId || details.sourceOrderId) && (
                <p className="text-xs text-slate-700 font-mono">
                  Related Order: <span className="font-bold">#{details.relatedOrderId || details.sourceOrderId}</span>
                </p>
              )}
              <p className="text-xs text-slate-500">
                Processed By: {details.createdBy || details.reversedBy || 'System'}
              </p>
            </div>
          </div>

          {/* Reason / Narrative */}
          {(details.reason || details.description || details.note) && (
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                {isReversal ? 'Reversal Reason' : isAdjustment ? 'Adjustment Note' : 'Deduction Reason'}
              </p>
              <p className="text-xs font-semibold text-slate-800">{details.reason || details.note}</p>
              {details.description && (
                <p className="text-xs text-slate-600">{details.description}</p>
              )}
              {details.referenceDoc && (
                <p className="text-[11px] text-slate-500 font-mono">Reference: {details.referenceDoc}</p>
              )}
            </div>
          )}

          {/* Financial Breakdown Table */}
          {!isAdjustment && !isReversal && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-bold">Ledger Breakdown</th>
                    <th className="text-right px-4 py-2.5 font-bold">Amount (BDT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-2.5 text-slate-600">Previous Available Balance</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      {formatBDT(details.previousBalance)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-800 font-semibold">Total Deduction Amount</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-rose-700">
                      -{formatBDT(details.totalAmount ?? invoice.amount)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-600">Actual Deducted from Available Balance</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatBDT(details.deductedFromBalance)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-600">Outstanding Due Created</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-amber-700">
                      {formatBDT(details.outstandingCreated)}
                    </td>
                  </tr>
                  <tr className="bg-teal-50/50">
                    <td className="px-4 py-3 font-bold text-slate-900">New Available Balance</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-extrabold text-[#008080]">
                      {formatBDT(details.newBalance)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {isAdjustment && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-bold">Outstanding Settlement Summary</th>
                    <th className="text-right px-4 py-2.5 font-bold">Amount (BDT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-2.5 text-slate-600">Previous Outstanding Balance</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      {formatBDT(details.previousOutstanding)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-emerald-700 font-semibold">Adjusted Amount Settled</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-emerald-700">
                      -{formatBDT(details.settleAmount ?? invoice.amount)}
                    </td>
                  </tr>
                  <tr className="bg-teal-50/50">
                    <td className="px-4 py-3 font-bold text-slate-900">Remaining Outstanding Balance</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-extrabold text-[#008080]">
                      {formatBDT(details.remainingOutstanding)}
                    </td>
                  </tr>
                </tbody>
              </table>
              {Array.isArray(details.linkedDeductions) && details.linkedDeductions.length > 0 && (
                <div className="p-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-600">
                  <span className="font-bold text-slate-700">Applied Against Invoices: </span>
                  {details.linkedDeductions
                    .map((ld: any) => `${ld.invoiceNumber} (${formatBDT(ld.allocated)})`)
                    .join(', ')}
                </div>
              )}
            </div>
          )}

          {isReversal && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-bold">Reversal Credit Breakdown</th>
                    <th className="text-right px-4 py-2.5 font-bold">Amount (BDT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-2.5 text-slate-700 font-semibold">Original Deduction Reversed</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">
                      {formatBDT(details.totalReversedAmount ?? invoice.amount)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-emerald-700">Credited Back to Available Balance</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-emerald-700">
                      +{formatBDT(details.refundedToBalance)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-slate-600">Outstanding Balance Waived</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                      {formatBDT(details.outstandingWaived)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Footer Note */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>System-generated official accounting record • AR Market BD</span>
            <span className="font-mono">Document ID: {invoice.id}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
