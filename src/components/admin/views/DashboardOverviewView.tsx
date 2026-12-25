import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Store,
  ShoppingBag,
  Building2,
  Globe,
  UserCheck,
  BadgeCheck,
  Star,
  Package,
  ShoppingCart,
  AlertTriangle,
  Boxes,
  Truck,
  TrendingUp,
  Users2,
  MessageSquareShare,
  CreditCard,
  Clock,
  RotateCcw,
  CheckCircle2,
  XCircle,
  RefreshCw,
  BellRing,
  ArrowRight,
  ShieldAlert,
  DollarSign,
  Activity,
  Layers,
  Calendar,
  CalendarDays,
  Download,
  X,
  ChevronDown,
} from 'lucide-react';
import { AdminViewKey } from '../AdminSidebar';
import { adminApi, AdminOverviewStats } from '../../../services/adminApi';
import { useAuth } from '../../../context/AuthContext';
import {
  canSeeSidebarModule,
  hasModuleActionPermission,
  hasOverviewCardPermission,
  mapViewKeyToModule,
} from '../../../utils/rbacCatalog';
import { Alert, AlertDescription } from '../../ui/alert';
import { Button } from '../../ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover';
import { Input } from '../../ui/input';
import { cn } from '../../../lib/utils';
import { Card } from '../../ui/card';
import { Badge } from '../../ui/badge';
import { LineChart } from '../../LineChart';
import { Label } from '../../ui/label';

interface DashboardOverviewViewProps {
  onNavigateView: (view: AdminViewKey) => void;
  onOpenProfileSecurity: () => void;
  onShowToast: (msg: string) => void;
}

export const DashboardOverviewView: React.FC<DashboardOverviewViewProps> = ({
  onNavigateView,
  onShowToast,
}) => {
  const { user } = useAuth();
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const latestRequest = useRef(0);

  // --- Date Range Calendar Filter State ---
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [datePreset, setDatePreset] = useState<'lifetime' | 'today' | 'last7' | 'last30' | 'thisMonth' | 'custom'>('lifetime');
  const [showDatePicker, setShowDatePicker] = useState<boolean>(false);

  const loadData = async (range = { startDate, endDate }) => {
    const request = ++latestRequest.current;
    try {
      const statsRes = await adminApi.getOverviewStats(range);
      if (request !== latestRequest.current) return;
      if (statsRes.success && statsRes.data) {
        setStats(statsRes.data);
        setLoadError('');
      } else {
        setLoadError(statsRes.error || 'The dashboard could not be loaded.');
      }
    } catch (err) {
      console.error('Error loading dashboard overview:', err);
      if (request === latestRequest.current) setLoadError('The dashboard could not be loaded.');
    } finally {
      if (request === latestRequest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    void loadData({ startDate, endDate });
  }, [startDate, endDate]);

  const handleRefresh = () => {
    setRefreshing(true);
    void loadData();
  };

  // Quick preset handlers
  const handleSelectPreset = (preset: 'lifetime' | 'today' | 'last7' | 'last30' | 'thisMonth') => {
    const todayStr = new Date().toISOString().split('T')[0];
    setDatePreset(preset);

    if (preset === 'lifetime') {
      setStartDate('');
      setEndDate('');
      onShowToast('Filter reset to All-Time Lifetime Data');
    } else if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
      onShowToast(`Filtered for Today (${todayStr})`);
    } else if (preset === 'last7') {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      const startStr = d.toISOString().split('T')[0];
      setStartDate(startStr);
      setEndDate(todayStr);
      onShowToast(`Filtered for Last 7 Days (${startStr} to ${todayStr})`);
    } else if (preset === 'last30') {
      const d = new Date();
      d.setDate(d.getDate() - 29);
      const startStr = d.toISOString().split('T')[0];
      setStartDate(startStr);
      setEndDate(todayStr);
      onShowToast(`Filtered for Last 30 Days (${startStr} to ${todayStr})`);
    } else if (preset === 'thisMonth') {
      const d = new Date();
      const firstDay = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
      setStartDate(firstDay);
      setEndDate(todayStr);
      onShowToast(`Filtered for This Month (${firstDay} to ${todayStr})`);
    }
  };

  const handleClearFilter = () => {
    setDatePreset('lifetime');
    setStartDate('');
    setEndDate('');
    onShowToast('Calendar date filter cleared - Showing Lifetime Data');
  };

  const isFiltered = datePreset !== 'lifetime' && (Boolean(startDate) || Boolean(endDate));

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-center">
        <RefreshCw className="w-8 h-8 text-primary animate-spin mb-3" />
        <p className="text-xs text-muted-foreground font-semibold">Loading Dashboard Overview...</p>
      </div>
    );
  }

  const cards = stats?.dashboard?.cards || {};
  const taka = (amount = 0) => `৳${amount.toLocaleString('en-US')}`;

  const primaryMetrics = [
    {
      cardId: 'total_customers',
      label: 'Total Customers',
      value: (cards.total_customers?.count || 0).toLocaleString('en-US'),
      subtext: 'Buyer accounts',
      icon: Users,
      color: 'text-info',
      bgColor: 'bg-info/8 border-info/20',
      actionView: 'manage-customers' as AdminViewKey,
    },
    {
      cardId: 'total_sellers',
      label: 'Total Sellers',
      value: (cards.total_sellers?.count || 0).toLocaleString('en-US'),
      subtext: 'Seller accounts',
      icon: Store,
      color: 'text-primary',
      bgColor: 'bg-primary/8 border-primary/20',
      actionView: 'manage-sellers' as AdminViewKey,
    },
    {
      cardId: 'total_retailers',
      label: 'Total Retailers',
      value: (cards.total_retailers?.count || 0).toLocaleString('en-US'),
      subtext: 'Retail sellers',
      icon: ShoppingBag,
      color: 'text-success',
      bgColor: 'bg-success/8 border-success/20',
      actionView: 'manage-sellers' as AdminViewKey,
    },
    {
      cardId: 'total_wholesalers',
      label: 'Total Wholesalers',
      value: (cards.total_wholesalers?.count || 0).toLocaleString('en-US'),
      subtext: 'Wholesale sellers',
      icon: Building2,
      color: 'text-info',
      bgColor: 'bg-info/8 border-info/20',
      actionView: 'manage-sellers' as AdminViewKey,
    },
    {
      cardId: 'total_importers',
      label: 'Total Importers',
      value: (cards.total_importers?.count || 0).toLocaleString('en-US'),
      subtext: 'Import sellers',
      icon: Globe,
      color: 'text-info',
      bgColor: 'bg-info/8 border-info/20',
      actionView: 'manage-sellers' as AdminViewKey,
    },
    {
      cardId: 'active_sellers',
      label: 'Active Sellers',
      value: (cards.active_sellers?.count || 0).toLocaleString('en-US'),
      subtext: 'With products on sale',
      icon: UserCheck,
      color: 'text-primary',
      bgColor: 'bg-primary/8 border-primary/20',
      actionView: 'manage-sellers' as AdminViewKey,
    },
    {
      cardId: 'verified_sellers',
      label: 'Total Verified Sellers',
      value: (cards.verified_sellers?.count || 0).toLocaleString('en-US'),
      subtext: 'Approved sellers',
      icon: BadgeCheck,
      color: 'text-primary',
      bgColor: 'bg-primary/8 border-primary/20',
      actionView: 'seller-verification' as AdminViewKey,
    },
    {
      cardId: 'top_rated_sellers',
      label: 'Total Top-Rated Sellers',
      value: (cards.top_rated_sellers?.count || 0).toLocaleString('en-US'),
      subtext: '4.8★ and above',
      icon: Star,
      color: 'text-warning',
      bgColor: 'bg-warning/8 border-warning/20',
      actionView: 'review-rating' as AdminViewKey,
    },
    {
      cardId: 'live_products',
      label: 'Live Products',
      value: (cards.live_products?.count || 0).toLocaleString('en-US'),
      subtext: 'On sale now',
      icon: Package,
      color: 'text-primary',
      bgColor: 'bg-primary/8 border-primary/20',
      actionView: 'manage-product' as AdminViewKey,
    },
    {
      cardId: 'total_orders',
      label: 'Total Orders',
      value: (cards.total_orders?.count || 0).toLocaleString('en-US'),
      subtext: 'All order types',
      icon: ShoppingCart,
      color: 'text-foreground',
      bgColor: 'bg-muted border-border',
      actionView: 'order-management' as AdminViewKey,
    },
    {
      cardId: 'out_of_stock_products',
      label: 'Out of Stock Products',
      value: (cards.out_of_stock_products?.count || 0).toLocaleString('en-US'),
      subtext: 'Need restocking',
      icon: AlertTriangle,
      color: 'text-destructive',
      bgColor: 'bg-destructive/8 border-destructive/20',
      actionView: 'manage-product' as AdminViewKey,
    },
    {
      cardId: 'wholesale_orders',
      label: 'Wholesale Orders',
      value: (cards.wholesale_orders?.count || 0).toLocaleString('en-US'),
      subtext: 'Wholesale',
      icon: Boxes,
      color: 'text-info',
      bgColor: 'bg-info/8 border-info/20',
      actionView: 'order-management' as AdminViewKey,
    },
    {
      cardId: 'importer_orders',
      label: 'Importer Orders',
      value: (cards.importer_orders?.count || 0).toLocaleString('en-US'),
      subtext: 'Import',
      icon: Truck,
      color: 'text-info',
      bgColor: 'bg-info/8 border-info/20',
      actionView: 'order-management' as AdminViewKey,
    },
    {
      cardId: 'total_revenue',
      label: 'Total Revenue',
      value: taka(cards.total_revenue?.amount),
      subtext: 'Order value, without cancelled and returned',
      icon: DollarSign,
      color: 'text-success',
      bgColor: 'bg-success/8 border-success/20',
      actionView: 'payment-requests' as AdminViewKey,
    },
    {
      cardId: 'direct_sales',
      label: 'Direct Sales',
      value: taka(cards.direct_sales?.amount),
      subtext: 'Retail order value',
      icon: TrendingUp,
      color: 'text-primary',
      bgColor: 'bg-primary/8 border-primary/20',
      actionView: 'order-management' as AdminViewKey,
    },
    {
      cardId: 'total_groups',
      label: 'Total Groups',
      value: (cards.total_groups?.count || 0).toLocaleString('en-US'),
      subtext: 'Active groups',
      icon: Users2,
      color: 'text-info',
      bgColor: 'bg-info/8 border-info/20',
      actionView: 'manage-market-feed' as AdminViewKey,
    },
    {
      cardId: 'group_posts',
      label: 'Group Posts',
      value: (cards.group_posts?.count || 0).toLocaleString('en-US'),
      subtext: 'Posts in groups',
      icon: MessageSquareShare,
      color: 'text-info',
      bgColor: 'bg-info/8 border-info/20',
      actionView: 'manage-feed-post' as AdminViewKey,
    },
  ];

  // --- Order Fulfillment Tracking ---
  const fulfillmentStages = [
    {
      cardId: 'pending_advance',
      label: 'Pending Advance',
      count: `${cards.pending_advance?.count || 0} orders`,
      amount: taka(cards.pending_advance?.amount),
      statusNote: 'Waiting for the advance payment',
      icon: Clock,
      color: 'text-warning',
      badgeBg: 'bg-warning/14 text-warning',
      cardBg: 'bg-warning/4 border-warning/30',
      actionView: 'advance-payment-orders' as AdminViewKey,
    },
    {
      cardId: 'advance_paid',
      label: 'Advance Paid',
      count: `${cards.advance_paid?.count || 0} orders`,
      amount: taka(cards.advance_paid?.amount),
      statusNote: 'Advance payment confirmed',
      icon: CreditCard,
      color: 'text-primary',
      badgeBg: 'bg-primary/14 text-primary',
      cardBg: 'bg-primary/4 border-primary/30',
      actionView: 'advance-payment-orders' as AdminViewKey,
    },
    {
      cardId: 'hold_low_stock',
      label: 'Hold & Low Stock',
      count: `${cards.hold_low_stock?.count || 0} orders`,
      amount: '',
      statusNote: 'New orders with low or no stock',
      icon: AlertTriangle,
      color: 'text-destructive',
      badgeBg: 'bg-destructive/14 text-destructive',
      cardBg: 'bg-destructive/4 border-destructive/30',
      actionView: 'order-management' as AdminViewKey,
    },
    {
      cardId: 'processing',
      label: 'Processing',
      count: `${cards.processing?.count || 0} orders`,
      amount: taka(cards.processing?.amount),
      statusNote: 'Being packed',
      icon: Layers,
      color: 'text-info',
      badgeBg: 'bg-info/14 text-info',
      cardBg: 'bg-info/4 border-info/30',
      actionView: 'order-management' as AdminViewKey,
    },
    {
      cardId: 'shipped',
      label: 'Shipped',
      count: `${cards.shipped?.count || 0} orders`,
      amount: taka(cards.shipped?.amount),
      statusNote: 'Ready to ship or with the courier',
      icon: Truck,
      color: 'text-info',
      badgeBg: 'bg-info/14 text-info',
      cardBg: 'bg-info/4 border-info/30',
      actionView: 'delivery-settings' as AdminViewKey,
    },
    {
      cardId: 'delivered',
      label: 'Delivered',
      count: `${cards.delivered?.count || 0} orders`,
      amount: taka(cards.delivered?.amount),
      statusNote: 'Received by customers',
      icon: CheckCircle2,
      color: 'text-success',
      badgeBg: 'bg-success/14 text-success',
      cardBg: 'bg-success/4 border-success/30',
      actionView: 'order-management' as AdminViewKey,
    },
    {
      cardId: 'cancelled_orders',
      label: 'Cancelled Orders',
      count: `${cards.cancelled_orders?.count || 0} orders`,
      amount: '',
      statusNote: 'Cancelled or rejected',
      icon: XCircle,
      color: 'text-muted-foreground',
      badgeBg: 'bg-muted text-foreground',
      cardBg: 'bg-muted border-border',
      actionView: 'order-management' as AdminViewKey,
    },
    {
      cardId: 'returns_refunds',
      label: 'Returns & Refunds',
      count: `${cards.returns_refunds?.count || 0} orders`,
      amount: '',
      statusNote: 'Returned or refunded',
      icon: RotateCcw,
      color: 'text-warning',
      badgeBg: 'bg-warning/14 text-warning',
      cardBg: 'bg-warning/4 border-warning/30',
      actionView: 'order-management' as AdminViewKey,
    },
  ];

  const visiblePrimaryMetrics = primaryMetrics.filter((m) =>
    hasOverviewCardPermission(user, m.cardId)
  );
  const visibleFulfillmentStages = fulfillmentStages.filter((s) =>
    hasOverviewCardPermission(user, s.cardId)
  );
  const visibleCharts = [
    { cardId: 'chart_daily_sales', title: 'Daily Sales', period: 'Last 7 days', changeLabel: 'vs previous 7 days', color: 'var(--primary)', format: taka },
    { cardId: 'chart_monthly_revenue', title: 'Monthly Revenue', period: 'This month', changeLabel: 'vs last month', color: 'var(--info)', format: taka },
    { cardId: 'chart_user_growth', title: 'User Growth', period: 'Customers and sellers', changeLabel: 'this month', color: 'var(--success)', format: (n: number) => `${n.toLocaleString('en-US')} users` },
    { cardId: 'chart_platform_activity', title: 'Page Views', period: 'Last 7 days', changeLabel: 'vs previous 7 days', color: 'var(--warning)', format: (n: number) => `${n.toLocaleString('en-US')} views` },
  ].flatMap((chart) => {
    const data = stats?.dashboard?.charts[chart.cardId];
    return data && hasOverviewCardPermission(user, chart.cardId) ? [{ ...chart, data }] : [];
  });
  const anyVisibleChart = visibleCharts.length > 0;
  const alerts = stats?.dashboard?.alerts;
  const canRealtimeAlerts = Boolean(alerts) && hasOverviewCardPermission(user, 'realtime_alerts');
  const canExportOverviewCsv = hasModuleActionPermission(user, 'overview', 'export_csv');

  const handleCardNavigate = (view: AdminViewKey) => {
    const mod = mapViewKeyToModule(view);
    if (mod && !canSeeSidebarModule(user, mod)) return;
    onNavigateView(view);
  };

  // CSV Export Handler (Strictly exports permitted cards & gated by overview:export_csv)
  const handleExportCSV = () => {
    if (!canExportOverviewCsv) {
      onShowToast('Access Denied: Overview CSV export permission is required.');
      return;
    }
    const dateRangeLabel = isFiltered
      ? `${startDate || 'Start'} to ${endDate || 'End'}`
      : 'All Time (Full Lifetime Data)';

    const csvRows: string[][] = [];

    // Title & Metadata
    csvRows.push(['AR Market BD - Dashboard Overview Analytics Report']);
    csvRows.push(['Export Timestamp', new Date().toLocaleString()]);
    csvRows.push(['Filter Status', isFiltered ? 'Custom Date Range Filter Applied' : 'Lifetime All-Time Data']);
    csvRows.push(['Date Range Filter', dateRangeLabel]);
    csvRows.push([]);

    if (visiblePrimaryMetrics.length > 0) {
      csvRows.push([`SECTION 1: PRIMARY PERFORMANCE METRICS (${visiblePrimaryMetrics.length} INDICATORS)`]);
      csvRows.push(['Metric Indicator Name', 'Value', 'Subtext / Period Note', 'Target Module View']);
      visiblePrimaryMetrics.forEach((m) => {
        csvRows.push([m.label, m.value.toString().replace(/,/g, ''), m.subtext, m.actionView]);
      });
      csvRows.push([]);
    }

    if (visibleFulfillmentStages.length > 0) {
      csvRows.push([`SECTION 2: ORDER FULFILLMENT TRACKING (${visibleFulfillmentStages.length} STAGES)`]);
      csvRows.push(['Operational Stage', 'Order Volume', 'Amount / Status Note', 'Status Note Details']);
      visibleFulfillmentStages.forEach((s) => {
        csvRows.push([s.label, s.count, s.amount, s.statusNote]);
      });
      csvRows.push([]);
    }

    const csvString = csvRows
      .map((row) =>
        row
          .map((cell) => {
            const escaped = (cell ?? '').toString().replace(/"/g, '""');
            return `"${escaped}"`;
          })
          .join(',')
      )
      .join('\n');

    const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = `AR_Market_BD_Dashboard_Overview_${
      isFiltered ? `${startDate}_to_${endDate}` : 'Lifetime'
    }.csv`;
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onShowToast(
      isFiltered
        ? `Exported filtered CSV report (${startDate} to ${endDate})`
        : 'Exported all-time lifetime CSV dashboard report!'
    );
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-150">
      {/* Top Header Row with Date Range Filter, Export CSV & Refresh */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-border">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 mb-1">
            <Activity className="w-3 h-3 text-primary" />
            <span>Executive Command Center</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight font-display">
            Dashboard Overview
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time performance metrics, order fulfillment pipeline, and automated analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Custom Date Range Calendar Filter Dropdown Button */}
          <div className="relative">
            <Popover open={showDatePicker} onOpenChange={setShowDatePicker}>
<PopoverTrigger asChild>
<Button
              type="button"
              variant="outline"
            >
              <CalendarDays data-icon="inline-start" />
              <span>
                {isFiltered
                  ? `${startDate || 'Start'} → ${endDate || 'End'}`
                  : 'Lifetime Stats (All Time)'}
              </span>
              <ChevronDown data-icon="inline-end" />
            </Button>
</PopoverTrigger>

            {/* Date Filter Badge Clear Button if active */}
            {isFiltered && (
              <Button
                type="button"
                onClick={handleClearFilter}
                variant="destructive" size="icon-xs" aria-label="Reset Calendar Filter" className="absolute -top-1.5 -right-1.5 z-10 rounded-full"
                title="Reset Calendar Filter"
              >
                <X />
              </Button>
            )}

            {/* Popover Calendar Picker Modal / Menu */}
            <PopoverContent align="end" className="block w-80 p-4">
                <div className="flex items-center justify-between pb-2.5 border-b border-border mb-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <Calendar className="w-4 h-4 text-primary" />
                    <span>Filter Overview by Date Range</span>
                  </div>
                  <Button aria-label="Close"
                    type="button"
                    onClick={() => setShowDatePicker(false)}
                    variant="ghost" size="icon-xs"
                  >
                    <X />
                  </Button>
                </div>

                {/* Quick Preset Buttons */}
                <div className="mb-3">
                  <label className="block text-2xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                    Quick Filter Presets
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { key: 'lifetime', label: 'All Time' },
                      { key: 'today', label: 'Today' },
                      { key: 'last7', label: 'Last 7 Days' },
                      { key: 'last30', label: 'Last 30 Days' },
                      { key: 'thisMonth', label: 'This Month' },
                    ].map((p) => (
                      <Button
                        key={p.key}
                        type="button"
                        onClick={() => handleSelectPreset(p.key as any)}
                        variant={datePreset === p.key ? 'default' : 'secondary'} size="xs"
                      >
                        {p.label}
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Custom Start & End Date Inputs */}
                <div className="space-y-2.5 pt-2 border-t border-border">
                  <label className="block text-2xs font-bold text-muted-foreground uppercase tracking-wider">
                    Custom Date Pickers
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label htmlFor="dashboard-overview-start-date" className="block text-2xs font-semibold text-muted-foreground mb-1">Start Date</Label>
                      <Input id="dashboard-overview-start-date"
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                          setStartDate(e.target.value);
                          setDatePreset('custom');
                        }}
                        className="font-mono"
                      />
                    </div>
                    <div>
                      <Label htmlFor="dashboard-overview-end-date" className="block text-2xs font-semibold text-muted-foreground mb-1">End Date</Label>
                      <Input id="dashboard-overview-end-date"
                        type="date"
                        value={endDate}
                        onChange={(e) => {
                          setEndDate(e.target.value);
                          setDatePreset('custom');
                        }}
                        className="font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="flex items-center gap-2 pt-3 mt-3 border-t border-border">
                  <Button
                    type="button"
                    onClick={() => {
                      setShowDatePicker(false);
                      if (startDate || endDate) {
                        onShowToast(`Applied Date Filter (${startDate || 'Start'} to ${endDate || 'End'})`);
                      }
                    }}
                    size="sm" className="flex-1"
                  >
                    Apply Filter
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      handleClearFilter();
                      setShowDatePicker(false);
                    }}
                    variant="secondary" size="sm"
                  >
                    Reset
                  </Button>
                </div>
              </PopoverContent>
</Popover>
          </div>

          {/* Export CSV Button */}
          {canExportOverviewCsv && (
            <Button
              type="button"
              onClick={handleExportCSV}
              title={isFiltered ? 'Export Filtered Date Range Data to CSV' : 'Export Lifetime Overview Data to CSV'}
            >
              <Download data-icon="inline-start" />
              <span>Export CSV</span>
            </Button>
          )}

          {/* Refresh Button */}
          <Button
            type="button"
            onClick={handleRefresh}
            variant="outline"
            title="Refresh All Metrics"
          >
            <RefreshCw data-icon="inline-start" className={cn(refreshing ? 'animate-spin' : '')} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {loadError && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      )}

      {/* Active Date Range Filter Banner */}
      {isFiltered && (
        <div className="p-3 bg-primary/7 border border-primary/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-primary font-bold shadow-2xs">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary shrink-0" />
            <span>
              Showing Filtered Analytics Overview ({startDate || 'Start Date'} to {endDate || 'End Date'})
            </span>
          </div>
          <Button
            type="button"
            onClick={handleClearFilter}
            variant="destructive" size="sm" className="self-end sm:self-auto"
          >
            Reset to Lifetime Data
          </Button>
        </div>
      )}

      {/* ========================================================
          2. Primary Performance Metrics Section
      ======================================================== */}
      {visiblePrimaryMetrics.length > 0 && (
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Primary Performance Metrics ({visiblePrimaryMetrics.length} Key Indicators)
            </h2>
          </div>
          <span className="text-2xs font-semibold text-muted-foreground">
            Live Synchronized
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-3.5">
          {visiblePrimaryMetrics.map((metric) => {
            const IconComp = metric.icon;
            return (
              <Card
                key={metric.cardId}
                onClick={() => handleCardNavigate(metric.actionView)}
                className="p-4 hover:shadow-md hover:border-primary/50 transition-all cursor-pointer group flex flex-col justify-between gap-0 overflow-visible"
              >
                <div className="flex items-center justify-between mb-2.5">
                  <div
                    className={`w-8 h-8 rounded-xl ${metric.bgColor} flex items-center justify-center ${metric.color} shadow-2xs group-hover:scale-105 transition-transform`}
                  >
                    <IconComp className="w-4 h-4" />
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                </div>

                <div>
                  <div className="text-lg font-bold text-foreground tracking-tight leading-none mb-1">
                    {metric.value}
                  </div>
                  <h3 className="text-xs font-bold text-foreground leading-tight">
                    {metric.label}
                  </h3>
                  <p className="text-2xs text-muted-foreground mt-1 font-medium truncate">
                    {metric.subtext}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      </section>
      )}

      {/* ========================================================
          3. Order Fulfillment Tracking Section
      ======================================================== */}
      {visibleFulfillmentStages.length > 0 && (
      <section className="space-y-3.5 pt-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Order Fulfillment Tracking ({visibleFulfillmentStages.length} Operational Stages)
            </h2>
          </div>
          <span className="text-2xs font-semibold text-muted-foreground">
            Escrow & Delivery Pipelines
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visibleFulfillmentStages.map((stage) => {
            const IconComp = stage.icon;
            return (
              <div
                key={stage.cardId}
                onClick={() => handleCardNavigate(stage.actionView)}
                className={`rounded-2xl p-4.5 border ${stage.cardBg} bg-card shadow-2xs hover:shadow-md hover:border-primary transition-all cursor-pointer group flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-xl bg-muted border border-border flex items-center justify-center ${stage.color}`}>
                        <IconComp className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-foreground leading-tight">
                          {stage.label}
                        </h4>
                        <span className="text-2xs font-bold text-muted-foreground block mt-0.5">
                          {stage.amount}
                        </span>
                      </div>
                    </div>

                    <span className={`text-2xs font-bold px-2 py-0.5 rounded-full ${stage.badgeBg}`}>
                      {stage.count}
                    </span>
                  </div>

                  <p className="text-2xs text-muted-foreground leading-snug">
                    {stage.statusNote}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-border flex items-center justify-between text-2xs font-bold text-primary group-hover:underline">
                  <span>Manage Stage Orders</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* ========================================================
          4. Charts & Analytics Section
      ======================================================== */}
      {(anyVisibleChart || canRealtimeAlerts) && (
      <section className="space-y-3.5 pt-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-info" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Charts & Real-Time Alerts
            </h2>
          </div>
          <span className="text-2xs font-semibold text-muted-foreground">
            Interactive Visual Analytics
          </span>
        </div>

        {/* Line Charts Grid */}
        {anyVisibleChart && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {visibleCharts.map((chart) => (
            <LineChart
              key={chart.cardId}
              title={chart.title}
              badgeText={chart.period}
              metricValue={chart.format(chart.data.total)}
              changePercent={chart.data.changePercent}
              changeLabel={chart.changeLabel}
              data={chart.data.points.map((point) => point.value)}
              labels={chart.data.points.map((point) => point.label)}
              strokeColor={chart.color}
              fillGradientId={`overview-${chart.cardId}`}
            />
          ))}
        </div>
        )}

        {/* Real-Time Alerts Box */}
        {canRealtimeAlerts && (
        <div className="dark bg-brand text-brand-foreground rounded-2xl p-5 border border-border shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-brand-foreground/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center text-brand-foreground/80">
                <BellRing className="w-5 h-5 text-brand-foreground/80 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-brand-foreground font-display">
                    Real-Time System Alerts
                  </h3>
                  <Badge variant="soft" >
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                    Live Monitoring
                  </Badge>
                </div>
                <p className="text-2xs text-brand-foreground/65 mt-0.5">
                  Critical operational events requiring admin attention.
                </p>
              </div>
            </div>

            {canSeeSidebarModule(user, 'activity-logs') && (
              <Button
                type="button"
                onClick={() => {
                  handleCardNavigate('activity-logs');
                  onShowToast('Navigating to Activity & Alert Logs');
                }}
                className="self-start sm:self-auto"
              >
                <span>View Log History</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-4">
            <div
              onClick={() => handleCardNavigate('seller-verification')}
              className="p-3.5 rounded-xl bg-brand-foreground/5 border border-brand-foreground/10 hover:border-brand-foreground/30 hover:bg-brand-foreground/10 transition-all cursor-pointer flex items-start justify-between gap-3 group"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-warning/20 border border-warning/30 text-rating flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-brand-foreground/90 group-hover:text-rating transition-colors">
                    Seller verification
                  </h4>
                  <p className="text-2xs text-brand-foreground/65 mt-0.5">
                    {alerts?.pendingSellers || 0} sellers are waiting for approval.
                  </p>
                </div>
              </div>
              {Boolean(alerts?.pendingSellers) && (
                <Badge variant="warning" className="shrink-0">
                  Pending Review
                </Badge>
              )}
            </div>

            <div
              onClick={() => handleCardNavigate('low-stock-products')}
              className="p-3.5 rounded-xl bg-brand-foreground/5 border border-brand-foreground/10 hover:border-brand-foreground/30 hover:bg-brand-foreground/10 transition-all cursor-pointer flex items-start justify-between gap-3 group"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-destructive/20 border border-destructive/30 text-brand-foreground/80 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-brand-foreground/90 group-hover:text-brand-foreground/80 transition-colors">
                    Low stock
                  </h4>
                  <p className="text-2xs text-brand-foreground/65 mt-0.5">
                    {alerts?.lowStockProducts || 0} products are low on stock.
                  </p>
                </div>
              </div>
              {Boolean(alerts?.lowStockProducts) && (
                <Badge variant="destructive" className="shrink-0">
                  Action Required
                </Badge>
              )}
            </div>
          </div>
        </div>
        )}
      </section>
      )}
    </div>
  );
};
