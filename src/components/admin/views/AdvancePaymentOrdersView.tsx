import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  DollarSign,
  Search,
  Filter,
  Eye,
  XCircle,
  RefreshCw,
  Copy,
  Check,
  CreditCard,
  Building,
  Smartphone,
  PhoneCall,
} from 'lucide-react';
import { adminApi, OrderRecord } from '../../../services/adminApi';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { DateFilterExportBar } from '../DateFilterExportBar';
import {
  DateRangeFilter,
  buildCsvContent,
  triggerCsvDownload,
  isDateWithinRange,
  generateExportFileName,
} from '../../../utils/csvExport';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';

interface AdvancePaymentOrdersViewProps {
  onShowToast: (msg: string) => void;
}

export const AdvancePaymentOrdersView: React.FC<AdvancePaymentOrdersViewProps> = ({
  onShowToast,
}) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'advance-payment-orders', 'edit');
  const canExport = hasModuleActionPermission(user, 'advance-payment-orders', 'export_csv');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [verificationFilter, setVerificationFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [dateRange, setDateRange] = useState<DateRangeFilter>({ startDate: '', endDate: '' });
  const [selectedOrderForAudit, setSelectedOrderForAudit] = useState<OrderRecord | null>(null);
  const [auditNotes, setAuditNotes] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Load Orders from Server
  const loadOrders = async () => {
    try {
      setLoadingOrders(true);
      const res = await adminApi.getOrders();
      if (res.success && res.orders) {
        setOrders(res.orders);
      }
    } catch {
      onShowToast('Failed to load advance payment orders');
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    loadOrders();
    const interval = setInterval(loadOrders, 8000);
    return () => clearInterval(interval);
  }, []);

  // Verify / Reject action handler
  const handleVerifyOrderPayment = async (
    orderId: string,
    action: 'approve' | 'reject',
    notes?: string
  ) => {
    setVerifyingId(orderId);
    try {
      const res = await adminApi.verifyOrderPayment(orderId, action, notes);
      if (res.success && res.order) {
        const updated = res.order;
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId ||
            o.id === updated.id ||
            o.id.replace(/^#/, '') === orderId.replace(/^#/, '')
              ? updated
              : o
          )
        );
        if (
          selectedOrderForAudit &&
          (selectedOrderForAudit.id === orderId ||
            selectedOrderForAudit.id === updated.id ||
            selectedOrderForAudit.id.replace(/^#/, '') === orderId.replace(/^#/, ''))
        ) {
          setSelectedOrderForAudit(updated);
        }
        if (action === 'approve') {
          onShowToast('Payment Verified Successfully!');
          window.dispatchEvent(
            new CustomEvent('order-status-updated', {
              detail: { orderId: updated.id, nextStatus: 'paid_advance', paymentStatus: 'advance_verified' },
            })
          );
        } else {
          onShowToast(`❌ Payment marked as REJECTED/INVALID for Order #${orderId}.`);
        }
      } else {
        onShowToast(res.error || 'Failed to update payment verification status');
      }
    } catch {
      onShowToast('Network error verifying payment');
    } finally {
      setVerifyingId(null);
      setSelectedOrderForAudit(null);
      setAuditNotes('');
    }
  };

  const handleCopyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    onShowToast(`Copied ${text} to clipboard!`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const getOrderTrxId = (ord: any): string => {
    const direct = (
      ord?.transaction_id ||
      ord?.transactionId ||
      ord?.trx_id ||
      ord?.trxId ||
      ord?.transactionCode ||
      ''
    ).toString().trim();
    if (direct) return direct.toUpperCase();
    if (ord?.ivr_notes) {
      const match = ord.ivr_notes.match(/TrxID:\s*([A-Za-z0-9_-]+)/i);
      if (match && match[1]) return match[1].trim().toUpperCase();
    }
    return '';
  };

  const getOrderSenderPhone = (ord: any): string => {
    const sender = (
      ord?.sender_number ||
      ord?.senderNumber ||
      ord?.payment_sender_account ||
      ord?.paymentSenderAccount ||
      ord?.sender_phone ||
      ord?.senderPhone ||
      ord?.buyer_phone ||
      ord?.phone ||
      ''
    ).toString().trim();
    return sender;
  };

  const getOrderGatewayName = (ord: any): string => {
    const raw = (
      ord?.payment_gateway ||
      ord?.paymentGateway ||
      ord?.payment_method ||
      ord?.paymentMethod ||
      ''
    ).toString().trim();

    if (!raw) return 'bKash Direct';
    if (raw.toLowerCase().includes('nagad')) return 'Nagad Gateway';
    if (raw.toLowerCase().includes('rocket')) return 'DBBL Rocket';
    if (raw.toLowerCase().includes('bank')) return 'Bank Transfer';
    if (raw.toLowerCase().includes('bkash') || raw === 'bKash Escrow Advance' || raw === 'bKash Escrow') {
      return 'bKash Direct';
    }
    return raw;
  };

  // Filtered orders list for advance payment orders
  const advanceOrders = orders.filter((o) => {
    // Retail orders strictly bypass Advance Payment Orders and Import payment audit
    const isRetail =
      o.order_segment === 'retail' ||
      (!o.order_segment &&
        !o.items?.some((i: any) => i.segment === 'wholesale' || i.segment === 'import' || i.originCountry));
    if (isRetail) return false;

    const hasAdvance =
      o.is_advance_paid ||
      o.requires_advance ||
      o.order_segment === 'wholesale' ||
      o.order_segment === 'import' ||
      o.status === 'pending_for_advance' ||
      o.status === 'paid_advance' ||
      o.payment_choice ||
      o.transaction_id ||
      (o as any).transactionId ||
      (o as any).trx_id ||
      o.advance_amount ||
      o.paid_amount;
    return hasAdvance;
  });

  // Records filtered by date range only (used for CSV export and active range stats)
  const dateFilteredAdvanceOrders = advanceOrders.filter((o) =>
    isDateWithinRange(o.created_at, dateRange)
  );

  const pendingCount = dateFilteredAdvanceOrders.filter(
    (o) => o.payment_status === 'advance_pending' || o.status === 'pending_for_advance'
  ).length;
  const verifiedCount = dateFilteredAdvanceOrders.filter(
    (o) =>
      o.payment_status === 'advance_verified' ||
      o.payment_status === 'full_verified' ||
      o.status === 'paid_advance'
  ).length;
  const totalAdvanceCollected = dateFilteredAdvanceOrders
    .filter(
      (o) =>
        o.payment_status === 'advance_verified' ||
        o.payment_status === 'full_verified' ||
        o.status === 'paid_advance'
    )
    .reduce((sum, o) => sum + (o.paid_amount || o.advance_amount || 0), 0);
  const totalDuePending = dateFilteredAdvanceOrders
    .filter((o) => o.payment_status !== 'cancelled' && o.status !== 'delivered')
    .reduce((sum, o) => sum + (o.due_amount || 0), 0);

  const filteredOrders = dateFilteredAdvanceOrders.filter((o) => {
    // Status Filter
    if (
      verificationFilter === 'pending' &&
      o.payment_status !== 'advance_pending' &&
      o.status !== 'pending_for_advance'
    )
      return false;
    if (
      verificationFilter === 'verified' &&
      o.payment_status !== 'advance_verified' &&
      o.payment_status !== 'full_verified' &&
      o.status !== 'paid_advance'
    )
      return false;
    if (verificationFilter === 'rejected' && o.payment_status !== 'rejected') return false;

    // Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = o.id.toLowerCase().includes(q);
      const matchBuyer = o.buyer_name.toLowerCase().includes(q);
      const matchPhone = (o.buyer_phone || '').toLowerCase().includes(q);
      const matchSender = getOrderSenderPhone(o).toLowerCase().includes(q);
      const matchTrx = getOrderTrxId(o).toLowerCase().includes(q);
      const matchGateway = getOrderGatewayName(o).toLowerCase().includes(q);
      return matchId || matchBuyer || matchPhone || matchSender || matchTrx || matchGateway;
    }
    return true;
  });

  const advancePagination = usePagination({
    totalItems: filteredOrders.length,
    resetKey: [verificationFilter, searchQuery, dateRange.startDate, dateRange.endDate],
  });
  const paginatedOrders = advancePagination.paginateItems(filteredOrders);

  // CSV Export strictly by All Data OR Date Filter only (ignoring active search & status filter)
  const handleExportAdvanceOrdersCsv = () => {
    if (dateFilteredAdvanceOrders.length === 0) {
      onShowToast('No advance payment orders found in selected date range to export.');
      return;
    }

    const headers = [
      'Order ID',
      'Order Date',
      'Segment',
      'Buyer Name',
      'Buyer Phone',
      'District / Location',
      'Grand Total (BDT)',
      'Payment Choice',
      'Advance Rate (%)',
      'Advance Paid (BDT)',
      'Due Amount (BDT)',
      'Transaction ID (TrxID)',
      'Sender Number',
      'Payment Gateway',
      'Payment Status',
      'Order Status',
    ];

    const rows = dateFilteredAdvanceOrders.map((ord) => [
      ord.id,
      new Date(ord.created_at).toLocaleString('en-GB'),
      ord.order_segment || 'N/A',
      ord.buyer_name,
      ord.buyer_phone || ord.sender_number || '',
      ord.buyer_district || 'Dhaka',
      ord.total_amount,
      ord.payment_choice === 'full' ? 'Full Payment' : 'Advance Payment',
      ord.payment_choice === 'full' ? 100 : (ord.advance_percent || 20),
      ord.paid_amount || ord.advance_amount || 0,
      ord.due_amount || 0,
      getOrderTrxId(ord) || 'N/A',
      getOrderSenderPhone(ord) || '',
      getOrderGatewayName(ord),
      ord.payment_status || 'advance_pending',
      ord.status,
    ]);

    const filename = generateExportFileName('advance-payment-orders', dateRange);
    const csvContent = buildCsvContent(headers, rows);
    triggerCsvDownload(filename, csvContent);
    onShowToast(`Exported ${dateFilteredAdvanceOrders.length} advance payment orders to CSV.`);
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#008080] bg-teal-50 px-2 py-0.5 rounded">
              Order Fulfillment & Payment Auditing
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live Verification Stream
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#008080]" />
            Advance Payment Orders
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Review customer submitted advance deposit transactions, verify Transaction IDs (TrxID), and approve orders for warehouse processing.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <DateFilterExportBar
            dateRange={dateRange}
            onApplyDateRange={setDateRange}
            onResetDateRange={() => setDateRange({ startDate: '', endDate: '' })}
            onExportCsv={handleExportAdvanceOrdersCsv}
            filteredCount={dateFilteredAdvanceOrders.length}
            totalAvailableCount={advanceOrders.length}
            sectionName="Advance Payment Orders"
            canExport={canExport}
          />
          <button
            type="button"
            onClick={loadOrders}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${loadingOrders ? 'animate-spin' : ''}`} />
            <span>Sync Live</span>
          </button>
        </div>
      </div>

      {/* 2. Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold">Total Advance Collected</span>
            <DollarSign className="w-4 h-4 text-[#008080]" />
          </div>
          <div className="text-xl font-black text-slate-900 font-mono">
            ৳{totalAdvanceCollected.toLocaleString()}
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-1">
            From {verifiedCount} verified orders
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold">Pending Verifications</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-700 font-mono">{pendingCount} Orders</div>
          <div className="text-[11px] text-amber-600 font-medium mt-1">
            Awaiting Super Admin TrxID approval
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold">Verified Payments</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-emerald-700 font-mono">{verifiedCount} Orders</div>
          <div className="text-[11px] text-slate-500 font-medium mt-1">
            Ready for packing & fulfillment
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold">Total Due on Delivery</span>
            <CreditCard className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-black text-indigo-900 font-mono">
            ৳{totalDuePending.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1">
            Collect via COD courier at doorstep
          </div>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Order ID, Name, Phone, TrxID..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-[#008080]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
          {[
            { id: 'all', label: 'All Orders', count: advanceOrders.length },
            { id: 'pending', label: 'Pending Verification', count: pendingCount },
            { id: 'verified', label: 'Verified / Approved', count: verifiedCount },
            {
              id: 'rejected',
              label: 'Rejected TrxID',
              count: advanceOrders.filter((o) => o.payment_status === 'rejected').length,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setVerificationFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                verificationFilter === tab.id
                  ? 'bg-[#008080] text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span className="ml-1.5 text-[10px] opacity-80 font-mono">({tab.count})</span>
            </button>
          ))}
        </div>
      </div>

      {/* 4. Transactions Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Order ID & Date</th>
                <th className="py-3 px-4">Buyer Info</th>
                <th className="py-3 px-4">Financial Breakdown</th>
                <th className="py-3 px-4">Transaction (TrxID) & Gateway</th>
                <th className="py-3 px-4">Payment Status</th>
                <th className="py-3 px-4 text-right">Verification Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                    <CreditCard className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No advance payment orders found matching criteria.
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((ord) => {
                  const isVerified =
                    ord.payment_status === 'advance_verified' ||
                    ord.payment_status === 'full_verified' ||
                    ord.status === 'paid_advance';
                  const isRejected = ord.payment_status === 'rejected';
                  const isPending =
                    !isVerified &&
                    !isRejected &&
                    (ord.payment_status === 'advance_pending' ||
                      ord.status === 'pending_for_advance' ||
                      ord.payment_status === 'pending');

                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-900 block">{ord.id}</span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(ord.created_at).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{ord.buyer_name}</div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1">
                          <span>{ord.buyer_phone || ord.sender_number || 'No Phone'}</span>
                          <span>•</span>
                          <span>{ord.buyer_district || 'Dhaka'}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono">
                        <div className="text-slate-900 font-bold">
                          Grand Total: <strong>৳{ord.total_amount.toLocaleString()}</strong>
                        </div>
                        <div className="text-[11px] text-emerald-700 font-extrabold flex items-center gap-1">
                          <span>Paid ({ord.payment_choice === 'full' ? '100%' : `${ord.advance_percent || 20}%`}):</span>
                          <span>৳{(ord.paid_amount || ord.advance_amount || 0).toLocaleString()}</span>
                        </div>
                        {ord.due_amount !== undefined && ord.due_amount > 0 && (
                          <div className="text-[10px] text-slate-500">
                            Due on Delivery: ৳{ord.due_amount.toLocaleString()}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-[11px] select-all">
                            {getOrderTrxId(ord) || 'N/A'}
                          </span>
                          {getOrderTrxId(ord) && (
                            <button
                              type="button"
                              onClick={() => handleCopyText(getOrderTrxId(ord), `trx-${ord.id}`)}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                              title="Copy TrxID"
                            >
                              {copiedKey === `trx-${ord.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Sender: <strong>{getOrderSenderPhone(ord) || 'N/A'}</strong> · {getOrderGatewayName(ord)}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {isPending && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 animate-pulse">
                            <Clock className="w-3 h-3" />
                            <span>Pending for Advance</span>
                          </span>
                        )}
                        {isVerified && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Paid Advance</span>
                          </span>
                        )}
                        {isRejected && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                            <XCircle className="w-3 h-3 text-rose-600" />
                            <span>TrxID Rejected</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPending ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setSelectedOrderForAudit(ord)}
                                className="px-2.5 py-1.5 bg-[#008080] hover:bg-[#006666] text-white rounded-lg text-[11px] font-bold shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                                title={canEdit ? 'Inspect TrxID and Audit Order' : 'View Audit Details'}
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{canEdit ? 'Audit' : 'View'}</span>
                              </button>

                              {canEdit && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleVerifyOrderPayment(ord.id, 'approve')}
                                    disabled={verifyingId === ord.id}
                                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                                    title="Confirm Verification"
                                  >
                                    {verifyingId === ord.id ? (
                                      <>
                                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                        <span>Verifying...</span>
                                      </>
                                    ) : (
                                      <>
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Confirm Verification</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleVerifyOrderPayment(ord.id, 'reject')}
                                    disabled={verifyingId === ord.id}
                                    className="px-2 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              )}
                            </>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Paid Advance</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setSelectedOrderForAudit(ord)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                                title="View Audit Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={advancePagination.page}
          pageSize={advancePagination.pageSize}
          totalItems={advancePagination.totalItems}
          totalPages={advancePagination.totalPages}
          onPageChange={advancePagination.setPage}
          onPageSizeChange={advancePagination.setPageSize}
          itemLabel="advance orders"
          loading={loadingOrders}
          hideWhenEmpty
        />
      </div>

      {/* 5. Audit Details Modal */}
      {selectedOrderForAudit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#008080]" />
                Advance Payment Audit: #{selectedOrderForAudit.id}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedOrderForAudit(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-slate-50 rounded-xl space-y-2.5 border border-slate-200/80">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Customer:</span>
                  <strong className="text-slate-800 text-xs">{selectedOrderForAudit.buyer_name}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Sender Phone / Account:</span>
                  <strong className="text-slate-800 font-mono text-xs">
                    {getOrderSenderPhone(selectedOrderForAudit) || 'Not Provided'}
                  </strong>
                </div>
                <div className="flex justify-between items-center py-0.5">
                  <span className="text-slate-500 font-medium">Transaction ID (TrxID):</span>
                  <div className="flex items-center gap-1.5">
                    <strong className="text-[#008080] font-mono text-sm font-black bg-teal-50 px-2.5 py-0.5 rounded border border-teal-200 select-all">
                      {getOrderTrxId(selectedOrderForAudit) || 'No TrxID Provided'}
                    </strong>
                    {getOrderTrxId(selectedOrderForAudit) && (
                      <button
                        type="button"
                        onClick={() => handleCopyText(getOrderTrxId(selectedOrderForAudit), `modal-trx-${selectedOrderForAudit.id}`)}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer"
                        title="Copy Transaction ID"
                      >
                        {copiedKey === `modal-trx-${selectedOrderForAudit.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Payment Gateway:</span>
                  <strong className="text-slate-800 text-xs font-bold">{getOrderGatewayName(selectedOrderForAudit)}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Paid Amount:</span>
                  <strong className="text-emerald-700 font-mono text-xs font-black">
                    ৳{(selectedOrderForAudit.paid_amount || selectedOrderForAudit.advance_amount || 0).toLocaleString()}
                  </strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Remaining Due:</span>
                  <strong className="text-slate-800 font-mono text-xs">
                    ৳{(selectedOrderForAudit.due_amount || 0).toLocaleString()}
                  </strong>
                </div>
              </div>

              {canEdit && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Add Admin Audit / Verification Note:
                  </label>
                  <textarea
                    rows={2}
                    value={auditNotes}
                    onChange={(e) => setAuditNotes(e.target.value)}
                    placeholder="e.g. Statement verified. TrxID matched with merchant portal records."
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-[#008080]"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setSelectedOrderForAudit(null)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              {selectedOrderForAudit.status === 'pending_for_advance' || selectedOrderForAudit.payment_status === 'advance_pending' ? (
                canEdit ? (
                  <button
                    type="button"
                    onClick={() => handleVerifyOrderPayment(selectedOrderForAudit.id, 'approve', auditNotes)}
                    disabled={verifyingId === selectedOrderForAudit.id}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    {verifyingId === selectedOrderForAudit.id ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirm Verification</span>
                      </>
                    )}
                  </button>
                ) : null
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Payment Verified</span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
