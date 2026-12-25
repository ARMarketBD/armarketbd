// @vitest-environment jsdom
/// <reference types="vitest" />
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { PermissionMatrix } from '../../src/components/admin/rbac/PermissionMatrix';
import { AdminSidebar } from '../../src/components/admin/AdminSidebar';
import { DashboardOverviewView } from '../../src/components/admin/views/DashboardOverviewView';
import { AnalyticsReportsView } from '../../src/components/admin/views/AnalyticsReportsView';
import { AccountBannedModal } from '../../src/components/AccountBannedModal';
import { RolesPermissionsView } from '../../src/components/admin/views/RolesPermissionsView';
import { StaffManagementView } from '../../src/components/admin/views/StaffManagementView';
import { AdminDashboardPage } from '../../src/pages/admin/AdminDashboardPage';
import {
  OVERVIEW_VIEW_KEYS,
  OVERVIEW_EXPORT_CSV_KEY,
  ANALYTICS_VIEW_KEYS,
  ANALYTICS_EXPORT_CSV_KEY,
  RBAC_MODULES,
} from '../../src/utils/rbacCatalog';
import { staffRbacApi } from '../../src/services/staffRbacApi';
import { adminApi } from '../../src/services/adminApi';
import { analyticsApi } from '../../src/services/analyticsApi';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'usr_armarket_super_admin',
    name: 'AR Super Admin',
    email: 'admin@armarket.com',
    role: 'admin' as const,
    admin_type: 'super_admin' as 'super_admin' | 'general_admin' | 'employee',
    role_id: 'role_super_admin',
    permissions: ['all'] as string[],
    is_verified: true,
    two_factor_enabled: false,
    is_banned: false,
    is_suspended: false,
    suspended_at: null as string | null,
    suspended_until: null as string | null,
    suspension_reason: '',
    ban_reason: '',
    banned_at: null as string | null,
    created_at: new Date().toISOString(),
  },
  refreshUser: vi.fn(async () => {}),
  logout: vi.fn(async () => {}),
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: mockAuthState.user,
    isAuthenticated: true,
    isLoading: false,
    role: mockAuthState.user.role,
    refreshUser: mockAuthState.refreshUser,
    logout: mockAuthState.logout,
  }),
}));

describe('Granular RBAC & Staff Management Frontend Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthState.user = {
      id: 'usr_armarket_super_admin',
      name: 'AR Super Admin',
      email: 'admin@armarket.com',
      role: 'admin',
      admin_type: 'super_admin',
      role_id: 'role_super_admin',
      permissions: ['all'],
      is_verified: true,
      two_factor_enabled: false,
      is_banned: false,
      is_suspended: false,
      suspended_at: null,
      suspended_until: null,
      suspension_reason: '',
      ban_reason: '',
      banned_at: null,
      created_at: new Date().toISOString(),
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('PermissionMatrix toggles all 31 Overview cards and 10 Analytics modules WITHOUT auto-selecting Export CSV', () => {
    const Harness: React.FC<{ onUpdate: (perms: string[]) => void }> = ({ onUpdate }) => {
      const [perms, setPerms] = useState<string[]>([]);
      return (
        <PermissionMatrix
          mode="role"
          selectedPermissions={perms}
          onChange={(next) => {
            setPerms(next);
            onUpdate(next);
          }}
        />
      );
    };

    let latest: string[] = [];
    render(<Harness onUpdate={(p) => (latest = p)} />);

    // Master toggle: Full Dashboard Overview Access -> selects 31 cards, NOT overview:export_csv
    const fullOverviewCheckbox = screen
      .getByText('Full Dashboard Overview Access')
      .closest('label')!
      .querySelector('[role="checkbox"]') as HTMLElement;
    fireEvent.click(fullOverviewCheckbox);

    for (const k of OVERVIEW_VIEW_KEYS) {
      expect(latest).toContain(k);
    }
    expect(latest).not.toContain(OVERVIEW_EXPORT_CSV_KEY);

    // Master toggle: Full Analytics & Reports Access -> selects 10 modules, NOT analytics:export_csv
    const fullAnalyticsCheckbox = screen
      .getByText('Full Analytics & Reports Access')
      .closest('label')!
      .querySelector('[role="checkbox"]') as HTMLElement;
    fireEvent.click(fullAnalyticsCheckbox);

    for (const k of ANALYTICS_VIEW_KEYS) {
      expect(latest).toContain(k);
    }
    expect(latest).not.toContain(ANALYTICS_EXPORT_CSV_KEY);

    // Independent action checkbox (Order Management -> View) does not auto-check Edit
    expect(latest).not.toContain('module:order-management:view');
    expect(latest).not.toContain('module:order-management:edit');
  });

  it('AdminSidebar renders all exact labels for Super Admin without Group Settings, and hides unpermitted menus/categories for employees', () => {
    expect(RBAC_MODULES.length).toBe(38);

    const { rerender } = render(
      <AdminSidebar
        activeView="overview"
        onSelectView={vi.fn()}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );

    expect(screen.getByText('Staff Management')).toBeTruthy();
    expect(screen.getByText('Roles & Permissions')).toBeTruthy();
    expect(screen.queryByText('Group Settings')).toBeNull();

    // Restricted employee with only Order Management & Support Tickets
    mockAuthState.user = {
      ...mockAuthState.user,
      id: 'emp_scoped_1',
      email: 'ops@armarketbd.com',
      admin_type: 'employee',
      role_id: 'role_custom',
      permissions: ['module:order-management:view', 'module:support-tickets:view'],
    };

    rerender(
      <AdminSidebar
        activeView="order-management"
        onSelectView={vi.fn()}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );

    expect(screen.getByText('Order Management')).toBeTruthy();
    expect(screen.getByText('Support Ticket')).toBeTruthy();
    expect(screen.queryByText('Staff Management')).toBeNull();
    expect(screen.queryByText('Roles & Permissions')).toBeNull();
    expect(screen.queryByText('Dashboard Overview')).toBeNull();
    // Empty category headers are automatically hidden
    expect(screen.queryByText('CORE ANALYTICS')).toBeNull();
    expect(screen.queryByText('USER & ADMIN MANAGEMENT')).toBeNull();
  });

  it('DashboardOverviewView renders only permitted cards and respects standalone overview:export_csv permission', async () => {
    vi.spyOn(adminApi, 'getOverviewStats').mockResolvedValue({
      success: true,
      isFiltered: false,
      daysCount: 0,
      stats: {
        totalCustomers: 120,
        totalSellers: 30,
        totalRetailers: 20,
        totalWholesalers: 7,
        totalImporters: 3,
        activeSellers: 25,
        verifiedSellers: 18,
        topRatedSellers: 5,
        liveProducts: 210,
        totalOrders: 480,
        outOfStockProducts: 6,
        wholesaleOrders: 40,
        importerOrders: 15,
        totalRevenue: 980000,
        directSales: 120000,
        totalGroups: 12,
        groupPosts: 54,
        pendingAdvance: 4,
        advancePaid: 10,
        holdLowStock: 2,
        processing: 11,
        shipped: 9,
        delivered: 420,
        cancelledOrders: 14,
        returnsRefunds: 5,
        exchange: 2,
        commissionEarned: 45000,
        chartLabels: ['Mon', 'Tue'],
        dailySalesSeries: [100, 200],
        monthlyRevenueSeries: [500, 700],
        userGrowthSeries: [10, 20],
        platformActivitySeries: [15, 25],
      },
      notifications: [],
    } as any);

    mockAuthState.user = {
      ...mockAuthState.user,
      id: 'emp_ov_1',
      email: 'ov@armarketbd.com',
      admin_type: 'employee',
      role_id: 'role_custom',
      permissions: ['overview:card:total_orders:view'],
    };

    const { rerender } = render(
      <DashboardOverviewView
        onNavigateView={vi.fn()}
        onOpenProfileSecurity={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Total Orders')).toBeTruthy();
    });
    expect(screen.queryByText('Total Customers')).toBeNull();
    expect(screen.queryByText('Total Revenue')).toBeNull();
    expect(screen.queryByText('Export CSV')).toBeNull();

    // Grant standalone overview:export_csv
    mockAuthState.user = {
      ...mockAuthState.user,
      permissions: ['overview:card:total_orders:view', 'overview:export_csv'],
    };

    rerender(
      <DashboardOverviewView
        onNavigateView={vi.fn()}
        onOpenProfileSecurity={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Export CSV')).toBeTruthy();
    });
  });

  it('AnalyticsReportsView displays only permitted analytics modules and hides Export Reports without analytics:export_csv', async () => {
    vi.spyOn(analyticsApi, 'getOverview').mockResolvedValue({
      success: true,
      window: {
        preset: 'last_30_days',
        startDate: '2026-01-01',
        endDate: '2026-01-30',
        prevStartDate: '2025-12-01',
        prevEndDate: '2025-12-30',
        timezoneLabel: 'BST (UTC+6)',
      },
      lastUpdated: new Date().toISOString(),
      permissions: {
        canViewAnalytics: true,
        canViewFinancial: false,
      },
      kpis: {
        totalSalesGmv: { current: 100000, previous: 90000, growthPercent: 11.1, direction: 'up' },
        totalPlatformRevenue: { current: null, previous: null, growthPercent: null, direction: 'flat', restricted: true },
        netProfitLoss: { current: null, previous: null, growthPercent: null, direction: 'flat', restricted: true },
        totalOrders: { current: 50, previous: 40, growthPercent: 25, direction: 'up' },
        totalSellers: { current: 2, totalCount: 10, growthPercent: 10, direction: 'up' },
        totalCustomers: { current: 5, totalCount: 30, growthPercent: 15, direction: 'up' },
        totalProducts: { current: 8, totalCount: 80, growthPercent: 5, direction: 'up' },
        pendingPayments: { current: 5000, pendingCount: 3, growthPercent: 0, direction: 'flat' },
      },
      filterOptions: {
        districts: [],
        categories: [],
        sellers: [],
        paymentMethods: [],
        orderTypes: [],
        sellerTypes: [],
        orderStatuses: [],
      },
    });

    mockAuthState.user = {
      ...mockAuthState.user,
      id: 'emp_an_1',
      email: 'analytics@armarketbd.com',
      admin_type: 'employee',
      role_id: 'role_custom',
      permissions: ['analytics:module:orders:view'],
    };

    render(<AnalyticsReportsView onShowToast={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('Order Analytics')).toBeTruthy();
    });
    expect(screen.queryByText('Revenue & Profit Analytics')).toBeNull();
    expect(screen.queryByText('Export Reports')).toBeNull();
  });

  it('AccountBannedModal renders suspension dates/countdown & ban details with Logout-only control, while never locking protected Super Admin', () => {
    // 1. Suspended Employee -> Countdown Timer, Start Date, Expiry Date, Reason, Contact Admin & Logout-only
    const startIso = '2026-12-07T10:00:00.000Z';
    const untilIso = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
    mockAuthState.user = {
      ...mockAuthState.user,
      id: 'emp_susp_1',
      email: 'susp@armarketbd.com',
      admin_type: 'employee',
      is_suspended: true,
      suspended_at: startIso,
      suspended_until: untilIso,
      suspension_reason: 'Temporary audit hold',
      is_banned: false,
      banned_at: null,
    };

    const { rerender } = render(<AccountBannedModal />);
    expect(screen.getByTestId('employee-suspended-modal')).toBeTruthy();
    expect(screen.getByTestId('suspension-countdown-timer')).toBeTruthy();
    expect(screen.getByTestId('suspension-start-date')).toBeTruthy();
    expect(screen.getByTestId('suspension-expiry-date')).toBeTruthy();
    expect(screen.getByTestId('contact-admin-message')).toBeTruthy();
    expect(screen.getByText('Temporary audit hold')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Check Status/i })).toBeNull();
    const suspLogoutBtn = screen.getByRole('button', { name: /^Logout$/i });
    expect(suspLogoutBtn).toBeTruthy();

    // 2. Banned Employee -> Account Banned Modal with Ban Reason, Ban Date, Contact Admin & Logout-only
    mockAuthState.user = {
      ...mockAuthState.user,
      is_suspended: false,
      suspended_at: null,
      suspended_until: null,
      is_banned: true,
      ban_reason: 'Policy violation ban',
      banned_at: '2026-12-07T09:30:00.000Z',
    };
    rerender(<AccountBannedModal />);
    expect(screen.getByTestId('account-banned-modal')).toBeTruthy();
    expect(screen.getByTestId('ban-date-value')).toBeTruthy();
    expect(screen.getByTestId('contact-admin-message')).toBeTruthy();
    expect(screen.getByText('Policy violation ban')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Check Status/i })).toBeNull();
    const banLogoutBtn = screen.getByRole('button', { name: /^Logout$/i });
    fireEvent.click(banLogoutBtn);
    expect(mockAuthState.logout).toHaveBeenCalled();

    // 3. Protected Super Admin -> Never locks
    mockAuthState.user = {
      ...mockAuthState.user,
      id: 'usr_armarket_super_admin',
      email: 'admin@armarket.com',
      admin_type: 'super_admin',
      is_banned: true,
      is_suspended: true,
    };
    rerender(<AccountBannedModal />);
    expect(screen.queryByTestId('account-banned-modal')).toBeNull();
    expect(screen.queryByTestId('employee-suspended-modal')).toBeNull();
  });

  it('AdminDashboardPage completely locks sidebar menus, views, and API calls for banned or suspended employees', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    mockAuthState.user = {
      ...mockAuthState.user,
      id: 'emp_locked_dash_1',
      email: 'locked.staff@armarketbd.com',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['module:overview:view', 'module:order-management:view'],
      is_banned: true,
      ban_reason: 'Locked out',
      banned_at: new Date().toISOString(),
    };

    const { rerender } = render(
      <AdminDashboardPage
        onNavigateHome={vi.fn()}
        onOpenAuth={vi.fn()}
        onShowToast={vi.fn()}
      />
    );
    expect(screen.getByTestId('admin-dashboard-locked-backdrop')).toBeTruthy();
    expect(screen.queryByText('Order Management')).toBeNull();
    expect(screen.queryByText('Dashboard Overview')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();

    mockAuthState.user = {
      ...mockAuthState.user,
      is_banned: false,
      is_suspended: true,
      suspended_until: new Date(Date.now() + 3600 * 1000).toISOString(),
      suspension_reason: 'Suspended hold',
    };
    rerender(
      <AdminDashboardPage
        onNavigateHome={vi.fn()}
        onOpenAuth={vi.fn()}
        onShowToast={vi.fn()}
      />
    );
    expect(screen.getByTestId('admin-dashboard-locked-backdrop')).toBeTruthy();
    expect(screen.queryByText('Order Management')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('RolesPermissionsView and StaffManagementView enforce Super Admin protection badges and hide destructive controls on protected accounts', async () => {
    vi.spyOn(staffRbacApi, 'listRoles').mockResolvedValue({
      success: true,
      roles: [
        {
          id: 'role_super_admin',
          name: 'Super Admin',
          description: 'Immutable master role',
          is_system_protected: true,
          is_template: false,
          permissions: ['all'],
          employee_count: 1,
          created_by: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
    });
    vi.spyOn(staffRbacApi, 'listAuditLogs').mockResolvedValue({ success: true, logs: [] });
    vi.spyOn(staffRbacApi, 'listStaff').mockResolvedValue({
      success: true,
      roles: [],
      staff: [
        {
          id: 'usr_armarket_super_admin',
          employee_id: '',
          name: 'AR Super Admin',
          email: 'admin@armarket.com',
          phone: '+8801711000001',
          designation: 'Founder',
          nid_number: '',
          admin_type: 'super_admin',
          is_super_admin_protected: true,
          role_id: 'role_super_admin',
          role_name: 'Super Admin',
          role_permissions: ['all'],
          individual_permissions_add: [],
          individual_permissions_revoke: [],
          effective_permissions: ['all'],
          account_status: 'active',
          is_suspended: false,
          suspended_at: null,
          suspended_until: null,
          suspension_reason: '',
          is_banned: false,
          ban_reason: '',
          banned_at: null,
          nid_front_doc_id: null,
          nid_back_doc_id: null,
          photo_doc_id: null,
          nid_front_url: null,
          nid_back_url: null,
          photo_url: null,
          session_version: 1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
    });

    const { unmount } = render(<RolesPermissionsView onShowToast={vi.fn()} />);
    await waitFor(() => {
      expect(screen.queryByText('Super Admin')).toBeNull();
      expect(screen.queryByText('Immutable master role')).toBeNull();
    });
    unmount();

    render(<StaffManagementView onShowToast={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText('AR Super Admin')).toBeTruthy();
      expect(screen.getByText('Protected')).toBeTruthy();
    });
    expect(screen.queryByTitle('Edit Staff Profile & Permissions')).toBeNull();
    expect(screen.queryByTitle('Ban Employee Permanently')).toBeNull();
    expect(screen.queryByTitle('Permanently Delete Employee Account & Documents')).toBeNull();
  });
});
