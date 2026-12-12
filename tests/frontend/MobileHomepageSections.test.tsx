// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { BestProducts } from '../../src/components/BestProducts';
import { TrendingProducts } from '../../src/components/TrendingProducts';
import { FeaturedProducts } from '../../src/components/FeaturedProducts';
import { ProductSegments } from '../../src/components/ProductSegments';
import { PopularCategories } from '../../src/components/PopularCategories';
import { PopularBrands } from '../../src/components/PopularBrands';
import { FeaturedSellers } from '../../src/components/FeaturedSellers';
import { Product } from '../../src/types/marketplace';

const makeProduct = (id: string, segment: 'retail' | 'wholesale' | 'import', isFeatured = false): Product => ({
  id,
  title: `Product ${id}`,
  segment,
  category: 'Electronics',
  price: 120,
  originalPrice: 150,
  rating: 4.8,
  reviewsCount: 25,
  image: '/uploads/sample.jpg',
  seller: { id: 'seller_1', name: 'Test Seller', badge: 'Verified', verified: true },
  inStock: true,
  isFeatured,
  description: 'Sample item description',
});

describe('Homepage Mobile Design Sections', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('hides extra subtitles/taglines/badges on mobile for BestProducts, TrendingProducts, and FeaturedProducts and enforces 4-item mobile view + See More', () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const sixBest = Array.from({ length: 6 }, (_, i) => makeProduct(`best-${i + 1}`, 'retail'));
    const onSeeMoreBest = vi.fn();

    const { unmount: unmountBest } = render(
      <BestProducts
        products={sixBest}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        onSeeMore={onSeeMoreBest}
      />
    );

    expect(screen.getByText('Best Products')).toBeTruthy();
    expect(screen.getByText('Customer Favorites & Top Vendors').className).toContain('hidden md:block');

    const bestSection = document.getElementById('best-products')!;
    const bestGrid = bestSection.querySelector('.grid')!;
    expect(bestGrid.className).toContain('grid-cols-2');
    expect(Array.from(bestGrid.children).slice(0, 4).every((el) => !el.className.includes('hidden md:block'))).toBe(true);
    expect(Array.from(bestGrid.children).slice(4).every((el) => el.className.includes('hidden md:block'))).toBe(true);

    const bestSeeMoreBtn = within(bestSection).getByRole('button', { name: /See More/i });
    expect(bestSeeMoreBtn.className).toContain('inline-flex');
    fireEvent.click(bestSeeMoreBtn);
    expect(onSeeMoreBest).toHaveBeenCalledTimes(1);
    unmountBest();

    // When <= 4 products exist, See More is hidden on mobile
    render(
      <TrendingProducts
        products={sixBest.slice(0, 4)}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        onSeeMore={vi.fn()}
      />
    );
    const trendingSection = document.getElementById('trending')!;
    expect(screen.getByText('Hot Picks This Week (7-Day Activity)').className).toContain('hidden md:block');
    expect(within(trendingSection).getByRole('button', { name: /See More/i }).className).toContain('hidden md:inline-flex');
  });

  it('reveals all featured items on mobile when FeaturedProducts See More is clicked and hides mobile subtitle/badge', () => {
    const featuredItems = Array.from({ length: 6 }, (_, i) => makeProduct(`feat-${i + 1}`, 'retail', true));

    render(
      <FeaturedProducts
        products={featuredItems}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
      />
    );

    const section = document.getElementById('featured-products')!;
    expect(screen.getByText('Featured Products Section')).toBeTruthy();
    expect(screen.getByText('Promoted Highlights').className).toContain('hidden md:inline-flex');
    expect(screen.getByText(/Specially highlighted items/i).className).toContain('hidden md:block');

    const grid = section.querySelector('.grid')!;
    expect(Array.from(grid.children)[4].className).toContain('hidden md:block');

    fireEvent.click(within(section).getByRole('button', { name: 'See More' }));
    expect(Array.from(grid.children).every((el) => !el.className.includes('hidden md:block'))).toBe(true);
  });

  it('hides mobile segment badges/descriptions in ProductSegments, limits to 2x2 (4 products), and shows See More only when > 4 products exist', () => {
    const products: Product[] = [
      ...Array.from({ length: 6 }, (_, i) => makeProduct(`ret-${i + 1}`, 'retail')),
      ...Array.from({ length: 3 }, (_, i) => makeProduct(`whs-${i + 1}`, 'wholesale')),
      ...Array.from({ length: 5 }, (_, i) => makeProduct(`imp-${i + 1}`, 'import')),
    ];
    const onNavigateFile = vi.fn();

    render(
      <ProductSegments
        products={products}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
        onNavigateFile={onNavigateFile}
      />
    );

    // Headings stay clean; extra segment badges/captions/subtitles are removed
    expect(screen.getByText('Retail Products Section')).toBeTruthy();
    expect(screen.getByText('Wholesale Products Section')).toBeTruthy();
    expect(screen.getByText('Import Products Section')).toBeTruthy();

    expect(screen.queryByText(/Segment 01/i)).toBeNull();
    expect(screen.queryByText(/Segment 02/i)).toBeNull();
    expect(screen.queryByText(/Segment 03/i)).toBeNull();
    expect(screen.queryByText(/No Minimum Order/i)).toBeNull();
    expect(screen.queryByText(/Volume Discounts & MOQ/i)).toBeNull();
    expect(screen.queryByText(/Customs Cleared & Duty Paid/i)).toBeNull();

    expect(screen.queryByText(/Individual consumer items/i)).toBeNull();
    expect(screen.queryByText(/Bulk lots, crate packaging/i)).toBeNull();
    expect(screen.queryByText(/Curated international direct imports/i)).toBeNull();

    // Retail (>4): 4 items in grid-cols-2 + visible mobile See More
    const retailSection = document.getElementById('retail-section')!;
    const retailGrid = retailSection.querySelector('.grid')!;
    expect(retailGrid.className).toContain('grid-cols-2');
    expect(retailGrid.children.length).toBe(4);
    const retailLink = within(retailSection).getByRole('link');
    expect(retailLink.className).toContain('inline-flex');
    expect(retailLink.className).not.toContain('hidden md:inline-flex');

    fireEvent.click(retailLink);
    expect(onNavigateFile).toHaveBeenCalledWith('retail.php');

    // Wholesale (<=4): link hidden on mobile
    const wholesaleSection = document.getElementById('wholesale-section')!;
    expect(wholesaleSection.querySelector('.grid')!.children.length).toBe(3);
    expect(within(wholesaleSection).getByRole('link').className).toContain('hidden md:inline-flex');

    // Import (>4): visible mobile See More
    const importSection = document.getElementById('import-section')!;
    expect(importSection.querySelector('.grid')!.children.length).toBe(4);
    const importLink = within(importSection).getByRole('link');
    expect(importLink.className).not.toContain('hidden md:inline-flex');
    fireEvent.click(importLink);
    expect(onNavigateFile).toHaveBeenCalledWith('import.php');
  });

  it('hides extra mobile text in FeaturedSellers header', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, sellers: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    render(
      <FeaturedSellers
        onVisitSeller={vi.fn()}
        onViewProfile={vi.fn()}
        onBrowseAllSellers={vi.fn()}
      />
    );

    await screen.findByText('No Approved Sellers Yet');
    expect(screen.getByText('Featured Sellers')).toBeTruthy();
    expect(screen.queryByText(/Verified Merchant Network/i)).toBeNull();
    expect(screen.queryByText(/Top merchant profiles maintaining/i)).toBeNull();
  });

  it('renders Shop by Category mobile row and Popular Brands as single-row horizontal scrollable tracks supporting touch & mouse drag', () => {
    const onSelectCategory = vi.fn();
    const onSelectBrand = vi.fn();

    render(
      <>
        <PopularCategories
          onSelectCategory={onSelectCategory}
          onBrowseAllCategories={vi.fn()}
        />
        <PopularBrands
          onSelectBrand={onSelectBrand}
          onBrowseAllBrands={vi.fn()}
        />
      </>
    );

    // Popular Brands hides eyebrow & subtitle on mobile
    expect(screen.getByText('Popular Brands')).toBeTruthy();
    expect(screen.getByText('Official Partners & Manufacturers').className).toContain('hidden md:block');
    expect(screen.getByText(/Direct factory partnerships/i).className).toContain('hidden md:block');

    // Category single-row horizontal scroll track + mouse drag
    const catTrack = screen.getByTestId('mobile-categories-track') as HTMLDivElement;
    expect(catTrack.className).toContain('flex-nowrap');
    expect(catTrack.className).toContain('overflow-x-auto');
    expect(catTrack.className).toContain('touch-pan-x');

    let catScroll = 0;
    Object.defineProperty(catTrack, 'scrollLeft', {
      configurable: true,
      get: () => catScroll,
      set: (v: number) => {
        catScroll = v;
      },
    });

    const fashionBtn = within(catTrack).getByRole('button', { name: /Fashion/i });
    fireEvent.mouseDown(fashionBtn, { button: 0, clientX: 200 });
    fireEvent.mouseMove(window, { clientX: 120 });
    fireEvent.mouseUp(window);
    expect(catScroll).toBe(80);

    // Drag suppressed click, regular tap selects category
    fireEvent.click(fashionBtn);
    expect(onSelectCategory).not.toHaveBeenCalled();

    fireEvent.mouseDown(fashionBtn, { button: 0, clientX: 100 });
    fireEvent.mouseUp(window);
    fireEvent.click(fashionBtn);
    expect(onSelectCategory).toHaveBeenCalledWith('Fashion & Apparel');

    // Popular Brands single-row horizontal scroll track on mobile + mouse drag
    const brandTrack = screen.getByTestId('popular-brands-track') as HTMLDivElement;
    expect(brandTrack.className).toContain('flex-nowrap');
    expect(brandTrack.className).toContain('overflow-x-auto');
    expect(brandTrack.className).toContain('touch-pan-x');

    let brandScroll = 0;
    Object.defineProperty(brandTrack, 'scrollLeft', {
      configurable: true,
      get: () => brandScroll,
      set: (v: number) => {
        brandScroll = v;
      },
    });

    const firstBrandBtn = brandTrack.querySelector('button')!;
    fireEvent.mouseDown(firstBrandBtn, { button: 0, clientX: 300 });
    fireEvent.mouseMove(window, { clientX: 210 });
    fireEvent.mouseUp(window);
    expect(brandScroll).toBe(90);

    fireEvent.click(firstBrandBtn);
    expect(onSelectBrand).not.toHaveBeenCalled();

    fireEvent.mouseDown(firstBrandBtn, { button: 0, clientX: 100 });
    fireEvent.mouseUp(window);
    fireEvent.click(firstBrandBtn);
    expect(onSelectBrand).toHaveBeenCalledTimes(1);
  });
});
