// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import {
  LOW_STOCK_THRESHOLD,
  getInventoryHealthStatus,
  getProductStockCount,
  isProductLowStock,
  isProductOutOfStock,
  isProductPubliclyLive,
} from '../../src/utils/inventory';
import { LowStockProductsView } from '../../src/components/admin/views/LowStockProductsView';
import { AddProductPage } from '../../src/pages/AddProductPage';
import { adminApi, LowStockProductRecord } from '../../src/services/adminApi';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'sel_ui_1',
    name: 'Tariqul Islam',
    store_name: 'Dhaka Craft Supply',
    business_type: 'Retailer',
    role: 'seller',
    seller_status: 'approved',
  } as any,
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: mockAuthState.user,
    isAuthenticated: true,
    isLoading: false,
    role: mockAuthState.user.role,
    csrfToken: 'test-csrf',
  }),
}));

const sampleLowStockProducts: LowStockProductRecord[] = [
  {
    id: 'prod_low_1',
    title: 'Handcrafted Ceramic Kettle',
    sku: 'CK-001',
    category: 'Home & Living',
    brand: 'BengalCraft',
    vendor_type: 'Retailer',
    price: 1850,
    stock: 2,
    status: 'active',
    image_url: '',
    updated_at: '2026-12-01T10:00:00.000Z',
    created_at: '2026-11-20T10:00:00.000Z',
    seller_id: 'sel_1',
    seller_name: 'Tariqul Islam',
    store_name: 'Dhaka Craft Supply',
    business_type: 'Retailer',
    shop_id: 'RTL-4012',
    seller_phone: '01711223344',
    seller_email: 'tariq@dhakacraft.bd',
    seller_status: 'approved',
    last_notified_at: '2026-12-01T10:05:00.000Z',
    last_notified_by: 'system',
    last_source: 'auto',
    notification_count: 1,
    seller_notification_unread: true,
  },
  {
    id: 'prod_low_2',
    title: 'Industrial Packing Machine',
    sku: 'IMP-909',
    category: 'Machinery',
    brand: 'TechImport',
    vendor_type: 'Importer',
    price: 45000,
    stock: 10,
    status: 'active',
    image_url: '',
    updated_at: '2026-12-01T09:00:00.000Z',
    created_at: '2026-11-15T10:00:00.000Z',
    seller_id: 'sel_2',
    seller_name: 'Farhana Karim',
    store_name: 'Global Bridge Imports',
    business_type: 'Importer',
    shop_id: 'IMP-8821',
    seller_phone: '01855667788',
    seller_email: 'farhana@globalbridge.bd',
    seller_status: 'approved',
    last_notified_at: null,
    last_notified_by: null,
    last_source: null,
    notification_count: 0,
    seller_notification_unread: false,
  },
];

describe('Inventory Helpers & Low Stock UI Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  describe('Shared inventory threshold helpers', () => {
    it('classifies stock <= 10 accurately, hides 0 stock, and restores > 0 stock', () => {
      expect(LOW_STOCK_THRESHOLD).toBe(10);
      expect(getProductStockCount({ stock: -5 })).toBe(0);

      expect(isProductLowStock({ stock: 10, status: 'active' })).toBe(true);
      expect(isProductLowStock({ stock: 1, status: 'active' })).toBe(true);
      expect(isProductLowStock({ stock: 11, status: 'active' })).toBe(false);
      expect(isProductLowStock({ stock: 0, status: 'out_of_stock' })).toBe(false);
      expect(isProductLowStock({ stock: 5, status: 'draft' })).toBe(false);

      expect(isProductOutOfStock({ stock: 0, status: 'active' })).toBe(true);
      expect(isProductOutOfStock({ stock: 5, status: 'out_of_stock' })).toBe(true);
      expect(isProductPubliclyLive({ stock: 0, status: 'out_of_stock' })).toBe(false);
      expect(isProductPubliclyLive({ stock: 5, status: 'active' })).toBe(true);

      expect(getInventoryHealthStatus({ stock: 0 })).toBe('out_of_stock');
      expect(getInventoryHealthStatus({ stock: 10, status: 'active' })).toBe('low_stock');
      expect(getInventoryHealthStatus({ stock: 11, status: 'active' })).toBe('in_stock');
      expect(getInventoryHealthStatus({ stock: 5, status: 'archived' })).toBe('inactive');
    });
  });

  describe('Admin LowStockProductsView', () => {
    it('renders low-stock products with full seller contact details, filters, and triggers Send Notification', async () => {
      const getSpy = vi.spyOn(adminApi, 'getLowStockProducts').mockResolvedValue({
        success: true,
        threshold: 10,
        products: sampleLowStockProducts,
        summary: {
          lowStockCount: 2,
          criticalCount: 1,
          outOfStockCount: 3,
        },
      });
      const notifySpy = vi.spyOn(adminApi, 'sendLowStockNotification').mockResolvedValue({
        success: true,
        message: 'Low stock notification sent to Dhaka Craft Supply.',
        meta: {
          product_id: 'prod_low_1',
          seller_id: 'sel_1',
          last_notified_stock: 2,
          last_notified_at: '2026-12-02T04:00:00.000Z',
          last_notified_by: 'Super Admin',
          last_source: 'admin_manual',
          notification_count: 2,
          updated_at: '2026-12-02T04:00:00.000Z',
        },
      });

      mockAuthState.user = {
        id: 'usr_armarket_super_admin',
        name: 'AR Super Admin',
        email: 'admin@armarket.com',
        role: 'admin',
        admin_type: 'super_admin',
        permissions: ['all'],
      };

      const onShowToast = vi.fn();
      const onCountChange = vi.fn();

      render(
        <LowStockProductsView onShowToast={onShowToast} onCountChange={onCountChange} />
      );

      await waitFor(() => {
        expect(getSpy).toHaveBeenCalledTimes(1);
        expect(screen.getAllByText('Handcrafted Ceramic Kettle').length).toBeGreaterThan(0);
      });

      expect(onCountChange).toHaveBeenCalledWith(2);

      // Seller details rendered completely
      expect(screen.getAllByText('Dhaka Craft Supply').length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Tariqul Islam/).length).toBeGreaterThan(0);
      expect(screen.getAllByText('01711223344').length).toBeGreaterThan(0);
      expect(screen.getAllByText('tariq@dhakacraft.bd').length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Global Bridge Imports/).length).toBeGreaterThan(0);

      // Critical filter narrows list to stock <= 3
      fireEvent.click(screen.getByRole('button', { name: /Critical \(/i }));
      expect(screen.getAllByText('Handcrafted Ceramic Kettle').length).toBeGreaterThan(0);
      expect(screen.queryByText('Industrial Packing Machine')).toBeNull();

      // Click Send Notification on Handcrafted Ceramic Kettle
      const sendButtons = screen.getAllByRole('button', { name: /Send Notification/i });
      fireEvent.click(sendButtons[0]);

      await waitFor(() => {
        expect(notifySpy).toHaveBeenCalledWith('prod_low_1');
        expect(onShowToast).toHaveBeenCalledWith(
          'Low stock notification sent to Dhaka Craft Supply.'
        );
      });
    });
  });

  describe('AddProductPage Stock Focus & Threshold Hints', () => {
    it('focuses stock input when focusStock=true and displays live Low Stock / Out of Stock banners', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify({ success: true, categories: [] }), { status: 200 }))
      );

      const editProduct = {
        id: 'prod_edit_1',
        title: 'Organic Jasmine Tea Box',
        description: 'Fresh Ceylon and Sylhet tea.',
        category: 'Groceries',
        price: 450,
        stock: 7,
        status: 'active',
        image_url: '/uploads/tea.png',
      };

      mockAuthState.user = {
        id: 'sel_ui_1',
        name: 'Tariqul Islam',
        store_name: 'Dhaka Craft Supply',
        business_type: 'Retailer',
        role: 'seller',
        seller_status: 'approved',
      };

      render(
        <AddProductPage
          editProduct={editProduct}
          focusStock={true}
          onProductUpdated={vi.fn()}
          onBackToDashboard={vi.fn()}
          onShowToast={vi.fn()}
        />
      );

      const stockInput = screen.getByPlaceholderText('e.g. 50') as HTMLInputElement;
      expect(stockInput.value).toBe('7');

      await waitFor(() => {
        expect(document.activeElement).toBe(stockInput);
      });

      expect(screen.getByText(/Low Stock Alert active/i)).toBeTruthy();

      fireEvent.change(stockInput, { target: { value: '0' } });
      expect(
        screen.getByText(/0 units marks this product Out of Stock/i)
      ).toBeTruthy();

      fireEvent.change(stockInput, { target: { value: '18' } });
      expect(screen.queryByText(/Low Stock Alert active/i)).toBeNull();
      expect(screen.queryByText(/0 units marks this product Out of Stock/i)).toBeNull();

      vi.unstubAllGlobals();
    });
  });
});
