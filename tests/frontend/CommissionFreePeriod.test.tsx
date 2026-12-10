// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { CommissionSettingsView } from '../../src/components/admin/views/CommissionSettingsView';
import { ManageSellersView } from '../../src/components/admin/views/ManageSellersView';
import { AdminSidebar } from '../../src/components/admin/AdminSidebar';
import { SellerDashboardPage } from '../../src/pages/SellerDashboardPage';
import { computeCommissionFreeWindow } from '../../src/utils/commissionFree';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'admin_super_1',
    name: 'Super Admin',
    email: 'admin@armarket.com',
    role: 'admin' as 'admin' | 'seller' | 'buyer',
    admin_type: 'super_admin' as 'super_admin' | 'general_admin' | 'employee' | undefined,
    permissions: ['all'],
    is_verified: true,
    two_factor_enabled: false,
    created_at: new Date().toISOString(),
  } as any,
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: mockAuthState.user,
    isAuthenticated: true,
    isLoading: false,
    role: mockAuthState.user.role,
    logout: vi.fn(),
    updateUserSession: vi.fn(),
  }),
}));

describe('New Seller Commission-Free Period — Frontend UI, RBAC & Seller Visibility Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    mockAuthState.user = {
      id: 'admin_super_1',
      name: 'Super Admin',
      email: 'admin@armarket.com',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
      is_verified: true,
      two_factor_enabled: false,
      created_at: new Date().toISOString(),
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders New Seller Commission-Free Period card, validates duration, persists toggle & presets to API, and updates Audit Log & Simulator', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/auth/csrf-token')) {
        return new Response(JSON.stringify({ csrfToken: 'test_csrf' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/admin/commission-settings') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            success: true,
            settings: {
              platform_commission_enabled: true,
              category_commission_enabled: true,
              seller_commission_enabled: true,
              retailer_commission_percent: 3,
              wholesaler_commission_percent: 2,
              importer_commission_percent: 1.5,
              cod_commission_percent: 2,
              cod_fee: 0,
              new_seller_commission_free_enabled: false,
              new_seller_commission_free_duration: 30,
              new_seller_commission_free_unit: 'days',
              category_commissions: [],
              seller_commissions: [],
            },
            auditLogs: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/commission-settings') && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body || '{}'));
        return new Response(
          JSON.stringify({
            success: true,
            settings: payload,
            auditLogs: [
              {
                id: 'audit_1',
                action: 'Commission Settings Updated',
                actor_name: 'Super Admin',
                actor_email: 'admin@armarket.com',
                details: 'New Seller Commission-Free Period ENABLED | Duration changed to 2 months',
                created_at: new Date().toISOString(),
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/admin/sellers')) {
        return new Response(JSON.stringify({ success: true, sellers: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const onShowToast = vi.fn();
    render(<CommissionSettingsView onShowToast={onShowToast} />);

    expect(await screen.findByText('New Seller Commission-Free Period')).toBeTruthy();

    const toggleBtn = screen.getByRole('switch', { name: /Enable New Seller Commission-Free Period/i });
    expect(toggleBtn.getAttribute('aria-checked')).toBe('false');

    // Toggle ON and choose 2 Months preset
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: '2 Months' }));
    const durationInput = screen.getByLabelText(/Duration Length/i) as HTMLInputElement;
    expect(durationInput.value).toBe('2');

    // Invalid duration validation
    fireEvent.change(durationInput, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Commission-Free Settings/i }));
    expect(screen.getByText(/Please enter a valid positive whole number/i)).toBeTruthy();

    // Valid duration save
    fireEvent.change(durationInput, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Commission-Free Settings/i }));

    await waitFor(() => {
      expect(screen.getByText(/New Seller Commission-Free Period ENABLED/i)).toBeTruthy();
    });

    const postCall = fetchMock.mock.calls.find(
      ([u, i]) => String(u).includes('/api/admin/commission-settings') && (i as RequestInit)?.method === 'POST'
    );
    expect(postCall).toBeTruthy();

    // Simulator: check "Simulate New Seller Comm-Free (0%)" -> Marketplace Commission becomes 0%, COD still applies
    const simCheckbox = screen.getByLabelText(/Simulate New Seller Comm-Free/i);
    fireEvent.click(simCheckbox);
    expect(screen.getByText(/0% \(New Seller Commission-Free\)/i)).toBeTruthy();
    expect(screen.getByText('0% Applied')).toBeTruthy();
    expect(screen.getByText('2% Extra')).toBeTruthy();
  });

  it('blocks unauthorized General Admin in CommissionSettingsView & hides sidebar link while allowing authorized Commission Employee', () => {
    mockAuthState.user = {
      id: 'gen_1',
      name: 'General Admin',
      email: 'gen@armarket.com',
      role: 'admin',
      admin_type: 'general_admin',
      permissions: ['order-management'],
      is_verified: true,
      two_factor_enabled: false,
      created_at: new Date().toISOString(),
    };

    const { rerender } = render(<CommissionSettingsView onShowToast={vi.fn()} />);
    expect(screen.getByText(/Access Denied \(403 Forbidden\)/i)).toBeTruthy();

    cleanup();
    const { rerender: rerenderSidebar } = render(
      <AdminSidebar
        activeView="overview"
        onSelectView={vi.fn()}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );
    expect(screen.queryByText('Commission Settings')).toBeNull();

    mockAuthState.user = {
      id: 'emp_comm',
      name: 'Finance Emp',
      email: 'fin@armarket.com',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['commission-settings'],
      is_verified: true,
      two_factor_enabled: false,
      created_at: new Date().toISOString(),
    };

    rerenderSidebar(
      <AdminSidebar
        activeView="overview"
        onSelectView={vi.fn()}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );
    expect(screen.getByText('Commission Settings')).toBeTruthy();

    cleanup();
    render(<CommissionSettingsView onShowToast={vi.fn()} />);
    expect(screen.queryByText(/Access Denied/i)).toBeNull();
  });

  it('displays active Commission-Free countdown and end date in ManageSellersView and SellerDashboardPage', async () => {
    const startAt = new Date(Date.now() - 2 * 86400000).toISOString();
    const cfWindow = computeCommissionFreeWindow(startAt, 30, 'days');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/admin/sellers')) {
        return new Response(
          JSON.stringify({
            success: true,
            sellers: [
              {
                id: 'sel_free_ui',
                name: 'Rafi Ahmed',
                store_name: 'Rafi Crafts',
                shop_id: 'RTL-20099',
                email: 'rafi@example.com',
                phone: '01711112222',
                role: 'seller',
                business_type: 'Retailer',
                seller_status: 'approved',
                is_verified: true,
                two_factor_enabled: false,
                productCount: 4,
                totalSalesAmount: 15000,
                commission_free_start_at: cfWindow.start_at,
                commission_free_end_at: cfWindow.end_at,
                commission_free_duration_value: 30,
                commission_free_duration_unit: 'days',
                created_at: cfWindow.start_at,
                updated_at: cfWindow.start_at,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/seller/overview-stats')) {
        return new Response(
          JSON.stringify({
            success: true,
            totalSales: 0,
            totalOrders: 0,
            netRevenue: 0,
            currentAmount: 0,
            deliveredOrdersCount: 0,
            orderStatusCounts: {},
            topProducts: [],
            recentOrders: [],
            commissionFreeStatus: {
              hasWindow: true,
              isActive: true,
              isExpired: false,
              remainingDays: 28,
              remainingHours: 672,
              remainingMs: 28 * 86400000,
              startAt: cfWindow.start_at,
              endAt: cfWindow.end_at,
              inclusiveEndAt: cfWindow.end_at,
              durationValue: 30,
              durationUnit: 'days',
              durationLabel: '30 Days',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: true, products: [], orders: [], notifications: [], withdrawals: [], methods: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<ManageSellersView onShowToast={vi.fn()} />);
    expect(await screen.findByText(/0% Comm-Free/i)).toBeTruthy();

    cleanup();
    mockAuthState.user = {
      id: 'sel_free_ui',
      name: 'Rafi Ahmed',
      store_name: 'Rafi Crafts',
      email: 'rafi@example.com',
      role: 'seller',
      seller_status: 'approved',
      business_type: 'Retailer',
      shop_id: 'RTL-20099',
      is_verified: true,
      two_factor_enabled: false,
      commission_free_start_at: cfWindow.start_at,
      commission_free_end_at: cfWindow.end_at,
      commission_free_duration_value: 30,
      commission_free_duration_unit: 'days',
      created_at: cfWindow.start_at,
    };

    render(
      <SellerDashboardPage
        onNavigateHome={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    const activeBannerTitle = await screen.findByText(/New Seller Commission-Free Period Active/i);
    expect(activeBannerTitle).toBeTruthy();
    const bannerContainer = activeBannerTitle.closest('.rounded-2xl');
    expect(bannerContainer?.textContent).toMatch(/Days Remaining/i);
    expect(bannerContainer?.textContent).toMatch(/Ends on/i);
  });
});
