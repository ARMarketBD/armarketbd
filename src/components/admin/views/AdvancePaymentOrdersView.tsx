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
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Textarea } from '../../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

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
      <div className="bg-card rounded-2xl p-6 border border-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-primary bg-primary/8 px-2 py-0.5 rounded">
              Order Fulfillment & Payment Auditing
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wider text-success bg-success/8 px-2 py-0.5 rounded">
              <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse"></span>
              Live Verification Stream
            </span>
          </div>
          <h2 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            Advance Payment Orders
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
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
          <Button
            type="button"
            onClick={loadOrders}
            variant="secondary"
          >
            <RefreshCw data-icon="inline-start" className={cn(loadingOrders ? 'animate-spin' : '')} />
            <span>Sync Live</span>
          </Button>
        </div>
      </div>

      {/* 2. Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-bold">Total Advance Collected</span>
            <DollarSign className="w-4 h-4 text-primary" />
          </div>
          <div className="text-xl font-black text-foreground font-mono">
            ৳{totalAdvanceCollected.toLocaleString()}
          </div>
          <div className="text-[11px] text-success font-medium mt-1">
            From {verifiedCount} verified orders
          </div>
        </div>

        <div className="bg-card p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-bold">Pending Verifications</span>
            <Clock className="w-4 h-4 text-warning" />
          </div>
          <div className="text-xl font-black text-warning font-mono">{pendingCount} Orders</div>
          <div className="text-[11px] text-warning font-medium mt-1">
            Awaiting Super Admin TrxID approval
          </div>
        </div>

        <div className="bg-card p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-bold">Verified Payments</span>
            <CheckCircle2 className="w-4 h-4 text-success" />
          </div>
          <div className="text-xl font-black text-success font-mono">{verifiedCount} Orders</div>
          <div className="text-[11px] text-muted-foreground font-medium mt-1">
            Ready for packing & fulfillment
          </div>
        </div>

        <div className="bg-card p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground mb-2">
            <span className="text-xs font-bold">Total Due on Delivery</span>
            <CreditCard className="w-4 h-4 text-info" />
          </div>
          <div className="text-xl font-black text-info font-mono">
            ৳{totalDuePending.toLocaleString()}
          </div>
          <div className="text-[11px] text-muted-foreground font-medium mt-1">
            Collect via COD courier at doorstep
          </div>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-card rounded-2xl p-4 border border-border shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Order ID, Name, Phone, TrxID..."
            className="pl-9"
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
            <Button
              key={tab.id}
              type="button"
              onClick={() => setVerificationFilter(tab.id as any)}
              variant={verificationFilter === tab.id ? 'default' : 'secondary'} size="sm"
            >
              <span>{tab.label}</span>
              <span className="ml-1.5 text-[10px] opacity-80 font-mono">({tab.count})</span>
            </Button>
          ))}
        </div>
      </div>

      {/* 4. Transactions Data Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order ID & Date</TableHead>
                <TableHead>Buyer Info</TableHead>
                <TableHead>Financial Breakdown</TableHead>
                <TableHead>Transaction (TrxID) & Gateway</TableHead>
                <TableHead>Payment Status</TableHead>
                <TableHead className="text-right">Verification Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground font-medium whitespace-normal">
                    <CreditCard className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                    No advance payment orders found matching criteria.
                  </TableCell>
                </TableRow>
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
                    <TableRow key={ord.id}>
                      <TableCell className="whitespace-normal">
                        <span className="font-mono font-bold text-foreground block">{ord.id}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(ord.created_at).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </TableCell>

                      <TableCell className="whitespace-normal">
                        <div className="font-semibold text-foreground">{ord.buyer_name}</div>
                        <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                          <span>{ord.buyer_phone || ord.sender_number || 'No Phone'}</span>
                          <span>•</span>
                          <span>{ord.buyer_district || 'Dhaka'}</span>
                        </div>
                      </TableCell>

                      <TableCell className="font-mono whitespace-normal">
                        <div className="text-foreground font-bold">
                          Grand Total: <strong>৳{ord.total_amount.toLocaleString()}</strong>
                        </div>
                        <div className="text-[11px] text-success font-extrabold flex items-center gap-1">
                          <span>Paid ({ord.payment_choice === 'full' ? '100%' : `${ord.advance_percent || 20}%`}):</span>
                          <span>৳{(ord.paid_amount || ord.advance_amount || 0).toLocaleString()}</span>
                        </div>
                        {ord.due_amount !== undefined && ord.due_amount > 0 && (
                          <div className="text-[10px] text-muted-foreground">
                            Due on Delivery: ৳{ord.due_amount.toLocaleString()}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="whitespace-normal">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-foreground bg-muted px-2 py-0.5 rounded border border-border text-[11px] select-all">
                            {getOrderTrxId(ord) || 'N/A'}
                          </span>
                          {getOrderTrxId(ord) && (
                            <Button
                              type="button"
                              onClick={() => handleCopyText(getOrderTrxId(ord), `trx-${ord.id}`)}
                              variant="ghost" size="icon" aria-label="Copy TrxID"
                              title="Copy TrxID"
                            >
                              {copiedKey === `trx-${ord.id}` ? (
                                <Check />
                              ) : (
                                <Copy />
                              )}
                            </Button>
                          )}
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          Sender: <strong>{getOrderSenderPhone(ord) || 'N/A'}</strong> · {getOrderGatewayName(ord)}
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-normal">
                        {isPending && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-warning/14 text-warning border border-warning/30 animate-pulse">
                            <Clock className="w-3 h-3" />
                            <span>Pending for Advance</span>
                          </span>
                        )}
                        {isVerified && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-success/14 text-success border border-success/30">
                            <CheckCircle2 className="w-3 h-3 text-success" />
                            <span>Paid Advance</span>
                          </span>
                        )}
                        {isRejected && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-destructive/14 text-destructive border border-destructive/30">
                            <XCircle className="w-3 h-3 text-destructive" />
                            <span>TrxID Rejected</span>
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="text-right whitespace-normal">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPending ? (
                            <>
                              <Button
                                type="button"
                                onClick={() => setSelectedOrderForAudit(ord)}
                                size="sm"
                                title={canEdit ? 'Inspect TrxID and Audit Order' : 'View Audit Details'}
                              >
                                <ShieldCheck data-icon="inline-start" />
                                <span>{canEdit ? 'Audit' : 'View'}</span>
                              </Button>

                              {canEdit && (
                                <>
                                  <Button
                                    type="button"
                                    onClick={() => handleVerifyOrderPayment(ord.id, 'approve')}
                                    disabled={verifyingId === ord.id}
                                    size="sm"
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
                                  </Button>

                                  <Button
                                    type="button"
                                    onClick={() => handleVerifyOrderPayment(ord.id, 'reject')}
                                    disabled={verifyingId === ord.id}
                                    variant="destructive" size="sm"
                                  >
                                    <XCircle data-icon="inline-start" />
                                    <span>Reject</span>
                                  </Button>
                                </>
                              )}
                            </>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-success/8 text-success border border-success/30">
                                <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                                <span>Paid Advance</span>
                              </span>
                              <Button
                                type="button"
                                onClick={() => setSelectedOrderForAudit(ord)}
                                variant="secondary" size="xs"
                                title="View Audit Details"
                              >
                                <Eye data-icon="inline-start" />
                                <span>View</span>
                              </Button>
                            </div>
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
        <Dialog open onOpenChange={(open) => !open && setSelectedOrderForAudit(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-lg p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <DialogTitle className="font-bold text-sm text-foreground flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary" />
                Advance Payment Audit: #{selectedOrderForAudit.id}
              </DialogTitle>
              <Button
                type="button"
                onClick={() => setSelectedOrderForAudit(null)}
                variant="ghost" size="sm"
              >
                ✕
              </Button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-muted rounded-xl space-y-2.5 border border-border">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground font-medium">Customer:</span>
                  <strong className="text-foreground text-xs">{selectedOrderForAudit.buyer_name}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground font-medium">Sender Phone / Account:</span>
                  <strong className="text-foreground font-mono text-xs">
                    {getOrderSenderPhone(selectedOrderForAudit) || 'Not Provided'}
                  </strong>
                </div>
                <div className="flex justify-between items-center py-0.5">
                  <span className="text-muted-foreground font-medium">Transaction ID (TrxID):</span>
                  <div className="flex items-center gap-1.5">
                    <strong className="text-primary font-mono text-sm font-black bg-primary/8 px-2.5 py-0.5 rounded border border-primary/30 select-all">
                      {getOrderTrxId(selectedOrderForAudit) || 'No TrxID Provided'}
                    </strong>
                    {getOrderTrxId(selectedOrderForAudit) && (
                      <Button
                        type="button"
                        onClick={() => handleCopyText(getOrderTrxId(selectedOrderForAudit), `modal-trx-${selectedOrderForAudit.id}`)}
                        variant="ghost" size="icon-xs" aria-label="Copy Transaction ID"
                        title="Copy Transaction ID"
                      >
                        {copiedKey === `modal-trx-${selectedOrderForAudit.id}` ? (
                          <Check />
                        ) : (
                          <Copy />
                        )}
                      </Button>
                    )}
                  </div>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground font-medium">Payment Gateway:</span>
                  <strong className="text-foreground text-xs font-bold">{getOrderGatewayName(selectedOrderForAudit)}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground font-medium">Paid Amount:</span>
                  <strong className="text-success font-mono text-xs font-black">
                    ৳{(selectedOrderForAudit.paid_amount || selectedOrderForAudit.advance_amount || 0).toLocaleString()}
                  </strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground font-medium">Remaining Due:</span>
                  <strong className="text-foreground font-mono text-xs">
                    ৳{(selectedOrderForAudit.due_amount || 0).toLocaleString()}
                  </strong>
                </div>
              </div>

              {canEdit && (
                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">
                    Add Admin Audit / Verification Note:
                  </label>
                  <Textarea
                    rows={2}
                    value={auditNotes}
                    onChange={(e) => setAuditNotes(e.target.value)}
                    placeholder="e.g. Statement verified. TrxID matched with merchant portal records."
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                onClick={() => setSelectedOrderForAudit(null)}
                variant="outline" size="sm"
              >
                Close
              </Button>
              {selectedOrderForAudit.status === 'pending_for_advance' || selectedOrderForAudit.payment_status === 'advance_pending' ? (
                canEdit ? (
                  <Button
                    type="button"
                    onClick={() => handleVerifyOrderPayment(selectedOrderForAudit.id, 'approve', auditNotes)}
                    disabled={verifyingId === selectedOrderForAudit.id}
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
                  </Button>
                ) : null
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-success/8 text-success border border-success/30">
                  <CheckCircle2 className="w-4 h-4 text-success" />
                  <span>Payment Verified</span>
                </span>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
