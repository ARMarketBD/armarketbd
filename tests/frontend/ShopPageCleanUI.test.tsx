// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { ShopPage } from '../../src/pages/ShopPage';
import { RetailPage } from '../../src/pages/RetailPage';
import { WholesalePage } from '../../src/pages/WholesalePage';
import { ImportPage } from '../../src/pages/ImportPage';
import { Product } from '../../src/types/marketplace';

const sampleProducts: Product[] = [
  {
    id: 'shop-1',
    title: 'Teal Cotton Kurta',
    segment: 'retail',
    category: 'Fashion & Apparel',
    price: 950,
    rating: 4.8,
    reviewsCount: 15,
    image: '/uploads/kurta.jpg',
    seller: { id: 's1', name: 'Dhaka Loom', badge: 'Verified Retailer', verified: true },
    inStock: true,
    stock: 25,
    description: 'Handwoven breathable kurta',
  },
  {
    id: 'shop-2',
    title: 'Industrial Power Drill',
    segment: 'wholesale',
    category: 'Wholesale & B2B',
    price: 3400,
    rating: 4.9,
    reviewsCount: 42,
    image: '/uploads/drill.jpg',
    seller: { id: 's2', name: 'Bosch Trade', badge: 'Verified Wholesaler', verified: true },
    inStock: true,
    stock: 40,
    description: 'Heavy duty wholesale crate',
  },
  {
    id: 'shop-3',
    title: 'Swiss Chronograph Watch',
    segment: 'import',
    category: 'Watches & Imports',
    price: 8900,
    rating: 4.9,
    reviewsCount: 31,
    image: '/uploads/watch.jpg',
    originCountry: 'Switzerland',
    seller: { id: 's3', name: 'Geneva Direct', badge: 'Certified Importer', verified: true },
    inStock: true,
    stock: 12,
    description: 'Pre-cleared direct import timepiece',
  },
];

describe('Shop, Retail, Wholesale & Import Clean Header & Toolbar UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, categories: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps only Home / Shop Catalog and Explore All Products in top section, removes extra badges/counts/segments/In Stock Only/Featured Picks, and preserves Filters + 16 + Grid/List controls', () => {
    render(
      <ShopPage
        products={sampleProducts}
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

    // Required header texts preserved
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByText('Shop Catalog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Explore All Products' })).toBeTruthy();

    // Removed clutter must not appear
    expect(screen.queryByText(/Multi-Vendor Unified Catalog/i)).toBeNull();
    expect(screen.queryByText(/Filter effortlessly between retail single items/i)).toBeNull();
    expect(screen.queryByText(/products found/i)).toBeNull();
    expect(screen.queryByText(/Filter by Product Segment/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /All Products/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Retail Only/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Wholesale Only/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Import Only/i })).toBeNull();
    expect(screen.queryByText(/In Stock Only/i)).toBeNull();
    expect(screen.queryByText(/Featured Picks/i)).toBeNull();
    expect(screen.queryByText(/Sort by:/i)).toBeNull();

    // Filters button, 16 page-size selector, and Grid/List toggles remain active and interactive
    const filtersBtn = screen.getByRole('button', { name: /^Filters$/i });
    expect(filtersBtn).toBeTruthy();

    const pageSizeSelect = screen.getByTitle('Items to show per page') as HTMLSelectElement;
    expect(pageSizeSelect.value).toBe('16');
    fireEvent.change(pageSizeSelect, { target: { value: '32' } });
    expect(pageSizeSelect.value).toBe('32');

    const listViewBtn = screen.getByRole('button', { name: 'List View' });
    const gridViewBtn = screen.getByRole('button', { name: 'Grid View' });
    expect(listViewBtn).toBeTruthy();
    expect(gridViewBtn).toBeTruthy();

    fireEvent.click(listViewBtn);
    expect(screen.getByText('Teal Cotton Kurta')).toBeTruthy();
    expect(screen.getByText('Industrial Power Drill')).toBeTruthy();

    // Filters button opens mobile filter drawer
    fireEvent.click(filtersBtn);
    expect(screen.getByText('Filter Products')).toBeTruthy();
  });

  it('renders RetailPage with Home / Retail Store breadcrumb, Explore All Retail Products heading, retail-only items, and clean toolbar', () => {
    render(
      <RetailPage
        products={sampleProducts}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
      />
    );

    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByText('Retail Store')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Explore All Retail Products' })).toBeTruthy();

    // Removed banner/toolbar clutter
    expect(screen.queryByText(/Retail Department/i)).toBeNull();
    expect(screen.queryByText(/Zero MOQ/i)).toBeNull();
    expect(screen.queryByText(/retail\.html/i)).toBeNull();
    expect(screen.queryByText(/In Stock Only/i)).toBeNull();
    expect(screen.queryByText(/Featured Picks/i)).toBeNull();
    expect(screen.queryByText(/Reset All/i)).toBeNull();

    // Preserves segment filtering
    expect(screen.getByText('Teal Cotton Kurta')).toBeTruthy();
    expect(screen.queryByText('Industrial Power Drill')).toBeNull();
    expect(screen.queryByText('Swiss Chronograph Watch')).toBeNull();

    // Toolbar controls active
    const filtersBtn = screen.getByRole('button', { name: /^Filters$/i });
    const pageSizeSelect = screen.getByTitle('Items to show per page') as HTMLSelectElement;
    expect(pageSizeSelect.value).toBe('16');
    expect(screen.getByRole('button', { name: 'Grid View' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'List View' })).toBeTruthy();

    fireEvent.click(filtersBtn);
    expect(screen.getByText('Filter Retail Items')).toBeTruthy();
  });

  it('renders WholesalePage with Home / Wholesale Store breadcrumb, Explore All Wholesale Products heading, wholesale-only items, and clean toolbar', () => {
    render(
      <WholesalePage
        products={sampleProducts}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
      />
    );

    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByText('Wholesale Store')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Explore All Wholesale Products' })).toBeTruthy();

    // Removed banner/toolbar/RFQ clutter
    expect(screen.queryByText(/Wholesale B2B Bulk Inventory/i)).toBeNull();
    expect(screen.queryByText(/Factory Bulk/i)).toBeNull();
    expect(screen.queryByText(/wholesale\.html/i)).toBeNull();
    expect(screen.queryByText(/In Stock Only/i)).toBeNull();
    expect(screen.queryByText(/Featured Picks/i)).toBeNull();
    expect(screen.queryByText(/All MOQs/i)).toBeNull();
    expect(screen.queryByText(/Reset All/i)).toBeNull();
    expect(screen.queryByText(/Need Custom OEM \/ Private Label or Container Loads\?/i)).toBeNull();
    expect(screen.queryByText(/Request Custom B2B Quote/i)).toBeNull();

    // Preserves segment filtering
    expect(screen.getByText('Industrial Power Drill')).toBeTruthy();
    expect(screen.queryByText('Teal Cotton Kurta')).toBeNull();
    expect(screen.queryByText('Swiss Chronograph Watch')).toBeNull();

    // Toolbar controls active
    const filtersBtn = screen.getByRole('button', { name: /^Filters$/i });
    const pageSizeSelect = screen.getByTitle('Items to show per page') as HTMLSelectElement;
    expect(pageSizeSelect.value).toBe('16');
    expect(screen.getByRole('button', { name: 'Grid View' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'List View' })).toBeTruthy();

    fireEvent.click(filtersBtn);
    expect(screen.getByText('Filter Wholesale Lots')).toBeTruthy();
  });

  it('renders ImportPage with Home / Import Store breadcrumb, Explore All Import Products heading, import-only items, and clean toolbar', () => {
    render(
      <ImportPage
        products={sampleProducts}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
      />
    );

    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByText('Import Store')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Explore All Import Products' })).toBeTruthy();

    // Removed banner/toolbar/quick-pills clutter
    expect(screen.queryByText(/Cross-Border Direct Foreign Imports/i)).toBeNull();
    expect(screen.queryByText(/Global Import Division/i)).toBeNull();
    expect(screen.queryByText(/import\.html/i)).toBeNull();
    expect(screen.queryByText(/Popular Origins/i)).toBeNull();
    expect(screen.queryByText(/In Stock Only/i)).toBeNull();
    expect(screen.queryByText(/Featured Picks/i)).toBeNull();
    expect(screen.queryByText(/All MOQs/i)).toBeNull();
    expect(screen.queryByText(/Reset All/i)).toBeNull();

    // Preserves segment filtering
    expect(screen.getByText('Swiss Chronograph Watch')).toBeTruthy();
    expect(screen.queryByText('Teal Cotton Kurta')).toBeNull();
    expect(screen.queryByText('Industrial Power Drill')).toBeNull();

    // Toolbar controls active
    const filtersBtn = screen.getByRole('button', { name: /^Filters$/i });
    const pageSizeSelect = screen.getByTitle('Items to show per page') as HTMLSelectElement;
    expect(pageSizeSelect.value).toBe('16');
    expect(screen.getByRole('button', { name: 'Grid View' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'List View' })).toBeTruthy();

    fireEvent.click(filtersBtn);
    expect(screen.getByText('Filter Imported Goods')).toBeTruthy();
  });

  it('keeps WholesalePage and ImportPage listing area completely blank when no products exist without empty-state messages or B2B quote banners', () => {
    const { unmount } = render(
      <WholesalePage
        products={[]}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
      />
    );

    expect(screen.getByRole('heading', { name: 'Explore All Wholesale Products' })).toBeTruthy();
    expect(screen.queryByText(/No wholesale lots match criteria/i)).toBeNull();
    expect(screen.queryByText(/Try broadening your MOQ range/i)).toBeNull();
    expect(screen.queryByText(/Need Custom OEM \/ Private Label or Container Loads\?/i)).toBeNull();
    expect(screen.queryByText(/Request Custom B2B Quote/i)).toBeNull();
    unmount();

    render(
      <ImportPage
        products={[]}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
      />
    );

    expect(screen.getByRole('heading', { name: 'Explore All Import Products' })).toBeTruthy();
    expect(screen.queryByText(/No imported goods match filters/i)).toBeNull();
    expect(screen.queryByText(/Try adjusting your country of origin/i)).toBeNull();
  });
});
