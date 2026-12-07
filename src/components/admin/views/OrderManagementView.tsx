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
  FileText,
  X,
  Radio,
} from 'lucide-react';
import { adminApi, OrderRecord } from '../../../services/adminApi';
import { courierService } from '../../../services/courierService';
import { PaginationControl } from '../../PaginationControl';
import { usePagination } from '../../../hooks/usePagination';
import { InvoiceView } from '../../InvoiceView';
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

interface OrderManagementViewProps {
  onShowToast: (msg: string) => void;
}

type FilterTabKey = 'all' | 'retail' | 'wholesale' | 'import' | 'delivered' | 'cancelled';

export const OrderManagementView: React.FC<OrderManagementViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'order-management', 'edit');
  const canExport = hasModuleActionPermission(user, 'order-management', 'export_csv');
  const canControlIvr = hasModuleActionPermission(user, 'confirmation-calls', 'edit') || canEdit;
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTabKey>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeFilter>({ startDate: '', endDate: '' });
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Active IVR Order Management Modal
  const [activeIvrOrder, setActiveIvrOrder] = useState<OrderRecord | null>(null);
  const [ivrActionLoading, setIvrActionLoading] = useState(false);

  // Active Invoice View Modal
  const [activeInvoiceOrder, setActiveInvoiceOrder] = useState<OrderRecord | null>(null);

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
    if (!orderId || !nextStatus) return;
    const cleanId = orderId.replace(/^#/, '');
    const targetOrder = orders.find(
      (o) => o.id === orderId || o.id === `#${cleanId}` || o.id.replace(/^#/, '') === cleanId
    );
    if (!targetOrder) return;

    setProcessingId(orderId);

    try {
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
      }

      const res = await adminApi.updateOrderStatus(targetOrder.id, nextStatus, courierDispatchData);
      if (res.success) {
        const updatedRecord = res.order;
        setOrders((prev) =>
          prev.map((o) => {
            const isMatch =
              o.id === orderId ||
              o.id === targetOrder.id ||
              o.id.replace(/^#/, '') === cleanId;
            if (!isMatch) return o;
            return updatedRecord
              ? { ...o, ...updatedRecord }
              : {
                  ...o,
                  status: nextStatus,
                  courier_dispatch: courierDispatchData,
                  updated_at: new Date().toISOString(),
                };
          })
        );

        // Real-time broadcast for seller and customer live sync
        window.dispatchEvent(
          new CustomEvent('order-status-updated', {
            detail: { orderId: targetOrder.id, nextStatus, timestamp: Date.now() },
          })
        );
        try {
          localStorage.setItem(
            'ar_last_order_sync',
            JSON.stringify({ orderId: targetOrder.id, nextStatus, timestamp: Date.now() })
          );
        } catch {}

        if (!courierTrigger.shouldTrigger) {
          onShowToast(`Order #${cleanId} status updated to ${nextStatus.replace(/_/g, ' ').toUpperCase()}`);
        }
      } else {
        onShowToast(res.error || 'Failed to update order status');
      }
    } catch (err: any) {
      console.error('Error in handleUpdateStatus:', err);
      onShowToast(err?.message || 'Failed to update order status');
    } finally {
      setProcessingId(null);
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

  // Date-filtered orders (used for CSV export and active range tab counts)
  const dateFilteredActionableOrders = actionableOrders.filter((o) =>
    isDateWithinRange(o.created_at, dateRange)
  );

  // Counts for tabs based on date filtered records
  const tabCounts = {
    all: dateFilteredActionableOrders.length,
    retail: dateFilteredActionableOrders.filter(isOrderRetail).length,
    wholesale: dateFilteredActionableOrders.filter(isOrderWholesale).length,
    import: dateFilteredActionableOrders.filter(isOrderImport).length,
    delivered: dateFilteredActionableOrders.filter((o) => o.status === 'delivered').length,
    cancelled: dateFilteredActionableOrders.filter((o) => o.status === 'cancelled').length,
  };

  const filtered = dateFilteredActionableOrders.filter((o) => {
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

  const ordersPagination = usePagination({
    totalItems: filtered.length,
    resetKey: [activeTab, statusFilter, searchQuery, dateRange.startDate, dateRange.endDate],
  });
  const paginatedOrders = ordersPagination.paginateItems(filtered);

  const formatOrderItemsSummary = (items: OrderRecord['items']): string => {
    if (!items || items.length === 0) return 'No items';
    return items
      .map((item) => {
        const parts: string[] = [`${item.title || 'Product'} (Qty: ${item.quantity || 1})`];
        const i = item as any;
        if (i.packaging_type === 'per_carton') {
          const totalPcs = Number(i.total_pieces || (item.quantity * Number(i.pieces_per_carton_snapshot || 1)));
          parts.push(`[${totalPcs} pcs]`);
        }
        if (i.selected_color) parts.push(`Color: ${i.selected_color}`);
        if (i.selected_size) parts.push(`Size: ${i.selected_size}`);
        if (i.selected_shipping_method && i.selected_shipping_method !== 'legacy') {
          parts.push(`Ship: ${i.selected_shipping_method.toUpperCase()}`);
        }
        return parts.join(' ');
      })
      .join(' | ');
  };

  // CSV Export strictly by All Data OR Date Filter only (ignoring active search & status filter)
  const handleExportOrdersCsv = () => {
    if (dateFilteredActionableOrders.length === 0) {
      onShowToast('No orders found in selected date range to export.');
      return;
    }

    const headers = [
      'Order ID',
      'Order Date',
      'Segment',
      'Buyer Name',
      'Customer ID',
      'Buyer Phone',
      'District',
      'Delivery Address',
      'Total Items',
      'Items Summary',
      'Total Amount (BDT)',
      'Paid Amount (BDT)',
      'Due Amount (BDT)',
      'Transaction ID',
      'Order Status',
      'Payment Status',
      'IVR Status',
      'Courier Provider',
      'Tracking ID',
      'Courier Status',
    ];

    const rows = dateFilteredActionableOrders.map((ord) => {
      const isImport = isOrderImport(ord);
      const isWholesale = !isImport && isOrderWholesale(ord);
      const segment = isImport ? 'Import' : isWholesale ? 'Wholesale' : 'Retail';
      const totalItemsCount = ord.items?.reduce((sum, i) => sum + (i.quantity || 1), 0) || 0;

      return [
        ord.id,
        new Date(ord.created_at).toLocaleString('en-GB'),
        segment,
        ord.buyer_name,
        ord.buyer_customer_id || 'N/A',
        ord.buyer_phone || '',
        ord.buyer_district || 'Dhaka',
        ord.buyer_address || 'Not specified',
        totalItemsCount,
        formatOrderItemsSummary(ord.items),
        ord.total_amount,
        ord.paid_amount || ord.advance_amount || 0,
        ord.due_amount || 0,
        ord.transaction_id || 'N/A',
        ord.status,
        ord.payment_status || 'pending',
        ord.ivr_status || 'N/A',
        ord.courier_dispatch?.provider || 'N/A',
        ord.courier_dispatch?.tracking_id || 'N/A',
        ord.courier_dispatch?.courier_status || 'pending',
      ];
    });

    const filename = generateExportFileName('orders', dateRange);
    const csvContent = buildCsvContent(headers, rows);
    triggerCsvDownload(filename, csvContent);
    onShowToast(`Exported ${dateFilteredActionableOrders.length} orders to CSV.`);
  };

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

        <div className="flex items-center gap-2.5 flex-wrap w-full md:w-auto justify-end">
          <DateFilterExportBar
            dateRange={dateRange}
            onApplyDateRange={setDateRange}
            onResetDateRange={() => setDateRange({ startDate: '', endDate: '' })}
            onExportCsv={handleExportOrdersCsv}
            filteredCount={dateFilteredActionableOrders.length}
            totalAvailableCount={actionableOrders.length}
            sectionName="Orders"
            canExport={canExport}
          />

          <div className="relative flex-1 md:w-72">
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
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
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
                <th className="py-3 px-4">Courier Status</th>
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
                paginatedOrders.map((ord) => {
                  const isImport = isOrderImport(ord) || activeTab === 'import';
                  const isWholesale = !isImport && (isOrderWholesale(ord) || activeTab === 'wholesale');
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
                        {ord.customer_level_summary && (
                          <div className="mt-1 inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded-lg bg-teal-50/80 border border-teal-200/80 text-[10px]">
                            <span className="font-bold text-[#008080]">
                              {ord.customer_level_summary.level_label}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600 font-medium">
                              {ord.customer_level_summary.completed_orders} Orders
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-bold text-slate-800">
                              ৳{Math.round(ord.customer_level_summary.total_purchase).toLocaleString()}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-slate-600 max-w-xs">
                        <div className="space-y-1.5">
                          {ord.items.map((item, idx) => {
                            const i = item as any;
                            const imgUrl = i.image || i.image_url || i.thumbnail || i.product?.image || '';
                            return (
                              <div key={idx} className="flex items-center gap-2">
                                {imgUrl ? (
                                  <img
                                    src={imgUrl}
                                    alt={i.title}
                                    referrerPolicy="no-referrer"
                                    className="w-8 h-8 object-cover rounded-lg border border-slate-200 shrink-0 bg-slate-50"
                                    onError={(e) => {
                                      (e.target as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-lg border border-teal-200 bg-teal-50 text-[#008080] font-black text-[10px] flex items-center justify-center shrink-0 uppercase">
                                    {(i.title || 'P').slice(0, 2)}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="font-medium text-slate-900 truncate text-xs">
                                    {i.title}
                                  </div>
                                  <div className="text-[10px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-[#008080]">
                                      Qty: {i.quantity}
                                      {i.packaging_type === 'per_carton'
                                        ? ` cartons (${Number(i.total_pieces || i.quantity * Number(i.pieces_per_carton_snapshot || 1))} pcs)`
                                        : ''}
                                    </span>
                                    {i.selected_shipping_method && i.selected_shipping_method !== 'legacy' && (
                                      <span className="font-semibold text-teal-700">
                                        · {i.selected_shipping_method === 'air' ? 'Air' : 'Sea'}
                                      </span>
                                    )}
                                    {i.selected_color && <span>· {i.selected_color}</span>}
                                    {i.selected_size && <span>· {i.selected_size}</span>}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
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
                                : ord.status === 'shipped'
                                ? 'bg-purple-100 text-purple-700 border border-purple-200'
                                : ord.status === 'awaiting_bangladesh_shipment'
                                ? 'bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold'
                                : ord.status === 'import_processing'
                                ? 'bg-sky-100 text-sky-800 border border-sky-300 font-bold'
                                : ord.status === 'confirmed'
                                ? 'bg-blue-100 text-blue-700 border border-blue-200 font-bold'
                                : ord.status === 'packing'
                                ? 'bg-amber-100 text-amber-800 border border-amber-300 font-bold'
                                : ord.status === 'cancelled'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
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
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* View Invoice Button */}
                          <button
                            type="button"
                            onClick={() => setActiveInvoiceOrder(ord)}
                            className="px-2.5 py-1 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                            title="View Full Invoice"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#008080]" />
                            <span>Invoice</span>
                          </button>

                          {/* Status Dropdown */}
                          {canEdit && (
                            <select
                              value={ord.status}
                              disabled={processingId === ord.id}
                              onChange={(e) => handleUpdateStatus(ord.id, e.target.value as any)}
                              className="px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white font-medium cursor-pointer focus:outline-none focus:border-[#008080] disabled:opacity-60"
                            >
                              {isImport ? (
                                <>
                                  <option value="confirmed">Confirmed</option>
                                  <option value="import_processing">Import Processing</option>
                                  <option value="packing">Packing</option>
                                  <option value="awaiting_bangladesh_shipment">Awaiting Bangladesh Shipment</option>
                                  <option value="ready_for_bangladesh_delivery">Ready for Bangladesh Delivery</option>
                                  <option value="shipped">Shipped</option>
                                  <option value="delivered">Delivered</option>
                                  <option value="cancelled">Cancelled</option>
                                </>
                              ) : isWholesale ? (
                                /* Wholesaler Order Action Dropdown: Strictly relevant wholesale sequence */
                                <>
                                  <option value="confirmed">Confirmed</option>
                                  <option value="packing">Packing</option>
                                  <option value="ready_for_shipment">Ready For Shipment</option>
                                  <option value="shipped">Shipped</option>
                                  <option value="delivered">Delivered</option>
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
                          )}

                          {/* Manual Override Button: Send To Courier Now */}
                          {canEdit && (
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
          page={ordersPagination.page}
          pageSize={ordersPagination.pageSize}
          totalItems={filtered.length}
          totalPages={ordersPagination.totalPages}
          itemLabel="orders"
          onPageChange={ordersPagination.setPage}
          onPageSizeChange={ordersPagination.setPageSize}
        />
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
                  {activeIvrOrder.customer_level_summary && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-full bg-teal-50 text-[#008080] border border-teal-200 font-bold">
                        Level: {activeIvrOrder.customer_level_summary.level_label}
                      </span>
                      <span className="text-slate-600 font-medium">
                        Completed Orders: <strong>{activeIvrOrder.customer_level_summary.completed_orders}</strong>
                      </span>
                      <span className="text-slate-600 font-medium">
                        Total Purchase: <strong>৳{Math.round(activeIvrOrder.customer_level_summary.total_purchase).toLocaleString()}</strong>
                      </span>
                    </div>
                  )}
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

              {canControlIvr && (
                <>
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
                </>
              )}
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

      {/* FULL INVOICE VIEW MODAL */}
      {activeInvoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto">
          <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh]">
            <div className="p-4 bg-[#008080] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-white/10 rounded-xl">
                  <FileText className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Official Order Invoice</h3>
                  <p className="text-[11px] text-teal-100 font-mono">
                    Order #{activeInvoiceOrder.id} · Customer: {activeInvoiceOrder.buyer_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveInvoiceOrder(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-2 sm:p-4 overflow-y-auto flex-1 bg-slate-100">
              <InvoiceView
                order={activeInvoiceOrder}
                onNavigatePage={(pageId) => {
                  if (pageId === 'shop') setActiveInvoiceOrder(null);
                }}
                isSellerView={false}
              />
            </div>
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <span className="text-[11px] text-slate-500 font-mono">
                Admin Invoice Preview · All Seller & Customer Details Included
              </span>
              <button
                type="button"
                onClick={() => setActiveInvoiceOrder(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-xs cursor-pointer transition-colors"
              >
                Close Invoice
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
