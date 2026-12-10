// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ShopPage } from '../../src/pages/ShopPage';
import { RetailPage } from '../../src/pages/RetailPage';
import { ImportPage } from '../../src/pages/ImportPage';
import { WholesalePage } from '../../src/pages/WholesalePage';
import { SellersPage } from '../../src/pages/SellersPage';
import { Product } from '../../src/types/marketplace';
import {
  normalizeSellerLevelTier,
  resolveProductSellerLevel,
} from '../../src/utils/sellerLevelFilter';

function makeProduct(
  overrides: Partial<Product> & {
    id: string;
    title: string;
    segment: Product['segment'];
  }
): Product {
  return {
    category: 'Electronics',
    price: 500,
    rating: 4.5,
    reviewsCount: 10,
    image: '',
    inStock: true,
    stock: 20,
    description: 'Sample marketplace product',
    seller: {
      id: `seller-${overrides.id}`,
      name: `Merchant ${overrides.id}`,
      badge: 'Verified Retailer',
      location: 'Dhaka, Bangladesh',
    },
    ...overrides,
  };
}

function mockCatalogFetch(sellersPayload: any[] = []) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
    if (url.includes('/api/sellers/public')) {
      return Promise.resolve(
        new Response(JSON.stringify({ success: true, sellers: sellersPayload }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    }
    if (url.includes('/api/categories')) {
      return Promise.resolve(
        new Response(JSON.stringify({ success: true, categories: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    }
    if (url.includes('/api/levels/public-badges')) {
      return Promise.resolve(
        new Response(JSON.stringify({ success: true, sellerLevels: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    }
    return Promise.resolve(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
  });
}

describe('Seller Level Normalization & Multi-Page Filtering (Bronze, Silver, Gold)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockCatalogFetch();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('normalizes Bronze, Silver, and Gold level variants case-insensitively and excludes unqualified accounts', () => {
    expect(normalizeSellerLevelTier('bronze')).toBe('bronze');
    expect(normalizeSellerLevelTier('Bronze')).toBe('bronze');
    expect(normalizeSellerLevelTier('BRONZE SELLER')).toBe('bronze');
    expect(normalizeSellerLevelTier(undefined, 'Bronze Seller')).toBe('bronze');

    expect(normalizeSellerLevelTier('silver')).toBe('silver');
    expect(normalizeSellerLevelTier('Silver Seller')).toBe('silver');
    expect(normalizeSellerLevelTier(undefined, 'silver')).toBe('silver');

    expect(normalizeSellerLevelTier('GOLD')).toBe('gold');
    expect(normalizeSellerLevelTier(undefined, 'Gold Seller')).toBe('gold');

    expect(normalizeSellerLevelTier('unqualified', 'Bronze – Not Qualified')).toBeNull();
    expect(normalizeSellerLevelTier(undefined, 'Bronze – Not Qualified')).toBeNull();
    expect(normalizeSellerLevelTier('', '')).toBeNull();

    const variantProduct = makeProduct({
      id: 'var-1',
      title: 'Variant Label Product',
      segment: 'retail',
      seller: {
        id: 's-var',
        name: 'Variant Store',
        badge: 'Verified Retailer',
        levelLabel: 'Silver Seller',
      },
    });
    expect(resolveProductSellerLevel(variantProduct)).toBe('silver');
  });

  it('filters ShopPage by Bronze, Silver, and Gold seller levels and resets via Clear All Filters', () => {
    const products: Product[] = [
      makeProduct({
        id: 'p-bronze',
        title: 'Bronze Retail Gadget',
        segment: 'retail',
        seller: { id: 's-b', name: 'Bronze Hub', badge: 'Verified Retailer', level: 'bronze', levelLabel: 'Bronze Seller' },
      }),
      makeProduct({
        id: 'p-silver',
        title: 'Silver Wholesale Crate',
        segment: 'wholesale',
        seller: { id: 's-s', name: 'Silver Supply', badge: 'Verified Wholesaler', level: 'silver', levelLabel: 'Silver Seller' },
      }),
      makeProduct({
        id: 'p-gold',
        title: 'Gold Direct Import',
        segment: 'import',
        seller: { id: 's-g', name: 'Gold Imports', badge: 'Certified Importer', level: 'gold', levelLabel: 'Gold Seller' },
      }),
      makeProduct({
        id: 'p-unq',
        title: 'Unqualified Item',
        segment: 'retail',
        seller: { id: 's-u', name: 'Starter Shop', badge: 'Verified Retailer', level: 'unqualified', levelLabel: 'Bronze – Not Qualified' },
      }),
    ];

    render(
      <ShopPage
        products={products}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
        selectedCategory={null}
        onSelectCategory={vi.fn()}
      />
    );

    // Displays Bronze, Silver, Gold — never Level 1/2/3
    expect(screen.getByTestId('seller-level-option-bronze').textContent).toBe('Bronze');
    expect(screen.getByTestId('seller-level-option-silver').textContent).toBe('Silver');
    expect(screen.getByTestId('seller-level-option-gold').textContent).toBe('Gold');
    expect(screen.queryByText(/Level 1|Level 2|Level 3/i)).toBeNull();

    // Filter Bronze -> excludes Unqualified ("Bronze – Not Qualified"), Silver, Gold
    fireEvent.click(screen.getByTestId('seller-level-option-bronze'));
    expect(screen.getByText('Bronze Retail Gadget')).toBeTruthy();
    expect(screen.queryByText('Silver Wholesale Crate')).toBeNull();
    expect(screen.queryByText('Gold Direct Import')).toBeNull();
    expect(screen.queryByText('Unqualified Item')).toBeNull();
    expect(screen.getByText('Seller Level: Bronze')).toBeTruthy();

    // Switch to Gold
    fireEvent.click(screen.getByTestId('seller-level-option-gold'));
    expect(screen.getByText('Gold Direct Import')).toBeTruthy();
    expect(screen.queryByText('Bronze Retail Gadget')).toBeNull();
    expect(screen.getByText('Seller Level: Gold')).toBeTruthy();

    // Clear All Filters restores all 4 products
    fireEvent.click(screen.getByRole('button', { name: 'Clear All Filters' }));
    expect(screen.getByText('Bronze Retail Gadget')).toBeTruthy();
    expect(screen.getByText('Silver Wholesale Crate')).toBeTruthy();
    expect(screen.getByText('Gold Direct Import')).toBeTruthy();
    expect(screen.getByText('Unqualified Item')).toBeTruthy();
  });

  it('filters RetailPage, ImportPage, and WholesalePage accurately by Bronze, Silver, and Gold', () => {
    const products: Product[] = [
      makeProduct({
        id: 'r-bronze',
        title: 'Retail Bronze Item',
        segment: 'retail',
        seller: { id: 'sr-b', name: 'RB Store', badge: 'Verified Retailer', level: 'bronze' },
      }),
      makeProduct({
        id: 'r-gold',
        title: 'Retail Gold Item',
        segment: 'retail',
        seller: { id: 'sr-g', name: 'RG Store', badge: 'Verified Retailer', level: 'gold' },
      }),
      makeProduct({
        id: 'i-silver',
        title: 'Import Silver Item',
        segment: 'import',
        seller: { id: 'si-s', name: 'IS Store', badge: 'Certified Importer', level: 'silver' },
      }),
      makeProduct({
        id: 'i-bronze',
        title: 'Import Bronze Item',
        segment: 'import',
        seller: { id: 'si-b', name: 'IB Store', badge: 'Certified Importer', level: 'bronze' },
      }),
      makeProduct({
        id: 'w-gold',
        title: 'Wholesale Gold Lot',
        segment: 'wholesale',
        seller: { id: 'sw-g', name: 'WG Store', badge: 'Verified Wholesaler', level: 'gold' },
      }),
      makeProduct({
        id: 'w-silver',
        title: 'Wholesale Silver Lot',
        segment: 'wholesale',
        seller: { id: 'sw-s', name: 'WS Store', badge: 'Verified Wholesaler', level: 'silver' },
      }),
    ];

    // 1. RetailPage
    const { unmount: unmountRetail } = render(
      <RetailPage
        products={products}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
      />
    );
    fireEvent.click(screen.getByTestId('seller-level-option-gold'));
    expect(screen.getByText('Retail Gold Item')).toBeTruthy();
    expect(screen.queryByText('Retail Bronze Item')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear All Filters' }));
    expect(screen.getByText('Retail Bronze Item')).toBeTruthy();
    unmountRetail();

    // 2. ImportPage
    const { unmount: unmountImport } = render(
      <ImportPage
        products={products}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
      />
    );
    fireEvent.click(screen.getByTestId('seller-level-option-silver'));
    expect(screen.getByText('Import Silver Item')).toBeTruthy();
    expect(screen.queryByText('Import Bronze Item')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear All Filters' }));
    expect(screen.getByText('Import Bronze Item')).toBeTruthy();
    unmountImport();

    // 3. WholesalePage
    render(
      <WholesalePage
        products={products}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
      />
    );
    fireEvent.click(screen.getByTestId('seller-level-option-bronze'));
    expect(screen.queryByText('Wholesale Gold Lot')).toBeNull();
    expect(screen.queryByText('Wholesale Silver Lot')).toBeNull();
    expect(screen.getByText('No wholesale lots match criteria')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear All Filters' })[0]);
    expect(screen.getByText('Wholesale Gold Lot')).toBeTruthy();
    expect(screen.getByText('Wholesale Silver Lot')).toBeTruthy();
  });

  it('filters SellersPage directory by Bronze, Silver, and Gold and combines cleanly with other filters', async () => {
    mockCatalogFetch([
      {
        id: 'sel-bronze',
        store_name: 'Bronze Traders',
        business_type: 'Retailer',
        seller_level: 'Bronze',
        seller_level_label: 'Bronze Seller',
        productCount: 15,
        salesCount: 12,
        rating: 4.3,
        reviewsCount: 8,
        primaryCategory: 'Fashion',
        address: 'Dhaka',
      },
      {
        id: 'sel-silver',
        store_name: 'Silver Wholesale',
        business_type: 'Wholesaler',
        seller_level: 'silver',
        seller_level_label: 'Silver Seller',
        productCount: 80,
        salesCount: 60,
        rating: 4.7,
        reviewsCount: 35,
        primaryCategory: 'Electronics',
        address: 'Chattogram',
      },
      {
        id: 'sel-gold',
        store_name: 'Gold Global Importers',
        business_type: 'Importer',
        seller_level: 'gold',
        seller_level_label: 'Gold Seller',
        productCount: 140,
        salesCount: 220,
        rating: 4.9,
        reviewsCount: 110,
        primaryCategory: 'Electronics',
        address: 'Dhaka',
      },
      {
        id: 'sel-unq',
        store_name: 'Newcomer Store',
        business_type: 'Retailer',
        seller_level: 'unqualified',
        seller_level_label: 'Bronze – Not Qualified',
        productCount: 5,
        salesCount: 1,
        rating: 0,
        reviewsCount: 0,
        primaryCategory: 'Home & Living',
        address: 'Sylhet',
      },
    ]);

    render(<SellersPage onNavigatePage={vi.fn()} />);

    await screen.findByText('Bronze Traders');
    expect(screen.getByText('Silver Wholesale')).toBeTruthy();
    expect(screen.getByText('Gold Global Importers')).toBeTruthy();
    expect(screen.getByText('Newcomer Store')).toBeTruthy();

    // Filter Bronze -> shows Bronze Traders only (not Newcomer Store)
    fireEvent.click(screen.getByTestId('seller-level-option-bronze'));
    expect(screen.getByText('Bronze Traders')).toBeTruthy();
    expect(screen.queryByText('Silver Wholesale')).toBeNull();
    expect(screen.queryByText('Gold Global Importers')).toBeNull();
    expect(screen.queryByText('Newcomer Store')).toBeNull();

    // Filter Silver
    fireEvent.click(screen.getByTestId('seller-level-option-silver'));
    expect(screen.getByText('Silver Wholesale')).toBeTruthy();
    expect(screen.queryByText('Bronze Traders')).toBeNull();

    // Combine Silver + Search mismatch -> empty state -> Clear All Filters restores all 4
    const searchInput = screen.getByLabelText('Search sellers');
    fireEvent.change(searchInput, { target: { value: 'Global' } });
    expect(screen.getByText('No sellers match your filters')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Clear All Filters' })[0]);
    expect(screen.getByText('Bronze Traders')).toBeTruthy();
    expect(screen.getByText('Silver Wholesale')).toBeTruthy();
    expect(screen.getByText('Gold Global Importers')).toBeTruthy();
    expect(screen.getByText('Newcomer Store')).toBeTruthy();
  });
});
