import { describe, it, expect, beforeAll } from 'vitest';
import { sqlite, initializeDatabase } from '@/database/drizzle';
import { seedDatabase } from '@/database/seeders/seed';

describe('SQLite & Drizzle Database Integration Tests', () => {
  beforeAll(async () => {
    initializeDatabase();
    sqlite.prepare('DELETE FROM users').run();
    sqlite.prepare('DELETE FROM categories').run();
    sqlite.prepare('DELETE FROM products').run();
    await seedDatabase();
  });

  it('should query categories table directly from sqlite', () => {
    const categories = sqlite.prepare('SELECT * FROM categories').all();
    expect(categories).toBeDefined();
    expect(Array.isArray(categories)).toBe(true);
    expect(categories.length).toBeGreaterThan(0);
  });

  it('should query products table and verify fields', () => {
    const products = sqlite.prepare('SELECT * FROM products').all();
    expect(products).toBeDefined();
    expect(Array.isArray(products)).toBe(true);
    if (products.length > 0) {
      const p: any = products[0];
      expect(p).toHaveProperty('id');
      expect(p).toHaveProperty('title');
      expect(p).toHaveProperty('price');
    }
  });

  it('should query users table for demo accounts', () => {
    const users = sqlite.prepare('SELECT * FROM users').all();
    expect(users).toBeDefined();
    expect(users.length).toBeGreaterThan(0);
    const admin = users.find((u: any) => u.role === 'admin' || u.email.includes('admin'));
    expect(admin).toBeDefined();
  });

  it('should support insert and select on coupons table', () => {
    const testCode = 'UNITTESTCOUPON';
    sqlite.prepare('INSERT OR REPLACE INTO coupons (id, code, discount_type, value, status, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      'cpn_test_123',
      testCode,
      'percentage',
      10,
      'active',
      new Date().toISOString()
    );

    const coupon = sqlite.prepare('SELECT * FROM coupons WHERE code = ?').get(testCode);
    expect(coupon).toBeDefined();
    expect((coupon as any).value).toBe(10);
  });
});
