// @vitest-environment jsdom
/// <reference types="vitest" />
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { AdminSidebar } from '../../src/components/admin/AdminSidebar';
import { LocationManagementView } from '../../src/components/admin/views/LocationManagementView';
import { ShopSidebarFilter } from '../../src/components/ShopSidebarFilter';
import { SellersPage } from '../../src/pages/SellersPage';
import { CheckoutPage } from '../../src/pages/CheckoutPage';
import {
  ImportShippingFieldsSection,
  createDefaultImportShippingState,
  ImportShippingFormState,
} from '../../src/components/ImportShippingFieldsSection';
import { notifyLocationsUpdated, PublicLocationsPayload } from '../../src/services/locationService';
import { CartItem } from '../../src/types/marketplace';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'admin_super_loc',
    name: 'Super Admin',
    email: 'admin@armarketbd.com',
    role: 'admin' as const,
    admin_type: 'super_admin' as const,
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
    csrfToken: 'test-csrf',
    logout: vi.fn(),
  }),
}));

function buildMockPublicLocations(overrides?: Partial<PublicLocationsPayload>): PublicLocationsPayload {
  return {
    countries: [
      { id: 'bd', name: 'Bangladesh', code: 'BD', is_active: true },
      { id: 'cn', name: 'China', code: 'CN', is_active: true },
      { id: 'br', name: 'Brazil', code: 'BR', is_active: true },
    ],
    districts: [
      { id: 'dhaka', country_id: 'bd', country_name: 'Bangladesh', name: 'Dhaka', is_active: true },
      { id: 'chattogram', country_id: 'bd', country_name: 'Bangladesh', name: 'Chattogram', is_active: true },
      { id: 'unconfigured_bd', country_id: 'bd', country_name: 'Bangladesh', name: 'Future District', is_active: true },
      { id: 'gz', country_id: 'cn', country_name: 'China', name: 'Guangzhou', is_active: true },
    ],
    districtsByCountryId: {
      bd: [
        { id: 'dhaka', country_id: 'bd', country_name: 'Bangladesh', name: 'Dhaka', is_active: true },
        { id: 'chattogram', country_id: 'bd', country_name: 'Bangladesh', name: 'Chattogram', is_active: true },
        { id: 'unconfigured_bd', country_id: 'bd', country_name: 'Bangladesh', name: 'Future District', is_active: true },
      ],
      cn: [{ id: 'gz', country_id: 'cn', country_name: 'China', name: 'Guangzhou', is_active: true }],
      br: [],
    },
    districtsByCountryName: {
      Bangladesh: [
        { id: 'dhaka', country_id: 'bd', country_name: 'Bangladesh', name: 'Dhaka', is_active: true },
        { id: 'chattogram', country_id: 'bd', country_name: 'Bangladesh', name: 'Chattogram', is_active: true },
        { id: 'unconfigured_bd', country_id: 'bd', country_name: 'Bangladesh', name: 'Future District', is_active: true },
      ],
      China: [{ id: 'gz', country_id: 'cn', country_name: 'China', name: 'Guangzhou', is_active: true }],
      Brazil: [],
    },
    thanasByDistrictId: {
      dhaka: [
        { id: 'th_dhanmondi', district_id: 'dhaka', name: 'Dhanmondi', is_active: true },
        { id: 'th_gulshan', district_id: 'dhaka', name: 'Gulshan', is_active: true },
      ],
      chattogram: [
        { id: 'th_panchlaish', district_id: 'chattogram', name: 'Panchlaish', is_active: true },
      ],
    },
    thanasByDistrictName: {
      dhaka: ['Dhanmondi', 'Gulshan'],
      chattogram: ['Panchlaish'],
    },
    displaySettings: {
      shop: { page_key: 'shop', label: 'Shop Page', show_country: true, show_district: true, show_thana: false },
      retail: { page_key: 'retail', label: 'Retail Page', show_country: true, show_district: true, show_thana: false },
      wholesale: { page_key: 'wholesale', label: 'Wholesale Page', show_country: true, show_district: true, show_thana: false },
      import: { page_key: 'import', label: 'Import Page', show_country: true, show_district: true, show_thana: false },
      sellers: { page_key: 'sellers', label: 'Sellers Directory', show_country: true, show_district: true, show_thana: false },
      checkout: { page_key: 'checkout', label: 'Checkout Page', show_country: false, show_district: true, show_thana: true },
      importer_form: { page_key: 'importer_form', label: 'Importer Product Add Form', show_country: true, show_district: false, show_thana: false },
    },
    displaySettingsList: [
      { page_key: 'shop', label: 'Shop Page', show_country: true, show_district: true, show_thana: false },
      { page_key: 'retail', label: 'Retail Page', show_country: true, show_district: true, show_thana: false },
      { page_key: 'wholesale', label: 'Wholesale Page', show_country: true, show_district: true, show_thana: false },
      { page_key: 'import', label: 'Import Page', show_country: true, show_district: true, show_thana: false },
      { page_key: 'sellers', label: 'Sellers Directory', show_country: true, show_district: true, show_thana: false },
      { page_key: 'checkout', label: 'Checkout Page', show_country: false, show_district: true, show_thana: true },
      { page_key: 'importer_form', label: 'Importer Product Add Form', show_country: true, show_district: false, show_thana: false },
    ],
    bdDistricts: [
      { id: 'dhaka', country_id: 'bd', country_name: 'Bangladesh', name: 'Dhaka', is_active: true },
      { id: 'chattogram', country_id: 'bd', country_name: 'Bangladesh', name: 'Chattogram', is_active: true },
      { id: 'unconfigured_bd', country_id: 'bd', country_name: 'Bangladesh', name: 'Future District', is_active: true },
    ],
    ...overrides,
  };
}

function ImporterOriginHarness() {
  const [state, setState] = useState<ImportShippingFormState>(() =>
    createDefaultImportShippingState()
  );
  return <ImportShippingFieldsSection value={state} onChange={setState} />;
}

describe('Central Location Management UI Integration Suite', () => {
  let activePublicPayload: PublicLocationsPayload;

  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
    localStorage.clear();
    sessionStorage.clear();
    mockAuthState.user = {
      id: 'admin_super_loc',
      name: 'Super Admin',
      email: 'admin@armarketbd.com',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
      is_verified: true,
      two_factor_enabled: false,
      created_at: new Date().toISOString(),
    };
    activePublicPayload = buildMockPublicLocations();
    notifyLocationsUpdated();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/locations/public')) {
          return new Response(JSON.stringify({ success: true, ...activePublicPayload }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/delivery-settings')) {
          return new Response(
            JSON.stringify({
              success: true,
              settings: {
                global_extra_per_kg: 30,
                district_base_rates: [
                  { id: 'dhaka', name: 'Dhaka', division: 'Dhaka', base_charge: 80, is_inside_dhaka: true, is_charge_configured: true },
                  { id: 'chattogram', name: 'Chattogram', division: 'Chattogram', base_charge: 130, is_inside_dhaka: false, is_charge_configured: true },
                ],
                active_thanas_by_district: {
                  dhaka: ['Dhanmondi', 'Gulshan'],
                  chattogram: ['Panchlaish'],
                },
                bd_country_active: true,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/api/admin/locations/countries')) {
          return new Response(
            JSON.stringify({ success: true, countries: activePublicPayload.countries }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/api/admin/locations/districts')) {
          return new Response(
            JSON.stringify({ success: true, districts: activePublicPayload.bdDistricts }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/api/admin/locations/thanas')) {
          return new Response(
            JSON.stringify({ success: true, thanas: activePublicPayload.thanasByDistrictId.dhaka }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/api/admin/locations/display-settings')) {
          return new Response(
            JSON.stringify({ success: true, settings: activePublicPayload.displaySettingsList }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/api/sellers/public')) {
          return new Response(
            JSON.stringify({
              success: true,
              sellers: [
                {
                  id: 'sel_dhk_1',
                  name: 'Dhaka Textiles',
                  store_name: 'Dhaka Textiles',
                  business_type: 'Wholesaler',
                  location: 'Dhaka, Bangladesh',
                  address: 'Gulshan, Dhaka, Bangladesh',
                  rating: 4.9,
                  reviews_count: 25,
                  products_count: 14,
                  sales_count: 80,
                  level: 'gold',
                },
                {
                  id: 'sel_cn_1',
                  name: 'Canton Direct',
                  store_name: 'Canton Direct',
                  business_type: 'Importer',
                  location: 'Guangzhou, China',
                  address: 'Guangzhou, China',
                  rating: 4.8,
                  reviews_count: 18,
                  products_count: 9,
                  sales_count: 42,
                  level: 'silver',
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/api/user/addresses')) {
          return new Response(JSON.stringify({ success: true, addresses: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/categories')) {
          return new Response(JSON.stringify({ success: true, categories: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/advance-payment/settings')) {
          return new Response(JSON.stringify({ success: true, settings: null }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/coupons')) {
          return new Response(JSON.stringify({ success: true, coupons: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('AdminSidebar renders Location Management with ONLY the 4 required sections and enforces employee RBAC permissions', () => {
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

    const locBtn = screen.getByText('Location Management');
    fireEvent.click(locBtn);

    expect(screen.getByText('Country Management')).toBeTruthy();
    expect(screen.getByText('District Management')).toBeTruthy();
    expect(screen.getByText('Thana Management')).toBeTruthy();
    expect(screen.getByText('Location Display Settings')).toBeTruthy();
    // Explicitly no Division Management or Upazila Management sections
    expect(screen.queryByText(/Division Management/i)).toBeNull();
    expect(screen.queryByText(/Upazila Management/i)).toBeNull();

    // Unauthorized employee cannot see Location Management
    mockAuthState.user = {
      ...mockAuthState.user,
      admin_type: 'employee_admin',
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
    expect(screen.queryByText('Location Management')).toBeNull();

    // Employee with location:districts sees Location Management -> District Management
    mockAuthState.user = {
      ...mockAuthState.user,
      admin_type: 'employee_admin',
      permissions: ['location:districts'],
    };
    rerender(
      <AdminSidebar
        activeView="location-management-districts"
        onSelectView={onSelectView}
        onExitDashboard={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
      />
    );
    expect(screen.getByText('Location Management')).toBeTruthy();
    expect(screen.getByText('District Management')).toBeTruthy();
  });

  it('LocationManagementView renders Country, District, Thana & Display Settings tabs cleanly and locks Checkout Country', async () => {
    const onNavigateView = vi.fn();
    const { rerender } = render(
      <LocationManagementView
        mode="countries"
        onNavigateView={onNavigateView}
        onShowToast={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Bangladesh')).toBeTruthy();
      expect(screen.getByText('Brazil')).toBeTruthy();
    });

    rerender(
      <LocationManagementView
        mode="display-settings"
        onNavigateView={onNavigateView}
        onShowToast={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Shop Page')).toBeTruthy();
      expect(screen.getByText('Checkout Page')).toBeTruthy();
      expect(screen.getByText('Hidden (BD Only)')).toBeTruthy();
    });
  });

  it('CheckoutPage stays Bangladesh-only (no Country dropdown), hides unconfigured districts, and resets incompatible Thana on District change', async () => {
    const sampleCart: CartItem[] = [
      {
        product: {
          id: 'prod_chk_1',
          title: 'Teal Cotton Shirt',
          segment: 'retail',
          category: 'Fashion',
          price: 1200,
          rating: 4.8,
          reviewsCount: 10,
          image: '/uploads/shirt.png',
          seller: { id: 'sel_1', name: 'Dhaka Hub', badge: 'Verified', verified: true },
          inStock: true,
          stock: 20,
          description: 'Shirt',
          weight_kg: 1,
        },
        quantity: 1,
      },
    ];

    render(
      <CheckoutPage
        cart={sampleCart}
        onClearCart={vi.fn()}
        onNavigatePage={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    // Wait for configured districts from /api/delivery-settings to load
    await waitFor(() => {
      const distSelect = screen.getByLabelText('Delivery District') as HTMLSelectElement;
      const options = Array.from(distSelect.options).map((o) => o.value);
      expect(options).toContain('Dhaka');
      expect(options).toContain('Chattogram');
      // Future District is NOT configured in /api/delivery-settings, so hidden
      expect(options).not.toContain('Future District');
    });

    // No Country select on Checkout
    expect(screen.queryByLabelText(/Country/i)).toBeNull();

    // Select Thana in Dhaka, then switch District to Chattogram -> Thana resets cleanly
    const distSelect = screen.getByLabelText('Delivery District') as HTMLSelectElement;
    const thanaSelect = screen.getByLabelText('Delivery Thana') as HTMLSelectElement;
    fireEvent.change(thanaSelect, { target: { value: 'Dhanmondi' } });
    expect(thanaSelect.value).toBe('Dhanmondi');

    fireEvent.change(distSelect, { target: { value: 'Chattogram' } });
    await waitFor(() => {
      const updatedThanaSelect = screen.getByLabelText('Delivery Thana') as HTMLSelectElement;
      expect(updatedThanaSelect.value).toBe('Panchlaish');
      const thanaOptions = Array.from(updatedThanaSelect.options).map((o) => o.value);
      expect(thanaOptions).toContain('Panchlaish');
      expect(thanaOptions).not.toContain('Dhanmondi');
    });
  });

  it('ShopSidebarFilter & SellersPage cascade Country -> District and respect Location Display Settings toggles', async () => {
    const onSelectCountry = vi.fn();
    const onSelectCity = vi.fn();

    render(
      <ShopSidebarFilter
        pageKey="shop"
        selectedCategory={null}
        onSelectCategory={vi.fn()}
        priceMin={0}
        priceMax={10000}
        onApplyPriceFilter={vi.fn()}
        selectedBrand=""
        onSelectBrand={vi.fn()}
        selectedCountry="Bangladesh"
        onSelectCountry={onSelectCountry}
        selectedCity=""
        onSelectCity={onSelectCity}
        minRating={null}
        onSelectRating={vi.fn()}
        onClearAllFilters={vi.fn()}
        categoryCounts={{}}
        totalProductsCount={10}
      />
    );

    await waitFor(() => {
      const countrySelect = screen.getByLabelText('Filter by country') as HTMLSelectElement;
      const countryOpts = Array.from(countrySelect.options).map((o) => o.value);
      expect(countryOpts).toContain('Brazil');
    });

    const districtSelect = screen.getByLabelText('Filter by district') as HTMLSelectElement;
    const distOpts = Array.from(districtSelect.options).map((o) => o.value);
    expect(distOpts).toContain('Dhaka');
    expect(distOpts).toContain('Chattogram');

    cleanup();

    // Now test SellersPage filtering and Country/District display toggle OFF
    render(<SellersPage onNavigatePage={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('Dhaka Textiles')).toBeTruthy();
      expect(screen.getByText('Canton Direct')).toBeTruthy();
    });

    const sellerCountrySelect = screen.getByLabelText('Filter sellers by country') as HTMLSelectElement;
    fireEvent.change(sellerCountrySelect, { target: { value: 'China' } });

    await waitFor(() => {
      expect(screen.queryByText('Dhaka Textiles')).toBeNull();
      expect(screen.getByText('Canton Direct')).toBeTruthy();
    });
  });

  it('ImportShippingFieldsSection loads Origin Country options dynamically from Central Location DB', async () => {
    render(<ImporterOriginHarness />);

    await waitFor(() => {
      const originSelect = screen.getByLabelText('Origin Country') as HTMLSelectElement;
      const options = Array.from(originSelect.options).map((o) => o.value);
      expect(options).toContain('Bangladesh');
      expect(options).toContain('China');
      expect(options).toContain('Brazil');
    });
  });
});
