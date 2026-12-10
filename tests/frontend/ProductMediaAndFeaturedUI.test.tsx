// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { AddProductPage } from '../../src/pages/AddProductPage';
import { ManageProductsView } from '../../src/components/admin/views/ManageProductsView';
import { FeaturedProducts } from '../../src/components/FeaturedProducts';
import { adminApi } from '../../src/services/adminApi';

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'sel_ui_1',
      name: 'Test Store',
      role: 'admin',
      admin_type: 'super_admin',
      business_type: 'Retailer',
    },
  }),
}));

describe('Product Media (Up to 5 Images) & Featured Product Listing Relocation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/seller/products')) {
        return new Response(
          JSON.stringify({
            success: true,
            product: { id: 'prod_multi_1', ...(init?.body ? JSON.parse(String(init.body)) : {}) },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('removes Featured Product Listing from Seller AddProductPage and enforces up to 5 images', async () => {
    const onShowToast = vi.fn();
    render(
      <AddProductPage
        onBackToDashboard={vi.fn()}
        onShowToast={onShowToast}
      />
    );

    // Featured Product Listing option must NOT exist in Seller Product Add form
    expect(screen.queryByText(/Featured Product Listing/i)).toBeNull();
    expect(screen.queryByLabelText(/Featured Product Listing/i)).toBeNull();

    // Preserves Marketing Triggers and Special Offer Campaign
    expect(screen.getByText('Marketing Triggers')).toBeTruthy();
    expect(screen.getByText(/Assign to Special Offer Campaign/i)).toBeTruthy();
    expect(screen.getByText('0 / 5 Images')).toBeTruthy();

    // Fill required fields
    fireEvent.change(screen.getByPlaceholderText(/Enter attractive product name/i), {
      target: { value: 'Multi Gallery Speaker' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Auto-generated or custom SKU/i), {
      target: { value: 'AR-SPK-05' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. 1200'), {
      target: { value: '1850' },
    });

    // Add 5 images via Direct URL input
    const urlInput = screen.getByPlaceholderText('https://example.com/image.jpg');
    const addUrlBtn = screen.getByRole('button', { name: 'Add URL' });

    for (let i = 1; i <= 5; i++) {
      fireEvent.change(urlInput, { target: { value: `https://cdn.example.com/spk-${i}.jpg` } });
      fireEvent.click(addUrlBtn);
    }

    expect(screen.getByText('5 / 5 Images')).toBeTruthy();
    expect(screen.getByText('Primary / Cover')).toBeTruthy();
    expect(screen.getByText(/Maximum 5 images reached \(5\/5\)/i)).toBeTruthy();
    expect((addUrlBtn as HTMLButtonElement).disabled).toBe(true);

    // Promote 2nd image to Primary / Cover
    fireEvent.click(screen.getByRole('button', { name: 'Set image 2 as cover' }));

    // Submit form and check payload contains 5 image_urls with promoted primary first, and omits is_featured
    fireEvent.click(screen.getByRole('button', { name: /Publish & Go Live/i }));

    await waitFor(() => {
      const postCall = vi
        .mocked(globalThis.fetch)
        .mock.calls.find(([url]) => String(url).includes('/api/seller/products'));
      expect(postCall).toBeTruthy();
      const body = JSON.parse(String(postCall?.[1]?.body || '{}'));
      expect(body.image_url).toBe('https://cdn.example.com/spk-2.jpg');
      expect(body.image_urls).toEqual([
        'https://cdn.example.com/spk-2.jpg',
        'https://cdn.example.com/spk-1.jpg',
        'https://cdn.example.com/spk-3.jpg',
        'https://cdn.example.com/spk-4.jpg',
        'https://cdn.example.com/spk-5.jpg',
      ]);
      expect(body.is_featured).toBeUndefined();
    });
  });

  it('allows toggling Featured Product Listing inside Manage Products and reflects in FeaturedProducts section', async () => {
    vi.spyOn(adminApi, 'getProducts').mockResolvedValue({
      success: true,
      products: [
        {
          id: 'prod_feat_1',
          seller_id: 'sel_1',
          title: 'Featured Wireless Buds',
          description: 'Audio buds',
          price: 1990,
          category: 'Electronics',
          stock: 25,
          status: 'active',
          image_url: 'https://cdn.example.com/buds-1.jpg',
          image_urls: ['https://cdn.example.com/buds-1.jpg', 'https://cdn.example.com/buds-2.jpg'],
          vendor_type: 'Retailer',
          is_featured: false,
        },
      ],
    });
    vi.spyOn(adminApi, 'getSellers').mockResolvedValue({ success: true, sellers: [] });
    const updateSpy = vi.spyOn(adminApi, 'updateProduct').mockResolvedValue({
      success: true,
      product: { id: 'prod_feat_1', is_featured: true },
    });

    const onShowToast = vi.fn();
    render(<ManageProductsView onShowToast={onShowToast} />);

    const toggleBtn = await screen.findByRole('button', {
      name: 'Toggle Featured Product Listing for Featured Wireless Buds',
    });
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('prod_feat_1', { is_featured: true });
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
      expect(screen.getByText('Featured ON')).toBeTruthy();
    });

    cleanup();

    // Verify FeaturedProducts showcase renders only when isFeatured === true
    const { rerender } = render(
      <FeaturedProducts
        products={[
          {
            id: 'prod_feat_1',
            title: 'Featured Wireless Buds',
            segment: 'retail',
            category: 'Electronics',
            price: 1990,
            rating: 5,
            reviewsCount: 0,
            image: 'https://cdn.example.com/buds-1.jpg',
            seller: { id: 'sel_1', name: 'Test', badge: 'Verified', verified: true },
            inStock: true,
            isFeatured: true,
            description: 'Audio buds',
          },
        ]}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
      />
    );
    expect(screen.getByText('Featured Products Section')).toBeTruthy();
    expect(screen.getByText('Featured Wireless Buds')).toBeTruthy();

    rerender(
      <FeaturedProducts
        products={[
          {
            id: 'prod_feat_1',
            title: 'Featured Wireless Buds',
            segment: 'retail',
            category: 'Electronics',
            price: 1990,
            rating: 5,
            reviewsCount: 0,
            image: 'https://cdn.example.com/buds-1.jpg',
            seller: { id: 'sel_1', name: 'Test', badge: 'Verified', verified: true },
            inStock: true,
            isFeatured: false,
            description: 'Audio buds',
          },
        ]}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onQuickView={vi.fn()}
      />
    );
    expect(screen.queryByText('Featured Products Section')).toBeNull();
  });
});
