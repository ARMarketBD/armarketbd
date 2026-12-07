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
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 font-display">
              Low Stock Products
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Products with stock between 1 and {LOW_STOCK_THRESHOLD} units. Products at 0 units are auto-hidden as Out of Stock until restocked.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => loadLowStockProducts(true)}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 min-h-[40px]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Inventory</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Low Stock Items (&le; {LOW_STOCK_THRESHOLD})
            </p>
            <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
              {summary.lowStockCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Critical Stock (&le; 3 units)
            </p>
            <p className="text-2xl font-black text-rose-600 mt-1 tabular-nums">
              {summary.criticalCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
            <BellRing className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Auto-Hidden Out of Stock
            </p>
            <p className="text-2xl font-black text-slate-700 mt-1 tabular-nums">
              {summary.outOfStockCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product, SKU, seller name, store, shop ID, phone, or email..."
            className="w-full pl-10 pr-3.5 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-slate-50 text-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSeverityFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                severityFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All (&le; {LOW_STOCK_THRESHOLD})
            </button>
            <button
              type="button"
              onClick={() => setSeverityFilter('critical')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                severityFilter === 'critical'
                  ? 'bg-white text-rose-700 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Critical (&le; 3)
            </button>
          </div>

          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value as any)}
            className="px-3 py-2 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] cursor-pointer min-h-[38px]"
            aria-label="Filter by vendor type"
          >
            <option value="all">All Vendor Types</option>
            <option value="retailer">Retailer</option>
            <option value="wholesaler">Wholesaler</option>
            <option value="importer">Importer</option>
          </select>
        </div>
      </div>

      {/* Main Content */}
      {errorMsg ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-sm font-bold text-slate-900">{errorMsg}</p>
          <button
            type="button"
            onClick={() => loadLowStockProducts(true)}
            className="px-4 py-2 rounded-xl bg-[#008080] text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <RefreshCw className="w-7 h-7 text-[#008080] animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500">Scanning live product inventory...</p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto border border-teal-200">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {products.length === 0
              ? 'All Active Products Have Healthy Stock'
              : 'No Low Stock Products Match Your Filter'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {products.length === 0
              ? `No live products currently have stock between 1 and ${LOW_STOCK_THRESHOLD} units.`
              : 'Try clearing your search query or switching filters.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Product Details</th>
                  <th className="py-3.5 px-4">Remaining Stock</th>
                  <th className="py-3.5 px-4">Seller Details</th>
                  <th className="py-3.5 px-4">Alert Log</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {paginatedProducts.map((item) => {
                  const isCritical = item.stock <= 3;
                  const isSending = notifyingId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Product Details */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-start gap-3">
                          <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                            {item.image_url?.trim() ? (
                              <img
                                src={item.image_url.trim()}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-5 h-5 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 max-w-[260px]">
                            <p className="font-bold text-slate-900 leading-snug line-clamp-2">
                              {item.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-slate-500">
                              <span className="font-mono">{item.sku || item.id}</span>
                              <span>&middot;</span>
                              <span className="font-semibold text-[#008080]">{item.category}</span>
                              <span>&middot;</span>
                              <span className="font-mono font-bold text-slate-800 tabular-nums">
                                ৳{item.price.toLocaleString('en-BD')}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Remaining Stock */}
                      <td className="py-3.5 px-4 align-top">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold border tabular-nums ${
                            isCritical
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{item.stock} left</span>
                        </span>
                        <p className="text-[10px] font-semibold text-slate-500 mt-1">
                          {isCritical ? 'Critical low stock' : `Threshold <= ${LOW_STOCK_THRESHOLD}`}
                        </p>
                      </td>

                      {/* Seller Details */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <Store className="w-3.5 h-3.5 text-[#008080] shrink-0" />
                            <span>{item.store_name}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3 h-3 text-slate-400" />
                              {item.seller_name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
                              {item.business_type}
                            </span>
                            {item.shop_id && (
                              <span className="font-mono text-[10px] text-slate-500">
                                {item.shop_id}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                            {item.seller_phone && (
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Phone className="w-3 h-3 text-slate-400" />
                                {item.seller_phone}
                              </span>
                            )}
                            {item.seller_email && (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="w-3 h-3 text-slate-400" />
                                {item.seller_email}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Notification Log */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1 text-[11px]">
                          <p className="font-semibold text-slate-800">
                            {formatTimestamp(item.last_notified_at)}
                          </p>
                          <p className="text-slate-500">
                            {item.notification_count > 0
                              ? `${item.notification_count} alert${item.notification_count === 1 ? '' : 's'} (${item.last_source === 'admin_manual' ? 'Admin Manual' : 'Auto'})`
                              : 'Pending initial alert'}
                          </p>
                        </div>
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        {canEdit ? (
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() => handleSendNotification(item)}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] disabled:opacity-60 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer min-h-[38px]"
                          >
                            {isSending ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>{isSending ? 'Sending...' : 'Send Notification'}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-400">View Only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout */}
          <div className="lg:hidden divide-y divide-slate-100">
            {paginatedProducts.map((item) => {
              const isCritical = item.stock <= 3;
              const isSending = notifyingId === item.id;
              return (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {item.image_url?.trim() ? (
                          <img
                            src={item.image_url.trim()}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-slate-900 leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          {item.sku || item.id} &middot; ৳{item.price.toLocaleString('en-BD')}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border shrink-0 tabular-nums ${
                        isCritical
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {item.stock} left
                    </span>
                  </div>

                  <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5 text-[#008080]" />
                        {item.store_name}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                        {item.business_type}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      {item.seller_name} {item.shop_id ? `(${item.shop_id})` : ''}
                    </p>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-slate-500">
                      {item.seller_phone && <span className="font-mono">{item.seller_phone}</span>}
                      {item.seller_email && <span>{item.seller_email}</span>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="text-[11px] text-slate-500">
                      Last alert: <span className="font-semibold text-slate-700">{formatTimestamp(item.last_notified_at)}</span>
                    </div>
                    {canEdit ? (
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => handleSendNotification(item)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] disabled:opacity-60 text-white text-xs font-bold cursor-pointer min-h-[40px]"
                      >
                        {isSending ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>{isSending ? 'Sending...' : 'Send Notification'}</span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400">View Only</span>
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
