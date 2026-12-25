import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Wallet,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  Building2,
  Smartphone,
  X,
  AlertCircle,
  Sparkles,
  Mail,
  Store,
} from 'lucide-react';
import { adminApi, AdminWithdrawalRecord } from '../../../services/adminApi';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Textarea } from '../../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Card } from '../../ui/card';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '../../ui/empty';
import { Badge } from '../../ui/badge';

interface SellerWithdrawalsViewProps {
  onShowToast: (msg: string) => void;
}

type StatusFilter = 'all' | 'pending' | 'ready' | 'paid' | 'rejected';
type ActionStatusValue = 'pending' | 'ready' | 'completed' | 'rejected';

const formatCurrency = (amount: number): string =>
  `৳${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

const formatDateTime = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatProviderLabel = (provider: string): string => {
  const p = String(provider || '').toLowerCase();
  if (p === 'bkash') return 'bKash';
  if (p === 'nagad') return 'Nagad';
  if (p === 'rocket') return 'Rocket';
  if (p === 'bank') return 'Bank Account';
  return provider || 'Payout';
};

const normalizeActionStatus = (raw?: string): ActionStatusValue => {
  const st = String(raw || 'pending').toLowerCase();
  if (st === 'ready') return 'ready';
  if (st === 'completed' || st === 'paid' || st === 'approved') return 'completed';
  if (st === 'rejected') return 'rejected';
  return 'pending';
};

export const SellerWithdrawalsView: React.FC<SellerWithdrawalsViewProps> = ({
  onShowToast,
}) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'payment-requests', 'edit');
  const [withdrawals, setWithdrawals] = useState<AdminWithdrawalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectModalItem, setRejectModalItem] = useState<AdminWithdrawalRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadWithdrawals = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const res = await adminApi.getSellerWithdrawals();
      if (res.success && Array.isArray(res.withdrawals)) {
        setWithdrawals(res.withdrawals);
      } else if (!isSilent && res.error) {
        onShowToast(res.error);
      }
    } catch {
      if (!isSilent) onShowToast('Failed to load seller payment requests.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    loadWithdrawals(false);
    const interval = setInterval(() => loadWithdrawals(true), 4000);
    return () => clearInterval(interval);
  }, [loadWithdrawals]);

  const aggregates = useMemo(() => {
    let pendingAmount = 0;
    let pendingCount = 0;
    let readyAmount = 0;
    let readyCount = 0;
    let paidAmount = 0;
    let paidCount = 0;
    let rejectedAmount = 0;
    let rejectedCount = 0;

    for (const w of withdrawals) {
      const st = normalizeActionStatus(w.status);
      const amt = Number(w.amount || 0);
      if (st === 'pending') {
        pendingAmount += amt;
        pendingCount += 1;
      } else if (st === 'ready') {
        readyAmount += amt;
        readyCount += 1;
      } else if (st === 'completed') {
        paidAmount += amt;
        paidCount += 1;
      } else if (st === 'rejected') {
        rejectedAmount += amt;
        rejectedCount += 1;
      }
    }

    return {
      pendingAmount: Math.round(pendingAmount * 100) / 100,
      pendingCount,
      readyAmount: Math.round(readyAmount * 100) / 100,
      readyCount,
      paidAmount: Math.round(paidAmount * 100) / 100,
      paidCount,
      rejectedAmount: Math.round(rejectedAmount * 100) / 100,
      rejectedCount,
    };
  }, [withdrawals]);

  const filteredWithdrawals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return withdrawals.filter((w) => {
      const st = normalizeActionStatus(w.status);
      if (filter === 'pending' && st !== 'pending') return false;
      if (filter === 'ready' && st !== 'ready') return false;
      if (filter === 'paid' && st !== 'completed') return false;
      if (filter === 'rejected' && st !== 'rejected') return false;

      if (!q) return true;
      return (
        (w.request_code || '').toLowerCase().includes(q) ||
        (w.store_name || '').toLowerCase().includes(q) ||
        (w.seller_name || '').toLowerCase().includes(q) ||
        (w.seller_email || '').toLowerCase().includes(q) ||
        (w.shop_id || '').toLowerCase().includes(q) ||
        (w.account_number || '').toLowerCase().includes(q) ||
        (w.payment_provider || '').toLowerCase().includes(q)
      );
    });
  }, [withdrawals, filter, searchQuery]);

  const withdrawalPagination = usePagination({
    totalItems: filteredWithdrawals.length,
    resetKey: [filter, searchQuery],
  });
  const paginatedWithdrawals = withdrawalPagination.paginateItems(filteredWithdrawals);

  const handleStatusChange = async (
    item: AdminWithdrawalRecord,
    nextStatus: ActionStatusValue
  ) => {
    const currentStatus = normalizeActionStatus(item.status);
    if (nextStatus === currentStatus) return;

    if (nextStatus === 'rejected') {
      setRejectModalItem(item);
      setRejectReason('');
      return;
    }

    setProcessingId(item.id);
    try {
      const res = await adminApi.updateSellerWithdrawalStatus(item.id, nextStatus);
      if (res.success) {
        if (Array.isArray(res.withdrawals)) {
          setWithdrawals(res.withdrawals);
        } else {
          await loadWithdrawals(true);
        }
        onShowToast(
          res.message ||
            `Payment Request ${item.request_code || item.id} updated.`
        );
        window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
      } else {
        onShowToast(res.error || 'Failed to update payment request status.');
      }
    } catch {
      onShowToast('Network error while updating payment request status.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectModalItem) return;
    const target = rejectModalItem;
    setProcessingId(target.id);
    try {
      const res = await adminApi.updateSellerWithdrawalStatus(
        target.id,
        'rejected',
        rejectReason.trim() || undefined
      );
      if (res.success) {
        if (Array.isArray(res.withdrawals)) {
          setWithdrawals(res.withdrawals);
        } else {
          await loadWithdrawals(true);
        }
        onShowToast(
          res.message ||
            `Payment Request ${target.request_code || target.id} rejected and refunded to seller.`
        );
        setRejectModalItem(null);
        setRejectReason('');
        window.dispatchEvent(new CustomEvent('admin-notifications-refresh'));
      } else {
        onShowToast(res.error || 'Failed to reject payment request.');
      }
    } catch {
      onShowToast('Network error while rejecting payment request.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <Card className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 flex-row overflow-visible">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground tracking-tight font-display">
              Payment Requests
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Review seller payout requests by Request ID, Shop ID, and Email, then update status between Pending, Ready, Paid, or Rejected.
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={() => {
            setRefreshing(true);
            loadWithdrawals(true);
          }}
          variant="outline"
        >
          <RefreshCw data-icon="inline-start" className={cn(refreshing ? 'animate-spin' : '')} />
          <span>Refresh Requests</span>
        </Button>
      </Card>

      {/* 4 Summary Stat Cards (Single-Elevation, Click-to-Filter) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Button variant="plain" size="plain"
          type="button"
          onClick={() => setFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            filter === 'pending'
              ? 'bg-warning/8 border-warning ring-2 ring-warning/20'
              : 'bg-card border-border hover:border-warning/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-warning flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-warning" />
              <span>Pending</span>
            </span>
            <span className="text-2xs font-bold text-warning font-mono tabular-nums">
              {aggregates.pendingCount} req
            </span>
          </div>
          <p className="text-2xl font-bold text-foreground mt-2 font-mono tabular-nums">
            {formatCurrency(aggregates.pendingAmount)}
          </p>
          <p className="text-2xs text-muted-foreground mt-1">
            {filter === 'pending' ? 'Filtered to pending' : 'Awaiting initial review'}
          </p>
        </Button>

        <Button variant="plain" size="plain"
          type="button"
          onClick={() => setFilter((prev) => (prev === 'ready' ? 'all' : 'ready'))}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            filter === 'ready'
              ? 'bg-primary/8 border-primary ring-2 ring-ring/20'
              : 'bg-card border-border hover:border-primary/50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-primary flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span>Ready</span>
            </span>
            <span className="text-2xs font-bold text-primary font-mono tabular-nums">
              {aggregates.readyCount} req
            </span>
          </div>
          <p className="text-2xl font-bold text-foreground mt-2 font-mono tabular-nums">
            {formatCurrency(aggregates.readyAmount)}
          </p>
          <p className="text-2xs text-muted-foreground mt-1">
            {filter === 'ready' ? 'Filtered to ready payouts' : 'Ready for payout transfer'}
          </p>
        </Button>

        <Button variant="plain" size="plain"
          type="button"
          onClick={() => setFilter((prev) => (prev === 'paid' ? 'all' : 'paid'))}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            filter === 'paid'
              ? 'bg-success/8 border-success ring-2 ring-success/20'
              : 'bg-card border-border hover:border-success/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-success flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-success" />
              <span>Paid</span>
            </span>
            <span className="text-2xs font-bold text-success font-mono tabular-nums">
              {aggregates.paidCount} settled
            </span>
          </div>
          <p className="text-2xl font-bold text-foreground mt-2 font-mono tabular-nums">
            {formatCurrency(aggregates.paidAmount)}
          </p>
          <p className="text-2xs text-muted-foreground mt-1">
            {filter === 'paid' ? 'Filtered to paid payouts' : 'Completed seller settlements'}
          </p>
        </Button>

        <Button variant="plain" size="plain"
          type="button"
          onClick={() => setFilter((prev) => (prev === 'rejected' ? 'all' : 'rejected'))}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            filter === 'rejected'
              ? 'bg-destructive/8 border-destructive ring-2 ring-destructive/20'
              : 'bg-card border-border hover:border-destructive/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-destructive flex items-center gap-1.5">
              <XCircle className="w-3.5 h-3.5 text-destructive" />
              <span>Rejected</span>
            </span>
            <span className="text-2xs font-bold text-destructive font-mono tabular-nums">
              {aggregates.rejectedCount} req
            </span>
          </div>
          <p className="text-2xl font-bold text-foreground mt-2 font-mono tabular-nums">
            {formatCurrency(aggregates.rejectedAmount)}
          </p>
          <p className="text-2xs text-muted-foreground mt-1">
            {filter === 'rejected' ? 'Filtered to rejected requests' : 'Refunded to seller balance'}
          </p>
        </Button>
      </div>

      {/* Payment Requests Table Card */}
      <Card className="block overflow-hidden gap-0 py-0">
        {/* Toolbar */}
        <div className="p-4 sm:p-5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-muted rounded-xl">
            {(
              [
                { id: 'all', label: `All (${withdrawals.length})` },
                { id: 'pending', label: `Pending (${aggregates.pendingCount})` },
                { id: 'ready', label: `Ready (${aggregates.readyCount})` },
                { id: 'paid', label: `Paid (${aggregates.paidCount})` },
                { id: 'rejected', label: `Rejected (${aggregates.rejectedCount})` },
              ] as const
            ).map((tab) => (
              <Button variant="plain" size="plain"
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? tab.id === 'paid'
                      ? 'bg-success text-success-foreground'
                      : tab.id === 'ready'
                      ? 'bg-primary text-primary-foreground'
                      : tab.id === 'pending'
                      ? 'bg-warning text-warning-foreground'
                      : tab.id === 'rejected'
                      ? 'bg-destructive text-destructive-foreground'
                      : 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Request ID, Shop Name, Shop ID, Email..."
              className="pl-8 pr-8"
            />
            {searchQuery && (
              <Button aria-label="Clear"
                type="button"
                onClick={() => setSearchQuery('')}
                variant="ghost" size="icon" className="absolute right-2.5 top-2"
              >
                <X />
              </Button>
            )}
          </div>
        </div>

        {/* Table Body */}
        {loading ? (
          <div className="p-12 text-center text-xs text-muted-foreground">
            Loading seller payment requests...
          </div>
        ) : filteredWithdrawals.length === 0 ? (
          <Empty className="">
<EmptyHeader>
<EmptyMedia variant="icon">
<Wallet />
</EmptyMedia>
<EmptyTitle>
              No payment requests match your current filter
            </EmptyTitle>
<EmptyDescription>
              Seller withdrawal requests will appear here immediately with their Request ID, Shop details, and Payout account.
            </EmptyDescription>
</EmptyHeader>
</Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">Payment Request ID</TableHead>
                  <TableHead className="whitespace-nowrap">Shop Name &amp; ID</TableHead>
                  <TableHead className="whitespace-nowrap">Seller Email</TableHead>
                  <TableHead className="whitespace-nowrap">Payout Account</TableHead>
                  <TableHead className="whitespace-nowrap">Requested &amp; Paid Date</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Amount (BDT ৳)</TableHead>
                  <TableHead className="text-center whitespace-nowrap">Status</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedWithdrawals.map((wd, idx) => {
                  const actionValue = normalizeActionStatus(wd.status);
                  const isPaid = actionValue === 'completed';
                  const isReady = actionValue === 'ready';
                  const isRejected = actionValue === 'rejected';
                  const requestIdDisplay =
                    wd.request_code || `WR-${10000 + filteredWithdrawals.length - (withdrawalPagination.startIndex + idx)}`;
                  const paidTimestamp = isPaid ? wd.paid_at || wd.processed_at || wd.updated_at : null;
                  const isBusy = processingId === wd.id;

                  return (
                    <TableRow key={wd.id}>
                      {/* Payment Request ID */}
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="soft" className="font-mono">
                          {requestIdDisplay}
                        </Badge>
                      </TableCell>

                      {/* Shop Name & Shop ID */}
                      <TableCell className="whitespace-normal">
                        <div className="flex items-center gap-1.5 font-bold text-foreground">
                          <Store className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span>{wd.store_name || wd.seller_name || 'Seller Store'}</span>
                        </div>
                        <div className="text-2xs text-muted-foreground font-mono mt-0.5">
                          {wd.shop_id || wd.seller_id}
                        </div>
                      </TableCell>

                      {/* Seller Email */}
                      <TableCell className="whitespace-nowrap">
                        {wd.seller_email ? (
                          <div className="inline-flex items-center gap-1.5 text-2xs font-mono text-foreground">
                            <Mail className="w-3 h-3 text-muted-foreground shrink-0" />
                            <span>{wd.seller_email}</span>
                          </div>
                        ) : (
                          <span className="text-2xs text-muted-foreground">—</span>
                        )}
                      </TableCell>

                      {/* Payout Account Info */}
                      <TableCell className="whitespace-normal">
                        <div className="flex items-start gap-2">
                          <div className="w-7 h-7 rounded-lg bg-muted text-muted-foreground flex items-center justify-center shrink-0 mt-0.5">
                            {String(wd.payment_provider).toLowerCase() === 'bank' ? (
                              <Building2 className="w-3.5 h-3.5" />
                            ) : (
                              <Smartphone className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-foreground">
                              {formatProviderLabel(wd.payment_provider)}
                              {wd.account_type ? ` (${wd.account_type})` : ''}
                            </div>
                            <div className="text-2xs text-muted-foreground font-mono tabular-nums">
                              {wd.account_number}
                            </div>
                            {wd.bank_name && (
                              <div className="text-2xs text-muted-foreground">
                                {wd.bank_name}
                                {wd.branch_name ? ` — ${wd.branch_name}` : ''}
                              </div>
                            )}
                            {wd.account_holder_name && (
                              <div className="text-2xs text-muted-foreground">
                                Holder: {wd.account_holder_name}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      {/* Requested Date & Paid Date */}
                      <TableCell className="whitespace-nowrap">
                        <div className="font-mono tabular-nums text-foreground font-medium">
                          {formatDateTime(wd.created_at)}
                        </div>
                        <div className="mt-0.5">
                          {paidTimestamp ? (
                            <span className="font-mono tabular-nums font-semibold text-success">
                              Paid: {formatDateTime(paidTimestamp)}
                            </span>
                          ) : isReady ? (
                            <span className="text-primary font-semibold">
                              Ready for transfer
                            </span>
                          ) : isRejected ? (
                            <span className="text-destructive font-medium">
                              Rejected ({formatDateTime(wd.processed_at || wd.updated_at)})
                            </span>
                          ) : (
                            <span className="text-warning font-medium">Awaiting payout</span>
                          )}
                        </div>
                      </TableCell>

                      {/* Amount (BDT ৳) */}
                      <TableCell className="text-right whitespace-nowrap">
                        <span className="font-bold text-foreground font-mono tabular-nums">
                          {formatCurrency(wd.amount)}
                        </span>
                      </TableCell>

                      {/* Status Badge */}
                      <TableCell className="text-center whitespace-nowrap">
                        {isPaid ? (
                          <Badge variant="success" >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Paid</span>
                          </Badge>
                        ) : isReady ? (
                          <Badge variant="soft" >
                            <Sparkles className="w-3 h-3" />
                            <span>Ready</span>
                          </Badge>
                        ) : isRejected ? (
                          <Badge variant="destructive" >
                            <XCircle className="w-3 h-3" />
                            <span>Rejected</span>
                          </Badge>
                        ) : (
                          <Badge variant="warning" >
                            <Clock className="w-3 h-3" />
                            <span>Pending</span>
                          </Badge>
                        )}
                      </TableCell>

                      {/* Action Status Dropdown (Pending, Ready, Paid, Rejected) */}
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {canEdit ? (
                            <NativeSelect
                              aria-label={`Change status for ${requestIdDisplay}`}
                              disabled={isBusy}
                              value={actionValue}
                              onChange={(e) =>
                                handleStatusChange(wd, e.target.value as ActionStatusValue)
                              }
                              size="sm"
                            >
                              <NativeSelectOption value="pending">Pending</NativeSelectOption>
                              <NativeSelectOption value="ready">Ready</NativeSelectOption>
                              <NativeSelectOption value="completed">Paid</NativeSelectOption>
                              <NativeSelectOption value="rejected">Rejected</NativeSelectOption>
                            </NativeSelect>
                          ) : (
                            <span className="text-2xs text-muted-foreground font-medium">View Only</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <PaginationControl
          page={withdrawalPagination.page}
          pageSize={withdrawalPagination.pageSize}
          totalItems={withdrawalPagination.totalItems}
          totalPages={withdrawalPagination.totalPages}
          onPageChange={withdrawalPagination.setPage}
          onPageSizeChange={withdrawalPagination.setPageSize}
          itemLabel="requests"
          loading={loading}
          hideWhenEmpty
        />
      </Card>

      {/* Reject Reason Modal */}
      {rejectModalItem && (
        <Dialog open onOpenChange={(open) => !open && setRejectModalItem(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-destructive" />
                <DialogTitle className="text-sm font-bold text-foreground">
                  Reject Payment Request {rejectModalItem.request_code || rejectModalItem.id}
                </DialogTitle>
              </div>
              <Button aria-label="Close"
                type="button"
                onClick={() => setRejectModalItem(null)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-muted-foreground">
                Rejecting this request will immediately refund{' '}
                <span className="font-mono font-bold text-foreground">
                  {formatCurrency(rejectModalItem.amount)}
                </span>{' '}
                back to{' '}
                <span className="font-semibold text-foreground">
                  {rejectModalItem.store_name || rejectModalItem.seller_name || rejectModalItem.shop_id}
                </span>
                &apos;s available balance and notify the seller.
              </p>
              <div>
                <label className="block text-2xs font-bold text-foreground mb-1">
                  Reason / Admin Note (Optional)
                </label>
                <Textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g., Invalid bKash number or mismatch in account holder name..."
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-muted border-t border-border flex items-center justify-end gap-2">
              <Button
                type="button"
                onClick={() => setRejectModalItem(null)}
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={processingId === rejectModalItem.id}
                onClick={handleConfirmReject}
                variant="destructive"
              >
                {processingId === rejectModalItem.id ? 'Rejecting...' : 'Confirm Reject & Refund'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
