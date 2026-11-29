// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { FeaturedSellers } from '../components/FeaturedSellers';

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
              productCount: 0,
              salesCount: 0,
              rating: 0,
              reviewsCount: 0,
              primaryCategory: '',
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

    expect(screen.getByTestId('seller-stat-products-seller_unverified_2').textContent).toBe('0');
    expect(screen.getByTestId('seller-stat-sales-seller_unverified_2').textContent).toBe('0');
    expect(screen.getByTestId('seller-stat-rating-seller_unverified_2').textContent).toBe('0');
    expect(screen.getByTestId('seller-stat-reviews-seller_unverified_2').textContent).toBe('0');

    // Labels match reference structure
    expect(screen.getAllByText('PRODUCTS').length).toBe(2);
    expect(screen.getAllByText('SALES').length).toBe(2);
    expect(screen.getAllByText('RATING').length).toBe(2);
    expect(screen.getAllByText('REVIEWS').length).toBe(2);

    // Two pill badges on each card (Level label instead of KYC Verified)
    expect(screen.getByText('Gold Seller')).toBeTruthy();
    expect(screen.getByText('Top Rated')).toBeTruthy();
    expect(screen.getByText('Approved')).toBeTruthy();
    expect(screen.getByText('New Merchant')).toBeTruthy();

    // Clicking View Profile navigates to the selected seller's profile
    const profileButtons = screen.getAllByRole('button', { name: 'View Profile' });
    expect(profileButtons.length).toBe(2);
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
});
