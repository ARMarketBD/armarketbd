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
  Store,
  Layers,
  Filter,
  AlertTriangle,
  Zap,
  FileText,
  X,
} from 'lucide-react';
import { adminApi, OrderRecord } from '../../../services/adminApi';
import { courierApi } from '../../../services/courierApi';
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
import { Input } from '../../ui/input';
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

interface OrderManagementViewProps {
  onShowToast: (msg: string) => void;
}

/** Older orders may hold a tracking number that was generated for testing and means nothing to a courier. */
const isRealCourierShipment = (order: OrderRecord) => order.courier_dispatch?.provider === 'paperfly';

type FilterTabKey = 'all' | 'retail' | 'wholesale' | 'import' | 'delivered' | 'cancelled';

export const OrderManagementView: React.FC<OrderManagementViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'order-management', 'edit');
  const canExport = hasModuleActionPermission(user, 'order-management', 'export_csv');
  const canSendCourier = hasModuleActionPermission(user, 'manage-courier', 'edit');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTabKey>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeFilter>({ startDate: '', endDate: '' });
  const [processingId, setProcessingId] = useState<string | null>(null);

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
      const res = await adminApi.updateOrderStatus(targetOrder.id, nextStatus);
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

        onShowToast(`Order #${cleanId} status updated to ${nextStatus.replace(/_/g, ' ').toUpperCase()}`);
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

  const handleSendToCourier = async (order: OrderRecord) => {
    setProcessingId(order.id);
    try {
      await courierApi.sendOrder(order.id);
      onShowToast(`Order ${order.id} is being sent to the courier. Follow it in Manage Courier.`);
      await loadOrders();
    } catch (err: any) {
      onShowToast(err?.message || 'Could not send the order to the courier.');
    } finally {
      setProcessingId(null);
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
        (isRealCourierShipment(ord) && ord.courier_dispatch?.provider) || 'N/A',
        (isRealCourierShipment(ord) && ord.courier_dispatch?.tracking_id) || 'N/A',
        (isRealCourierShipment(ord) && ord.courier_dispatch?.courier_status) || 'not sent',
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
      <div className="bg-card rounded-2xl p-5 border border-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-primary" />
            Order Management
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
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
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Order ID or Name..."
              className="pl-9"
            />
            {searchQuery && (
              <Button
                type="button"
                onClick={() => setSearchQuery('')}
                variant="ghost" size="sm" className="absolute right-2.5 top-2"
              >
                ✕
              </Button>
            )}
          </div>

          <Button
            type="button"
            onClick={() => loadOrders(true)}
            variant="secondary"
            title="Refresh Order List"
          >
            <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      {/* 2. Order Type & Status Navigation Tabs */}
      <div className="bg-card rounded-2xl p-2 border border-border shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {filterTabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <Button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                variant={isActive ? 'default' : 'ghost'}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-accent text-muted-foreground group-hover:bg-muted-foreground/30'
                  }`}
                >
                  {tab.count}
                </span>
              </Button>
            );
          })}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order ID & Total</TableHead>
                <TableHead>Buyer & Destination</TableHead>
                <TableHead>Purchased Items</TableHead>
                <TableHead>Type & Status</TableHead>
                <TableHead>Courier Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground font-medium whitespace-normal">
                    <ShoppingBag className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                    No orders found matching the selected tab or search criteria.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((ord) => {
                  const isImport = isOrderImport(ord) || activeTab === 'import';
                  const isWholesale = !isImport && (isOrderWholesale(ord) || activeTab === 'wholesale');
                  const isRetail = !isImport && !isWholesale;
                  const hasOldReference = Boolean(ord.courier_dispatch?.tracking_id) && !isRealCourierShipment(ord);
                  const canSendToCourier =
                    canSendCourier &&
                    !isRealCourierShipment(ord) &&
                    ['ready_for_shipment', 'ready_for_bangladesh_delivery', 'shipped'].includes(ord.status);

                  return (
                    <TableRow key={ord.id}>
                      <TableCell className="font-mono font-bold text-foreground whitespace-normal">
                        <div className="text-foreground">{ord.id}</div>
                        <div className="text-[11px] font-sans font-extrabold text-primary">
                          ৳{ord.total_amount.toLocaleString()}
                        </div>
                        {(ord.paid_amount || ord.advance_amount) ? (
                          <div className="text-[10px] font-sans font-bold text-success">
                            Paid: ৳{(ord.paid_amount || ord.advance_amount || 0).toLocaleString()}{' '}
                            {ord.transaction_id ? `(${ord.transaction_id})` : ''}
                          </div>
                        ) : null}
                      </TableCell>

                      <TableCell className="whitespace-normal">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-foreground">{ord.buyer_name}</span>
                          {ord.buyer_customer_id && (
                            <span className="text-[9px] font-mono font-extrabold px-1.5 py-0.2 rounded bg-foreground text-background/85">
                              {ord.buyer_customer_id}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {ord.buyer_district || 'Dhaka'} {ord.buyer_phone ? `· ${ord.buyer_phone}` : ''}
                        </div>
                        {ord.customer_level_summary && (
                          <div className="mt-1 inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded-lg bg-primary/6 border border-primary/30 text-[10px]">
                            <span className="font-bold text-primary">
                              {ord.customer_level_summary.level_label}
                            </span>
                            <span className="text-muted-foreground">·</span>
                            <span className="text-muted-foreground font-medium">
                              {ord.customer_level_summary.completed_orders} Orders
                            </span>
                            <span className="text-muted-foreground">·</span>
                            <span className="font-bold text-foreground">
                              ৳{Math.round(ord.customer_level_summary.total_purchase).toLocaleString()}
                            </span>
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="text-muted-foreground max-w-xs whitespace-normal">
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
                                    className="w-8 h-8 object-cover rounded-lg border border-border shrink-0 bg-muted"
                                    onError={(e) => {
                                      (e.target as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-lg border border-primary/30 bg-primary/8 text-primary font-black text-[10px] flex items-center justify-center shrink-0 uppercase">
                                    {(i.title || 'P').slice(0, 2)}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="font-medium text-foreground truncate text-xs">
                                    {i.title}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-primary">
                                      Qty: {i.quantity}
                                      {i.packaging_type === 'per_carton'
                                        ? ` cartons (${Number(i.total_pieces || i.quantity * Number(i.pieces_per_carton_snapshot || 1))} pcs)`
                                        : ''}
                                    </span>
                                    {i.selected_shipping_method && i.selected_shipping_method !== 'legacy' && (
                                      <span className="font-semibold text-primary">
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
                      </TableCell>

                      <TableCell className="whitespace-normal">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              ord.status === 'manual_review_needed'
                                ? 'bg-warning/14 text-warning border border-warning/30 font-black animate-pulse'
                                : ord.status === 'ready_for_shipment' || ord.status === 'ready_for_bangladesh_delivery'
                                ? 'bg-primary/14 text-primary border border-primary/30 font-black animate-pulse'
                                : ord.status === 'completed' || ord.status === 'delivered'
                                ? 'bg-success/8 text-success border border-success/30'
                                : ord.status === 'shipped'
                                ? 'bg-info/14 text-info border border-info/30'
                                : ord.status === 'awaiting_bangladesh_shipment'
                                ? 'bg-info/14 text-info border border-info/30 font-bold'
                                : ord.status === 'import_processing'
                                ? 'bg-info/14 text-info border border-info/30 font-bold'
                                : ord.status === 'confirmed'
                                ? 'bg-info/14 text-info border border-info/30 font-bold'
                                : ord.status === 'packing'
                                ? 'bg-warning/14 text-warning border border-warning/30 font-bold'
                                : ord.status === 'cancelled'
                                ? 'bg-destructive/8 text-destructive border border-destructive/30'
                                : 'bg-muted text-foreground border border-border'
                            }`}
                          >
                            {ord.status.replace(/_/g, ' ').toUpperCase()}
                          </span>

                          {/* Segment Badge */}
                          {isImport && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold text-info bg-info/8 border border-info/30 px-1.5 py-0.2 rounded">
                              <Globe className="w-2.5 h-2.5" />
                              Importer
                            </span>
                          )}
                          {isWholesale && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold text-warning bg-warning/8 border border-warning/30 px-1.5 py-0.2 rounded">
                              <Store className="w-2.5 h-2.5" />
                              Wholesaler
                            </span>
                          )}
                          {isRetail && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold text-success bg-success/8 border border-success/30 px-1.5 py-0.2 rounded">
                              <Package className="w-2.5 h-2.5" />
                              Retailer
                            </span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-normal">
                        <div className="space-y-1">
                          {/* Courier status */}
                          {isRealCourierShipment(ord) ? (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/8 border border-primary/30 text-primary font-mono text-[10px] font-bold">
                                <span>{ord.courier_dispatch?.provider?.toUpperCase()}:</span>
                                <span>{ord.courier_dispatch?.tracking_id || 'No number yet'}</span>
                              </span>
                              <div className="text-[9px] text-muted-foreground">
                                Courier: <strong className="capitalize text-foreground">{ord.courier_dispatch?.courier_status}</strong>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted-foreground block">
                              {hasOldReference ? 'Not sent (old test reference)' : 'Not sent to a courier'}
                            </span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-right whitespace-normal">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* View Invoice Button */}
                          <Button
                            type="button"
                            onClick={() => setActiveInvoiceOrder(ord)}
                            variant="secondary" size="sm"
                            title="View Full Invoice"
                          >
                            <FileText data-icon="inline-start" />
                            <span>Invoice</span>
                          </Button>

                          {/* Status Dropdown */}
                          {canEdit && (
                            <NativeSelect
                              value={ord.status}
                              disabled={processingId === ord.id}
                              onChange={(e) => handleUpdateStatus(ord.id, e.target.value as any)}
                            >
                              {isImport ? (
                                <>
                                  <NativeSelectOption value="confirmed">Confirmed</NativeSelectOption>
                                  <NativeSelectOption value="import_processing">Import Processing</NativeSelectOption>
                                  <NativeSelectOption value="packing">Packing</NativeSelectOption>
                                  <NativeSelectOption value="awaiting_bangladesh_shipment">Awaiting Bangladesh Shipment</NativeSelectOption>
                                  <NativeSelectOption value="ready_for_bangladesh_delivery">Ready for Bangladesh Delivery</NativeSelectOption>
                                  <NativeSelectOption value="shipped">Shipped</NativeSelectOption>
                                  <NativeSelectOption value="delivered">Delivered</NativeSelectOption>
                                  <NativeSelectOption value="cancelled">Cancelled</NativeSelectOption>
                                </>
                              ) : isWholesale ? (
                                /* Wholesaler Order Action Dropdown: Strictly relevant wholesale sequence */
                                <>
                                  <NativeSelectOption value="confirmed">Confirmed</NativeSelectOption>
                                  <NativeSelectOption value="packing">Packing</NativeSelectOption>
                                  <NativeSelectOption value="ready_for_shipment">Ready For Shipment</NativeSelectOption>
                                  <NativeSelectOption value="shipped">Shipped</NativeSelectOption>
                                  <NativeSelectOption value="delivered">Delivered</NativeSelectOption>
                                  <NativeSelectOption value="cancelled">Cancelled</NativeSelectOption>
                                </>
                              ) : (
                                /* Retail Order Action Dropdown: Strictly relevant statuses only */
                                <>
                                  {ord.status === 'pending' && <NativeSelectOption value="pending">Pending</NativeSelectOption>}
                                  <NativeSelectOption value="confirmed">Confirmed</NativeSelectOption>
                                  <NativeSelectOption value="packing">Packing</NativeSelectOption>
                                  <NativeSelectOption value="ready_for_shipment">Ready For Shipment</NativeSelectOption>
                                  <NativeSelectOption value="shipped">Shipped</NativeSelectOption>
                                  <NativeSelectOption value="delivered">Delivered</NativeSelectOption>
                                  <NativeSelectOption value="cancelled">Cancelled</NativeSelectOption>
                                </>
                              )}
                            </NativeSelect>
                          )}

                          {canSendToCourier && (
                            <Button
                              type="button"
                              onClick={() => handleSendToCourier(ord)}
                              disabled={processingId === ord.id}
                              size="sm"
                              title="Send this order to the courier"
                            >
                              {processingId === ord.id ? (
                                <RefreshCw data-icon="inline-start" className="animate-spin" />
                              ) : (
                                <Send data-icon="inline-start" />
                              )}
                              <span>Send To Courier</span>
                            </Button>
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
          page={ordersPagination.page}
          pageSize={ordersPagination.pageSize}
          totalItems={filtered.length}
          totalPages={ordersPagination.totalPages}
          itemLabel="orders"
          onPageChange={ordersPagination.setPage}
          onPageSizeChange={ordersPagination.setPageSize}
        />
      </div>

      {/* FULL INVOICE VIEW MODAL */}
      {activeInvoiceOrder && (
        <Dialog open onOpenChange={(open) => !open && setActiveInvoiceOrder(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="p-0 sm:max-w-4xl overflow-hidden flex flex-col max-h-[94vh] gap-0"
          >
            <div className="p-4 bg-brand-accent text-brand-foreground flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-brand-foreground/10 rounded-xl">
                  <FileText className="w-5 h-5 text-brand-foreground" />
                </div>
                <div>
                  <DialogTitle className="text-sm font-bold">Official Order Invoice</DialogTitle>
                  <p className="text-[11px] text-brand-foreground/90 font-mono">
                    Order #{activeInvoiceOrder.id} · Customer: {activeInvoiceOrder.buyer_name}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setActiveInvoiceOrder(null)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>
            <div className="p-2 sm:p-4 overflow-y-auto flex-1 bg-muted">
              <InvoiceView
                order={activeInvoiceOrder}
                onNavigatePage={(pageId) => {
                  if (pageId === 'shop') setActiveInvoiceOrder(null);
                }}
                isSellerView={false}
              />
            </div>
            <div className="p-3 bg-muted border-t border-border flex items-center justify-between shrink-0">
              <span className="text-[11px] text-muted-foreground font-mono">
                Admin Invoice Preview · All Seller & Customer Details Included
              </span>
              <Button
                type="button"
                onClick={() => setActiveInvoiceOrder(null)}
                variant="secondary"
              >
                Close Invoice
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
