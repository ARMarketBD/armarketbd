// @vitest-environment jsdom
/// <reference types="vitest" />
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { PermissionMatrix } from '../../src/components/admin/rbac/PermissionMatrix';
import { AdminSidebar } from '../../src/components/admin/AdminSidebar';
import { AutomaticDeductionSettingsView } from '../../src/components/admin/views/deductions/AutomaticDeductionSettingsView';
import { ManualPenaltySettingsView } from '../../src/components/admin/views/deductions/ManualPenaltySettingsView';
import { SellerDeductionRecordsView } from '../../src/components/admin/views/deductions/SellerDeductionRecordsView';
import { SellerDeductionsView } from '../../src/components/seller/SellerDeductionsView';
import { DEDUCTION_PERMISSION_KEYS } from '../../src/utils/rbacCatalog';
import { deductionApi } from '../../src/services/deductionApi';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'usr_armarket_super_admin',
    name: 'AR Super Admin',
    email: 'admin@armarket.com',
    role: 'admin' as 'admin' | 'seller' | 'customer',
    admin_type: 'super_admin' as 'super_admin' | 'general_admin' | 'employee',
    role_id: 'role_super_admin',
    permissions: ['all'] as string[],
    is_verified: true,
    two_factor_enabled: false,
    is_banned: false,
    is_suspended: false,
    created_at: new Date().toISOString(),
  },
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: mockAuthState.user,
    isAuthenticated: true,
    isLoading: false,
    role: mockAuthState.user.role,
    refreshUser: vi.fn(async () => {}),
    logout: vi.fn(async () => {}),
  }),
}));

vi.mock('../../src/hooks/useSiteBranding', () => ({
  useSiteBranding: () => ({
    headerLogoUrl: null,
    dashboardLogoUrl: null,
  }),
}));

describe('Seller Deduction & Penalty Management UI + RBAC Suite', () => {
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
      created_at: new Date().toISOString(),
    };
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('PermissionMatrix includes Seller Deduction Management with all 15 checkboxes and Full Access toggle', () => {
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

    const fullToggle = screen
      .getByText('Full Deduction Management Access')
      .closest('label')!
      .querySelector('[role="checkbox"]') as HTMLElement;
    fireEvent.click(fullToggle);

    expect(DEDUCTION_PERMISSION_KEYS.length).toBe(15);
    for (const key of DEDUCTION_PERMISSION_KEYS) {
      expect(latest).toContain(key);
    }
  });

  it('AdminSidebar dynamically filters Seller Deduction Management submenus based on employee permissions', () => {
    // 1. Super Admin sees all 6 submenus when expanded
    const { rerender } = render(
      <AdminSidebar
        activeView="seller-deduction-dashboard"
        onSelectView={vi.fn()}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );

    expect(screen.getByText('Seller Deduction Management')).toBeTruthy();
    expect(screen.getByText('Deduction Dashboard')).toBeTruthy();
    expect(screen.getByText('Automatic Deduction Settings')).toBeTruthy();
    expect(screen.getByText('Manual Penalty Settings')).toBeTruthy();
    expect(screen.getByText('Seller Deduction Records')).toBeTruthy();
    expect(screen.getByText('Deduction History')).toBeTruthy();
    expect(screen.getByText('Deduction Invoices')).toBeTruthy();

    // 2. Employee with ONLY Manual Penalty permissions sees ONLY Manual Penalty Settings
    mockAuthState.user = {
      ...mockAuthState.user,
      id: 'emp_manual_only',
      email: 'emp@armarket.com',
      admin_type: 'employee',
      role_id: 'role_emp',
      permissions: ['deduction:manual:view', 'deduction:manual:create'],
    };

    rerender(
      <AdminSidebar
        activeView="seller-deduction-manual"
        onSelectView={vi.fn()}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );

    expect(screen.getByText('Seller Deduction Management')).toBeTruthy();
    expect(screen.getByText('Manual Penalty Settings')).toBeTruthy();
    expect(screen.queryByText('Deduction Dashboard')).toBeNull();
    expect(screen.queryByText('Automatic Deduction Settings')).toBeNull();
    expect(screen.queryByText('Deduction Invoices')).toBeNull();

    // 3. Employee with NO deduction permissions sees NO Seller Deduction Management menu
    mockAuthState.user = {
      ...mockAuthState.user,
      permissions: ['module:order-management:view'],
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

    expect(screen.queryByText('Seller Deduction Management')).toBeNull();
  });

  it('AutomaticDeductionSettingsView Create Automatic Deduction Rule modal has zero checkboxes and strictly the 6 required fields', async () => {
    vi.spyOn(deductionApi, 'getSettings').mockResolvedValue({
      success: true,
      settings: [],
      schedules: [],
    });
    const createSpy = vi.spyOn(deductionApi, 'createSetting').mockResolvedValue({
      success: true,
      setting: {
        id: 'set_1',
        name: '30-Day Order Fee',
        trigger_type: 'order_confirmed',
        duration_value: 30,
        duration_unit: 'days',
        amount: 200,
        reason: 'Order not shipped within 30 days of confirmation',
        is_active: true,
        created_by: 'usr_armarket_super_admin',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    });

    const toastSpy = vi.fn();
    const { container } = render(<AutomaticDeductionSettingsView onShowToast={toastSpy} />);

    await waitFor(() => {
      expect(screen.getByText('Automatic Deduction Settings')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /New Deduction Rule/i }));

    expect(screen.getByText('Create Automatic Deduction Rule')).toBeTruthy();
    const modalForm = screen.getByRole('dialog').querySelector('form')!;
    expect(modalForm).toBeTruthy();
    expect(screen.getByText('Setting Name *')).toBeTruthy();
    expect(screen.getByText('Fixed Amount (BDT) *')).toBeTruthy();
    expect(screen.getAllByText('Trigger Event').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByDisplayValue('Order Confirmed')).toBeTruthy();
    expect(screen.getByText('Time Duration *')).toBeTruthy();
    expect(screen.getByText('Unit *')).toBeTruthy();
    expect(screen.getByText('Deduction Reason *')).toBeTruthy();

    // Removed checkboxes must NOT exist anywhere in the modal or page
    expect(screen.queryByText(/Enable this rule immediately/i)).toBeNull();
    expect(
      screen.queryByText(/Cancel scheduled deduction if order is delivered\/completed before due date/i)
    ).toBeNull();
    expect(modalForm.querySelectorAll('input[type="checkbox"]').length).toBe(0);
    expect(container.querySelectorAll('input[type="checkbox"]').length).toBe(0);

    // Fill the 6 fields and submit
    fireEvent.change(screen.getByPlaceholderText(/30-Day Order Confirmation Fee/), {
      target: { value: '30-Day Order Fee' },
    });
    fireEvent.change(screen.getByPlaceholderText('200'), { target: { value: '200' } });
    fireEvent.change(
      screen.getByPlaceholderText(/Describe why this automatic deduction applies/),
      { target: { value: 'Order not shipped within 30 days of confirmation' } }
    );

    fireEvent.click(screen.getByRole('button', { name: /Save Rule/i }));
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });
    expect(createSpy).toHaveBeenCalledWith({
      name: '30-Day Order Fee',
      trigger_type: 'order_confirmed',
      duration_value: 30,
      duration_unit: 'days',
      amount: 200,
      reason: 'Order not shipped within 30 days of confirmation',
    });
  });

  it('ManualPenaltySettingsView renders Two-Step Confirmation Summary Modal before executing penalty', async () => {
    vi.spyOn(deductionApi, 'getSellers').mockResolvedValue({
      success: true,
      sellers: [
        {
          id: 'sel_1',
          shopId: 'SHOP-101',
          name: 'Karim Traders',
          storeName: 'Karim Electronics',
          businessType: 'Retailer',
          phone: '01712345678',
          email: 'karim@store.bd',
          sellerStatus: 'approved',
          availableBalance: 100,
          totalOutstanding: 0,
        },
      ],
    });
    vi.spyOn(deductionApi, 'getSellerPreview').mockResolvedValue({
      success: true,
      preview: {
        sellerName: 'Karim Traders',
        storeName: 'Karim Electronics',
        shopId: 'SHOP-101',
        currentAvailableBalance: 100,
        currentOutstanding: 0,
        deductionAmount: 300,
        deductedFromBalance: 100,
        shortfallOutstanding: 200,
        newAvailableBalance: 0,
        newTotalOutstanding: 200,
      },
    });
    const createSpy = vi.spyOn(deductionApi, 'createManualPenalty').mockResolvedValue({
      success: true,
      deduction: {
        id: 'ded_1',
        transaction_id: 'DED-2026-0001',
        total_amount: 300,
        invoice_number: 'INV-DED-2026-0001',
      },
    });

    const toastSpy = vi.fn();
    render(<ManualPenaltySettingsView onShowToast={toastSpy} />);

    await waitFor(() => {
      expect(screen.getByText(/Karim Electronics/)).toBeTruthy();
    });

    const sellerSelect = screen.getByDisplayValue('-- Select Seller --');
    fireEvent.change(sellerSelect, { target: { value: 'sel_1' } });

    fireEvent.change(screen.getByPlaceholderText('e.g., 500'), { target: { value: '300' } });
    fireEvent.change(
      screen.getByPlaceholderText(/Mandatory specific reason/),
      { target: { value: 'Fake product reported' } }
    );

    await waitFor(() => {
      expect(screen.getByText(/Available balance cannot go below ৳0/)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Review & Confirm Deduction/i }));

    expect(screen.getByText('Confirm Manual Penalty Deduction')).toBeTruthy();
    expect(createSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirm & Deduct/i }));
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('SellerDeductionRecordsView drills into Seller Financial Details and SellerDeductionsView opens DeductionInvoiceModal', async () => {
    vi.spyOn(deductionApi, 'getSellerRecords').mockResolvedValue({
      success: true,
      records: [
        {
          sellerId: 'sel_1',
          shopId: 'SHOP-101',
          sellerName: 'Karim Traders',
          businessName: 'Karim Electronics',
          sellerType: 'Retailer',
          phone: '01712345678',
          email: 'karim@store.bd',
          totalDeduction: 300,
          totalOutstanding: 200,
          totalAdjusted: 0,
          lastDeductionDate: new Date().toISOString(),
          currentAvailableBalance: 0,
          status: 'outstanding_due',
        },
      ],
    });

    const mockDetails = {
      sellerInfo: {
        id: 'sel_1',
        shopId: 'SHOP-101',
        name: 'Karim Traders',
        businessName: 'Karim Electronics',
        type: 'Retailer',
        phone: '01712345678',
        email: 'karim@store.bd',
        status: 'approved',
      },
      financialSummary: {
        currentAvailableBalance: 0,
        totalEarnings: 100,
        withdrawnAmount: 0,
        escrowLockedAmount: 0,
        pendingWithdrawalsAmount: 0,
        totalAutomaticDeductions: 0,
        totalManualPenalties: 300,
        totalOutstandingDeduction: 200,
        totalAdjustedAmount: 0,
      },
      deductionsList: [
        {
          id: 'ded_1',
          transaction_id: 'DED-2026-0001',
          seller_id: 'sel_1',
          seller_name: 'Karim Traders',
          seller_store_name: 'Karim Electronics',
          seller_type: 'Retailer',
          deduction_type: 'manual' as const,
          category: 'Policy Violation',
          total_amount: 300,
          deducted_from_balance: 100,
          outstanding_amount_created: 200,
          adjusted_amount_applied: 0,
          previous_balance: 100,
          new_balance: 0,
          reason: 'Counterfeit item',
          deduction_date: new Date().toISOString(),
          status: 'partially_deducted' as const,
          invoice_number: 'INV-DED-2026-0001',
          created_by_user_id: 'usr_armarket_super_admin',
          created_by_name: 'AR Super Admin',
          created_at: new Date().toISOString(),
        },
      ],
      adjustmentsList: [],
      invoices: [
        {
          id: 'inv_1',
          invoiceNumber: 'INV-DED-2026-0001',
          deductionId: 'ded_1',
          sellerId: 'sel_1',
          sellerShopId: 'SHOP-101',
          sellerName: 'Karim Electronics',
          invoiceType: 'deduction' as const,
          amount: 300,
          details: {
            transactionId: 'DED-2026-0001',
            reason: 'Counterfeit item',
            totalAmount: 300,
            deductedFromBalance: 100,
            outstandingCreated: 200,
            previousBalance: 100,
            newBalance: 0,
            seller: {
              storeName: 'Karim Electronics',
              name: 'Karim Traders',
              shopId: 'SHOP-101',
            },
          },
          createdAt: new Date().toISOString(),
        },
      ],
    };

    vi.spyOn(deductionApi, 'getSellerDetails').mockResolvedValue({
      success: true,
      details: mockDetails,
    });

    render(<SellerDeductionRecordsView onShowToast={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('Karim Electronics')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /View Details/i }));
    await waitFor(() => {
      expect(screen.getByText('Total Manual Penalties')).toBeTruthy();
      expect(screen.getByText('Manage Outstanding Adjustment')).toBeTruthy();
    });

    cleanup();

    // Test SellerDeductionsView + Invoice Modal
    vi.spyOn(deductionApi, 'getMySellerDeductions').mockResolvedValue({
      success: true,
      details: mockDetails,
    });

    render(<SellerDeductionsView onShowToast={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText(/Outstanding Deduction Due/)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /View \/ PDF/i }));
    await waitFor(() => {
      expect(screen.getByText('SELLER DEDUCTION INVOICE')).toBeTruthy();
      expect(screen.getByText('Download PDF')).toBeTruthy();
    });
  });
});
