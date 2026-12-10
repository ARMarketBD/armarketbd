// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { AddProductPage } from '../../src/pages/AddProductPage';

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'sel_test_1',
      name: 'Test Merchant',
      role: 'seller',
      business_type: 'Retailer',
    },
  }),
}));

describe('Seller Product Attribute Toggle & Form Submission', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/seller/products')) {
        return new Response(
          JSON.stringify({
            success: true,
            product: { id: 'prod_saved_1', ...(init?.body ? JSON.parse(String(init.body)) : {}) },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('toggles Attribute ON, adds preset + custom Colors and Sizes, and sends them in POST payload', async () => {
    const onShowToast = vi.fn();
    const onBack = vi.fn();

    render(
      <AddProductPage
        onBackToDashboard={onBack}
        onShowToast={onShowToast}
      />
    );

    const toggleSwitch = screen.getByRole('switch', { name: 'Toggle product attributes' });
    expect(toggleSwitch.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByText('Color Options (Optional)')).toBeNull();

    // Fill required fields
    fireEvent.change(screen.getByPlaceholderText(/Enter attractive product name/i), {
      target: { value: 'Premium Cotton Polo Shirt' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Auto-generated or custom SKU/i), {
      target: { value: 'AR-POLO-01' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. 1200'), {
      target: { value: '950' },
    });

    // Enable Attribute toggle
    fireEvent.click(toggleSwitch);
    expect(toggleSwitch.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Color Options (Optional)')).toBeTruthy();
    expect(screen.getByText('Size Options (Optional)')).toBeTruthy();

    // Attempting submit while toggle ON with no colors or sizes must block
    fireEvent.click(screen.getByRole('button', { name: /Publish & Go Live/i }));
    expect(onShowToast).toHaveBeenCalledWith(
      'Please add at least one Color or Size, or turn off the Attribute toggle.'
    );

    // Select preset color + add custom color
    fireEvent.click(screen.getByRole('button', { name: 'Emerald Teal' }));
    fireEvent.change(screen.getByPlaceholderText('Custom color name (e.g. Navy Blue)'), {
      target: { value: 'Navy Blue' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Color' }));

    // Select preset size + add custom size
    fireEvent.click(screen.getByRole('button', { name: 'M' }));
    fireEvent.change(screen.getByPlaceholderText('Custom size (e.g. 42, 500ml, 1kg, 128GB)'), {
      target: { value: '42' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Size' }));

    fireEvent.click(screen.getByRole('button', { name: /Publish & Go Live/i }));

    await waitFor(() => {
      const fetchCalls = vi.mocked(globalThis.fetch).mock.calls;
      const submitCall = fetchCalls.find(([url]) => String(url).includes('/api/seller/products'));
      expect(submitCall).toBeTruthy();
      const body = JSON.parse(String(submitCall?.[1]?.body || '{}'));
      expect(body.attributes_enabled).toBe(true);
      expect(body.colors).toEqual([
        { name: 'Emerald Teal', hex: '#008080' },
        { name: 'Navy Blue', hex: '#008080' },
      ]);
      expect(body.sizes).toEqual(['M', '42']);
    });
  });

  it('hydrates existing attributes in Edit Mode and preserves independent Size-only updates', async () => {
    const onShowToast = vi.fn();
    const onProductUpdated = vi.fn();

    render(
      <AddProductPage
        editProduct={{
          id: 'prod_edit_99',
          title: 'Leather Formal Shoes',
          sku: 'AR-SHOE-99',
          category: 'Fashion',
          price: 2400,
          stock: 30,
          weight_kg: 0.9,
          moq: 1,
          supplier_location: 'Dhaka',
          attributes_enabled: true,
          colors: [{ name: 'Midnight Black', hex: '#0F172A' }],
          sizes: ['41', '42'],
        }}
        isModal
        onBackToDashboard={vi.fn()}
        onShowToast={onShowToast}
        onProductUpdated={onProductUpdated}
      />
    );

    const toggleSwitch = screen.getByRole('switch', { name: 'Toggle product attributes' });
    expect(toggleSwitch.getAttribute('aria-checked')).toBe('true');

    // Remove the color so product becomes Size-only
    fireEvent.click(screen.getByRole('button', { name: 'Remove color Midnight Black' }));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      const fetchCalls = vi.mocked(globalThis.fetch).mock.calls;
      const putCall = fetchCalls.find(([url]) => String(url).includes('/api/seller/products/prod_edit_99'));
      expect(putCall).toBeTruthy();
      expect(putCall?.[1]?.method).toBe('PUT');
      const body = JSON.parse(String(putCall?.[1]?.body || '{}'));
      expect(body.attributes_enabled).toBe(true);
      expect(body.colors).toEqual([]);
      expect(body.sizes).toEqual(['41', '42']);
    });
  });
});
