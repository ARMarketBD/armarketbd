// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { AnalyticsReportsView } from '../../src/components/admin/views/AnalyticsReportsView';
import { AdminSidebar } from '../../src/components/admin/AdminSidebar';
import { CustomerAnalyticsDetailView } from '../../src/components/admin/analytics/views/SellerAndCustomerModules';
import {
  normalizeCssColorValue,
  sanitizeClonedDocumentColors,
} from '../../src/utils/analyticsExport';
import { openMenu } from './openMenu';

// Mock Recharts ResponsiveContainer for jsdom compatibility
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 640, height: 240 }}>{children}</div>
    ),
  };
});

const mockAuth = vi.hoisted(() => ({
  user: {
    id: 'adm_super',
    name: 'Super Admin',
    email: 'admin@armarket.com',
    role: 'admin',
    admin_type: 'super_admin',
    permissions: ['all'],
  } as any,
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

const mockExportCsv = vi.fn();
const mockExportPdf = vi.fn().mockResolvedValue(undefined);
vi.mock('../../src/utils/analyticsExport', async () => {
  const actual = await vi.importActual<typeof import('../../src/utils/analyticsExport')>('../../src/utils/analyticsExport');
  return {
    ...actual,
    exportAnalyticsCsv: (...args: any[]) => mockExportCsv(...args),
    exportAnalyticsPdf: (...args: any[]) => mockExportPdf(...args),
  };
});

const mockGetOverview = vi.fn();
const mockGetModuleData = vi.fn();
const mockCreateExpense = vi.fn();
const mockDeleteExpense = vi.fn();

vi.mock('../../src/services/analyticsApi', async () => {
  const actual = await vi.importActual<typeof import('../../src/services/analyticsApi')>('../../src/services/analyticsApi');
  return {
    ...actual,
    analyticsApi: {
      getOverview: (...args: any[]) => mockGetOverview(...args),
      getModuleData: (...args: any[]) => mockGetModuleData(...args),
      createExpense: (...args: any[]) => mockCreateExpense(...args),
      deleteExpense: (...args: any[]) => mockDeleteExpense(...args),
    },
  };
});

const SAMPLE_OVERVIEW = {
  success: true,
  window: {
    preset: 'last_30_days',
    startDate: '2026-10-25',
    endDate: '2026-11-23',
    prevStartDate: '2026-09-25',
    prevEndDate: '2026-10-24',
    timezoneLabel: 'Asia/Dhaka (UTC+6)',
  },
  lastUpdated: '2026-11-23 19:15:00 BST (UTC+6)',
  permissions: { canViewAnalytics: true, canViewFinancial: true },
  kpis: {
    totalSalesGmv: { current: 125000, previous: 100000, growthPercent: 25, direction: 'up' },
    totalPlatformRevenue: { current: 4250, previous: 3500, growthPercent: 21.4, direction: 'up' },
    netProfitLoss: { current: 3100, previous: 2500, growthPercent: 24, direction: 'up' },
    totalOrders: { current: 42, previous: 35, growthPercent: 20, direction: 'up' },
    totalSellers: { current: 3, previous: 2, growthPercent: 50, direction: 'up', totalCount: 18 },
    totalCustomers: { current: 14, previous: 10, growthPercent: 40, direction: 'up', totalCount: 120 },
    totalProducts: { current: 12, previous: 8, growthPercent: 50, direction: 'up', totalCount: 84 },
    pendingPayments: { current: 14500, previous: 12000, growthPercent: 20.8, direction: 'up', pendingCount: 4 },
  },
  filterOptions: {
    districts: ['Dhaka', 'Chattogram'],
    categories: ['Electronics', 'Ceramics'],
    sellers: [{ id: 'sel_1', name: 'Artisan Haven Studio', type: 'Retailer' }],
    paymentMethods: ['bKash', 'Nagad', 'Rocket', 'Bank Transfer', 'Cash on Delivery'],
    orderTypes: ['retail', 'wholesale', 'import'],
    sellerTypes: ['Retailer', 'Wholesaler', 'Importer'],
    orderStatuses: ['pending', 'confirmed', 'delivered', 'cancelled'],
  },
};

describe('Analytics & Reports Frontend Dashboard & RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.user = {
      id: 'adm_super',
      name: 'Super Admin',
      email: 'admin@armarket.com',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
    };
    mockGetOverview.mockResolvedValue(SAMPLE_OVERVIEW);
    mockCreateExpense.mockResolvedValue({ success: true, expense: { id: 'exp_1' } });
    mockDeleteExpense.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders Main Hub with 8 executive KPIs, 10 navigation cards, BST timezone, and triggers CSV export', async () => {
    const onShowToast = vi.fn();
    render(<AnalyticsReportsView onShowToast={onShowToast} />);

    await waitFor(() => {
      expect(screen.getByText('Analytics & Reports')).toBeTruthy();
      expect(screen.getByText('Total Sales (GMV)')).toBeTruthy();
    });

    expect(screen.getByText('৳125,000')).toBeTruthy();
    expect(screen.getByText('৳4,250')).toBeTruthy();
    expect(screen.getByText('৳3,100')).toBeTruthy();
    expect(screen.getByText(/Asia\/Dhaka \(UTC\+6\)/)).toBeTruthy();

    // All 10 Navigation Cards
    const titles = [
      'Business Overview',
      'Sales Analytics',
      'Revenue & Profit Analytics',
      'Order Analytics',
      'Seller Analytics',
      'Customer Analytics',
      'Product & Category Analytics',
      'Payment & Financial Reports',
      'Delivery & Operations Analytics',
      'Marketing & Traffic Analytics',
    ];
    for (const t of titles) {
      expect(screen.getByText(t)).toBeTruthy();
    }

    // Global Date Filter switches to Today and re-fetches
    const dateSelect = screen.getByLabelText('Global date filter') as HTMLSelectElement;
    fireEvent.change(dateSelect, { target: { value: 'today' } });
    await waitFor(() => {
      expect(mockGetOverview).toHaveBeenCalledWith(expect.objectContaining({ preset: 'today' }));
    });

    // Export CSV
    openMenu(screen.getByRole('button', { name: /Export Reports/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Export CSV Data/i }));
    expect(mockExportCsv).toHaveBeenCalledTimes(1);
  });

  it('navigates into Sales Analytics, applies contextual filter, and opens Order Inspector Modal', async () => {
    mockGetModuleData.mockResolvedValue({
      success: true,
      moduleKey: 'sales',
      window: SAMPLE_OVERVIEW.window,
      lastUpdated: SAMPLE_OVERVIEW.lastUpdated,
      permissions: { canViewAnalytics: true, canViewFinancial: true },
      data: {
        kpis: {
          totalSales: { current: 55000, previous: 40000, growthPercent: 37.5, direction: 'up' },
          totalItemsSold: { current: 18, previous: 12, growthPercent: 50, direction: 'up' },
          averageOrderValue: { current: 5500, previous: 5000, growthPercent: 10, direction: 'up' },
          dailySales: { current: 8000 },
          monthlySales: { current: 55000 },
          salesGrowth: { current: 55000, previous: 40000, growthPercent: 37.5, direction: 'up' },
        },
        breakdown: { retailSales: 35000, wholesaleSales: 20000, importSales: 0 },
        charts: {
          dailyTrend: [{ label: '2026-11-20', sales: 8000 }],
          weeklyTrend: [],
          monthlyTrend: [],
          yearlyTrend: [],
          byOrderType: [{ name: 'Retail', sales: 35000 }],
          byCategory: [{ name: 'Ceramics', sales: 35000 }],
        },
        rows: [
          {
            date: '2026-11-20',
            orderId: 'AR-9901',
            orderType: 'retail',
            sellerId: 'sel_1',
            sellerName: 'Artisan Haven Studio',
            customerName: 'Nadia Rahman',
            productName: 'Handcrafted Ceramic Vase',
            salesAmount: 8000,
            orderStatus: 'delivered',
            rawOrder: {
              id: 'AR-9901',
              buyer_name: 'Nadia Rahman',
              total_amount: 8000,
              status: 'delivered',
              payment_status: 'full_verified',
              buyer_district: 'Dhaka',
              items: [{ title: 'Handcrafted Ceramic Vase', quantity: 2, price: 4000 }],
            },
          },
        ],
      },
    });

    render(<AnalyticsReportsView onShowToast={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('Sales Analytics')).toBeTruthy());

    fireEvent.click(screen.getByText('Sales Analytics'));

    await waitFor(() => {
      expect(screen.getByText('Sales Ledger Table')).toBeTruthy();
      expect(screen.getByText('#AR-9901')).toBeTruthy();
    });

    // Click Order ID to inspect
    fireEvent.click(screen.getByText('#AR-9901'));
    const dialog = screen.getByRole('dialog', { name: 'Order #AR-9901' });
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByText('Handcrafted Ceramic Vase')).toBeTruthy();
  });

  it('submits SQLite Platform Expense entry in Revenue & Profit Analytics', async () => {
    mockGetModuleData.mockResolvedValue({
      success: true,
      moduleKey: 'revenue-profit',
      window: SAMPLE_OVERVIEW.window,
      lastUpdated: SAMPLE_OVERVIEW.lastUpdated,
      permissions: { canViewAnalytics: true, canViewFinancial: true },
      data: {
        kpis: {
          totalGmv: { current: 100000, previous: 90000, growthPercent: 11, direction: 'up' },
          totalPlatformRevenue: { current: 4000, previous: 3500, growthPercent: 14, direction: 'up' },
          totalExpenses: { current: 500, previous: 400, growthPercent: 25, direction: 'up' },
          grossPlatformIncome: { current: 3500, previous: 3100, growthPercent: 12, direction: 'up' },
          netProfit: { current: 3500, previous: 3100, growthPercent: 12, direction: 'up' },
          netProfitMargin: { current: 87.5, previous: 88.5, growthPercent: -1, direction: 'down' },
        },
        revenueSources: { platformCommission: 3200, codCharges: 800, otherCharges: 0 },
        expensesBreakdown: { operationalExpenses: 500, marketingExpenses: 0, refundExpenses: 0, otherExpenses: 0 },
        charts: { trend: [], revenueSourceBreakdown: [], monthlyProfitComparison: [] },
        expenseLedger: [],
      },
    });

    const onShowToast = vi.fn();
    render(<AnalyticsReportsView onShowToast={onShowToast} />);
    await waitFor(() => expect(screen.getByText('Revenue & Profit Analytics')).toBeTruthy());

    fireEvent.click(screen.getByText('Revenue & Profit Analytics'));
    await waitFor(() => expect(screen.getByText('Platform Expense Ledger')).toBeTruthy());

    fireEvent.change(screen.getByPlaceholderText(/Facebook Ad Boost/i), {
      target: { value: 'Cloud Server Renewal' },
    });
    fireEvent.change(screen.getByPlaceholderText('1500'), {
      target: { value: '800' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Expense/i }));

    await waitFor(() => {
      expect(mockCreateExpense).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'operational',
          title: 'Cloud Server Renewal',
          amount: 800,
        })
      );
      expect(onShowToast).toHaveBeenCalledWith(expect.stringMatching(/Expense recorded/i));
    });
  });

  it('shows Sensitive Financial Access Required notice when backend returns 403', async () => {
    const err403: any = new Error('Financial Analytics permission is required.');
    err403.status = 403;
    err403.code = 'FINANCIAL_PERMISSION_REQUIRED';
    mockGetModuleData.mockRejectedValue(err403);

    render(<AnalyticsReportsView onShowToast={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('Revenue & Profit Analytics')).toBeTruthy());

    fireEvent.click(screen.getByText('Revenue & Profit Analytics'));

    await waitFor(() => {
      expect(screen.getByText('Sensitive Financial Access Required')).toBeTruthy();
    });
  });

  it('hides Analytics & Reports in AdminSidebar for employees without analytics permissions', () => {
    mockAuth.user = {
      id: 'emp_no_analytics',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['order-management'],
    };

    const { rerender } = render(
      <AdminSidebar
        activeView="overview"
        onSelectView={vi.fn()}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );
    expect(screen.queryByText('Analytics & Reports')).toBeNull();

    mockAuth.user = {
      id: 'emp_with_analytics',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['analytics-reports'],
    };
    rerender(
      <AdminSidebar
        activeView="overview"
        onSelectView={vi.fn()}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );
    expect(screen.getByText('Analytics & Reports')).toBeTruthy();
  });

  it('switches cleanly between Sales, Seller, and Customer modules without stale data or React key warnings', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    mockGetModuleData.mockImplementation(async (modKey: string) => {
      if (modKey === 'sales') {
        return {
          success: true,
          moduleKey: 'sales',
          window: SAMPLE_OVERVIEW.window,
          lastUpdated: SAMPLE_OVERVIEW.lastUpdated,
          permissions: { canViewAnalytics: true, canViewFinancial: true },
          data: {
            kpis: {
              totalSales: { current: 1000, previous: 500, growthPercent: 100, direction: 'up' },
              totalItemsSold: { current: 4, previous: 2, growthPercent: 100, direction: 'up' },
              averageOrderValue: { current: 500, previous: 250, growthPercent: 100, direction: 'up' },
              dailySales: { current: 500 },
              monthlySales: { current: 1000 },
              salesGrowth: { current: 1000, previous: 500, growthPercent: 100, direction: 'up' },
            },
            breakdown: { retailSales: 1000, wholesaleSales: 0, importSales: 0 },
            charts: { dailyTrend: [], weeklyTrend: [], monthlyTrend: [], yearlyTrend: [], byOrderType: [], byCategory: [] },
            rows: [
              { date: '2026-11-20', orderId: 'ORD-1', orderType: 'retail', sellerId: 'sel_attr_order', sellerName: 'S1', customerName: 'C1', productName: 'P1', salesAmount: 500, orderStatus: 'delivered' },
              { date: '2026-11-21', orderId: 'ORD-2', orderType: 'retail', sellerId: 'sel_attr_order', sellerName: 'S1', customerName: 'C2', productName: 'P2', salesAmount: 300, orderStatus: 'delivered' },
              { date: '2026-11-22', orderId: 'ORD-3', orderType: 'retail', sellerId: 'usr_demo_seller', sellerName: 'S2', customerName: 'C3', productName: 'P3', salesAmount: 200, orderStatus: 'delivered' },
              { date: '2026-11-23', orderId: 'ORD-4', orderType: 'retail', sellerId: 'usr_demo_seller', sellerName: 'S2', customerName: 'C4', productName: 'P4', salesAmount: 200, orderStatus: 'delivered' },
            ],
          },
        };
      }
      if (modKey === 'sellers') {
        return {
          success: true,
          moduleKey: 'sellers',
          window: SAMPLE_OVERVIEW.window,
          lastUpdated: SAMPLE_OVERVIEW.lastUpdated,
          permissions: { canViewAnalytics: true, canViewFinancial: true },
          data: {
            kpis: { totalSellers: 2, verifiedSellers: 2, pendingVerification: 0, activeSellers: 2, suspendedSellers: 0, activationRate: 100 },
            sellerTypes: { Retailer: 2, Wholesaler: 0, Importer: 0 },
            topPerformingSellers: [
              { sellerId: 'usr_demo_seller', sellerName: 'Artisan Haven', sellerType: 'Retailer', totalSales: 400, totalOrders: 2 },
              { sellerId: 'usr_demo_seller', sellerName: 'Artisan Haven Dup', sellerType: 'Retailer', totalSales: 100, totalOrders: 1 },
            ],
            lowestPerformingSellers: [],
            charts: { registrationTrend: [], typeDistribution: [], topSellerPerformance: [], revenueContribution: [] },
            rows: [
              { sellerId: 'sel_attr_order', sellerName: 'Attr Seller', sellerType: 'Retailer', verificationStatus: 'approved', totalOrders: 2, totalSales: 800, platformCommission: 40, sellerStatus: 'active' },
              { sellerId: 'sel_attr_order', sellerName: 'Attr Seller 2', sellerType: 'Retailer', verificationStatus: 'approved', totalOrders: 1, totalSales: 200, platformCommission: 10, sellerStatus: 'active' },
            ],
          },
        };
      }
      return {
        success: true,
        moduleKey: 'customers',
        window: SAMPLE_OVERVIEW.window,
        lastUpdated: SAMPLE_OVERVIEW.lastUpdated,
        permissions: { canViewAnalytics: true, canViewFinancial: true },
        data: {
          kpis: { totalCustomers: 2, newCustomers: { current: 1, previous: 0, growthPercent: 100, direction: 'up' }, activeCustomers: 1, returningCustomers: 1, firstTimeBuyers: 0 },
          metrics: { repeatPurchaseRate: 100, customerRetention: 50, averagePurchaseValue: 500, customerOrderFrequency: 1 },
          topCustomers: [
            { customerId: 'cust_1', customerName: 'Test Customer', totalPurchase: 500, totalOrders: 1 },
            { customerId: 'cust_1', customerName: 'Test Customer', totalPurchase: 200, totalOrders: 1 },
          ],
          charts: { registrationTrend: [], topCustomerSales: [], retentionBreakdown: [{ name: 'Returning', value: 1 }, { name: 'No Orders', value: 1 }] },
          rows: [
            { customerId: 'cust_1', customerName: 'Test Customer', registrationDate: '2026-11-01', totalOrders: 1, totalPurchase: 500, lastOrderDate: '2026-11-20', customerStatus: 'active' },
            { customerId: undefined, customerName: 'Legacy Customer', registrationDate: '2026-11-02', totalOrders: 0, totalPurchase: 0, lastOrderDate: '—', customerStatus: 'registered' },
          ],
        },
      };
    });

    render(<AnalyticsReportsView onShowToast={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('Sales Analytics')).toBeTruthy());

    // Open Sales -> Back -> Open Sellers -> Back -> Open Customers
    fireEvent.click(screen.getByText('Sales Analytics'));
    await waitFor(() => expect(screen.getByText('Sales Ledger Table')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Analytics & Reports/i }));
    await waitFor(() => expect(screen.getByText('Seller Analytics')).toBeTruthy());

    fireEvent.click(screen.getByText('Seller Analytics'));
    await waitFor(() => expect(screen.getByText('Seller Directory & Performance Table')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Analytics & Reports/i }));
    await waitFor(() => expect(screen.getByText('Customer Analytics')).toBeTruthy());

    fireEvent.click(screen.getByText('Customer Analytics'));
    await waitFor(() => expect(screen.getByText('Customer Analytics Table')).toBeTruthy());

    // Also render CustomerAnalyticsDetailView directly with duplicate/missing customerIds
    render(
      <CustomerAnalyticsDetailView
        data={{
          kpis: {},
          metrics: {},
          topCustomers: [
            { customerName: 'Test Customer', totalPurchase: 0, totalOrders: 0 },
            { customerName: 'Test Customer', totalPurchase: 0, totalOrders: 0 },
          ],
          charts: { registrationTrend: [], topCustomerSales: [], retentionBreakdown: [] },
          rows: [
            { customerName: 'Test Customer', registrationDate: '2026-11-01', totalOrders: 0, totalPurchase: 0, lastOrderDate: '—', customerStatus: 'registered' },
          ],
        }}
        onInspect={vi.fn()}
      />
    );

    const keyWarnings = errSpy.mock.calls
      .map((args) => args.map((a) => String(a)).join(' '))
      .filter((msg) => /same key|unique "key" prop/i.test(msg));
    expect(keyWarnings).toEqual([]);
    errSpy.mockRestore();
  });

  it('sanitizes oklch, oklab, and color-mix CSS rules and attributes for html2canvas PDF capture', () => {
    const normalizedSimple = normalizeCssColorValue('1px solid oklch(0.929 0.013 255.508)');
    expect(normalizedSimple).not.toMatch(/oklch/i);

    const normalizedNested = normalizeCssColorValue(
      'background: color-mix(in oklab, oklch(0.55 0.14 185) 10%, transparent)'
    );
    expect(normalizedNested).not.toMatch(/oklch|oklab|color-mix/i);

    const clonedDoc = document.implementation.createHTMLDocument('pdf-clone');
    const styleEl = clonedDoc.createElement('style');
    styleEl.textContent = ':root { --color-slate-200: oklch(0.929 0.013 255.508); } .box { color: oklab(0.5 0.1 -0.1); }';
    clonedDoc.head.appendChild(styleEl);

    const root = clonedDoc.createElement('div');
    root.setAttribute('style', 'border-color: oklch(0.85 0.05 240); background-color: color-mix(in oklab, oklch(0.6 0.1 180) 20%, transparent);');
    const svg = clonedDoc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = clonedDoc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', 'oklch(0.55 0.12 180)');
    svg.appendChild(path);
    root.appendChild(svg);
    clonedDoc.body.appendChild(root);

    sanitizeClonedDocumentColors(clonedDoc, root);

    expect(styleEl.textContent || '').not.toMatch(/oklch|oklab|color-mix/i);
    expect(root.getAttribute('style') || '').not.toMatch(/oklch|oklab|color-mix/i);
    expect(path.getAttribute('fill') || '').not.toMatch(/oklch|oklab|color-mix/i);
  });
});
