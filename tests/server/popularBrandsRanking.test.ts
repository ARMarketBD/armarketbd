import express from 'express';
import http from 'http';
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { db, Order, Product } from '../../app/Repositories/db';
import { getPopularBrands } from '../../app/Services/productRankingService';

const makeProd = (overrides: Partial<Product>): Product => ({
  id: 'p-1',
  seller_id: 'seller-1',
  seller_name: 'Verified Store',
  title: 'Test Product',
  description: 'Test product description',
  price: 1000,
  category: 'Electronics & Tech',
  stock: 20,
  weight_kg: 1,
  status: 'active',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...overrides,
});

const makeOrder = (overrides: Partial<Order>): Order => ({
  id: 'ord-1',
  buyer_id: 'buyer-1',
  buyer_name: 'Buyer One',
  items: [],
  total_amount: 1000,
  status: 'confirmed',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...overrides,
});

describe('Popular Brands Sales Ranking & /api/brands/popular', () => {
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = express();
    app.get('/api/brands/popular', async (req, res) => {
      const rawLimit = Number(req.query.limit);
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : undefined;
      const brands = await getPopularBrands(limit);
      res.json({ success: true, brands });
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

  it('ranks brands descending by valid soldQuantity and excludes cancelled/refunded orders', async () => {
    vi.spyOn(db, 'getAllProducts').mockReturnValue([
      makeProd({ id: 'p-custom', title: 'Artisan Pottery Set', brand: 'ApexCustomTopBrand', price: 5000 }),
      makeProd({ id: 'p-walton', title: 'Walton Smart Freezer', brand: 'Walton', price: 35000 }),
      makeProd({ id: 'p-sony', title: 'Sony Studio Headset', brand: 'Sony', price: 2000 }),
    ]);

    vi.spyOn(db, 'getAllOrders').mockReturnValue([
      makeOrder({
        id: 'ord-custom-1',
        status: 'delivered',
        items: [{ product_id: 'p-custom', seller_id: 's1', title: 'Artisan Pottery Set', quantity: 120, price: 5000 }],
      }),
      makeOrder({
        id: 'ord-walton-1',
        status: 'confirmed',
        items: [{ product_id: 'p-walton', seller_id: 's1', title: 'Walton Smart Freezer', quantity: 45, price: 35000 }],
      }),
      makeOrder({
        id: 'ord-sony-cancelled',
        status: 'cancelled',
        items: [{ product_id: 'p-sony', seller_id: 's1', title: 'Sony Studio Headset', quantity: 900, price: 2000 }],
      }),
      makeOrder({
        id: 'ord-sony-refunded',
        status: 'refunded',
        items: [{ product_id: 'p-sony', seller_id: 's1', title: 'Sony Studio Headset', quantity: 300, price: 2000 }],
      }),
    ]);

    const ranked = await getPopularBrands();
    expect(ranked.length).toBeGreaterThanOrEqual(8);

    const top = ranked[0];
    expect(top.name).toBe('ApexCustomTopBrand');
    expect(top.soldQuantity).toBe(120);
    expect(top.orderCount).toBe(1);

    const walton = ranked.find((b) => b.name === 'Walton');
    const sony = ranked.find((b) => b.name === 'Sony');
    expect(walton?.soldQuantity).toBe(45);
    expect(sony?.soldQuantity).toBe(0);
    expect(ranked.findIndex((b) => b.name === 'Walton')).toBeLessThan(
      ranked.findIndex((b) => b.name === 'Sony')
    );
  });

  it('respects clamped limit parameter cleanly via GET /api/brands/popular', async () => {
    vi.spyOn(db, 'getAllProducts').mockReturnValue([
      makeProd({ id: 'p-1', title: 'ApexFormal Shoe', brand: 'Apex', price: 3000 }),
    ]);
    vi.spyOn(db, 'getAllOrders').mockReturnValue([
      makeOrder({
        id: 'ord-apex-1',
        status: 'delivered',
        items: [{ product_id: 'p-1', seller_id: 's1', title: 'ApexFormal Shoe', quantity: 25, price: 3000 }],
      }),
    ]);

    const res = await fetch(`${baseUrl}/api/brands/popular?limit=5`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.brands).toHaveLength(5);
    expect(json.brands[0].name).toBe('Apex');
    expect(json.brands[0].soldQuantity).toBe(25);
  });

  it('falls back safely when orders and products are empty', async () => {
    vi.spyOn(db, 'getAllProducts').mockReturnValue([]);
    vi.spyOn(db, 'getAllOrders').mockReturnValue([]);

    const fallbackBrands = await getPopularBrands(8);
    expect(fallbackBrands).toHaveLength(8);
    expect(fallbackBrands.every((b) => b.soldQuantity === 0)).toBe(true);
    expect(fallbackBrands[0].name).toBe('Samsung');
  });
});
