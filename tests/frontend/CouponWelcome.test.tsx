// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { CouponManagementView } from '../../src/components/admin/views/CouponManagementView';
import { CustomerDashboardPage } from '../../src/pages/CustomerDashboardPage';
import { CheckoutPage } from '../../src/pages/CheckoutPage';

const mockState = vi.hoisted(() => ({
  user: {
    id: 'usr_admin_1',
    name: 'Admin User',
    email: 'admin@armarket.com',
    role: 'admin' as 'admin' | 'buyer' | 'seller',
    admin_type: 'super_admin' as const,
    permissions: ['all'],
    is_verified: true,
    two_factor_enabled: false,
    created_at: '2026-12-08T10:00:00.000Z',
    order_count: 0,
    phone: '01711111111',
  } as any,
  loginSessionId: 'sess_1',
  coupons: [] as any[],
  orders: [] as any[],
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: mockState.user,
    isAuthenticated: !!mockState.user,
    isLoading: false,
    loginSessionId: mockState.loginSessionId,
    role: mockState.user?.role || null,
    csrfToken: 'test-csrf',
    devEmails: [],
    isMailboxOpen: false,
    setIsMailboxOpen: vi.fn(),
    login: vi.fn(),
    login2FA: vi.fn(),
    register: vi.fn(),
    verifyEmail: vi.fn(),
    refreshUser: vi.fn(async () => {}),
    logout: vi.fn(async () => {}),
    setUser: vi.fn(),
    updateUserSession: vi.fn(),
    fetchDevEmails: vi.fn(async () => {}),
  }),
}));

vi.mock('../../src/services/couponService', async () => {
  const actual = await vi.importActual<any>('../../src/services/couponService');
  return {
    ...actual,
    couponService: {
      getCachedCoupons: vi.fn(() => mockState.coupons),
      getCoupons: vi.fn(async () => mockState.coupons),
      createCoupon: vi.fn(async (data: any) => ({
        success: true,
        coupon: { id: 'cpn_new', timesUsed: 0, perUserLimit: 1, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...data },
      })),
      updateCoupon: vi.fn(async (_id: string, data: any) => ({ success: true, coupon: data })),
      toggleCouponStatus: vi.fn(async () => ({ success: true })),
      deleteCoupon: vi.fn(async () => ({ success: true })),
      validateCoupon: vi.fn(async () => ({
        valid: false,
        discountAmount: 0,
        isFreeShipping: false,
        offlineFallback: true,
      })),
    },
  };
});

vi.mock('../../src/services/categoryService', () => ({
  categoryService: {
    getCategories: () => [
      { id: 'cat-1', name: 'Electronics' },
      { id: 'cat-2', name: 'Fashion' },
    ],
  },
}));

vi.mock('../../src/hooks/usePublicLocations', () => ({
  usePublicLocations: () => ({
    locations: {
      bdDistricts: [
        { id: 'dist_dhaka', name: 'Dhaka', delivery_charge: 60, thanas: ['Dhanmondi'] },
      ],
      chinaHubs: [],
    },
  }),
}));

vi.mock('../../src/hooks/useSiteBranding', () => ({
  useSiteBranding: () => ({
    logoUrl: '',
    dashboardLogoUrl: '',
  }),
}));

describe('Coupon System UI Overhaul Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    mockState.coupons = [];
    mockState.orders = [];
    mockState.loginSessionId = 'sess_1';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/api/user/orders')) {
          return {
            ok: true,
            headers: { get: () => 'application/json' },
            json: async () => ({ success: true, orders: mockState.orders }),
          } as any;
        }
        return {
          ok: true,
          headers: { get: () => 'application/json' },
          json: async () => ({ success: true }),
        } as any;
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('1. Admin Create Ecosystem Coupon modal removes Giftable System, INTENTION STRATEGY, PER USER LIMIT, and hides Start/Expiry Date when First Order Only is ON', async () => {
    mockState.user = {
      id: 'usr_admin_1',
      name: 'Admin User',
      email: 'admin@armarket.com',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
      is_verified: true,
      created_at: new Date().toISOString(),
    };

    render(<CouponManagementView onShowToast={vi.fn()} />);

    const addBtn = screen.getByRole('button', { name: /Add New Coupon/i });
    fireEvent.click(addBtn);

    expect(screen.getByText('Create Ecosystem Coupon')).toBeTruthy();
    expect(screen.queryByText(/Giftable System/i)).toBeNull();
    expect(screen.queryByText(/INTENTION STRATEGY/i)).toBeNull();
    expect(screen.queryByText(/PER USER LIMIT/i)).toBeNull();

    // Start Date and Expiry Date are visible initially when First Order Only is OFF
    expect(screen.getByText('Start Date')).toBeTruthy();
    expect(screen.getByText('Expiry Date')).toBeTruthy();

    // Toggle First Order Only ON
    const firstOrderToggle = screen.getByTitle(/Restrict coupon to first orders/i);
    fireEvent.click(firstOrderToggle);

    // Start Date and Expiry Date must be hidden when First Order Only is ON
    expect(screen.queryByText('Start Date')).toBeNull();
    expect(screen.queryByText('Expiry Date')).toBeNull();
    expect(screen.getByText(/No Calendar Expiry:/i)).toBeTruthy();
  });

  it('2. Customer Dashboard shows First Order Only popup with live countdown for post-coupon new account, hides on Close for session, reappears on next login, and auto-vanishes after validity window', async () => {
    const baseNow = new Date('2026-12-08T10:00:00.000Z').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(baseNow);

    mockState.user = {
      id: 'usr_new_cust',
      customer_id: 'CUST-NEW-1',
      name: 'New Buyer',
      email: 'newbuyer@example.com',
      role: 'buyer',
      is_verified: true,
      created_at: new Date(baseNow - 10 * 1000).toISOString(), // 10s ago -> 00:59:50 left for 1h window
      order_count: 0,
    };

    mockState.coupons = [
      {
        id: 'cpn_welcome_1',
        code: 'WELCOME100',
        discountType: 'fixed',
        value: 100,
        firstOrderOnly: true,
        fundedBy: 'Admin (Platform)',
        sellerType: 'All Merchants',
        categoryRestriction: 'All Categories',
        minPurchase: 0,
        totalUsageLimit: 100,
        perUserLimit: 1,
        startDate: '',
        expiryDate: '',
        popupDeadlineHours: 1,
        promoteBannerPopup: true,
        bannerImage: 'https://example.com/banner.jpg',
        status: 'active',
        timesUsed: 0,
        created_at: new Date(baseNow - 60 * 60 * 1000).toISOString(), // coupon created 1h ago (before user!)
        updated_at: new Date(baseNow - 60 * 60 * 1000).toISOString(),
      },
    ];

    const { rerender } = render(
      <CustomerDashboardPage
        onNavigateHome={vi.fn()}
        onShowToast={vi.fn()}
        cart={[]}
        onUpdateCartQuantity={vi.fn()}
        onRemoveFromCart={vi.fn()}
        wishlistProducts={[]}
        onRemoveFromWishlist={vi.fn()}
        onAddToCart={vi.fn()}
      />
    );

    // Popup should appear with code & live countdown 00:59:50
    expect(screen.getByText('WELCOME100')).toBeTruthy();
    expect(screen.getByText('00:59:50')).toBeTruthy();

    // Advance 5 seconds -> countdown ticks live to 00:59:45
    React.act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('00:59:45')).toBeTruthy();

    // Close popup -> hides for current login session
    const closeBtn = screen.getByRole('button', { name: 'Close' });
    fireEvent.click(closeBtn);
    expect(screen.queryByRole('button', { name: 'Close coupon banner' })).toBeNull();

    // Next login (loginSessionId changes) -> popup reappears while window is still active!
    mockState.loginSessionId = 'sess_2';
    rerender(
      <CustomerDashboardPage
        onNavigateHome={vi.fn()}
        onShowToast={vi.fn()}
        cart={[]}
        onUpdateCartQuantity={vi.fn()}
        onRemoveFromCart={vi.fn()}
        wishlistProducts={[]}
        onRemoveFromWishlist={vi.fn()}
        onAddToCart={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'Close coupon banner' })).toBeTruthy();

    // Advance past 1-hour Offer Validity Window -> popup & coupon auto-vanish!
    React.act(() => {
      vi.advanceTimersByTime(3600 * 1000);
    });
    expect(screen.queryByRole('button', { name: 'Close coupon banner' })).toBeNull();
  });

  it('3. Never shows dashboard popup for pre-coupon accounts or when First Order Only is OFF', async () => {
    const baseNow = new Date('2026-12-08T10:00:00.000Z').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(baseNow);

    // Pre-coupon user + regular coupon with promoteBannerPopup=true but firstOrderOnly=false
    mockState.user = {
      id: 'usr_old_cust',
      customer_id: 'CUST-OLD-1',
      name: 'Old Buyer',
      email: 'oldbuyer@example.com',
      role: 'buyer',
      is_verified: true,
      created_at: new Date(baseNow - 2 * 3600 * 1000).toISOString(), // 2h ago (before coupon!)
      order_count: 0,
    };

    mockState.coupons = [
      {
        id: 'cpn_first',
        code: 'NEWONLY',
        discountType: 'percentage',
        value: 20,
        firstOrderOnly: true,
        fundedBy: 'Admin (Platform)',
        sellerType: 'All Merchants',
        categoryRestriction: 'All Categories',
        minPurchase: 0,
        totalUsageLimit: 100,
        perUserLimit: 1,
        startDate: '',
        expiryDate: '',
        popupDeadlineHours: 24,
        promoteBannerPopup: true,
        status: 'active',
        timesUsed: 0,
        created_at: new Date(baseNow - 30 * 60 * 1000).toISOString(), // 30m ago (after user!)
        updated_at: new Date(baseNow - 30 * 60 * 1000).toISOString(),
      },
      {
        id: 'cpn_non_first',
        code: 'NOPOPUP',
        discountType: 'percentage',
        value: 10,
        firstOrderOnly: false,
        fundedBy: 'Admin (Platform)',
        sellerType: 'All Merchants',
        categoryRestriction: 'All Categories',
        minPurchase: 0,
        totalUsageLimit: 100,
        perUserLimit: 1,
        startDate: '2026-12-01',
        expiryDate: '2026-12-31',
        promoteBannerPopup: true, // Even if true, must NEVER show popup when firstOrderOnly is false
        status: 'active',
        timesUsed: 0,
        created_at: new Date(baseNow - 5 * 3600 * 1000).toISOString(),
        updated_at: new Date(baseNow - 5 * 3600 * 1000).toISOString(),
      },
    ];

    render(
      <CustomerDashboardPage
        onNavigateHome={vi.fn()}
        onShowToast={vi.fn()}
        cart={[]}
        onUpdateCartQuantity={vi.fn()}
        onRemoveFromCart={vi.fn()}
        wishlistProducts={[]}
        onRemoveFromWishlist={vi.fn()}
        onAddToCart={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: 'Close coupon banner' })).toBeNull();
    expect(screen.queryByText('NEWONLY')).toBeNull();
  });

  it('4. Checkout rejects mixed-category carts for category-restricted coupons', async () => {
    mockState.user = {
      id: 'usr_buyer_chk',
      name: 'Buyer Check',
      email: 'chk@example.com',
      role: 'buyer',
      is_verified: true,
      created_at: '2026-12-08T08:00:00.000Z',
      order_count: 0,
      phone: '01711111111',
    };

    mockState.coupons = [
      {
        id: 'cpn_cat',
        code: 'TECH10',
        discountType: 'percentage',
        value: 10,
        firstOrderOnly: false,
        fundedBy: 'Admin (Platform)',
        sellerType: 'All Merchants',
        categoryRestriction: 'Electronics',
        minPurchase: 0,
        totalUsageLimit: 100,
        perUserLimit: 1,
        startDate: '2026-12-01',
        expiryDate: '2026-12-31',
        promoteBannerPopup: false,
        status: 'active',
        timesUsed: 0,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ];

    const mixedCart: any[] = [
      {
        quantity: 1,
        product: { id: 'p1', title: 'Headphones', price: 1000, category: 'Electronics', segment: 'retail', image: '' },
      },
      {
        quantity: 1,
        product: { id: 'p2', title: 'T-Shirt', price: 500, category: 'Fashion', segment: 'retail', image: '' },
      },
    ];

    render(
      <CheckoutPage
        cart={mixedCart}
        onNavigatePage={vi.fn()}
        onClearCart={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/Enter Coupon Code/i);
    fireEvent.change(input, { target: { value: 'TECH10' } });
    const applyBtn = screen.getByRole('button', { name: /Apply/i });
    fireEvent.click(applyBtn);

    await waitFor(() => {
      expect(screen.getByText(/requires all items in your cart to belong to the Electronics category/i)).toBeTruthy();
    });
  });

  it('5. Admin modal locks First Order Only toggle when another Active First Order Only coupon exists, and unlocks when inactive or editing the active coupon itself', async () => {
    mockState.user = {
      id: 'usr_admin_1',
      name: 'Admin User',
      email: 'admin@armarket.com',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
      is_verified: true,
      created_at: new Date().toISOString(),
    };

    mockState.coupons = [
      {
        id: 'cpn_active_fo',
        code: 'WELCOME100',
        discountType: 'fixed',
        value: 100,
        firstOrderOnly: true,
        fundedBy: 'Admin (Platform)',
        sellerType: 'All Merchants',
        categoryRestriction: 'All Categories',
        minPurchase: 0,
        totalUsageLimit: 100,
        perUserLimit: 1,
        startDate: '',
        expiryDate: '',
        popupDeadlineHours: 24,
        promoteBannerPopup: true,
        status: 'active',
        timesUsed: 0,
        created_at: '2026-12-08T08:00:00.000Z',
        updated_at: '2026-12-08T08:00:00.000Z',
      },
      {
        id: 'cpn_regular',
        code: 'SAVE10',
        discountType: 'percentage',
        value: 10,
        firstOrderOnly: false,
        fundedBy: 'Admin (Platform)',
        sellerType: 'All Merchants',
        categoryRestriction: 'All Categories',
        minPurchase: 0,
        totalUsageLimit: 100,
        perUserLimit: 1,
        startDate: '2026-12-01',
        expiryDate: '2026-12-31',
        promoteBannerPopup: false,
        status: 'active',
        timesUsed: 0,
        created_at: '2026-12-08T08:00:00.000Z',
        updated_at: '2026-12-08T08:00:00.000Z',
      },
    ];

    const { rerender } = render(<CouponManagementView onShowToast={vi.fn()} />);

    // Wait for coupons to load into table
    await waitFor(() => {
      expect(screen.getByText('WELCOME100')).toBeTruthy();
      expect(screen.getByText('SAVE10')).toBeTruthy();
    });

    // 1. Open Create modal -> First Order Only toggle MUST be disabled/locked with clear message
    fireEvent.click(screen.getByRole('button', { name: /Add New Coupon/i }));
    const createToggle = screen.getByTitle(/Locked: Active coupon "WELCOME100"/i) as HTMLButtonElement;
    expect(createToggle.disabled).toBe(true);
    expect(screen.getByText(/First Order Only Locked:/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // 2. Open Edit modal on SAVE10 -> First Order Only toggle MUST be disabled/locked
    const editButtons = screen.getAllByTitle('Edit coupon');
    fireEvent.click(editButtons[1]); // SAVE10
    const editOtherToggle = screen.getByTitle(/Locked: Active coupon "WELCOME100"/i) as HTMLButtonElement;
    expect(editOtherToggle.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // 3. Open Edit modal on WELCOME100 itself -> First Order Only toggle MUST be unlocked so admin can turn it OFF
    fireEvent.click(screen.getAllByTitle('Edit coupon')[0]); // WELCOME100
    const selfToggle = screen.getByTitle(/Restrict coupon to first orders/i) as HTMLButtonElement;
    expect(selfToggle.disabled).toBe(false);
    expect(screen.queryByText(/First Order Only Locked:/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // 4. Mark WELCOME100 inactive and remount -> Create modal First Order Only toggle MUST be unlocked
    cleanup();
    mockState.coupons[0].status = 'inactive';
    render(<CouponManagementView onShowToast={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText('WELCOME100')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Add New Coupon/i }));
    const unlockedToggle = screen.getByTitle(/Restrict coupon to first orders/i) as HTMLButtonElement;
    expect(unlockedToggle.disabled).toBe(false);
    expect(screen.queryByText(/First Order Only Locked:/i)).toBeNull();
    void rerender;
  });
});
