import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Download,
  FileText,
  RefreshCw,
  ScrollText,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import {
  deductionApi,
  DeductionRecordDto,
  DeductionAdjustmentDto,
  DeductionAuditLogDto,
  DeductionSellerOption,
  DeductionInvoiceDto,
} from '../../../../services/deductionApi';
import { useAuth } from '../../../../context/AuthContext';
import { hasDeductionPermission } from '../../../../utils/rbacCatalog';
import { DeductionInvoiceModal } from '../../../DeductionInvoiceModal';
import { Button } from '../../../ui/button';
import { cn } from '../../../../lib/utils';
import { Input } from '../../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../../ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../ui/table';

interface DeductionHistoryViewProps {
  onShowToast: (msg: string) => void;
}

const formatBDT = (amount: number | undefined | null) =>
  `৳${Number(amount || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const DeductionHistoryView: React.FC<DeductionHistoryViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canViewInvoices = hasDeductionPermission(user, 'deduction:invoices:view');
  const canDownloadInvoices = hasDeductionPermission(user, 'deduction:invoices:download');

  const [tab, setTab] = useState<'transactions' | 'adjustments' | 'audit'>('transactions');
  const [transactions, setTransactions] = useState<DeductionRecordDto[]>([]);
  const [adjustments, setAdjustments] = useState<DeductionAdjustmentDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<DeductionAuditLogDto[]>([]);
  const [sellers, setSellers] = useState<DeductionSellerOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sellerId, setSellerId] = useState('');
  const [deductionType, setDeductionType] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');

  const [activeInvoice, setActiveInvoice] = useState<DeductionInvoiceDto | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const [histRes, sellersRes] = await Promise.all([
        deductionApi.getHistory({
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          sellerId: sellerId || undefined,
          deductionType: deductionType || undefined,
          status: status || undefined,
          search: search.trim() || undefined,
        }),
        deductionApi.getSellers(),
      ]);

      if (histRes.success) {
        setTransactions(Array.isArray(histRes.transactions) ? histRes.transactions : []);
        setAdjustments(Array.isArray(histRes.adjustments) ? histRes.adjustments : []);
        setAuditLogs(Array.isArray(histRes.auditLogs) ? histRes.auditLogs : []);
      } else {
        onShowToast(histRes.error || 'Failed to load deduction history.');
      }
      if (sellersRes.success && Array.isArray(sellersRes.sellers)) {
        setSellers(sellersRes.sellers);
      }
    } catch {
      onShowToast('Failed to load deduction history.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, sellerId, deductionType, status, search, onShowToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleOpenInvoice = async (invoiceNumber: string) => {
    if (!canViewInvoices) {
      onShowToast('Access Denied: Missing permission to view deduction invoices.');
      return;
    }
    const res = await deductionApi.getInvoice(invoiceNumber);
    if (res.success && res.invoice) {
      setActiveInvoice(res.invoice);
    } else {
      onShowToast(res.error || 'Invoice not found.');
    }
  };

  const handleExportCsv = () => {
    if (transactions.length === 0) {
      onShowToast('No deduction records to export.');
      return;
    }
    const headers = [
      'Transaction ID',
      'Date',
      'Seller',
      'Seller ID',
      'Type',
      'Category/Rule',
      'Total Amount',
      'Paid From Balance',
      'Outstanding Created',
      'Adjusted Applied',
      'Status',
      'Invoice Number',
      'Reason',
      'Processed By',
    ];
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = transactions.map((t) =>
      [
        t.transaction_id,
        t.deduction_date || t.created_at,
        t.seller_store_name || t.seller_name,
        t.seller_shop_id || t.seller_id,
        t.deduction_type,
        t.setting_name || t.category,
        t.total_amount,
        t.deducted_from_balance,
        t.outstanding_amount_created,
        t.adjusted_amount_applied,
        t.status,
        t.invoice_number,
        t.reason,
        t.created_by_name,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ar-market-deduction-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-foreground tracking-tight">
            Deduction History &amp; Audit Trail
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Complete chronological history of all automatic deductions, manual penalties, balance adjustments, and immutable audit events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={handleExportCsv}
            variant="outline"
          >
            <Download data-icon="inline-start" />
            Export CSV
          </Button>
          <Button
            type="button"
            onClick={loadHistory}
            disabled={loading}
            variant="outline"
          >
            <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-2xl border border-border p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 shadow-2xs">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Txn ID, Invoice, Seller, Reason..."
            className="pl-8"
          />
        </div>
        <NativeSelect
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
        <NativeSelect
          value={deductionType}
          onChange={(e) => setDeductionType(e.target.value)}
        >
          <NativeSelectOption value="">All Types</NativeSelectOption>
          <NativeSelectOption value="automatic">Automatic</NativeSelectOption>
          <NativeSelectOption value="manual">Manual</NativeSelectOption>
        </NativeSelect>
        <NativeSelect
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <NativeSelectOption value="">All Statuses</NativeSelectOption>
          <NativeSelectOption value="completed">Completed</NativeSelectOption>
          <NativeSelectOption value="partially_deducted">Partially Deducted</NativeSelectOption>
          <NativeSelectOption value="outstanding_only">Outstanding Only</NativeSelectOption>
          <NativeSelectOption value="reversed">Reversed</NativeSelectOption>
        </NativeSelect>
        <div className="flex items-center gap-1.5">
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-1/2"
          />
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-1/2"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border">
        <Button
          type="button"
          onClick={() => setTab('transactions')}
          variant={tab === 'transactions' ? 'outline' : 'ghost'} size="lg"
        >
          Deduction Transactions ({transactions.length})
        </Button>
        <Button
          type="button"
          onClick={() => setTab('adjustments')}
          variant={tab === 'adjustments' ? 'outline' : 'ghost'} size="lg"
        >
          Outstanding Adjustments ({adjustments.length})
        </Button>
        <Button
          type="button"
          onClick={() => setTab('audit')}
          variant={tab === 'audit' ? 'outline' : 'ghost'} size="lg"
        >
          Audit Logs ({auditLogs.length})
        </Button>
      </div>

      {tab === 'transactions' && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date / Txn ID</TableHead>
                  <TableHead>Seller</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Balance Impact</TableHead>
                  <TableHead>Status &amp; Actor</TableHead>
                  <TableHead className="text-right">Invoice</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                      No deduction history found.
                    </TableCell>
                  </TableRow>
                ) : (
                  transactions.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="whitespace-nowrap">
                        <p className="font-mono font-bold text-foreground">{tx.transaction_id}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {new Date(tx.created_at).toLocaleString('en-GB')}
                        </p>
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <p className="font-bold text-foreground">{tx.seller_store_name || tx.seller_name}</p>
                        <p className="text-[11px] font-mono text-muted-foreground">{tx.seller_shop_id || tx.seller_id}</p>
                      </TableCell>
                      <TableCell className="max-w-xs whitespace-normal">
                        <p className="font-semibold text-foreground capitalize">
                          {tx.deduction_type} • {tx.setting_name || tx.category}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{tx.reason}</p>
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-foreground whitespace-normal">
                        {formatBDT(tx.total_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono whitespace-normal">
                        <p>
                          {formatBDT(tx.previous_balance)} → <strong>{formatBDT(tx.new_balance)}</strong>
                        </p>
                        {tx.outstanding_amount_created > 0 && (
                          <p className="text-warning">Due: {formatBDT(tx.outstanding_amount_created)}</p>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <p className="inline-flex items-center gap-1 font-semibold text-foreground capitalize">
                          {tx.status === 'reversed' ? (
                            <RotateCcw className="w-3.5 h-3.5 text-muted-foreground" />
                          ) : tx.status === 'completed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-warning" />
                          )}
                          {tx.status.replace('_', ' ')}
                        </p>
                        <p className="text-[11px] text-muted-foreground">By: {tx.created_by_name}</p>
                      </TableCell>
                      <TableCell className="text-right whitespace-normal">
                        {canViewInvoices ? (
                          <Button
                            type="button"
                            onClick={() => handleOpenInvoice(tx.invoice_number)}
                            variant="secondary" size="xs"
                          >
                            <FileText data-icon="inline-start" />
                            {tx.invoice_number}
                          </Button>
                        ) : (
                          <span className="font-mono text-[11px] text-muted-foreground">{tx.invoice_number}</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'adjustments' && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date / Adjustment Code</TableHead>
                  <TableHead>Seller</TableHead>
                  <TableHead>Trigger / Source</TableHead>
                  <TableHead className="text-right">Adjusted Amount</TableHead>
                  <TableHead className="text-right">Remaining Due</TableHead>
                  <TableHead className="text-right">Statement</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {adjustments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                      No outstanding balance adjustments recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  adjustments.map((adj) => (
                    <TableRow key={adj.id}>
                      <TableCell className="whitespace-normal">
                        <p className="font-mono font-bold text-foreground">{adj.adjustment_code}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {new Date(adj.created_at).toLocaleString('en-GB')}
                        </p>
                      </TableCell>
                      <TableCell className="font-semibold text-foreground whitespace-normal">{adj.seller_name}</TableCell>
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
                        {canViewInvoices ? (
                          <Button
                            type="button"
                            onClick={() => handleOpenInvoice(adj.statement_invoice_number)}
                            variant="secondary" size="xs"
                          >
                            <FileText data-icon="inline-start" />
                            {adj.statement_invoice_number}
                          </Button>
                        ) : (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {adj.statement_invoice_number}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Seller / Order</TableHead>
                  <TableHead>Reason &amp; State Change</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {auditLogs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground whitespace-normal">
                      No deduction audit events logged yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {new Date(log.created_at).toLocaleString('en-GB')}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-primary whitespace-normal">
                        <ScrollText className="w-3.5 h-3.5 inline mr-1" />
                        {log.action_type}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground whitespace-normal">{log.actor_name}</TableCell>
                      <TableCell className="whitespace-normal">
                        {log.seller_name && <p className="font-semibold text-foreground">{log.seller_name}</p>}
                        {log.order_id && <p className="text-[11px] font-mono text-muted-foreground">#{log.order_id}</p>}
                      </TableCell>
                      <TableCell className="max-w-md whitespace-normal">
                        {log.reason && <p className="text-foreground font-medium">{log.reason}</p>}
                        {log.new_value && (
                          <p className="text-[10px] font-mono text-muted-foreground truncate">
                            {JSON.stringify(log.new_value)}
                          </p>
                        )}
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
        canDownload={canDownloadInvoices}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
};
