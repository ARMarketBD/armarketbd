import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Truck,
  Package,
  Calendar,
  CreditCard,
  FileText,
  Copy,
  Check,
  RefreshCw,
  ShoppingBag,
  ExternalLink,
  MapPin,
  Store,
  Phone,
  User,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface OrderTrackingPageProps {
  orderId?: string;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
  onShowToast?: (msg: string) => void;
}

export const OrderTrackingPage: React.FC<OrderTrackingPageProps> = ({
  orderId: initialOrderId,
  onNavigatePage,
  onShowToast,
}) => {
  // Normalize order ID
  const cleanOrderId = (initialOrderId || '').trim() || '#AR10284759';
  const displayOrderId = cleanOrderId.startsWith('#AR')
    ? cleanOrderId
    : cleanOrderId.startsWith('AR')
    ? `#${cleanOrderId}`
    : `#AR${cleanOrderId.replace(/\D/g, '').slice(-8).padStart(8, '0')}`;

  const [order, setOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lastSynced, setLastSynced] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchLiveOrder = async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(displayOrderId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.order) {
          setOrder(data.order);
          setError(null);
          setLastSynced(new Date());
        } else {
          setError(data.error || 'Order record not found.');
        }
      } else {
        // Fallback or preview mock if freshly created in local dev
        setError('Order record is being processed.');
      }
    } catch (err: any) {
      console.warn('Live order fetch notice:', err);
    } finally {
      setLoading(false);
      if (isManual) setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLiveOrder();
    // Poll every 3 seconds for live status updates from Super Admin & Seller
    const interval = setInterval(() => {
      fetchLiveOrder();
    }, 3000);

    const handleSync = () => {
      fetchLiveOrder();
    };

    window.addEventListener('order-status-updated', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      clearInterval(interval);
      window.removeEventListener('order-status-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [displayOrderId]);

  const handleCopyId = () => {
    navigator.clipboard.writeText(displayOrderId);
    setCopied(true);
    if (onShowToast) onShowToast('Order ID copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  // Status mapping
  const currentStatus = String(order?.status || 'pending').toLowerCase();
  const getStatusStepIndex = (status: string) => {
    switch (status) {
      case 'confirmed':
        return 1;
      case 'processing':
      case 'packing':
      case 'import_processing':
      case 'awaiting_bangladesh_shipment':
        return 2;
      case 'ready_for_shipment':
      case 'ready_for_bangladesh_delivery':
      case 'shipped':
        return 3;
      case 'delivered':
      case 'completed':
        return 4;
      case 'cancelled':
        return -1;
      default:
        // pending
        return 0;
    }
  };

  const activeStep = getStatusStepIndex(currentStatus);

  // Status timeline dates
  const statusHistory = order?.status_history || {};
  const formatDate = (isoString?: string) => {
    if (!isoString) return null;
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatTime = (isoString?: string) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  const orderDateObj = order?.created_at ? new Date(order.created_at) : new Date();
  const orderedDateStr = formatDate(statusHistory.ordered_at || order?.created_at) || formatDate(orderDateObj.toISOString());
  const confirmedDateStr = formatDate(statusHistory.confirmed_at);
  const processingDateStr = formatDate(statusHistory.processing_at);
  const shippedDateStr = formatDate(statusHistory.shipped_at);
  const deliveredDateStr = formatDate(statusHistory.delivered_at);

  const steps = [
    {
      id: 'ordered',
      label: 'Ordered',
      description: 'Order placed by customer',
      date: orderedDateStr,
      time: formatTime(statusHistory.ordered_at || order?.created_at),
      isDone: activeStep >= 0,
      isCurrent: activeStep === 0,
    },
    {
      id: 'confirmed',
      label: 'Confirmed',
      description: 'Verified by Admin / IVR Call',
      date: confirmedDateStr || (activeStep >= 1 ? orderedDateStr : 'Pending'),
      time: formatTime(statusHistory.confirmed_at),
      isDone: activeStep >= 1,
      isCurrent: activeStep === 1,
    },
    {
      id: 'processing',
      label: 'Processing',
      description: 'Packaging & quality inspection',
      date: processingDateStr || (activeStep >= 2 ? orderedDateStr : 'Pending'),
      time: formatTime(statusHistory.processing_at),
      isDone: activeStep >= 2,
      isCurrent: activeStep === 2,
    },
    {
      id: 'shipped',
      label: 'Shipped',
      description: 'Handed over to courier express',
      date: shippedDateStr || (activeStep >= 3 ? orderedDateStr : 'Pending'),
      time: formatTime(statusHistory.shipped_at),
      isDone: activeStep >= 3,
      isCurrent: activeStep === 3,
    },
    {
      id: 'delivered',
      label: 'Delivered',
      description: 'Parcel safely delivered to doorstep',
      date: deliveredDateStr || (activeStep >= 4 ? orderedDateStr : 'Pending'),
      time: formatTime(statusHistory.delivered_at),
      isDone: activeStep >= 4,
      isCurrent: activeStep === 4,
    },
  ];

  const isRetail = (order?.order_segment === 'retail') || (!order?.requires_advance && !order?.advance_percent);
  const isDeliveredOrFull = order?.status === 'delivered' || order?.status === 'completed' || order?.payment_status === 'paid' || order?.payment_status === 'full_paid';
  const isAdvanceVerified = order?.payment_status === 'advance_verified' || order?.payment_status === 'full_verified' || Boolean(order?.payment_verified_at);
  const trackingTrxId = order?.transaction_id || order?.transactionId || order?.trx_id || order?.trxId || '';

  return (
    <div className="min-h-screen bg-[#F4F7F7] py-8 px-3 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Header & Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#008080]" />
            <span>Back to Marketplace</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchLiveOrder(true)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-600 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-all shadow-xs cursor-pointer"
              title="Refresh live status from database"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#008080] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync Live</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigatePage('customer-dashboard', '/customer-dashboard')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl transition-all shadow-sm cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>View Invoice</span>
            </button>
          </div>
        </div>

        {/* Live Tracking Hero Card */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 relative overflow-hidden">
          {/* Subtle Top Teal Accent Bar */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#008080] via-teal-500 to-emerald-400" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-100">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-teal-50 text-[#008080] border border-teal-200 mb-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Real-Time Tracking</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight font-display flex items-center gap-3">
                <span>Order</span>
                <span className="text-[#008080] font-mono">{displayOrderId}</span>
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="p-1.5 text-slate-400 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Copy Order ID"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Placed on {orderedDateStr} • Auto-synced with Super Admin Order Queue
              </p>
            </div>

            {/* Current Status Badge */}
            <div className="flex flex-col items-start md:items-end">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Current Status
              </span>
              <div className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#e6f7f5] text-[#008080] border border-teal-200 font-black text-base sm:text-lg tracking-wide uppercase font-display">
                <CheckCircle2 className="w-5 h-5 text-[#008080]" />
                <span>{currentStatus.replace(/_/g, ' ')}</span>
              </div>
              <span className="text-[10px] text-slate-400 font-medium mt-1">
                Last checked: {lastSynced.toLocaleTimeString()}
              </span>
            </div>
          </div>

          {/* Interactive 5-Step Order Timeline */}
          <div className="pt-8 pb-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-6 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#008080]" />
              <span>Real-Time Status Milestones (Live Admin Updates)</span>
            </h2>

            {/* Horizontal Timeline (Desktop) & Vertical (Mobile) */}
            <div className="relative">
              {/* Connecting Line Desktop */}
              <div className="hidden md:block absolute top-6 left-8 right-8 h-1 bg-slate-200 z-0">
                <div
                  className="h-full bg-[#008080] transition-all duration-700"
                  style={{
                    width: `${Math.min(100, Math.max(0, (activeStep / 4) * 100))}%`,
                  }}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-6 relative z-10">
                {steps.map((st, idx) => {
                  return (
                    <div
                      key={st.id}
                      className={`flex md:flex-col items-start md:items-center text-left md:text-center gap-3 md:gap-2 p-3 md:p-2 rounded-2xl transition-all ${
                        st.isCurrent
                          ? 'bg-teal-50/70 border border-teal-200 md:bg-transparent md:border-transparent'
                          : ''
                      }`}
                    >
                      {/* Milestone Icon */}
                      <div
                        className={`w-10 h-10 md:w-12 md:h-12 rounded-2xl flex items-center justify-center font-bold text-sm shrink-0 transition-all ${
                          st.isDone
                            ? 'bg-[#008080] text-white shadow-md ring-4 ring-teal-100'
                            : 'bg-white border-2 border-slate-300 text-slate-400'
                        }`}
                      >
                        {st.isDone ? (
                          <Check className="w-5 h-5 stroke-[3]" />
                        ) : (
                          <span>0{idx + 1}</span>
                        )}
                      </div>

                      {/* Milestone Labels */}
                      <div className="min-w-0 flex-1 md:flex-initial">
                        <div className="flex items-center gap-2 md:justify-center">
                          <h3
                            className={`text-sm md:text-base font-black tracking-tight ${
                              st.isDone ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {st.label}
                          </h3>
                        </div>

                        {/* Exact Live Date */}
                        <div className="mt-1">
                          {st.date && st.date !== 'Pending' ? (
                            <span className="inline-block text-xs font-bold text-[#008080] font-mono bg-[#e6f7f5] px-2 py-0.5 rounded-md">
                              {st.date}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400">
                              --
                            </span>
                          )}
                          {st.time && (
                            <span className="block text-[10px] text-slate-400 font-mono">
                              {st.time}
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-500 font-medium hidden md:block mt-1 leading-snug">
                          {st.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 2-Column Details Breakdown: Payment & Delivery */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Payment Information Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#008080]" />
                <span>Payment & Verification</span>
              </h3>
              <span
                className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                  isRetail
                    ? isDeliveredOrFull
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-100 text-amber-900 border border-amber-200'
                    : isDeliveredOrFull
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : isAdvanceVerified
                    ? 'bg-teal-100 text-teal-800 border border-teal-200'
                    : 'bg-amber-100 text-amber-900 border border-amber-200'
                }`}
              >
                {isRetail
                  ? isDeliveredOrFull
                    ? 'Paid'
                    : 'Cash on Delivery'
                  : isDeliveredOrFull
                  ? 'Full Paid'
                  : isAdvanceVerified
                  ? 'Paid Advance'
                  : 'Pending Advance'}
              </span>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Segment</span>
                <span className="font-bold text-slate-900 capitalize font-display">
                  {order?.order_segment || (isRetail ? 'Retail' : 'Wholesale / Import')}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-500">Payment Method</span>
                <strong className="font-bold text-slate-900">
                  {isRetail ? 'Cash on Delivery' : order?.payment_method || 'bKash Escrow Advance'}
                </strong>
              </div>

              {/* Transaction ID: Strictly Hidden for Retail */}
              {!isRetail && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Transaction ID (TrxID)</span>
                  <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 select-all">
                    {trackingTrxId || 'N/A'}
                  </span>
                </div>
              )}

              {/* Paid On Date: Dynamic Real-time Status */}
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Paid On</span>
                {isRetail ? (
                  isDeliveredOrFull ? (
                    <span className="font-bold text-emerald-700 font-mono">
                      {formatDate(order?.payment_verified_at || order?.created_at) || orderedDateStr}
                    </span>
                  ) : (
                    <span className="font-black text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      Unpaid
                    </span>
                  )
                ) : isDeliveredOrFull ? (
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 inline-flex items-center gap-1">
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Full Paid</span>
                  </span>
                ) : isAdvanceVerified ? (
                  <span className="font-bold text-teal-800 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200 inline-flex items-center gap-1">
                    <Check className="w-3 h-3 text-[#008080]" />
                    <span>Paid Advance</span>
                  </span>
                ) : (
                  <span className="font-black text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-300 inline-flex items-center gap-1 animate-pulse">
                    <Clock className="w-3 h-3 text-amber-600" />
                    <span>Pending Advance</span>
                  </span>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-between items-baseline">
                <span className="font-bold text-slate-900">Grand Total</span>
                <span className="text-lg font-black text-[#008080] font-mono">
                  ৳{(order?.total_amount || order?.grand_total || 0).toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Delivery & Recipient Information Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#008080]" />
                <span>Recipient & Delivery Address</span>
              </h3>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                Home / Office
              </span>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[#008080] shrink-0" />
                <strong className="font-bold text-slate-900 text-sm">
                  {order?.buyer_name || 'Customer'}
                </strong>
              </div>

              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="font-mono text-slate-800">
                  {order?.buyer_phone || '01XXXXXXXXX'}
                </span>
              </div>

              <div className="flex items-start gap-2 pt-1">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <p className="text-slate-800 font-medium leading-relaxed">
                  {order?.buyer_address || order?.delivery_address || 'Dhaka, Bangladesh'}
                  {order?.buyer_district && (
                    <span className="block text-slate-500 font-normal">
                      District: {order.buyer_district}
                    </span>
                  )}
                </p>
              </div>

              {order?.courier_dispatch?.tracking_id && (
                <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                  <div className="flex items-center justify-between text-emerald-900 font-bold text-[11px]">
                    <span className="flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-emerald-700" />
                      Courier Dispatched ({order.courier_dispatch.provider?.toUpperCase()})
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-emerald-700">Consignment Tracking ID:</span>
                    <span className="font-mono font-black text-emerald-950">
                      {order.courier_dispatch.tracking_id}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Ordered Items Summary */}
        {order?.items && order.items.length > 0 && (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-[#008080]" />
              <span>Order Items</span>
            </h3>

            <div className="divide-y divide-slate-100">
              {order.items.map((it: any, idx: number) => {
                const title = it.title || it.product?.title || 'Product Item';
                const qty = it.quantity || it.qty || 1;
                const price = it.price || 0;
                const total = qty * price;
                return (
                  <div key={idx} className="py-3 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{title}</p>
                      <p className="text-[11px] text-slate-400 font-medium">
                        Qty: {qty} × ৳{price.toLocaleString()}
                      </p>
                    </div>
                    <span className="font-black text-slate-900 font-mono shrink-0">
                      ৳{total.toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
