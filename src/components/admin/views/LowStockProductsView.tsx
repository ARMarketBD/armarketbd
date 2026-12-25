import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Mail,
  Package,
  Phone,
  RefreshCw,
  Search,
  Send,
  Store,
  User,
} from 'lucide-react';
import { adminApi, LowStockProductRecord } from '../../../services/adminApi';
import { LOW_STOCK_THRESHOLD } from '../../../utils/inventory';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Input } from '../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';

interface LowStockProductsViewProps {
  onShowToast: (msg: string) => void;
  onCountChange?: (count: number) => void;
}

export const LowStockProductsView: React.FC<LowStockProductsViewProps> = ({
  onShowToast,
  onCountChange,
}) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'low-stock-products', 'edit');
  const [products, setProducts] = useState<LowStockProductRecord[]>([]);
  const [summary, setSummary] = useState({
    lowStockCount: 0,
    criticalCount: 0,
    outOfStockCount: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [vendorFilter, setVendorFilter] = useState<'all' | 'retailer' | 'wholesaler' | 'importer'>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical'>('all');
  const [notifyingId, setNotifyingId] = useState<string | null>(null);

  const loadLowStockProducts = useCallback(
    async (showLoader = true) => {
      if (showLoader) setIsLoading(true);
      setErrorMsg(null);
      try {
        const res = await adminApi.getLowStockProducts();
        if (res.success && Array.isArray(res.products)) {
          setProducts(res.products);
          const nextSummary = {
            lowStockCount: Number(res.summary?.lowStockCount ?? res.products.length),
            criticalCount: Number(
              res.summary?.criticalCount ?? res.products.filter((p) => p.stock <= 3).length
            ),
            outOfStockCount: Number(res.summary?.outOfStockCount ?? 0),
          };
          setSummary(nextSummary);
          if (onCountChange) {
            onCountChange(res.products.length);
          }
        } else {
          setErrorMsg(res.error || 'Failed to load low stock products.');
        }
      } catch {
        setErrorMsg('Network error loading low stock inventory.');
      } finally {
        if (showLoader) setIsLoading(false);
      }
    },
    [onCountChange]
  );

  useEffect(() => {
    loadLowStockProducts(true);
    const handleRefresh = () => {
      loadLowStockProducts(false);
    };
    window.addEventListener('products-updated', handleRefresh);
    return () => {
      window.removeEventListener('products-updated', handleRefresh);
    };
  }, [loadLowStockProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      if (severityFilter === 'critical' && item.stock > 3) {
        return false;
      }
      if (vendorFilter !== 'all') {
        const vType = String(item.business_type || item.vendor_type || '').toLowerCase();
        if (!vType.includes(vendorFilter)) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.store_name.toLowerCase().includes(q) ||
        item.seller_name.toLowerCase().includes(q) ||
        item.shop_id.toLowerCase().includes(q) ||
        item.seller_phone.toLowerCase().includes(q) ||
        item.seller_email.toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, vendorFilter, severityFilter]);

  const pagination = usePagination({
    totalItems: filteredProducts.length,
    resetKey: [searchQuery, vendorFilter, severityFilter],
  });
  const paginatedProducts = pagination.paginateItems(filteredProducts);

  const handleSendNotification = async (item: LowStockProductRecord) => {
    if (notifyingId) return;
    setNotifyingId(item.id);
    try {
      const res = await adminApi.sendLowStockNotification(item.id);
      if (res.success) {
        onShowToast(res.message || `Low stock notification sent to ${item.store_name}.`);
        setProducts((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? {
                  ...row,
                  last_notified_at: res.meta?.last_notified_at || new Date().toISOString(),
                  last_notified_by: res.meta?.last_notified_by || 'Admin',
                  last_source: res.meta?.last_source || 'admin_manual',
                  notification_count: Number(
                    res.meta?.notification_count ?? row.notification_count + 1
                  ),
                  seller_notification_unread: true,
                }
              : row
          )
        );
      } else {
        onShowToast(res.error || 'Could not send low stock notification.');
        await loadLowStockProducts(false);
      }
    } catch {
      onShowToast('Network error sending low stock notification.');
    } finally {
      setNotifyingId(null);
    }
  };

  const formatTimestamp = (iso: string | null) => {
    if (!iso) return 'Not sent yet';
    try {
      return new Date(iso).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card rounded-3xl border border-border p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-warning/8 text-warning border border-warning/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-foreground font-display">
              Low Stock Products
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Products with stock between 1 and {LOW_STOCK_THRESHOLD} units. Products at 0 units are auto-hidden as Out of Stock until restocked.
            </p>
          </div>
        </div>
        <Button
          type="button"
          onClick={() => loadLowStockProducts(true)}
          disabled={isLoading}
          variant="outline" size="lg"
        >
          <RefreshCw data-icon="inline-start" className={cn(isLoading ? 'animate-spin' : '')} />
          <span>Refresh Inventory</span>
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Low Stock Items (&le; {LOW_STOCK_THRESHOLD})
            </p>
            <p className="text-2xl font-black text-foreground mt-1 tabular-nums">
              {summary.lowStockCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-warning/8 text-warning border border-warning/30 flex items-center justify-center">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Critical Stock (&le; 3 units)
            </p>
            <p className="text-2xl font-black text-destructive mt-1 tabular-nums">
              {summary.criticalCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-destructive/8 text-destructive border border-destructive/30 flex items-center justify-center">
            <BellRing className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Auto-Hidden Out of Stock
            </p>
            <p className="text-2xl font-black text-foreground mt-1 tabular-nums">
              {summary.outOfStockCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-muted text-muted-foreground border border-border flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product, SKU, seller name, store, shop ID, phone, or email..."
            className="pl-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-muted p-1 rounded-xl border border-border text-xs font-semibold">
            <Button
              type="button"
              onClick={() => setSeverityFilter('all')}
              variant={severityFilter === 'all' ? 'outline' : 'ghost'} size="sm"
            >
              All (&le; {LOW_STOCK_THRESHOLD})
            </Button>
            <Button
              type="button"
              onClick={() => setSeverityFilter('critical')}
              variant={severityFilter === 'critical' ? 'outline' : 'ghost'} size="sm"
            >
              Critical (&le; 3)
            </Button>
          </div>

          <NativeSelect
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value as any)}
            aria-label="Filter by vendor type"
          >
            <NativeSelectOption value="all">All Vendor Types</NativeSelectOption>
            <NativeSelectOption value="retailer">Retailer</NativeSelectOption>
            <NativeSelectOption value="wholesaler">Wholesaler</NativeSelectOption>
            <NativeSelectOption value="importer">Importer</NativeSelectOption>
          </NativeSelect>
        </div>
      </div>

      {/* Main Content */}
      {errorMsg ? (
        <div className="bg-card rounded-2xl border border-destructive/30 p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-destructive mx-auto" />
          <p className="text-sm font-bold text-foreground">{errorMsg}</p>
          <Button
            type="button"
            onClick={() => loadLowStockProducts(true)}
          >
            Retry
          </Button>
        </div>
      ) : isLoading ? (
        <div className="bg-card rounded-2xl border border-border p-12 text-center space-y-3">
          <RefreshCw className="w-7 h-7 text-primary animate-spin mx-auto" />
          <p className="text-xs font-bold text-muted-foreground">Scanning live product inventory...</p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-primary/8 text-primary flex items-center justify-center mx-auto border border-primary/30">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-foreground">
            {products.length === 0
              ? 'All Active Products Have Healthy Stock'
              : 'No Low Stock Products Match Your Filter'}
          </h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {products.length === 0
              ? `No live products currently have stock between 1 and ${LOW_STOCK_THRESHOLD} units.`
              : 'Try clearing your search query or switching filters.'}
          </p>
        </div>
      ) : (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-2xs">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product Details</TableHead>
                  <TableHead>Remaining Stock</TableHead>
                  <TableHead>Seller Details</TableHead>
                  <TableHead>Alert Log</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedProducts.map((item) => {
                  const isCritical = item.stock <= 3;
                  const isSending = notifyingId === item.id;
                  return (
                    <TableRow key={item.id}>
                      {/* Product Details */}
                      <TableCell className="align-top whitespace-normal">
                        <div className="flex items-start gap-3">
                          <div className="w-12 h-12 rounded-xl border border-border bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                            {item.image_url?.trim() ? (
                              <img
                                src={item.image_url.trim()}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-5 h-5 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0 max-w-[260px]">
                            <p className="font-bold text-foreground leading-snug line-clamp-2">
                              {item.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-muted-foreground">
                              <span className="font-mono">{item.sku || item.id}</span>
                              <span>&middot;</span>
                              <span className="font-semibold text-primary">{item.category}</span>
                              <span>&middot;</span>
                              <span className="font-mono font-bold text-foreground tabular-nums">
                                ৳{item.price.toLocaleString('en-BD')}
                              </span>
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      {/* Remaining Stock */}
                      <TableCell className="align-top whitespace-normal">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold border tabular-nums ${
                            isCritical
                              ? 'bg-destructive/8 text-destructive border-destructive/30'
                              : 'bg-warning/8 text-warning border-warning/30'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{item.stock} left</span>
                        </span>
                        <p className="text-[10px] font-semibold text-muted-foreground mt-1">
                          {isCritical ? 'Critical low stock' : `Threshold <= ${LOW_STOCK_THRESHOLD}`}
                        </p>
                      </TableCell>

                      {/* Seller Details */}
                      <TableCell className="align-top whitespace-normal">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-foreground">
                            <Store className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>{item.store_name}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3 h-3 text-muted-foreground" />
                              {item.seller_name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-muted border border-border text-[10px] font-bold text-foreground">
                              {item.business_type}
                            </span>
                            {item.shop_id && (
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {item.shop_id}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                            {item.seller_phone && (
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Phone className="w-3 h-3 text-muted-foreground" />
                                {item.seller_phone}
                              </span>
                            )}
                            {item.seller_email && (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="w-3 h-3 text-muted-foreground" />
                                {item.seller_email}
                              </span>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      {/* Notification Log */}
                      <TableCell className="align-top whitespace-normal">
                        <div className="space-y-1 text-[11px]">
                          <p className="font-semibold text-foreground">
                            {formatTimestamp(item.last_notified_at)}
                          </p>
                          <p className="text-muted-foreground">
                            {item.notification_count > 0
                              ? `${item.notification_count} alert${item.notification_count === 1 ? '' : 's'} (${item.last_source === 'admin_manual' ? 'Admin Manual' : 'Auto'})`
                              : 'Pending initial alert'}
                          </p>
                        </div>
                      </TableCell>

                      {/* Action */}
                      <TableCell className="align-top text-right whitespace-nowrap">
                        {canEdit ? (
                          <Button
                            type="button"
                            disabled={isSending}
                            onClick={() => handleSendNotification(item)}
                          >
                            {isSending ? (
                              <RefreshCw data-icon="inline-start" className="animate-spin" />
                            ) : (
                              <Send data-icon="inline-start" />
                            )}
                            <span>{isSending ? 'Sending...' : 'Send Notification'}</span>
                          </Button>
                        ) : (
                          <span className="text-[11px] font-semibold text-muted-foreground">View Only</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Card Layout */}
          <div className="lg:hidden divide-y divide-border">
            {paginatedProducts.map((item) => {
              const isCritical = item.stock <= 3;
              const isSending = notifyingId === item.id;
              return (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl border border-border bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                        {item.image_url?.trim() ? (
                          <img
                            src={item.image_url.trim()}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-5 h-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-foreground leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                          {item.sku || item.id} &middot; ৳{item.price.toLocaleString('en-BD')}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border shrink-0 tabular-nums ${
                        isCritical
                          ? 'bg-destructive/8 text-destructive border-destructive/30'
                          : 'bg-warning/8 text-warning border-warning/30'
                      }`}
                    >
                      {item.stock} left
                    </span>
                  </div>

                  <div className="bg-muted rounded-xl border border-border p-3 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-foreground flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5 text-primary" />
                        {item.store_name}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-card border border-border text-foreground">
                        {item.business_type}
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      {item.seller_name} {item.shop_id ? `(${item.shop_id})` : ''}
                    </p>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground">
                      {item.seller_phone && <span className="font-mono">{item.seller_phone}</span>}
                      {item.seller_email && <span>{item.seller_email}</span>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="text-[11px] text-muted-foreground">
                      Last alert: <span className="font-semibold text-foreground">{formatTimestamp(item.last_notified_at)}</span>
                    </div>
                    {canEdit ? (
                      <Button
                        type="button"
                        disabled={isSending}
                        onClick={() => handleSendNotification(item)}
                      >
                        {isSending ? (
                          <RefreshCw data-icon="inline-start" className="animate-spin" />
                        ) : (
                          <Send data-icon="inline-start" />
                        )}
                        <span>{isSending ? 'Sending...' : 'Send Notification'}</span>
                      </Button>
                    ) : (
                      <span className="text-[11px] font-semibold text-muted-foreground">View Only</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <PaginationControl
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            itemLabel="low stock products"
            hideWhenEmpty
          />
        </div>
      )}
    </div>
  );
};
