import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  ShoppingCart,
  Search,
  RefreshCw,
  Send,
  Globe,
  Package,
  CheckCircle2,
  Clock,
  XCircle,
  PhoneCall,
  Store,
  Layers,
  Filter,
  AlertTriangle,
  PhoneOutgoing,
  PhoneForwarded,
  Zap,
  X,
  Radio,
  Sliders,
} from 'lucide-react';
import { adminApi, OrderRecord } from '../../../services/adminApi';
import { courierService } from '../../../services/courierService';

interface OrderManagementViewProps {
  onShowToast: (msg: string) => void;
}

type FilterTabKey = 'all' | 'retail' | 'wholesale' | 'import' | 'delivered' | 'cancelled';

export const OrderManagementView: React.FC<OrderManagementViewProps> = ({ onShowToast }) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTabKey>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Active IVR Order Management Modal
  const [activeIvrOrder, setActiveIvrOrder] = useState<OrderRecord | null>(null);
  const [ivrActionLoading, setIvrActionLoading] = useState(false);

  const loadOrders = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await adminApi.getOrders();
      if (res.success && res.orders) {
        setOrders(res.orders);
      }
    } catch {
      if (showSpinner) onShowToast('Failed to load orders');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders(true);

    // Real-time synchronization: poll every 3 seconds for instant seller & courier updates
    const pollInterval = setInterval(() => {
      loadOrders(false);
    }, 3000);

    const handleSync = () => {
      loadOrders(false);
    };

    window.addEventListener('order-status-updated', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener('order-status-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const handleUpdateStatus = async (orderId: string, nextStatus: OrderRecord['status']) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;

    // Check Courier API Trigger conditions
    const courierTrigger = courierService.shouldTriggerCourier(targetOrder, nextStatus);
    const courierConfig = courierService.getSettings();

    let courierDispatchData = targetOrder.courier_dispatch;

    if (courierTrigger.shouldTrigger) {
      if (courierConfig.is_enabled) {
        // Automatic Courier API Dispatch
        const dispatchRes = await courierService.dispatchOrder(targetOrder);
        if (dispatchRes.success && dispatchRes.tracking_id) {
          courierDispatchData = {
            provider: dispatchRes.provider,
            tracking_id: dispatchRes.tracking_id,
            consignment_id: dispatchRes.consignment_id,
            dispatched_at: new Date().toISOString(),
            courier_status: 'in_transit',
            pickup_requested: true,
            raw_payload: dispatchRes.payload,
            last_sync_at: new Date().toISOString(),
          };
          onShowToast(
            `⚡ Courier API Activated! Dispatched to ${dispatchRes.provider.toUpperCase()} (Tracking: ${dispatchRes.tracking_id})`
          );
        }
      } else {
        onShowToast(
          `Status changed to "${nextStatus.replace(/_/g, ' ')}", but Courier API is OFF. Turn ON in Manage Courier to auto-dispatch.`
        );
      }
    } else if (nextStatus === 'delivered') {
      onShowToast(`Order ${orderId} delivered! Auto-mapped to completed status.`);
    }

    const res = await adminApi.updateOrderStatus(orderId, nextStatus);
    if (res.success) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: nextStatus,
                courier_dispatch: courierDispatchData,
              }
            : o
        )
      );

      // Real-time broadcast for seller and customer live sync
      window.dispatchEvent(
        new CustomEvent('order-status-updated', {
          detail: { orderId, nextStatus, timestamp: Date.now() },
        })
      );
      try {
        localStorage.setItem(
          'ar_last_order_sync',
          JSON.stringify({ orderId, nextStatus, timestamp: Date.now() })
        );
      } catch {}

      if (!courierTrigger.shouldTrigger) {
        onShowToast(`Order ${orderId} marked as ${nextStatus.replace(/_/g, ' ').toUpperCase()}`);
      }
    } else {
      onShowToast(res.error || 'Failed to update order status');
    }
  };

  // Manual Override: "Send To Courier Now"
  const handleManualSendToCourier = async (order: OrderRecord) => {
    setProcessingId(order.id);
    try {
      const dispatchRes = await courierService.dispatchOrder(order, true);
      if (dispatchRes.success && dispatchRes.tracking_id) {
        const updatedDispatch = {
          provider: dispatchRes.provider,
          tracking_id: dispatchRes.tracking_id,
          consignment_id: dispatchRes.consignment_id,
          dispatched_at: new Date().toISOString(),
          courier_status: 'in_transit' as const,
          pickup_requested: true,
          raw_payload: dispatchRes.payload,
          last_sync_at: new Date().toISOString(),
        };

        await adminApi.updateOrderStatus(order.id, 'shipped');

        setOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  status: 'shipped',
                  courier_dispatch: updatedDispatch,
                }
              : o
          )
        );

        window.dispatchEvent(
          new CustomEvent('order-status-updated', {
            detail: { orderId: order.id, nextStatus: 'shipped', timestamp: Date.now() },
          })
        );
        try {
          localStorage.setItem(
            'ar_last_order_sync',
            JSON.stringify({ orderId: order.id, nextStatus: 'shipped', timestamp: Date.now() })
          );
        } catch {}

        onShowToast(
          `Manual Push: Dispatched to ${dispatchRes.provider.toUpperCase()}! Tracking ID: ${dispatchRes.tracking_id}`
        );
      } else {
        onShowToast(dispatchRes.message || 'Failed to dispatch to courier');
      }
    } catch {
      onShowToast('Network error during courier dispatch');
    } finally {
      setProcessingId(null);
    }
  };

  // Trigger Outbound IVR Call for Order
  const handleDispatchOrderIvrCall = async (orderId: string, phone?: string) => {
    setIvrActionLoading(true);
    try {
      const res = await adminApi.dispatchIvrCall(orderId, phone);
      if (res.success) {
        onShowToast(`⚡ IVR Call Dispatched to ${phone || 'customer'}! Status: Calling...`);
        // Refresh local order state
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  ivr_status: 'calling',
                  ivr_attempts: (o.ivr_attempts || 0) + 1,
                  ivr_notes: `Outbound IVR call dispatched. Awaiting response.`,
                }
              : o
          )
        );
        if (activeIvrOrder && activeIvrOrder.id === orderId) {
          setActiveIvrOrder((prev) =>
            prev
              ? {
                  ...prev,
                  ivr_status: 'calling',
                  ivr_attempts: (prev.ivr_attempts || 0) + 1,
                  ivr_notes: `Outbound IVR call dispatched. Awaiting response.`,
                }
              : null
          );
        }
      } else {
        onShowToast(res.error || 'Failed to dispatch IVR call');
      }
    } catch {
      onShowToast('Network error during IVR call dispatch');
    } finally {
      setIvrActionLoading(false);
    }
  };

  // Simulate IVR Keypress Response (Key 1: Confirm, Key 2: Cancel, etc.)
  const handleSimulateKeypress = async (
    orderId: string,
    key: '1' | '2' | '9' | 'unanswered' | 'busy'
  ) => {
    setIvrActionLoading(true);
    try {
      const res = await adminApi.simulateIvrKeypress(orderId, key);
      if (res.success && res.order) {
        const updated = res.order;
        setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        if (activeIvrOrder && activeIvrOrder.id === orderId) {
          setActiveIvrOrder(updated);
        }
        if (key === '1') {
          onShowToast(`✅ DTMF Key 1: Order #${orderId} Confirmed via IVR!`);
        } else if (key === '2') {
          onShowToast(`❌ DTMF Key 2: Order #${orderId} Cancelled via IVR.`);
        } else if (key === '9') {
          onShowToast(`📞 DTMF Key 9: Transferred to Support Extension.`);
        } else {
          onShowToast(`⚠️ Call ${key}: Auto-retry scheduled.`);
        }
      } else {
        onShowToast(res.error || 'Failed to simulate keypress');
      }
    } catch {
      onShowToast('Network error simulating IVR keypress');
    } finally {
      setIvrActionLoading(false);
    }
  };

  const isOrderRetail = (ord: OrderRecord) => {
    if (ord.order_segment === 'retail') return true;
    if (ord.order_segment === 'wholesale' || ord.order_segment === 'import') return false;
    return !ord.items?.some(
      (i: any) => i.segment === 'wholesale' || i.segment === 'import' || i.originCountry
    );
  };

  const isOrderWholesale = (ord: OrderRecord) => {
    if (ord.order_segment === 'wholesale') return true;
    return Boolean(ord.items?.some((i: any) => i.segment === 'wholesale'));
  };

  const isOrderImport = (ord: OrderRecord) => {
    if (ord.order_segment === 'import') return true;
    return Boolean(ord.items?.some((i: any) => i.segment === 'import' || i.originCountry));
  };

  const isOrderActionableInManagement = (ord: OrderRecord) => {
    // Orders in pending, pending_for_advance, advance_pending, or paid_advance
    // are handled in Advance Payment Orders & Confirmation Calls until Confirmed
    const unconfirmedStatuses = ['pending', 'pending_for_advance', 'advance_pending', 'paid_advance'];
    return !unconfirmedStatuses.includes(ord.status);
  };

  const actionableOrders = orders.filter(isOrderActionableInManagement);

  // Counts for tabs
  const tabCounts = {
    all: actionableOrders.length,
    retail: actionableOrders.filter(isOrderRetail).length,
    wholesale: actionableOrders.filter(isOrderWholesale).length,
    import: actionableOrders.filter(isOrderImport).length,
    delivered: actionableOrders.filter((o) => o.status === 'delivered').length,
    cancelled: actionableOrders.filter((o) => o.status === 'cancelled').length,
  };

  const filtered = actionableOrders.filter((o) => {
    // Tab Filter
    if (activeTab === 'retail' && !isOrderRetail(o)) return false;
    if (activeTab === 'wholesale' && !isOrderWholesale(o)) return false;
    if (activeTab === 'import' && !isOrderImport(o)) return false;
    if (activeTab === 'delivered' && o.status !== 'delivered') return false;
    if (activeTab === 'cancelled' && o.status !== 'cancelled') return false;

    // Optional Dropdown status filter (if not 'all')
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;

    // Search query match (Order ID, buyer name, customer ID, or tracking)
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    return (
      o.id.toLowerCase().includes(q) ||
      (o.buyer_name && o.buyer_name.toLowerCase().includes(q)) ||
      (o.buyer_customer_id && o.buyer_customer_id.toLowerCase().includes(q)) ||
      (o.buyer_phone && o.buyer_phone.includes(q)) ||
      (o.courier_dispatch?.tracking_id &&
        o.courier_dispatch.tracking_id.toLowerCase().includes(q))
    );
  });

  const filterTabs: { key: FilterTabKey; label: string; count: number }[] = [
    { key: 'all', label: 'All Orders', count: tabCounts.all },
    { key: 'retail', label: 'Retailer', count: tabCounts.retail },
    { key: 'wholesale', label: 'Wholesaler', count: tabCounts.wholesale },
    { key: 'import', label: 'Importer', count: tabCounts.import },
    { key: 'delivered', label: 'Delivered', count: tabCounts.delivered },
    { key: 'cancelled', label: 'Cancelled', count: tabCounts.cancelled },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Header & Search Input Bar */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-[#008080]" />
            Order Management
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Monitor distribution, IVR statuses, and fulfillments.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Order ID or Name..."
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-teal-500/10 bg-slate-50/50 hover:bg-white transition-all font-medium placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                ✕
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => loadOrders(true)}
            className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
            title="Refresh Order List"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* 2. Order Type & Status Navigation Tabs */}
      <div className="bg-white rounded-2xl p-2 border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {filterTabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#008080] text-white shadow-sm shadow-teal-700/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/70 text-slate-600 group-hover:bg-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Order ID & Total</th>
                <th className="py-3 px-4">Buyer & Destination</th>
                <th className="py-3 px-4">Purchased Items</th>
                <th className="py-3 px-4">Type & Status</th>
                <th className="py-3 px-4">Courier & IVR</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                    <ShoppingBag className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No orders found matching the selected tab or search criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => {
                  const isImport = isOrderImport(ord);
                  const isWholesale = isOrderWholesale(ord);
                  const isRetail = !isImport && !isWholesale;
                  const isDispatched = Boolean(ord.courier_dispatch?.tracking_id);

                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <div className="text-slate-900">{ord.id}</div>
                        <div className="text-[11px] font-sans font-extrabold text-[#008080]">
                          ৳{ord.total_amount.toLocaleString()}
                        </div>
                        {(ord.paid_amount || ord.advance_amount) ? (
                          <div className="text-[10px] font-sans font-bold text-emerald-700">
                            Paid: ৳{(ord.paid_amount || ord.advance_amount || 0).toLocaleString()}{' '}
                            {ord.transaction_id ? `(${ord.transaction_id})` : ''}
                          </div>
                        ) : null}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-800">{ord.buyer_name}</span>
                          {ord.buyer_customer_id && (
                            <span className="text-[9px] font-mono font-extrabold px-1.5 py-0.2 rounded bg-slate-900 text-teal-300">
                              {ord.buyer_customer_id}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {ord.buyer_district || 'Dhaka'} {ord.buyer_phone ? `· ${ord.buyer_phone}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-slate-600 max-w-xs">
                        <div className="space-y-0.5">
                          {ord.items.map((i, idx) => (
                            <div key={idx} className="flex items-center gap-1.5 flex-wrap truncate">
                              <span className="font-medium text-slate-800">{i.title} (x{i.quantity})</span>
                              {i.shop_id && (
                                <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-slate-100 text-slate-600">
                                  {i.shop_id}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              ord.status === 'manual_review_needed'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300 font-black animate-pulse'
                                : ord.status === 'ready_for_shipment' || ord.status === 'ready_for_bangladesh_delivery'
                                ? 'bg-teal-100 text-[#008080] border border-teal-300 font-black animate-pulse'
                                : ord.status === 'completed' || ord.status === 'delivered'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : ord.status === 'shipped' || ord.status === 'processing'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : ord.status === 'cancelled'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {ord.status.replace(/_/g, ' ').toUpperCase()}
                          </span>

                          {/* Segment Badge */}
                          {isImport && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded">
                              <Globe className="w-2.5 h-2.5" />
                              Importer
                            </span>
                          )}
                          {isWholesale && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded">
                              <Store className="w-2.5 h-2.5" />
                              Wholesaler
                            </span>
                          )}
                          {isRetail && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                              <Package className="w-2.5 h-2.5" />
                              Retailer
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          {/* Courier status */}
                          {isDispatched ? (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-[#008080] font-mono text-[10px] font-bold">
                                <span>{ord.courier_dispatch?.provider?.toUpperCase()}:</span>
                                <span>{ord.courier_dispatch?.tracking_id}</span>
                              </span>
                              <div className="text-[9px] text-slate-400">
                                Courier: <strong className="capitalize text-slate-700">{ord.courier_dispatch?.courier_status}</strong>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic block">
                              Courier: Not Dispatched
                            </span>
                          )}

                          {/* IVR Verification Status Badge */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {ord.ivr_status === 'manual_review_needed' ? (
                              <span className="inline-flex items-center gap-1 text-[9px] font-black text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded animate-pulse">
                                <AlertTriangle className="w-2.5 h-2.5 text-amber-700" />
                                <span>IVR: Manual Review</span>
                              </span>
                            ) : ord.ivr_status === 'confirmed' ? (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                <span>IVR: Confirmed (1)</span>
                              </span>
                            ) : ord.ivr_status === 'cancelled' ? (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                                <XCircle className="w-2.5 h-2.5 text-rose-600" />
                                <span>IVR: Cancelled (2)</span>
                              </span>
                            ) : ord.ivr_status === 'calling' ? (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded animate-pulse">
                                <PhoneCall className="w-2.5 h-2.5" />
                                <span>IVR: Calling...</span>
                              </span>
                            ) : ord.ivr_status === 'unanswered' || ord.ivr_status === 'busy' ? (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                <Clock className="w-2.5 h-2.5" />
                                <span>Retry {ord.ivr_attempts || 1}/3</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[9px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                <PhoneCall className="w-2.5 h-2.5 text-[#008080]" />
                                <span>IVR: Ready</span>
                              </span>
                            )}

                            {/* Manage IVR Action Link */}
                            <button
                              type="button"
                              onClick={() => setActiveIvrOrder(ord)}
                              className="text-[10px] text-[#008080] hover:text-[#006666] font-bold hover:underline cursor-pointer ml-1"
                              title="Inspect and control IVR calls"
                            >
                              Manage IVR
                            </button>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* Status Dropdown */}
                          <select
                            value={ord.status}
                            onChange={(e) => handleUpdateStatus(ord.id, e.target.value as any)}
                            className="px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white font-medium cursor-pointer focus:outline-none focus:border-[#008080]"
                          >
                            {isImport ? (
                              <>
                                <option value="pending">Pending</option>
                                <option value="confirmed">Confirmed</option>
                                <option value="manual_review_needed">⚠️ Manual Review Needed</option>
                                <option value="import_processing">Import Processing</option>
                                <option value="awaiting_bangladesh_shipment">Awaiting BD Shipment</option>
                                <option value="packing">Packing</option>
                                <option value="ready_for_bangladesh_delivery">⚡ Ready For BD Delivery</option>
                                <option value="shipped">Shipped</option>
                                <option value="delivered">Delivered</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                              </>
                            ) : isWholesale ? (
                              <>
                                <option value="pending">Pending</option>
                                <option value="confirmed">Confirmed</option>
                                <option value="manual_review_needed">⚠️ Manual Review Needed</option>
                                <option value="processing">Processing</option>
                                <option value="packing">Packing</option>
                                <option value="ready_for_shipment">⚡ Ready For Shipment</option>
                                <option value="shipped">Shipped</option>
                                <option value="delivered">Delivered</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                              </>
                            ) : (
                              /* Retail Order Action Dropdown: Strictly relevant statuses only */
                              <>
                                {ord.status === 'pending' && <option value="pending">Pending</option>}
                                <option value="confirmed">Confirmed</option>
                                <option value="packing">Packing</option>
                                <option value="ready_for_shipment">Ready For Shipment</option>
                                <option value="shipped">Shipped</option>
                                <option value="delivered">Delivered</option>
                                <option value="cancelled">Cancelled</option>
                              </>
                            )}
                          </select>

                          {/* Manual Override Button: Send To Courier Now */}
                          <button
                            type="button"
                            onClick={() => handleManualSendToCourier(ord)}
                            disabled={processingId === ord.id}
                            className="px-2.5 py-1 text-xs font-bold bg-[#008080] hover:bg-[#006666] text-white rounded-lg transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            title="Manually dispatch to courier immediately"
                          >
                            {processingId === ord.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>{isDispatched ? 'Re-send' : 'Send To Courier'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ORDER IVR VERIFICATION & KEYPRESS MODAL */}
      {activeIvrOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-teal-50 text-[#008080] border border-teal-200">
                  <PhoneForwarded className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    IVR Call Verification Controller
                  </h3>
                  <p className="text-xs text-slate-500">
                    Order #{activeIvrOrder.id} · Customer: {activeIvrOrder.buyer_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveIvrOrder(null)}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Call Details Card */}
              <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">IVR Verification State:</span>
                  <span
                    className={`font-mono font-bold text-[11px] px-2.5 py-0.5 rounded-full ${
                      activeIvrOrder.ivr_status === 'manual_review_needed'
                        ? 'bg-amber-100 text-amber-900 border border-amber-300 font-black animate-pulse'
                        : activeIvrOrder.ivr_status === 'confirmed'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-black'
                        : activeIvrOrder.ivr_status === 'cancelled'
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : activeIvrOrder.ivr_status === 'calling'
                        ? 'bg-blue-100 text-blue-800 border border-blue-300 animate-pulse'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {(activeIvrOrder.ivr_status || 'READY').replace(/_/g, ' ').toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-600">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Recipient Phone</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {activeIvrOrder.buyer_phone || '+880 1711-234567'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Call Attempts</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {activeIvrOrder.ivr_attempts || 0} / 3 Attempts
                    </span>
                  </div>
                  {activeIvrOrder.ivr_last_call && (
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Last Call Sent</span>
                      <span className="font-mono text-slate-700">
                        {new Date(activeIvrOrder.ivr_last_call).toLocaleTimeString()}
                      </span>
                    </div>
                  )}
                  {activeIvrOrder.ivr_next_retry && (
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Next Auto-Retry</span>
                      <span className="font-mono text-amber-700 font-bold">
                        {new Date(activeIvrOrder.ivr_next_retry).toLocaleTimeString()}
                      </span>
                    </div>
                  )}
                </div>

                {activeIvrOrder.ivr_notes && (
                  <div className="p-2.5 bg-white rounded-xl border border-slate-200 text-[11px] text-slate-700 font-medium">
                    <span className="font-bold text-slate-900 block mb-0.5 text-[10px] uppercase tracking-wider">
                      Gateway Log / Notes:
                    </span>
                    {activeIvrOrder.ivr_notes}
                  </div>
                )}

                {activeIvrOrder.cancellation_reason && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 text-[11px] text-rose-800 rounded-xl font-medium">
                    <span className="font-bold text-rose-900 block mb-0.5">Cancellation Reason:</span>
                    {activeIvrOrder.cancellation_reason}
                  </div>
                )}
              </div>

              {/* Action 1: Dispatch Outbound Call */}
              <div className="space-y-2">
                <span className="font-bold text-slate-800 block text-xs">
                  1. Dispatch Outbound Call via PBX Trunk:
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleDispatchOrderIvrCall(activeIvrOrder.id, activeIvrOrder.buyer_phone)
                  }
                  disabled={ivrActionLoading}
                  className="w-full py-2.5 px-4 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 transition-all"
                >
                  {ivrActionLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <PhoneOutgoing className="w-4 h-4" />
                  )}
                  <span>Dispatch Outbound IVR Call to {activeIvrOrder.buyer_phone || 'Customer'}</span>
                </button>
              </div>

              {/* Action 2: Simulate Keypress / Webhook Callback */}
              <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-950 flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-amber-700" />
                    2. Webhook Callback & DTMF Keypress Simulator:
                  </span>
                  <span className="text-[10px] text-amber-800 font-semibold">
                    Test Live Verification
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSimulateKeypress(activeIvrOrder.id, '1')}
                    disabled={ivrActionLoading}
                    className="p-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-center text-xs cursor-pointer disabled:opacity-50 transition-colors shadow-2xs flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Press 1: Confirm Order</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSimulateKeypress(activeIvrOrder.id, '2')}
                    disabled={ivrActionLoading}
                    className="p-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-center text-xs cursor-pointer disabled:opacity-50 transition-colors shadow-2xs flex items-center justify-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Press 2: Cancel Order</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSimulateKeypress(activeIvrOrder.id, '9')}
                    disabled={ivrActionLoading}
                    className="p-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-center text-xs cursor-pointer disabled:opacity-50 transition-colors shadow-2xs flex items-center justify-center gap-1.5"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Press 9: Transfer Support</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSimulateKeypress(activeIvrOrder.id, 'unanswered')}
                    disabled={ivrActionLoading}
                    className="p-2.5 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded-xl text-center text-xs cursor-pointer disabled:opacity-50 transition-colors shadow-2xs flex items-center justify-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>No Answer / Auto-Retry</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-mono">
                Order Status: <strong className="text-slate-800 uppercase">{activeIvrOrder.status}</strong>
              </span>
              <button
                type="button"
                onClick={() => setActiveIvrOrder(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-xl text-xs cursor-pointer transition-colors"
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
