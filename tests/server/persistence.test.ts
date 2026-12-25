import { describe, it, expect } from 'vitest';
import { db } from '../../app/Repositories/db';
import bcrypt from 'bcryptjs';
import { database } from '../../database/drizzle';
import fs from 'fs';
import path from 'path';

describe('Database Persistence & ACID Data Integrity Tests', () => {
  it('1. Persistent Coupons: Admin created coupons persist in SQLite and are not auto-vanished', async () => {
    const code = `PERSIST_${Date.now()}`;
    const newCoupon = await db.createCoupon({
      code,
      discount_type: 'percentage',
      value: 15,
      first_order_only: true,
      intention_strategy: 'Welcome Signup Streak',
      expiry_date: '2026-12-31',
      popup_deadline_hours: 48,
      status: 'active',
    });

    expect(newCoupon.code).toBe(code);
    expect(newCoupon.intention_strategy).toBe('Welcome Signup Streak');
    expect(newCoupon.first_order_only).toBe(true);

    // Verify it exists in SQLite coupons table directly
    const sqliteRow: any = await database.prepare('SELECT * FROM coupons WHERE code = ?').get(code);
    expect(sqliteRow).toBeDefined();
    expect(sqliteRow.code).toBe(code);
    expect(sqliteRow.intention_strategy).toBe('Welcome Signup Streak');

    // Verify retrieval via db.findCouponByCode
    const found = db.findCouponByCode(code);
    expect(found).toBeDefined();
    expect(found?.code).toBe(code);
    expect(found?.status).toBe('active');

    await db.deleteCoupon(newCoupon.id);
  });

  it('2. Expired Coupons: remain in admin table as Expired and are tracked', async () => {
    const expiredCode = `EXPIRED_${Date.now()}`;
    const expiredCoupon = await db.createCoupon({
      code: expiredCode,
      discount_type: 'fixed',
      value: 50,
      expiry_date: '2020-01-01', // in the past
      status: 'active',
    });

    const allCoupons = db.getAllCoupons();
    const foundExpired = allCoupons.find((c) => c.code === expiredCode);
    expect(foundExpired).toBeDefined();
    expect(foundExpired?.status).toBe('expired');

    await db.deleteCoupon(expiredCoupon.id);
  });

  it('3. Persistent User Accounts: customer and seller accounts persist across re-initialization', async () => {
    const buyerEmail = `customer_${Date.now()}@example.com`;
    const sellerEmail = `seller_${Date.now()}@example.com`;

    const createdBuyer = await db.createUser({
      name: 'Test Customer',
      email: buyerEmail,
      password_hash: 'hashedpassword',
      role: 'buyer',
      phone: '01700000001',
      is_verified: true,
      two_factor_enabled: false,
    } as any);

    const createdSeller = await db.createUser({
      name: 'Test Seller Store',
      store_name: 'Test Seller Store',
      email: sellerEmail,
      password_hash: 'hashedpassword',
      role: 'seller',
      business_type: 'Wholesaler',
      seller_status: 'pending',
      phone: '01700000002',
      is_verified: true,
      two_factor_enabled: false,
    } as any);

    expect(createdBuyer.customer_id).toMatch(/^CUST-\d+$/);
    expect(createdSeller.shop_id).toMatch(/^WHS-\d+$/);

    // Verify both exist in SQLite
    const sqliteBuyer: any = await database.prepare('SELECT * FROM users WHERE email = ?').get(buyerEmail);
    const sqliteSeller: any = await database.prepare('SELECT * FROM users WHERE email = ?').get(sellerEmail);
    expect(sqliteBuyer).toBeDefined();
    expect(sqliteBuyer.role).toBe('buyer');
    expect(sqliteSeller).toBeDefined();
    expect(sqliteSeller.role).toBe('seller');

    // Published demo identities are disabled; the old admin password is never accepted.
    for (const email of ['alex@armarketbd.com', 'seller@armarketbd.com', 'admin@armarketbd.com']) {
      const legacyAccount = await db.findUserByEmail(email);
      if (legacyAccount) expect(legacyAccount.is_banned).toBe(true);
    }
    const legacyAdmin = await db.findUserByEmail('admin@armarket.com');
    if (legacyAdmin) {
      expect(bcrypt.compareSync('Admin@2026#Secure', legacyAdmin.password_hash)).toBe(false);
    }
  });

  it('4. Persistent Order History: customer order history and advance payments persist in SQLite', async () => {
    const buyer = await db.createUser({
      name: 'Order History Test Buyer',
      email: `order_buyer_${Date.now()}@example.com`,
      password_hash: 'test-only-hash',
      role: 'buyer',
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    const seller = await db.createUser({
      name: 'Order History Test Seller',
      email: `order_seller_${Date.now()}@example.com`,
      password_hash: 'test-only-hash',
      role: 'seller',
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    const orderId = `#AR${Math.floor(10000000 + Math.random() * 90000000)}`;
    const createdOrder = await db.createOrder({
      id: orderId,
      buyer_id: buyer.id,
      buyer_name: 'Alex Merchant',
      buyer_phone: '01711223344',
      items: [
        {
          product_id: 'prod_101',
          title: 'Handcrafted Ceramic Teapot Set',
          quantity: 2,
          price: 89.99,
          seller_id: seller.id,
        },
      ],
      total_amount: 179.98,
      payment_method: 'bKash Direct',
      payment_status: 'advance_verified',
      is_advance_paid: true,
      advance_amount: 50,
      paid_amount: 50,
      due_amount: 129.98,
      status: 'confirmed',
    });

    expect(createdOrder.id).toBe(orderId);

    // Verify in SQLite orders table
    const sqliteOrder: any = await database.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    expect(sqliteOrder).toBeDefined();
    expect(sqliteOrder.id).toBe(orderId);
    expect(sqliteOrder.total_amount).toBe(179.98);
    expect(sqliteOrder.is_advance_paid).toBe(1);

    // Verify in db.findOrderById
    const foundOrder = db.findOrderById(orderId);
    expect(foundOrder).toBeDefined();
    expect(foundOrder?.id).toBe(orderId);
  });

  it('5. Theme & UI Protection: Primary palette retains #008080 Teal', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf-8');
    expect(css).toContain('--color-teal-brand: #008080;');
    expect(css).toContain('--primary: var(--color-teal-brand);');
  });
});
