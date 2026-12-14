// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { PopularBrands } from '../../src/components/PopularBrands';
import { BrandsPage } from '../../src/pages/BrandsPage';
import { ShopPage } from '../../src/pages/ShopPage';
import { mergeAndSortBrands } from '../../src/utils/brandRanking';
import { Product } from '../../src/types/marketplace';

describe('PopularBrands Ranking, /brands Dedicated Page, and Brand Shop Filtering', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('fetches /api/brands/popular, ranks highest-selling brands first, and triggers Browse All Brands navigation', async () => {
    const apiBrands = [
      {
        id: 'brand-apex',
        name: 'Apex',
        logo: 'APEX',
        wordmark: 'APEX',
        origin: 'Bangladesh',
        category: 'Footwear',
        productsCount: 380,
        activeProductsCount: 12,
        soldQuantity: 1250,
        orderCount: 84,
        salesRevenue: 250000,
      },
      {
        id: 'brand-walton',
        name: 'Walton',
        logo: 'WALTON',
        wordmark: 'WALTON',
        origin: 'Bangladesh',
        category: 'Electronics',
        productsCount: 890,
        activeProductsCount: 20,
        soldQuantity: 740,
        orderCount: 50,
        salesRevenue: 980000,
      },
      {
        id: 'brand-custom-bd',
        name: 'Bengal Loom',
        logo: 'BENGAL LOOM',
        wordmark: 'BENGAL LOOM',
        origin: 'Bangladesh',
        category: 'Textiles',
        productsCount: 45,
        activeProductsCount: 15,
        soldQuantity: 510,
        orderCount: 40,
        salesRevenue: 150000,
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, brands: apiBrands }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const onSelectBrand = vi.fn();
    const onBrowseAllBrands = vi.fn();

    render(
      <PopularBrands
        onSelectBrand={onSelectBrand}
        onBrowseAllBrands={onBrowseAllBrands}
      />
    );

    await screen.findByText('1,250 sold');
    const track = screen.getByTestId('popular-brands-track');
    const cards = Array.from(track.querySelectorAll('button'));
    expect(cards.length).toBe(8);
    expect(cards[0].textContent).toContain('APEX');
    expect(cards[0].textContent).toContain('1,250 sold');
    expect(cards[1].textContent).toContain('WALTON');
    expect(cards[1].textContent).toContain('740 sold');
    expect(cards[2].textContent).toContain('BENGAL LOOM');

    fireEvent.click(cards[0]);
    expect(onSelectBrand).toHaveBeenCalledWith('Apex');

    const browseAllBtn = screen.getByRole('button', { name: /Browse All Brands/i });
    fireEvent.click(browseAllBtn);
    expect(onBrowseAllBrands).toHaveBeenCalledTimes(1);
  });

  it('falls back gracefully in PopularBrands when /api/brands/popular fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));

    render(
      <PopularBrands
        onSelectBrand={vi.fn()}
        onBrowseAllBrands={vi.fn()}
      />
    );

    const track = screen.getByTestId('popular-brands-track');
    await waitFor(() => {
      expect(track.querySelectorAll('button').length).toBe(8);
    });
    // Fallback sorted by highest catalog productsCount (Samsung 1120 first)
    expect(track.querySelectorAll('button')[0].textContent).toContain('SAMSUNG');
  });

  it('renders dedicated BrandsPage with all marketplace brands, search, sort, and brand selection', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          brands: [
            {
              id: 'brand-walton',
              name: 'Walton',
              wordmark: 'WALTON',
              origin: 'Bangladesh',
              category: 'Electronics & Gadgets',
              productsCount: 890,
              soldQuantity: 420,
              orderCount: 30,
              salesRevenue: 500000,
            },
            {
              id: 'brand-ar-craft',
              name: 'AR Craft',
              wordmark: 'AR CRAFT',
              origin: 'Bangladesh',
              category: 'Ceramics & Handcrafts',
              productsCount: 420,
              soldQuantity: 90,
              orderCount: 15,
              salesRevenue: 85000,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const onSelectBrand = vi.fn();
    const onNavigatePage = vi.fn();

    render(
      <BrandsPage
        onSelectBrand={onSelectBrand}
        onNavigatePage={onNavigatePage}
      />
    );

    await screen.findByText('420 sold');
    const grid = screen.getByTestId('all-brands-grid');
    // Shows all merged brands (>8)
    expect(grid.children.length).toBeGreaterThanOrEqual(12);

    // Search filters to matching brand
    const searchInput = screen.getByLabelText('Search brands');
    fireEvent.change(searchInput, { target: { value: 'Walton' } });
    expect(within(grid).getByText('Walton')).toBeTruthy();
    expect(within(grid).queryByText('Nike')).toBeNull();

    // Click brand card navigates/filters products
    fireEvent.click(within(grid).getByText('Walton'));
    expect(onSelectBrand).toHaveBeenCalledWith('Walton');

    // Clear search and test A-Z sort
    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'A–Z' }));
    const firstCardHeading = grid.querySelector('h2');
    expect(firstCardHeading?.textContent).toBe('Aarong');

    // Back Home breadcrumb works
    const homeBreadcrumb = screen.getByText('Home', { selector: 'span' }).closest('button');
    expect(homeBreadcrumb).not.toBeNull();
    if (homeBreadcrumb) fireEvent.click(homeBreadcrumb);
    expect(onNavigatePage).toHaveBeenCalledWith('home', '/');
  });

  it('filters ShopPage accurately using explicit product.brand field', () => {
    const mockProducts: Product[] = [
      {
        id: 'prod-walton-1',
        title: 'No-Brand-Name-In-Title Smart Fridge',
        brand: 'Walton',
        segment: 'retail',
        category: 'Home & Living',
        price: 4500,
        rating: 4.9,
        reviewsCount: 12,
        image: '/uploads/fridge.jpg',
        seller: { id: 's1', name: 'Dhaka Home Tech', badge: 'Verified', verified: true },
        inStock: true,
        description: 'Energy efficient inverter cooling system',
      },
      {
        id: 'prod-sony-1',
        title: 'Studio Monitor Headphones',
        brand: 'Sony',
        segment: 'retail',
        category: 'Electronics & Tech',
        price: 3200,
        rating: 4.8,
        reviewsCount: 8,
        image: '/uploads/headphones.jpg',
        seller: { id: 's2', name: 'Audio Hub', badge: 'Verified', verified: true },
        inStock: true,
        description: 'Crisp studio audio',
      },
    ];

    render(
      <ShopPage
        products={mockProducts}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        searchQuery=""
        selectedCategory={null}
        onSelectCategory={vi.fn()}
        selectedBrand="Walton"
        onSelectBrand={vi.fn()}
      />
    );

    expect(screen.getByText('No-Brand-Name-In-Title Smart Fridge')).toBeTruthy();
    expect(screen.queryByText('Studio Monitor Headphones')).toBeNull();
    expect(screen.getByText('Brand: Walton')).toBeTruthy();
  });

  it('mergeAndSortBrands handles tie-breakers cleanly', () => {
    const sorted = mergeAndSortBrands(
      [
        { name: 'BetaBrand', soldQuantity: 100, orderCount: 5, salesRevenue: 1000, productsCount: 20 },
        { name: 'AlphaBrand', soldQuantity: 100, orderCount: 10, salesRevenue: 1000, productsCount: 20 },
      ],
      [],
      []
    );
    expect(sorted[0].name).toBe('AlphaBrand');
    expect(sorted[1].name).toBe('BetaBrand');
  });
});
