// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { SellersPage } from '../../src/pages/SellersPage';

describe('SellersPage (/sellers) Directory', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders Top Marketplace Vendors & Importers with reference-matched seller cards, real metrics, Seller Level badge (no public KYC badge), and View Profile profile navigation', async () => {
    const sellersResponseBody = JSON.stringify({
      success: true,
      sellers: [
        {
          id: 'seller_dir_1',
          name: 'Jane Merchant',
          store_name: 'Jane Wholesaler',
          business_type: 'Wholesaler',
          seller_level: 'silver',
          seller_level_label: 'Silver Seller',
          seller_badge_url: '/assets/badges/seller-silver.jfif',
          productCount: 850,
          salesCount: 15000,
          rating: 4.8,
          reviewsCount: 942,
          primaryCategory: 'Home & Living',
          avatar: '/uploads/jane.jpg',
        },
        {
          id: 'seller_dir_2',
          name: 'Mike Shop',
          store_name: 'Mike Importer',
          business_type: 'Importer',
          seller_level: 'unqualified',
          seller_level_label: 'Bronze – Not Qualified',
          seller_badge_url: null,
          productCount: 312,
          salesCount: 0,
          rating: 0,
          reviewsCount: 0,
          primaryCategory: '',
          avatar: '',
        },
      ],
    });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/sellers/public')) {
        return new Response(sellersResponseBody, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: false }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const onVisitSeller = vi.fn();
    const onNavigatePage = vi.fn();

    render(
      <SellersPage
        onVisitSeller={onVisitSeller}
        onNavigatePage={onNavigatePage}
      />
    );

    expect(screen.getByText('Top Marketplace Vendors & Importers')).toBeTruthy();

    await screen.findByText('Jane Wholesaler');
    expect(screen.getByText('Mike Importer')).toBeTruthy();

    // Seller Level badge only for qualified seller; NO public KYC badge
    const badgeBtn = screen.getByTestId('seller-level-badge-seller_dir_1');
    expect(badgeBtn).toBeTruthy();
    expect(badgeBtn.getAttribute('aria-label')).toBe('Silver Seller');
    expect(screen.queryByTestId('seller-level-badge-seller_dir_2')).toBeNull();
    expect(screen.queryByTestId('seller-verified-badge-seller_dir_1')).toBeNull();

    // Real 4-column metrics (compact k and exact 0 fallback)
    expect(screen.getByTestId('seller-stat-products-seller_dir_1').textContent).toBe('850');
    expect(screen.getByTestId('seller-stat-sales-seller_dir_1').textContent).toBe('15k');
    expect(screen.getByTestId('seller-stat-rating-seller_dir_1').textContent).toBe('4.8');
    expect(screen.getByTestId('seller-stat-reviews-seller_dir_1').textContent).toBe('942');

    expect(screen.getByTestId('seller-stat-products-seller_dir_2').textContent).toBe('312');
    expect(screen.getByTestId('seller-stat-sales-seller_dir_2').textContent).toBe('0');
    expect(screen.getByTestId('seller-stat-rating-seller_dir_2').textContent).toBe('0');
    expect(screen.getByTestId('seller-stat-reviews-seller_dir_2').textContent).toBe('0');

    // Pills
    expect(screen.getByText('Silver Seller')).toBeTruthy();
    expect(screen.getByText('Top Rated')).toBeTruthy();
    expect(screen.getByText('Approved')).toBeTruthy();
    expect(screen.getByText('In Stock')).toBeTruthy();

    // Full-width View Profile navigation goes directly to seller profile route
    const viewProfileBtns = screen.getAllByRole('button', { name: 'View Profile' });
    expect(viewProfileBtns.length).toBe(2);
    fireEvent.click(viewProfileBtns[0]);

    await waitFor(() => {
      expect(onNavigatePage).toHaveBeenCalledWith('user-profile', '/profile/seller_dir_1');
    });
  });

  it('renders empty state cleanly when no approved sellers are available', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/sellers/public')) {
        return new Response(JSON.stringify({ success: true, sellers: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: false }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<SellersPage onNavigatePage={vi.fn()} />);
    await screen.findByText('No Approved Sellers Found');
  });
});
