import express from 'express';
import http from 'http';
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { db, Order, Product, Review } from '../../app/Repositories/db';
import { buildPublicSellersDirectory } from '../../app/Services/publicSellerService';
import * as levelService from '../../app/Services/levelService';

type SellerSummary = ReturnType<typeof db.getAllSellers>[number];

const makeSeller = (overrides: Partial<SellerSummary>): SellerSummary =>
  ({
    id: 'sel-1',
    name: 'Merchant Owner',
    email: 'private@example.com',
    phone: '+8801700000000',
    role: 'seller',
    seller_status: 'approved',
    business_type: 'Retailer',
    store_name: 'Real Metrics Store',
    is_verified: true,
    is_banned: false,
    two_factor_enabled: false,
    verification_token: null,
    verification_token_expires: null,
    reset_token_expires: null,
    refresh_token_hash: null,
    productCount: 0,
    totalSalesAmount: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }) as SellerSummary;

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'prod-1',
  seller_id: 'sel-1',
  seller_name: 'Real Metrics Store',
  title: 'Real Product',
  description: 'Description',
  price: 1000,
  category: 'Electronics',
  stock: 10,
  weight_kg: 1,
  status: 'active',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const makeOrder = (overrides: Partial<Order>): Order => ({
  id: '#AR900001',
  buyer_id: 'buyer-1',
  buyer_name: 'Buyer One',
  items: [],
  total_amount: 1000,
  status: 'delivered',
  created_at: '2026-01-02T00:00:00.000Z',
  updated_at: '2026-01-02T00:00:00.000Z',
  ...overrides,
});

const makeReview = (overrides: Partial<Review>): Review => ({
  id: 'rev-1',
  order_id: '#AR900001',
  product_id: 'prod-1',
  seller_id: 'sel-1',
  user_id: 'buyer-1',
  user_name: 'Buyer One',
  rating: 5,
  comment: 'Great product',
  status: 'published',
  created_at: '2026-01-03T00:00:00.000Z',
  updated_at: '2026-01-03T00:00:00.000Z',
  ...overrides,
});

describe('Public Sellers Real Metrics Service & /api/sellers/public', () => {
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = express();
    app.get('/api/sellers/public', async (_req, res) => {
      res.json({ success: true, sellers: await buildPublicSellersDirectory() });
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('computes real productCount, salesCount, rating, and reviewsCount from DB and never falls back to fake 4.9 rating', async () => {
    vi.spyOn(levelService, 'getPublicSellerLevelMap').mockReturnValue({
      sellerLevels: {
        'sel-rated': { level: 'gold', label: 'Gold Seller', badgeUrl: '/assets/badges/gold.png' },
      },
      levels: {},
    } as any);

    vi.spyOn(db, 'getAllSellers').mockReturnValue([
      makeSeller({ id: 'sel-rated', store_name: 'Verified Electronics' }),
      makeSeller({ id: 'sel-zero', store_name: 'Brand New Seller', business_type: 'Importer' }),
      makeSeller({ id: 'sel-banned', store_name: 'Banned Store', is_banned: true }),
      makeSeller({ id: 'sel-pending', store_name: 'Pending Store', seller_status: 'pending' }),
    ]);

    vi.spyOn(db, 'getAllProducts').mockReturnValue([
      makeProduct({ id: 'p-1', seller_id: 'sel-rated', category: 'Electronics', status: 'active' }),
      makeProduct({ id: 'p-2', seller_id: 'sel-rated', category: 'Electronics', status: 'active' }),
      makeProduct({ id: 'p-3', seller_id: 'sel-rated', category: 'Audio', status: 'active' }),
      makeProduct({ id: 'p-4', seller_id: 'sel-rated', category: 'Audio', status: 'draft' }),
      makeProduct({ id: 'p-5', seller_id: 'sel-rated', category: 'Audio', status: 'archived' }),
      makeProduct({ id: 'p-6', seller_id: 'sel-zero', category: 'Fashion', status: 'active' }),
    ]);

    vi.spyOn(db, 'getAllOrders').mockReturnValue([
      makeOrder({
        id: '#AR1001',
        status: 'delivered',
        items: [{ product_id: 'p-1', seller_id: 'sel-rated', title: 'P1', quantity: 2, price: 1000 }],
      }),
      makeOrder({
        id: '#AR1002',
        status: 'confirmed',
        items: [{ product_id: 'p-2', seller_id: '', title: 'P2', quantity: 1, price: 500 }],
      }),
      makeOrder({
        id: '#AR1003',
        status: 'cancelled',
        items: [{ product_id: 'p-1', seller_id: 'sel-rated', title: 'P1', quantity: 5, price: 1000 }],
      }),
      makeOrder({
        id: '#AR1004',
        status: 'returned',
        items: [{ product_id: 'p-1', seller_id: 'sel-rated', title: 'P1', quantity: 1, price: 1000 }],
      }),
      makeOrder({
        id: '#AR1005',
        status: 'refunded',
        items: [{ product_id: 'p-1', seller_id: 'sel-rated', title: 'P1', quantity: 1, price: 1000 }],
      }),
      makeOrder({
        id: '#AR1006',
        status: 'pending',
        ivr_status: 'cancelled' as any,
        items: [{ product_id: 'p-1', seller_id: 'sel-rated', title: 'P1', quantity: 1, price: 1000 }],
      }),
      makeOrder({
        id: 'ORD-TEST-99',
        status: 'delivered',
        items: [{ product_id: 'p-6', seller_id: 'sel-zero', title: 'P6', quantity: 1, price: 500 }],
      }),
    ]);

    vi.spyOn(db, 'getAllReviews').mockReturnValue([
      makeReview({ id: 'rev-1', seller_id: 'sel-rated', product_id: 'p-1', rating: 5, status: 'published' }),
      makeReview({ id: 'rev-2', seller_id: undefined, product_id: 'p-2', rating: 4, status: 'published' }),
      makeReview({ id: 'rev-3', seller_id: 'sel-rated', product_id: 'p-3', rating: 1, status: 'unpublished' }),
    ]);

    const res = await fetch(`${baseUrl}/api/sellers/public`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.sellers).toHaveLength(2);

    const rated = data.sellers.find((s: any) => s.id === 'sel-rated');
    const zero = data.sellers.find((s: any) => s.id === 'sel-zero');

    // Rated seller: 3 active products (draft/archived excluded), 2 valid orders, 2 published reviews (avg (5+4)/2 = 4.5)
    expect(rated.productCount).toBe(3);
    expect(rated.salesCount).toBe(2);
    expect(rated.reviewsCount).toBe(2);
    expect(rated.rating).toBe(4.5);
    expect(rated.primaryCategory).toBe('Electronics');

    // Unreviewed seller: MUST return 0 rating & 0 reviews (NEVER 4.9) and 0 sales (synthetic order excluded)
    expect(zero.productCount).toBe(1);
    expect(zero.salesCount).toBe(0);
    expect(zero.reviewsCount).toBe(0);
    expect(zero.rating).toBe(0);

    // Strictly zero PII leaked
    expect(rated.email).toBeUndefined();
    expect(rated.phone).toBeUndefined();
    expect(rated.kyc_data).toBeUndefined();
  });
});
