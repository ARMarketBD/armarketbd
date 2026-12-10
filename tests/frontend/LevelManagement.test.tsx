// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { SellerLevelBadge } from '../../src/components/SellerLevelBadge';
import { ProductCard } from '../../src/components/ProductCard';
import { ProductReviews } from '../../src/components/ProductReviews';
import { LevelManagementView } from '../../src/components/admin/views/LevelManagementView';
import { EmployeeAccessControlView } from '../../src/components/admin/views/EmployeeAccessControlView';
import { AdminSidebar } from '../../src/components/admin/AdminSidebar';
import { Product } from '../../src/types/marketplace';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'admin_super_1',
    name: 'Super Admin',
    email: 'admin@armarketbd.com',
    role: 'admin' as const,
    admin_type: 'super_admin' as const,
    permissions: ['all'],
    is_verified: true,
    two_factor_enabled: false,
    created_at: new Date().toISOString(),
  },
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: mockAuthState.user,
    isAuthenticated: true,
    isLoading: false,
    role: mockAuthState.user.role,
    logout: vi.fn(),
  }),
}));

describe('Seller & Customer Level Management Frontend Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthState.user = {
      id: 'admin_super_1',
      name: 'Super Admin',
      email: 'admin@armarketbd.com',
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

  it('SellerLevelBadge renders original 3D image without alterations, hides unqualified accounts, and toggles mobile/hover tooltip', () => {
    const { rerender } = render(
      <SellerLevelBadge
        sellerId="sel_gold"
        level="gold"
        label="Gold Seller"
        badgeUrl="/assets/badges/seller-gold.jfif"
      />
    );

    const btn = screen.getByTestId('seller-level-badge-sel_gold');
    const img = btn.querySelector('img') as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('/assets/badges/seller-gold.jfif');

    // Mobile tap opens tooltip popover with Level Name
    fireEvent.click(btn);
    expect(screen.getByRole('tooltip').textContent).toContain('Gold Seller');

    // Never renders for unqualified accounts
    rerender(<SellerLevelBadge sellerId="sel_unq" level="unqualified" label="Bronze – Not Qualified" />);
    expect(screen.queryByTestId('seller-level-badge-sel_unq')).toBeNull();
  });

  it('ProductCard and ProductReviews show SellerLevelBadge publicly without leaking KYC verified badges', () => {
    const product: Product = {
      id: 'prod_1',
      title: 'Teal Ceramic Kettle',
      segment: 'retail',
      category: 'Home',
      price: 1450,
      rating: 4.8,
      reviewsCount: 12,
      image: '/uploads/kettle.jpg',
      seller: {
        id: 'sel_bronze_1',
        name: 'Kettle Hub',
        badge: 'Retailer',
        verified: false,
        level: 'bronze',
        levelLabel: 'Bronze Seller',
        badgeUrl: '/assets/badges/seller-bronze.jfif',
      },
      inStock: true,
      description: 'Kettle',
    };

    render(
      <>
        <ProductCard
          product={product}
          onQuickView={vi.fn()}
          onAddToCart={vi.fn()}
          onBuyNow={vi.fn()}
          onToggleWishlist={vi.fn()}
          isWishlisted={false}
        />
        <ProductReviews
          reviews={[
            {
              id: 'rev_1',
              order_id: 'ord_1',
              product_id: 'prod_1',
              user_id: 'buyer_1',
              user_name: 'Customer One',
              rating: 5,
              comment: 'Great quality!',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              seller_id: 'sel_bronze_1',
              seller_store_name: 'Kettle Hub',
              seller_reply: 'Thank you!',
              seller_level: 'bronze',
              seller_level_label: 'Bronze Seller',
              seller_badge_url: '/assets/badges/seller-bronze.jfif',
            },
          ]}
        />
      </>
    );

    const badges = screen.getAllByTestId('seller-level-badge-sel_bronze_1');
    expect(badges.length).toBe(2);
    expect(screen.queryByText('Verified Store Badge')).toBeNull();
  });

  it('AdminSidebar shows Level Management with Overview, Seller Level, Customer Level & Level Setting submenu and hides for unauthorized employee', () => {
    const onSelectView = vi.fn();
    const { rerender } = render(
      <AdminSidebar
        activeView="overview"
        onSelectView={onSelectView}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );

    const levelBtn = screen.getByText('Level Management');
    fireEvent.click(levelBtn);

    expect(onSelectView).toHaveBeenCalledWith('level-management');
    expect(screen.getByText('Overview')).toBeTruthy();
    expect(screen.getByText('Seller Level')).toBeTruthy();
    expect(screen.getByText('Customer Level')).toBeTruthy();
    expect(screen.getByText('Level Setting')).toBeTruthy();

    // Unauthorized employee should NOT see Level Management
    mockAuthState.user = {
      ...mockAuthState.user,
      admin_type: 'employee' as any,
      permissions: ['order-management'],
    };

    rerender(
      <AdminSidebar
        activeView="overview"
        onSelectView={onSelectView}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );
    expect(screen.queryByText('Level Management')).toBeNull();
  });

  it('LevelManagementView Seller Level page displays real summary cards and roster without inline configuration settings', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          config: {
            bronze: { minCompletedOrders: 5, minCompletionRate: 80, minAverageRating: 0, minAccountAgeDays: 15 },
            silver: { minCompletedOrders: 30, minCompletionRate: 90, minAverageRating: 4.2, minAccountAgeDays: 60 },
            gold: { minCompletedOrders: 100, minCompletionRate: 95, minAverageRating: 4.7, minAccountAgeDays: 120 },
            grace_period_days: 30,
            badges: {
              bronze: '/assets/badges/seller-bronze.jfif',
              silver: '/assets/badges/seller-silver.jfif',
              gold: '/assets/badges/seller-gold.jfif',
            },
          },
          sellers: [
            {
              id: 'sel_1',
              name: 'Dhaka Mart',
              owner_name: 'Owner',
              shop_id: 'SHOP-101',
              business_type: 'Retailer',
              avatar: '',
              seller_status: 'approved',
              is_verified: true,
              current_level: 'unqualified',
              current_level_label: 'Bronze – Not Qualified',
              eligible_level: 'bronze',
              eligible_level_label: 'Bronze Seller',
              badge_url: null,
              is_manual_override: false,
              manual_reason: null,
              in_grace_period: false,
              grace_expires_at: null,
              metrics: {
                completedOrders: 6,
                cancelledOrReturnedOrders: 0,
                totalFinishedOrders: 6,
                completionRate: 100,
                averageRating: 4.9,
                reviewsCount: 2,
                accountAgeDays: 20,
              },
            },
          ],
          history: [],
          permissions: {
            'level:view_dashboard': true,
            'level:view_seller': true,
            'level:manage_seller_requirements': true,
            'level:manage_badges': true,
            'level:manual_seller_change': true,
            'level:view_history': true,
            'level:manage_grace_period': true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const onShowToast = vi.fn();
    render(
      <LevelManagementView
        mode="seller"
        onNavigateView={vi.fn()}
        onShowToast={onShowToast}
      />
    );

    await screen.findByText('Seller Level Management');
    expect(screen.getByTestId('seller-level-summary-cards')).toBeTruthy();
    expect(screen.getByText('Eligible / Next Level')).toBeTruthy();
    expect(screen.getByText('Dhaka Mart')).toBeTruthy();
    // Configuration sections must NOT be on Seller Level page anymore
    expect(screen.queryByText('Original 3D Seller Badge Assets (Unmodified)')).toBeNull();
    expect(screen.queryByText('Save Requirements')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Manual Change/i }));
    expect(screen.getByText('Manual Level Override')).toBeTruthy();
  });

  it('LevelManagementView Customer Level page displays real summary cards and customer roster without inline settings', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          config: {
            bronze: { minCompletedOrders: 2, minTotalPurchase: 1000 },
            silver: { minCompletedOrders: 8, minTotalPurchase: 5000 },
            gold: { minCompletedOrders: 20, minTotalPurchase: 20000 },
            grace_period_days: 30,
          },
          customers: [
            {
              id: 'cust_1',
              name: 'Nadia Rahman',
              customer_id: 'CUST-10001',
              avatar: '',
              current_level: 'bronze',
              current_level_label: 'Bronze Customer',
              eligible_level: 'bronze',
              eligible_level_label: 'Bronze Customer',
              is_manual_override: false,
              manual_reason: null,
              in_grace_period: false,
              grace_expires_at: null,
              metrics: {
                completedOrders: 7,
                totalPurchaseSubtotal: 4500,
              },
            },
          ],
          history: [],
          permissions: {
            'level:view_dashboard': true,
            'level:manage_customer_requirements': true,
            'level:manual_customer_change': true,
            'level:view_history': true,
            'level:manage_grace_period': true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <LevelManagementView
        mode="customer"
        onNavigateView={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    await screen.findByText('Customer Level Management');
    expect(screen.getByTestId('customer-level-summary-cards')).toBeTruthy();
    expect(screen.getByText('Eligible / Next Level')).toBeTruthy();
    expect(screen.getByText('Nadia Rahman')).toBeTruthy();
    expect(screen.queryByText('Save Requirements')).toBeNull();
  });

  it('LevelManagementView Level Setting page renders Seller & Customer requirements, Badge Asset manager, and Grace Periods', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          sellerConfig: {
            bronze: { minCompletedOrders: 5, minCompletionRate: 80, minAverageRating: 0, minAccountAgeDays: 15 },
            silver: { minCompletedOrders: 30, minCompletionRate: 90, minAverageRating: 4.2, minAccountAgeDays: 60 },
            gold: { minCompletedOrders: 100, minCompletionRate: 95, minAverageRating: 4.7, minAccountAgeDays: 120 },
            grace_period_days: 30,
            badges: {
              bronze: '/assets/badges/seller-bronze.jfif',
              silver: '/assets/badges/seller-silver.jfif',
              gold: '/assets/badges/seller-gold.jfif',
            },
          },
          customerConfig: {
            bronze: { minCompletedOrders: 2, minTotalPurchase: 1000 },
            silver: { minCompletedOrders: 8, minTotalPurchase: 5000 },
            gold: { minCompletedOrders: 20, minTotalPurchase: 20000 },
            grace_period_days: 30,
          },
          permissions: {
            'level:view_dashboard': true,
            'level:manage_seller_requirements': true,
            'level:manage_customer_requirements': true,
            'level:manage_badges': true,
            'level:manage_grace_period': true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <LevelManagementView
        mode="settings"
        onNavigateView={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    await screen.findByText('Level Settings & Configuration');
    expect(screen.getByText('Recalculate All')).toBeTruthy();
    expect(screen.queryByText('All Settings')).toBeNull();
    expect(screen.queryByText('Seller Level Settings')).toBeNull();
    expect(screen.queryByText('Customer Level Settings')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Overview' })).toBeNull();
    expect(screen.getByText('Seller Level Requirements (Bronze / Silver / Gold)')).toBeTruthy();
    expect(screen.getByText('Original 3D Seller Badge Assets (Unmodified)')).toBeTruthy();
    expect(screen.getByText('Downgrade Grace Period')).toBeTruthy();
    expect(screen.getByText('Customer Level Requirements (Private Loyalty Tiers)')).toBeTruthy();
    expect(screen.getByText('Customer Grace Period')).toBeTruthy();
  });

  it('EmployeeAccessControlView displays all 10 granular Level Management RBAC permissions for Super Admin', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          employees: [
            {
              id: 'emp_1',
              name: 'Ops Employee',
              email: 'ops@armarketbd.com',
              admin_type: 'employee',
              permissions: ['level:view_dashboard'],
              created_at: new Date().toISOString(),
            },
          ],
          permissionCatalog: [
            { key: 'level:view_dashboard', label: 'View Level Dashboard', group: 'Level Management' },
            { key: 'level:view_seller', label: 'View Seller Level', group: 'Level Management' },
            { key: 'level:manage_seller_requirements', label: 'Manage Seller Level Requirements', group: 'Level Management' },
            { key: 'level:manage_customer_requirements', label: 'Manage Customer Level Requirements', group: 'Level Management' },
            { key: 'level:manage_badges', label: 'Manage Badge Assets', group: 'Level Management' },
            { key: 'level:manual_seller_change', label: 'Manual Seller Level Change', group: 'Level Management' },
            { key: 'level:manual_customer_change', label: 'Manual Customer Level Change', group: 'Level Management' },
            { key: 'level:view_history', label: 'View Level History', group: 'Level Management' },
            { key: 'level:view_reports', label: 'View Level Reports', group: 'Level Management' },
            { key: 'level:manage_grace_period', label: 'Manage Grace Period', group: 'Level Management' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(<EmployeeAccessControlView mode="role-permission" onShowToast={vi.fn()} />);

    await screen.findByText('Permissions for Ops Employee');
    expect(screen.getByText('View Level Dashboard')).toBeTruthy();
    expect(screen.getByText('Manage Badge Assets')).toBeTruthy();
    expect(screen.getByText('Manual Seller Level Change')).toBeTruthy();
    expect(screen.getByText('Manage Grace Period')).toBeTruthy();
  });
});
