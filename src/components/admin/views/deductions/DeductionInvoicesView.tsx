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
import { Button } from '../../../ui/button';
import { cn } from '../../../../lib/utils';
import { Input } from '../../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../../ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../ui/table';
import { Card } from '../../../ui/card';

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
          <h2 className="text-xl font-bold text-foreground tracking-tight">
            Deduction Invoices &amp; Statements
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            View, verify, print, and download official Deduction Invoices, Adjustment Statements, and Reversal Credit Notes.
          </p>
        </div>

        <Button
          type="button"
          onClick={loadInvoices}
          disabled={loading}
          variant="outline" className="self-start sm:self-auto"
        >
          <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 overflow-visible">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, seller name..."
            className="pl-8"
          />
        </div>
        <NativeSelect aria-label="All Document Types"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <NativeSelectOption value="">All Document Types</NativeSelectOption>
          <NativeSelectOption value="deduction">Deduction Invoice (INV-DED)</NativeSelectOption>
          <NativeSelectOption value="adjustment_statement">Adjustment Statement (STMT-ADJ)</NativeSelectOption>
          <NativeSelectOption value="reversal">Reversal Credit Note (REV-DED)</NativeSelectOption>
        </NativeSelect>
        <NativeSelect aria-label="All Sellers"
          value={sellerId}
          onChange={(e) => setSellerId(e.target.value)}
        >
          <NativeSelectOption value="">All Sellers</NativeSelectOption>
          {sellers.map((s) => (
            <NativeSelectOption key={s.id} value={s.id}>
              {s.storeName} ({s.shopId})
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Card>

      {/* Invoices Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice Number</TableHead>
                <TableHead>Issued Date</TableHead>
                <TableHead>Seller</TableHead>
                <TableHead>Document Type</TableHead>
                <TableHead className="text-right">Amount (BDT)</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                    Loading invoices...
                  </TableCell>
                </TableRow>
              ) : invoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                    No deduction invoices match the current criteria.
                  </TableCell>
                </TableRow>
              ) : (
                invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono font-bold text-foreground whitespace-normal">
                      <FileText className="w-3.5 h-3.5 inline mr-1.5 text-primary" />
                      {inv.invoiceNumber}
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-normal">
                      {new Date(inv.createdAt).toLocaleString('en-GB')}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <p className="font-bold text-foreground">{inv.sellerName}</p>
                      <p className="text-2xs font-mono text-muted-foreground">
                        {inv.sellerShopId || inv.sellerId}
                      </p>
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
                        <Eye data-icon="inline-start" />
                        View {canDownload ? '/ Download' : ''}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <DeductionInvoiceModal
        invoice={activeInvoice}
        canDownload={canDownload}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
};
