// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { FeaturedSellers } from '../../src/components/FeaturedSellers';

describe('FeaturedSellers Home Page Section', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders clean centered seller profile cards with real stats, public 3D seller level badge (no public KYC badge), two pill badges, and working View Profile navigation', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          sellers: [
            {
              id: 'seller_verified_1',
              name: 'John Merchant',
              store_name: 'John Retailer',
              business_type: 'Retailer',
              seller_level: 'gold',
              seller_level_label: 'Gold Seller',
              seller_badge_url: '/assets/badges/seller-gold.jfif',
              productCount: 124,
              salesCount: 2140,
              rating: 4.9,
              reviewsCount: 185,
              primaryCategory: 'Electronics',
              avatar: '/uploads/john.jpg',
            },
            {
              id: 'seller_unverified_2',
              name: 'Alex Shop',
              store_name: 'Alex Trendz',
              business_type: 'Wholesaler',
              seller_level: 'unqualified',
              seller_level_label: 'Bronze – Not Qualified',
              seller_badge_url: null,
              productCount: 10,
              salesCount: 150,
              rating: 4.2,
              reviewsCount: 35,
              primaryCategory: 'Fashion',
              avatar: '',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const onVisitSeller = vi.fn();
    const onViewProfile = vi.fn();
    const onBrowseAllSellers = vi.fn();

    render(
      <FeaturedSellers
        onVisitSeller={onVisitSeller}
        onViewProfile={onViewProfile}
        onBrowseAllSellers={onBrowseAllSellers}
      />
    );

    await screen.findByText('John Retailer');
    expect(screen.getByText('Alex Trendz')).toBeTruthy();

    // Seller Level 3D badge shown only for qualified seller; NO public KYC badge
    const badgeBtn = screen.getByTestId('seller-level-badge-seller_verified_1');
    expect(badgeBtn).toBeTruthy();
    expect(badgeBtn.getAttribute('aria-label')).toBe('Gold Seller');
    expect(screen.queryByTestId('seller-level-badge-seller_unverified_2')).toBeNull();
    expect(screen.queryByTestId('seller-verified-badge-seller_verified_1')).toBeNull();

    // Real stats rendered cleanly (compact 'k' for >= 1000, '0' when no records exist)
    expect(screen.getByTestId('seller-stat-products-seller_verified_1').textContent).toBe('124');
    expect(screen.getByTestId('seller-stat-sales-seller_verified_1').textContent).toBe('2.1k');
    expect(screen.getByTestId('seller-stat-rating-seller_verified_1').textContent).toBe('4.9');
    expect(screen.getByTestId('seller-stat-reviews-seller_verified_1').textContent).toBe('185');

    expect(screen.getByTestId('seller-stat-products-seller_unverified_2').textContent).toBe('10');
    expect(screen.getByTestId('seller-stat-sales-seller_unverified_2').textContent).toBe('150');
    expect(screen.getByTestId('seller-stat-rating-seller_unverified_2').textContent).toBe('4.2');
    expect(screen.getByTestId('seller-stat-reviews-seller_unverified_2').textContent).toBe('35');

    // Labels match reference structure
    expect(screen.getAllByText('PRODUCTS').length).toBe(2);
    expect(screen.getAllByText('SALES').length).toBe(2);
    expect(screen.getAllByText('RATING').length).toBe(2);
    expect(screen.getAllByText('REVIEWS').length).toBe(2);

    // Two pill badges on each card (Level label instead of KYC Verified)
    expect(screen.getByText('Gold Seller')).toBeTruthy();
    expect(screen.getByText('Top Rated')).toBeTruthy();
    expect(screen.getByText('Approved')).toBeTruthy();
    expect(screen.getByText('Active Seller')).toBeTruthy();

    // Clicking View Profile navigates to the selected seller's profile
    const profileButtons = screen.getAllByRole('button', { name: 'View Profile' });
    expect(profileButtons.length).toBe(2);
    const firstCard = screen.getByTestId('featured-seller-card-seller_verified_1');
    expect(firstCard.className).toContain('p-4 sm:p-7');
    expect(firstCard.parentElement?.className).toContain('w-[240px] sm:w-[340px]');

    fireEvent.click(profileButtons[0]);

    await waitFor(() => {
      expect(onViewProfile).toHaveBeenCalledTimes(1);
      expect(onViewProfile.mock.calls[0][0].id).toBe('seller_verified_1');
    });
  });

  it('renders empty state cleanly when no approved sellers exist', async () => {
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
  });

  it('sorts top-rated sellers first, excludes unreviewed sellers when rated sellers exist, renders single horizontal overflow track, and navigates on View All Sellers', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          sellers: [
            {
              id: 'seller_zero',
              store_name: 'Unreviewed Store',
              business_type: 'Retailer',
              productCount: 5,
              salesCount: 0,
              rating: 0,
              reviewsCount: 0,
            },
            {
              id: 'seller_mid',
              store_name: 'Mid Rated Store',
              business_type: 'Retailer',
              productCount: 15,
              salesCount: 50,
              rating: 4.5,
              reviewsCount: 12,
            },
            {
              id: 'seller_top',
              store_name: 'Top Rated Store',
              business_type: 'Importer',
              productCount: 40,
              salesCount: 500,
              rating: 4.9,
              reviewsCount: 90,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const onBrowseAllSellers = vi.fn();

    render(
      <FeaturedSellers
        onVisitSeller={vi.fn()}
        onViewProfile={vi.fn()}
        onBrowseAllSellers={onBrowseAllSellers}
      />
    );

    await screen.findByText('Top Rated Store');
    expect(screen.getByText('Mid Rated Store')).toBeTruthy();
    expect(screen.queryByText('Unreviewed Store')).toBeNull();

    const track = screen.getByTestId('featured-sellers-track');
    expect(track.className).toContain('flex-nowrap');
    expect(track.className).toContain('overflow-x-auto');
    expect(track.className).toContain('overflow-y-hidden');

    const cards = Array.from(track.querySelectorAll('article'));
    expect(cards.map((c) => c.getAttribute('data-testid'))).toEqual([
      'featured-seller-card-seller_top',
      'featured-seller-card-seller_mid',
    ]);

    fireEvent.click(screen.getByRole('button', { name: /View All Sellers/i }));
    expect(onBrowseAllSellers).toHaveBeenCalledTimes(1);
  });

  it('runs continuous rAF auto-scroll, pauses 1s at maxScrollLeft before reversing smoothly, and supports mouse drag', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          sellers: [
            { id: 's1', store_name: 'Alpha Trade', rating: 4.9, reviewsCount: 40, productCount: 10, salesCount: 100 },
            { id: 's2', store_name: 'Beta Mart', rating: 4.8, reviewsCount: 30, productCount: 10, salesCount: 90 },
            { id: 's3', store_name: 'Gamma Hub', rating: 4.7, reviewsCount: 20, productCount: 10, salesCount: 80 },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    let rafCallbacks: Array<(time: number) => void> = [];
    let rafIdCounter = 0;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      rafIdCounter += 1;
      return rafIdCounter;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    render(
      <FeaturedSellers
        onVisitSeller={vi.fn()}
        onViewProfile={vi.fn()}
        onBrowseAllSellers={vi.fn()}
      />
    );

    await screen.findByText('Alpha Trade');
    const track = screen.getByTestId('featured-sellers-track') as HTMLDivElement;

    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 600 });
    Object.defineProperty(track, 'clientWidth', { configurable: true, value: 500 });

    let scrollPos = 0;
    Object.defineProperty(track, 'scrollLeft', {
      configurable: true,
      get: () => scrollPos,
      set: (val: number) => {
        scrollPos = Math.max(0, Math.min(100, val));
      },
    });

    const stepRaf = (timestamp: number) => {
      const batch = rafCallbacks;
      rafCallbacks = [];
      batch.forEach((cb) => cb(timestamp));
    };

    // Frame 0 -> Frame 1 -> Frame 2 (moves smoothly forward across 50ms steps)
    stepRaf(0);
    stepRaf(50);
    expect(scrollPos).toBeGreaterThan(0);
    expect(scrollPos).toBeLessThan(100);

    // Fire synthetic scroll event matching programmatic position -> must NOT pause auto-scroll
    fireEvent.scroll(track);
    const afterFrame1 = scrollPos;
    stepRaf(100);
    expect(scrollPos).toBeGreaterThan(afterFrame1);

    // Advance until hitting maxScrollLeft (100)
    let t = 150;
    while (scrollPos < 100 && t < 5000) {
      stepRaf(t);
      t += 50;
    }
    expect(scrollPos).toBe(100);

    // Verify 1s (1000ms) pause at maxScrollLeft before reversing
    stepRaf(t + 500);
    expect(scrollPos).toBe(100);

    // After >1000ms pause expires, smoothly scroll backward from maxScrollLeft
    stepRaf(t + 1050);
    stepRaf(t + 1100);
    expect(scrollPos).toBeLessThan(100);
    expect(scrollPos).toBeGreaterThan(0);

    // Manual mouse drag updates scrollLeft cleanly
    const beforeDrag = scrollPos;
    fireEvent.mouseDown(track, { button: 0, clientX: 200 });
    fireEvent.mouseMove(window, { clientX: 160 });
    fireEvent.mouseUp(window);
    expect(scrollPos).toBeGreaterThan(beforeDrag);
  });
});

