import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  TrendingUp,
  DollarSign,
  Award,
  ShoppingBag,
  Store,
  Users,
  Package,
  Clock,
  ChevronRight,
  Lock,
} from 'lucide-react';
import {
  analyticsApi,
  AnalyticsFilterState,
  AnalyticsModuleKey,
  AnalyticsOverviewResponse,
} from '../../../services/analyticsApi';
import {
  exportAnalyticsCsv,
  exportAnalyticsPdf,
  AnalyticsExportPayload,
} from '../../../utils/analyticsExport';
import { useAuth } from '../../../context/AuthContext';
import {
  hasAnalyticsModulePermission,
  hasModuleActionPermission,
} from '../../../utils/rbacCatalog';
import {
  ANALYTICS_MODULES_META,
  AnalyticsHeaderBar,
  GlobalFilterBar,
  AllowedFilterKey,
  KpiMetricCard,
  AnalyticsSkeleton,
  AnalyticsErrorState,
  FinancialRestrictedNotice,
  EntityInspectorModal,
  InspectedEntity,
  formatBdt,
  formatNumber,
  formatPercent,
} from '../analytics/AnalyticsShared';
import {
  BusinessOverviewDetailView,
  SalesAnalyticsDetailView,
} from '../analytics/views/BusinessAndSalesModules';
import {
  RevenueProfitDetailView,
  OrderAnalyticsDetailView,
} from '../analytics/views/RevenueAndOrderModules';
import {
  SellerAnalyticsDetailView,
  CustomerAnalyticsDetailView,
} from '../analytics/views/SellerAndCustomerModules';
import {
  ProductCategoryDetailView,
  PaymentFinancialDetailView,
} from '../analytics/views/ProductAndPaymentModules';
import {
  DeliveryOperationsDetailView,
  MarketingTrafficDetailView,
} from '../analytics/views/DeliveryAndMarketingModules';
import { Button } from '../../ui/button';

interface AnalyticsReportsViewProps {
  onShowToast: (msg: string) => void;
}

const DEFAULT_FILTERS: AnalyticsFilterState = {
  preset: 'last_30_days',
  startDate: '',
  endDate: '',
  orderType: 'all',
  sellerType: 'all',
  paymentMethod: 'all',
  orderStatus: 'all',
  category: 'all',
  district: 'all',
  sellerId: 'all',
};

const MODULE_ALLOWED_FILTERS: Record<AnalyticsModuleKey, AllowedFilterKey[]> = {
  'business-overview': [],
  sales: ['orderType', 'sellerType', 'sellerId', 'category', 'orderStatus'],
  'revenue-profit': ['orderType', 'sellerType', 'paymentMethod'],
  orders: ['orderType', 'sellerType', 'paymentMethod', 'orderStatus', 'district'],
  sellers: ['sellerType'],
  customers: [],
  'products-categories': ['category', 'sellerType', 'sellerId'],
  'payment-financial': ['orderType', 'paymentMethod', 'orderStatus'],
  'delivery-operations': ['orderType', 'district', 'orderStatus'],
  'marketing-traffic': [],
};

export const AnalyticsReportsView: React.FC<AnalyticsReportsViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const [filters, setFilters] = useState<AnalyticsFilterState>(DEFAULT_FILTERS);
  const [activeModule, setActiveModule] = useState<AnalyticsModuleKey | null>(null);

  const [overview, setOverview] = useState<AnalyticsOverviewResponse | null>(null);
  const [moduleData, setModuleData] = useState<any>(null);
  const [loadedModuleKey, setLoadedModuleKey] = useState<AnalyticsModuleKey | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [financialDenied, setFinancialDenied] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [inspectedEntity, setInspectedEntity] = useState<InspectedEntity | null>(null);

  const captureRef = useRef<HTMLDivElement>(null);

  const permittedAnalyticsModules = React.useMemo(
    () => ANALYTICS_MODULES_META.filter((m) => hasAnalyticsModulePermission(user, m.key)),
    [user]
  );
  const canExportAnalytics = hasModuleActionPermission(user, 'analytics-reports', 'export_csv');

  const selectModule = useCallback(
    (nextMod: AnalyticsModuleKey | null) => {
      if (nextMod !== null && !hasAnalyticsModulePermission(user, nextMod)) {
        onShowToast('Access Denied: You do not have permission to open this analytics module.');
        return;
      }
      if (nextMod === activeModule) return;
      setModuleData(null);
      setLoadedModuleKey(null);
      setFinancialDenied(false);
      setError(null);
      if (nextMod !== null || !overview) {
        setLoading(true);
      }
      setActiveModule(nextMod);
    },
    [activeModule, overview, user, onShowToast]
  );

  const loadAnalyticsData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      setFinancialDenied(false);

      try {
        if (!activeModule) {
          const ov = await analyticsApi.getOverview({
            preset: filters.preset,
            startDate: filters.startDate,
            endDate: filters.endDate,
          });
          setOverview(ov);
        } else {
          const [ov, mod] = await Promise.all([
            overview
              ? Promise.resolve(overview)
              : analyticsApi.getOverview({
                  preset: filters.preset,
                  startDate: filters.startDate,
                  endDate: filters.endDate,
                }),
            analyticsApi.getModuleData(activeModule, filters),
          ]);
          setOverview(ov);
          setModuleData(mod);
          setLoadedModuleKey(mod?.moduleKey || activeModule);
        }
      } catch (err: any) {
        if (err?.status === 403 && err?.code === 'FINANCIAL_PERMISSION_REQUIRED') {
          setFinancialDenied(true);
        } else {
          setError(err?.message || 'Unable to fetch analytics from database.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeModule, filters] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    loadAnalyticsData(false);
  }, [activeModule, filters, loadAnalyticsData]);

  const handleFiltersChange = (next: Partial<AnalyticsFilterState>) => {
    setFilters((prev) => ({ ...prev, ...next }));
  };

  const handleResetFilters = () => {
    setFilters((prev) => ({
      ...DEFAULT_FILTERS,
      preset: prev.preset,
      startDate: prev.startDate,
      endDate: prev.endDate,
    }));
  };

  const activeMeta = activeModule
    ? ANALYTICS_MODULES_META.find((m) => m.key === activeModule)
    : null;
  const currentWindow = moduleData?.window || overview?.window;
  const dateWindowLabel = currentWindow
    ? `${currentWindow.startDate} to ${currentWindow.endDate}`
    : 'Last 30 Days';
  const lastUpdated = moduleData?.lastUpdated || overview?.lastUpdated || '';
  const canViewFinancial =
    moduleData?.permissions?.canViewFinancial ?? overview?.permissions?.canViewFinancial ?? false;

  const buildExportPayload = (): AnalyticsExportPayload => {
    const fileSlug = activeModule ? `ar-market-${activeModule}` : 'ar-market-analytics-overview';
    const base = {
      reportTitle: activeMeta ? `${activeMeta.title} Report` : 'Analytics & Reports Executive Summary',
      dateRangeLabel: `${dateWindowLabel} (Asia/Dhaka UTC+6)`,
      generatedAt: lastUpdated || new Date().toISOString(),
      fileName: `${fileSlug}-${new Date().toISOString().slice(0, 10)}`,
      chartContainerEl: captureRef.current,
    };

    if (!activeModule && overview) {
      const k = overview.kpis;
      return {
        ...base,
        kpiSummary: [
          {
            label: 'Total Sales (GMV)',
            value: formatBdt(k.totalSalesGmv.current),
            change: formatPercent(k.totalSalesGmv.growthPercent),
          },
          {
            label: 'Total Platform Revenue',
            value: k.totalPlatformRevenue.restricted
              ? 'Restricted'
              : formatBdt(k.totalPlatformRevenue.current),
            change: k.totalPlatformRevenue.restricted
              ? 'Restricted'
              : formatPercent(k.totalPlatformRevenue.growthPercent),
          },
          {
            label: 'Net Profit / Loss',
            value: k.netProfitLoss.restricted ? 'Restricted' : formatBdt(k.netProfitLoss.current),
            change: k.netProfitLoss.restricted
              ? 'Restricted'
              : formatPercent(k.netProfitLoss.growthPercent),
          },
          {
            label: 'Total Orders',
            value: formatNumber(k.totalOrders.current),
            change: formatPercent(k.totalOrders.growthPercent),
          },
          {
            label: 'Total Sellers',
            value: formatNumber(k.totalSellers.totalCount),
            change: `+${formatNumber(k.totalSellers.current)} in period`,
          },
          {
            label: 'Total Customers',
            value: formatNumber(k.totalCustomers.totalCount),
            change: `+${formatNumber(k.totalCustomers.current)} in period`,
          },
          {
            label: 'Total Products',
            value: formatNumber(k.totalProducts.totalCount),
            change: `+${formatNumber(k.totalProducts.current)} in period`,
          },
          {
            label: 'Pending Payments',
            value: k.pendingPayments.restricted
              ? 'Restricted'
              : formatBdt(k.pendingPayments.current),
            change: k.pendingPayments.restricted
              ? 'Restricted'
              : `${formatNumber(k.pendingPayments.pendingCount)} orders`,
          },
        ],
        headers: ['Analytics Module', 'Status', 'Access Scope'],
        rows: permittedAnalyticsModules.map((m) => [
          m.title,
          m.requiresFinancial && !canViewFinancial ? 'Restricted' : 'Available',
          m.shortDescription,
        ]),
      };
    }

    const d = moduleData?.data || {};
    if (activeModule === 'sales') {
      return {
        ...base,
        kpiSummary: [
          { label: 'Total Sales (GMV)', value: formatBdt(d.kpis?.totalSales?.current) },
          { label: 'Items Sold', value: formatNumber(d.kpis?.totalItemsSold?.current) },
          { label: 'Average Order Value', value: formatBdt(d.kpis?.averageOrderValue?.current) },
          { label: 'Monthly Sales (MTD)', value: formatBdt(d.kpis?.monthlySales?.current) },
        ],
        headers: ['Date', 'Order ID', 'Order Type', 'Seller', 'Customer', 'Product', 'Amount (BDT)', 'Status'],
        rows: (d.rows || []).map((r: any) => [
          r.date,
          r.orderId,
          r.orderType,
          r.sellerName,
          r.customerName,
          r.productName,
          r.salesAmount,
          r.orderStatus,
        ]),
      };
    }

    if (activeModule === 'revenue-profit') {
      return {
        ...base,
        kpiSummary: [
          { label: 'Total GMV', value: formatBdt(d.kpis?.totalGmv?.current) },
          { label: 'Platform Revenue', value: formatBdt(d.kpis?.totalPlatformRevenue?.current) },
          { label: 'Total Expenses', value: formatBdt(d.kpis?.totalExpenses?.current) },
          { label: 'Net Profit', value: formatBdt(d.kpis?.netProfit?.current) },
        ],
        headers: ['Date', 'Category', 'Expense Title', 'Amount (BDT)', 'Recorded By'],
        rows: (d.expenseLedger || []).map((e: any) => [
          e.expense_date,
          e.category,
          e.title,
          e.amount,
          e.created_by || 'Admin',
        ]),
      };
    }

    if (activeModule === 'orders') {
      return {
        ...base,
        kpiSummary: [
          { label: 'Total Orders', value: formatNumber(d.kpis?.totalOrders?.current) },
          { label: 'Delivered', value: formatNumber(d.kpis?.deliveredOrders) },
          { label: 'Pending', value: formatNumber(d.kpis?.pendingOrders) },
          { label: 'Cancelled', value: formatNumber(d.kpis?.cancelledOrders) },
        ],
        headers: ['Order ID', 'Type', 'Customer', 'Seller', 'Amount (BDT)', 'Date', 'Payment', 'Status'],
        rows: (d.rows || []).map((r: any) => [
          r.orderId,
          r.orderType,
          r.customerName,
          r.sellerName,
          r.orderAmount,
          r.orderDate,
          r.paymentStatus,
          r.orderStatus,
        ]),
      };
    }

    if (activeModule === 'sellers') {
      return {
        ...base,
        kpiSummary: [
          { label: 'Total Sellers', value: formatNumber(d.kpis?.totalSellers) },
          { label: 'Verified Sellers', value: formatNumber(d.kpis?.verifiedSellers) },
          { label: 'Active Sellers', value: formatNumber(d.kpis?.activeSellers) },
          { label: 'Activation Rate', value: `${d.kpis?.activationRate || 0}%` },
        ],
        headers: ['Seller Name', 'Type', 'Verification', 'Orders', 'Sales (BDT)', 'Commission (BDT)', 'Status'],
        rows: (d.rows || []).map((r: any) => [
          r.sellerName,
          r.sellerType,
          r.verificationStatus,
          r.totalOrders,
          r.totalSales,
          r.platformCommission ?? 'Restricted',
          r.sellerStatus,
        ]),
      };
    }

    if (activeModule === 'customers') {
      return {
        ...base,
        kpiSummary: [
          { label: 'Total Customers', value: formatNumber(d.kpis?.totalCustomers) },
          { label: 'Active Customers', value: formatNumber(d.kpis?.activeCustomers) },
          { label: 'Returning Customers', value: formatNumber(d.kpis?.returningCustomers) },
          { label: 'Repeat Rate', value: `${d.metrics?.repeatPurchaseRate || 0}%` },
        ],
        headers: ['Customer Name', 'Registered Date', 'Orders', 'Total Purchase (BDT)', 'Last Order', 'Status'],
        rows: (d.rows || []).map((r: any) => [
          r.customerName,
          r.registrationDate,
          r.totalOrders,
          r.totalPurchase,
          r.lastOrderDate,
          r.customerStatus,
        ]),
      };
    }

    if (activeModule === 'products-categories') {
      return {
        ...base,
        kpiSummary: [
          { label: 'Total Products', value: formatNumber(d.kpis?.totalProducts) },
          { label: 'Active Products', value: formatNumber(d.kpis?.activeProducts) },
          { label: 'Out of Stock', value: formatNumber(d.kpis?.outOfStockProducts) },
          { label: 'Conversion Rate', value: `${d.kpis?.overallConversionRate || 0}%` },
        ],
        headers: ['Product', 'Category', 'Seller', 'Type', 'Views', 'Units Sold', 'Sales (BDT)', 'Status'],
        rows: (d.rows || []).map((r: any) => [
          r.productName,
          r.category,
          r.sellerName,
          r.productType,
          r.viewsCount,
          r.totalUnitsSold,
          r.totalSales,
          r.productStatus,
        ]),
      };
    }

    if (activeModule === 'payment-financial') {
      return {
        ...base,
        kpiSummary: [
          { label: 'Payment Collected', value: formatBdt(d.kpis?.totalPaymentCollected) },
          { label: 'Advance Collected', value: formatBdt(d.kpis?.totalAdvanceCollected) },
          { label: 'COD Collection', value: formatBdt(d.kpis?.totalCodCollection) },
          { label: 'Seller Payouts', value: formatBdt(d.kpis?.sellerPayout) },
        ],
        headers: ['Transaction ID', 'Order ID', 'Customer', 'Method', 'Amount (BDT)', 'Date', 'Status'],
        rows: (d.rows || []).map((r: any) => [
          r.transactionId,
          r.orderId,
          r.customerName,
          r.paymentMethod,
          r.paymentAmount,
          r.paymentDate,
          r.paymentStatus,
        ]),
      };
    }

    if (activeModule === 'delivery-operations') {
      return {
        ...base,
        kpiSummary: [
          { label: 'Total Shipments', value: formatNumber(d.kpis?.totalShipments) },
          { label: 'Delivered', value: formatNumber(d.kpis?.deliveredShipments) },
          { label: 'Success Rate', value: `${d.metrics?.deliverySuccessRate || 0}%` },
          { label: 'Avg Delivery Time', value: `${d.kpis?.averageDeliveryHours || 0}h` },
        ],
        headers: ['Order ID', 'Courier', 'District', 'Shipment Date', 'Delivery Date', 'Status', 'Charge (BDT)'],
        rows: (d.rows || []).map((r: any) => [
          r.orderId,
          r.courierName,
          r.district,
          r.shipmentDate,
          r.deliveryDate,
          r.deliveryStatus,
          r.deliveryCharge,
        ]),
      };
    }

    if (activeModule === 'marketing-traffic') {
      return {
        ...base,
        kpiSummary: [
          { label: 'Total Views', value: formatNumber(d.kpis?.totalViews?.current) },
          { label: 'Product Views', value: formatNumber(d.kpis?.productViews) },
          { label: 'Conversion Rate', value: `${d.kpis?.conversionRate || 0}%` },
          { label: 'Coupon Revenue', value: formatBdt(d.kpis?.couponRevenue) },
        ],
        headers: ['Coupon Code', 'Strategy', 'Funded By', 'Period Uses', 'Revenue (BDT)', 'Discount Cost (BDT)', 'Status'],
        rows: (d.rows || []).map((r: any) => [
          r.code,
          r.strategy,
          r.fundedBy,
          r.timesUsedInPeriod,
          r.revenueGenerated,
          r.discountCost,
          r.status,
        ]),
      };
    }

    // business-overview
    return {
      ...base,
      kpiSummary: [
        { label: 'Total GMV', value: formatBdt(d.kpis?.totalGmv?.current) },
        { label: 'Platform Revenue', value: canViewFinancial ? formatBdt(d.kpis?.platformRevenue?.current) : 'Restricted' },
        { label: 'Net Profit', value: canViewFinancial ? formatBdt(d.kpis?.netProfit?.current) : 'Restricted' },
        { label: 'Business Health Score', value: `${d.healthScore ?? 0}/100` },
      ],
      headers: ['Health Factor', 'Weight %', 'Measured Value', 'Score / 100'],
      rows: (d.healthFactors || []).map((f: any) => [f.label, `${f.weight}%`, f.value, f.score]),
    };
  };

  const handleExportCsv = () => {
    try {
      exportAnalyticsCsv(buildExportPayload());
      onShowToast('Analytics report downloaded as CSV.');
    } catch {
      onShowToast('Failed to export CSV report.');
    }
  };

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    try {
      await exportAnalyticsPdf(buildExportPayload());
      onShowToast('Analytics PDF report generated and downloaded.');
    } catch (err) {
      console.error(err);
      onShowToast('Failed to export PDF report.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <AnalyticsHeaderBar
        title={activeMeta ? activeMeta.title : 'Analytics & Reports'}
        subtitle={
          activeMeta
            ? activeMeta.shortDescription
            : 'Monitor your marketplace performance, revenue and business growth.'
        }
        filters={filters}
        onFiltersChange={handleFiltersChange}
        lastUpdated={lastUpdated}
        dateWindowLabel={dateWindowLabel}
        onRefresh={() => loadAnalyticsData(true)}
        isRefreshing={refreshing}
        onExportCsv={handleExportCsv}
        onExportPdf={handleExportPdf}
        isExportingPdf={isExportingPdf}
        canExport={canExportAnalytics}
        onBackToMain={activeModule ? () => selectModule(null) : undefined}
      />

      {activeModule && (
        <GlobalFilterBar
          allowedFilters={MODULE_ALLOWED_FILTERS[activeModule] || []}
          filters={filters}
          filterOptions={overview?.filterOptions}
          onFiltersChange={handleFiltersChange}
          onReset={handleResetFilters}
        />
      )}

      {loading ? (
        <AnalyticsSkeleton />
      ) : financialDenied ? (
        <FinancialRestrictedNotice onBack={() => selectModule(null)} />
      ) : error ? (
        <AnalyticsErrorState message={error} onRetry={() => loadAnalyticsData(true)} />
      ) : !activeModule && overview ? (
        <div ref={captureRef} className="space-y-6">
          {/* 8 Executive KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiMetricCard
              label="Total Sales (GMV)"
              value={formatBdt(overview.kpis.totalSalesGmv.current)}
              previousLabel={`Prev: ${formatBdt(overview.kpis.totalSalesGmv.previous)}`}
              growthPercent={overview.kpis.totalSalesGmv.growthPercent}
              direction={overview.kpis.totalSalesGmv.direction}
              icon={TrendingUp}
            />
            <KpiMetricCard
              label="Total Platform Revenue"
              value={formatBdt(overview.kpis.totalPlatformRevenue.current)}
              previousLabel={`Prev: ${formatBdt(overview.kpis.totalPlatformRevenue.previous)}`}
              growthPercent={overview.kpis.totalPlatformRevenue.growthPercent}
              direction={overview.kpis.totalPlatformRevenue.direction}
              restricted={overview.kpis.totalPlatformRevenue.restricted}
              icon={DollarSign}
            />
            <KpiMetricCard
              label="Net Profit / Loss"
              value={formatBdt(overview.kpis.netProfitLoss.current)}
              previousLabel={`Prev: ${formatBdt(overview.kpis.netProfitLoss.previous)}`}
              growthPercent={overview.kpis.netProfitLoss.growthPercent}
              direction={overview.kpis.netProfitLoss.direction}
              restricted={overview.kpis.netProfitLoss.restricted}
              icon={Award}
            />
            <KpiMetricCard
              label="Total Orders"
              value={formatNumber(overview.kpis.totalOrders.current)}
              previousLabel={`Prev: ${formatNumber(overview.kpis.totalOrders.previous)}`}
              growthPercent={overview.kpis.totalOrders.growthPercent}
              direction={overview.kpis.totalOrders.direction}
              icon={ShoppingBag}
            />
            <KpiMetricCard
              label="Total Sellers"
              value={formatNumber(overview.kpis.totalSellers.totalCount)}
              footnote={`+${formatNumber(overview.kpis.totalSellers.current)} in selected range`}
              growthPercent={overview.kpis.totalSellers.growthPercent}
              direction={overview.kpis.totalSellers.direction}
              icon={Store}
            />
            <KpiMetricCard
              label="Total Customers"
              value={formatNumber(overview.kpis.totalCustomers.totalCount)}
              footnote={`+${formatNumber(overview.kpis.totalCustomers.current)} in selected range`}
              growthPercent={overview.kpis.totalCustomers.growthPercent}
              direction={overview.kpis.totalCustomers.direction}
              icon={Users}
            />
            <KpiMetricCard
              label="Total Products"
              value={formatNumber(overview.kpis.totalProducts.totalCount)}
              footnote={`+${formatNumber(overview.kpis.totalProducts.current)} added in range`}
              growthPercent={overview.kpis.totalProducts.growthPercent}
              direction={overview.kpis.totalProducts.direction}
              icon={Package}
            />
            <KpiMetricCard
              label="Pending Payments"
              value={formatBdt(overview.kpis.pendingPayments.current)}
              footnote={`${formatNumber(overview.kpis.pendingPayments.pendingCount)} pending orders`}
              growthPercent={overview.kpis.pendingPayments.growthPercent}
              direction={overview.kpis.pendingPayments.direction}
              restricted={overview.kpis.pendingPayments.restricted}
              icon={Clock}
            />
          </div>

          {/* 10 Clean Minimal Navigation Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-foreground">Analytics &amp; Reports Modules</h2>
              <span className="text-xs text-muted-foreground">Select any module to open full interactive analytics</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {permittedAnalyticsModules.map((mod) => {
                const Icon = mod.icon;
                const locked = Boolean(mod.requiresFinancial && !canViewFinancial);
                return (
                  <Button variant="plain" size="plain"
                    key={mod.key}
                    type="button"
                    onClick={() => selectModule(mod.key)}
                    className="group bg-card rounded-xl border border-border hover:border-primary p-5 text-left flex flex-col justify-between gap-4 transition-colors cursor-pointer"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-2xs font-bold tabular-nums text-muted-foreground">
                          {locked ? (
                            <span className="inline-flex items-center gap-1 text-warning">
                              <Lock className="w-3 h-3" /> Financial
                            </span>
                          ) : (
                            mod.number
                          )}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                          {mod.title}
                        </h3>
                        <p className="text-xs text-info mt-1 leading-relaxed">
                          {mod.shortDescription}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border flex items-center justify-between text-xs font-semibold text-primary">
                      <span>View Details</span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </Button>
                );
              })}
            </div>
          </div>
        </div>
      ) : activeModule && moduleData?.data && loadedModuleKey === activeModule ? (
        <div ref={captureRef}>
          {activeModule === 'business-overview' && (
            <BusinessOverviewDetailView
              data={moduleData.data}
              canViewFinancial={canViewFinancial}
              onNavigateModule={(nextMod) => selectModule(nextMod)}
            />
          )}
          {activeModule === 'sales' && (
            <SalesAnalyticsDetailView data={moduleData.data} onInspect={setInspectedEntity} />
          )}
          {activeModule === 'revenue-profit' && (
            <RevenueProfitDetailView
              data={moduleData.data}
              onRefresh={() => loadAnalyticsData(true)}
              onShowToast={onShowToast}
            />
          )}
          {activeModule === 'orders' && (
            <OrderAnalyticsDetailView data={moduleData.data} onInspect={setInspectedEntity} />
          )}
          {activeModule === 'sellers' && (
            <SellerAnalyticsDetailView
              data={moduleData.data}
              canViewFinancial={canViewFinancial}
              onInspect={setInspectedEntity}
            />
          )}
          {activeModule === 'customers' && (
            <CustomerAnalyticsDetailView data={moduleData.data} onInspect={setInspectedEntity} />
          )}
          {activeModule === 'products-categories' && (
            <ProductCategoryDetailView data={moduleData.data} onInspect={setInspectedEntity} />
          )}
          {activeModule === 'payment-financial' && (
            <PaymentFinancialDetailView data={moduleData.data} onInspect={setInspectedEntity} />
          )}
          {activeModule === 'delivery-operations' && (
            <DeliveryOperationsDetailView data={moduleData.data} />
          )}
          {activeModule === 'marketing-traffic' && (
            <MarketingTrafficDetailView data={moduleData.data} />
          )}
        </div>
      ) : null}

      <EntityInspectorModal entity={inspectedEntity} onClose={() => setInspectedEntity(null)} />
    </div>
  );
};
