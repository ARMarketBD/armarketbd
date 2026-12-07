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
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#008080]/10 text-[#008080] flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight font-display">
              Payment Requests
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review seller payout requests by Request ID, Shop ID, and Email, then update status between Pending, Ready, Paid, or Rejected.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setRefreshing(true);
            loadWithdrawals(true);
          }}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#008080] ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh Requests</span>
        </button>
      </div>

      {/* 4 Summary Stat Cards (Single-Elevation, Click-to-Filter) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            filter === 'pending'
              ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/20'
              : 'bg-white border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Pending</span>
            </span>
            <span className="text-[11px] font-bold text-amber-700 font-mono tabular-nums">
              {aggregates.pendingCount} req
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2 font-mono tabular-nums">
            {formatCurrency(aggregates.pendingAmount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {filter === 'pending' ? 'Filtered to pending' : 'Awaiting initial review'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((prev) => (prev === 'ready' ? 'all' : 'ready'))}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            filter === 'ready'
              ? 'bg-teal-50 border-[#008080] ring-2 ring-[#008080]/20'
              : 'bg-white border-slate-200 hover:border-[#008080]/50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#008080] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#008080]" />
              <span>Ready</span>
            </span>
            <span className="text-[11px] font-bold text-[#008080] font-mono tabular-nums">
              {aggregates.readyCount} req
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2 font-mono tabular-nums">
            {formatCurrency(aggregates.readyAmount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {filter === 'ready' ? 'Filtered to ready payouts' : 'Ready for payout transfer'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((prev) => (prev === 'paid' ? 'all' : 'paid'))}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            filter === 'paid'
              ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20'
              : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Paid</span>
            </span>
            <span className="text-[11px] font-bold text-emerald-700 font-mono tabular-nums">
              {aggregates.paidCount} settled
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2 font-mono tabular-nums">
            {formatCurrency(aggregates.paidAmount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {filter === 'paid' ? 'Filtered to paid payouts' : 'Completed seller settlements'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((prev) => (prev === 'rejected' ? 'all' : 'rejected'))}
          className={`text-left p-5 rounded-2xl border transition-all cursor-pointer ${
            filter === 'rejected'
              ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/20'
              : 'bg-white border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
              <XCircle className="w-3.5 h-3.5 text-rose-600" />
              <span>Rejected</span>
            </span>
            <span className="text-[11px] font-bold text-rose-700 font-mono tabular-nums">
              {aggregates.rejectedCount} req
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2 font-mono tabular-nums">
            {formatCurrency(aggregates.rejectedAmount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {filter === 'rejected' ? 'Filtered to rejected requests' : 'Refunded to seller balance'}
          </p>
        </button>
      </div>

      {/* Payment Requests Table Card */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'all', label: `All (${withdrawals.length})` },
                { id: 'pending', label: `Pending (${aggregates.pendingCount})` },
                { id: 'ready', label: `Ready (${aggregates.readyCount})` },
                { id: 'paid', label: `Paid (${aggregates.paidCount})` },
                { id: 'rejected', label: `Rejected (${aggregates.rejectedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? tab.id === 'paid'
                      ? 'bg-emerald-600 text-white'
                      : tab.id === 'ready'
                      ? 'bg-[#008080] text-white'
                      : tab.id === 'pending'
                      ? 'bg-amber-500 text-white'
                      : tab.id === 'rejected'
                      ? 'bg-rose-600 text-white'
                      : 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Request ID, Shop Name, Shop ID, Email..."
              className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#008080]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Table Body */}
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">
            Loading seller payment requests...
          </div>
        ) : filteredWithdrawals.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Wallet className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-slate-700">
              No payment requests match your current filter
            </p>
            <p className="text-[11px] text-slate-500">
              Seller withdrawal requests will appear here immediately with their Request ID, Shop details, and Payout account.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 whitespace-nowrap">Payment Request ID</th>
                  <th className="py-3 px-4 whitespace-nowrap">Shop Name &amp; ID</th>
                  <th className="py-3 px-4 whitespace-nowrap">Seller Email</th>
                  <th className="py-3 px-4 whitespace-nowrap">Payout Account</th>
                  <th className="py-3 px-4 whitespace-nowrap">Requested &amp; Paid Date</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Amount (BDT ৳)</th>
                  <th className="py-3 px-4 text-center whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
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
                    <tr key={wd.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Payment Request ID */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#008080]/8 text-[#006666] border border-[#008080]/20 font-mono text-[11px] font-bold tracking-tight">
                          {requestIdDisplay}
                        </span>
                      </td>

                      {/* Shop Name & Shop ID */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          <Store className="w-3.5 h-3.5 text-[#008080] shrink-0" />
                          <span>{wd.store_name || wd.seller_name || 'Seller Store'}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          {wd.shop_id || wd.seller_id}
                        </div>
                      </td>

                      {/* Seller Email */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {wd.seller_email ? (
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-700">
                            <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{wd.seller_email}</span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>

                      {/* Payout Account Info */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-2">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                            {String(wd.payment_provider).toLowerCase() === 'bank' ? (
                              <Building2 className="w-3.5 h-3.5" />
                            ) : (
                              <Smartphone className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-800">
                              {formatProviderLabel(wd.payment_provider)}
                              {wd.account_type ? ` (${wd.account_type})` : ''}
                            </div>
                            <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                              {wd.account_number}
                            </div>
                            {wd.bank_name && (
                              <div className="text-[10px] text-slate-500">
                                {wd.bank_name}
                                {wd.branch_name ? ` — ${wd.branch_name}` : ''}
                              </div>
                            )}
                            {wd.account_holder_name && (
                              <div className="text-[10px] text-slate-500">
                                Holder: {wd.account_holder_name}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Requested Date & Paid Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-[11px]">
                        <div className="font-mono tabular-nums text-slate-800 font-medium">
                          {formatDateTime(wd.created_at)}
                        </div>
                        <div className="mt-0.5">
                          {paidTimestamp ? (
                            <span className="font-mono tabular-nums font-semibold text-emerald-700">
                              Paid: {formatDateTime(paidTimestamp)}
                            </span>
                          ) : isReady ? (
                            <span className="text-[#008080] font-semibold">
                              Ready for transfer
                            </span>
                          ) : isRejected ? (
                            <span className="text-rose-600 font-medium">
                              Rejected ({formatDateTime(wd.processed_at || wd.updated_at)})
                            </span>
                          ) : (
                            <span className="text-amber-700 font-medium">Awaiting payout</span>
                          )}
                        </div>
                      </td>

                      {/* Amount (BDT ৳) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className="font-extrabold text-slate-900 font-mono tabular-nums">
                          {formatCurrency(wd.amount)}
                        </span>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Paid</span>
                          </span>
                        ) : isReady ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-teal-50 text-[#008080] border-teal-200">
                            <Sparkles className="w-3 h-3" />
                            <span>Ready</span>
                          </span>
                        ) : isRejected ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-rose-50 text-rose-700 border-rose-200">
                            <XCircle className="w-3 h-3" />
                            <span>Rejected</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-amber-50 text-amber-700 border-amber-200">
                            <Clock className="w-3 h-3" />
                            <span>Pending</span>
                          </span>
                        )}
                      </td>

                      {/* Action Status Dropdown (Pending, Ready, Paid, Rejected) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {canEdit ? (
                            <select
                              aria-label={`Change status for ${requestIdDisplay}`}
                              disabled={isBusy}
                              value={actionValue}
                              onChange={(e) =>
                                handleStatusChange(wd, e.target.value as ActionStatusValue)
                              }
                              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#008080]/30 disabled:opacity-50 ${
                                isPaid
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : isReady
                                  ? 'bg-teal-50 border-[#008080]/40 text-[#006666]'
                                  : isRejected
                                  ? 'bg-rose-50 border-rose-300 text-rose-800'
                                  : 'bg-amber-50 border-amber-300 text-amber-800'
                              }`}
                            >
                              <option value="pending">Pending</option>
                              <option value="ready">Ready</option>
                              <option value="completed">Paid</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          ) : (
                            <span className="text-[11px] text-slate-400 font-medium">View Only</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
      </div>

      {/* Reject Reason Modal */}
      {rejectModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Reject Payment Request {rejectModalItem.request_code || rejectModalItem.id}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalItem(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600">
                Rejecting this request will immediately refund{' '}
                <span className="font-mono font-bold text-slate-900">
                  {formatCurrency(rejectModalItem.amount)}
                </span>{' '}
                back to{' '}
                <span className="font-semibold text-slate-900">
                  {rejectModalItem.store_name || rejectModalItem.seller_name || rejectModalItem.shop_id}
                </span>
                &apos;s available balance and notify the seller.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Reason / Admin Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g., Invalid bKash number or mismatch in account holder name..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalItem(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processingId === rejectModalItem.id}
                onClick={handleConfirmReject}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {processingId === rejectModalItem.id ? 'Rejecting...' : 'Confirm Reject & Refund'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
