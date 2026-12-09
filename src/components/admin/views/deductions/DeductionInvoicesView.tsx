import React, { useEffect, useState, useCallback } from 'react';
import { Search, FileText, Eye, RefreshCw } from 'lucide-react';
import {
  deductionApi,
  DeductionInvoiceDto,
  DeductionSellerOption,
} from '../../../../services/deductionApi';
import { useAuth } from '../../../../context/AuthContext';
import { hasDeductionPermission } from '../../../../utils/rbacCatalog';
import { DeductionInvoiceModal } from '../../../DeductionInvoiceModal';

interface DeductionInvoicesViewProps {
  onShowToast: (msg: string) => void;
}

const formatBDT = (amount: number | undefined | null) =>
  `৳${Number(amount || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const DeductionInvoicesView: React.FC<DeductionInvoicesViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canDownload = hasDeductionPermission(user, 'deduction:invoices:download');

  const [invoices, setInvoices] = useState<DeductionInvoiceDto[]>([]);
  const [sellers, setSellers] = useState<DeductionSellerOption[]>([]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [sellerId, setSellerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeInvoice, setActiveInvoice] = useState<DeductionInvoiceDto | null>(null);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, selRes] = await Promise.all([
        deductionApi.getInvoices({
          search: search.trim() || undefined,
          type: type || undefined,
          sellerId: sellerId || undefined,
        }),
        deductionApi.getSellers(),
      ]);
      if (invRes.success && Array.isArray(invRes.invoices)) {
        setInvoices(invRes.invoices);
      } else {
        onShowToast(invRes.error || 'Failed to load deduction invoices.');
      }
      if (selRes.success && Array.isArray(selRes.sellers)) {
        setSellers(selRes.sellers);
      }
    } catch {
      onShowToast('Failed to load deduction invoices.');
    } finally {
      setLoading(false);
    }
  }, [search, type, sellerId, onShowToast]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Deduction Invoices &amp; Statements
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            View, verify, print, and download official Deduction Invoices, Adjustment Statements, and Reversal Credit Notes.
          </p>
        </div>

        <button
          type="button"
          onClick={loadInvoices}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 shadow-2xs">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, seller name..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
          />
        </div>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
        >
          <option value="">All Document Types</option>
          <option value="deduction">Deduction Invoice (INV-DED)</option>
          <option value="adjustment_statement">Adjustment Statement (STMT-ADJ)</option>
          <option value="reversal">Reversal Credit Note (REV-DED)</option>
        </select>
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
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3 font-bold">Invoice Number</th>
                <th className="px-4 py-3 font-bold">Issued Date</th>
                <th className="px-4 py-3 font-bold">Seller</th>
                <th className="px-4 py-3 font-bold">Document Type</th>
                <th className="px-4 py-3 font-bold text-right">Amount (BDT)</th>
                <th className="px-4 py-3 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Loading invoices...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No deduction invoices match the current criteria.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      <FileText className="w-3.5 h-3.5 inline mr-1.5 text-[#008080]" />
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(inv.createdAt).toLocaleString('en-GB')}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{inv.sellerName}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {inv.sellerShopId || inv.sellerId}
                      </p>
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
                        <Eye className="w-3.5 h-3.5" />
                        View {canDownload ? '/ Download' : ''}
                      </button>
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
        canDownload={canDownload}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
};
