import express from 'express';
import cookieParser from 'cookie-parser';
import http from 'http';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { db } from '../../app/Repositories/db';
import { initializeDatabase, database, parseProductRow } from '../../database/drizzle';
import { normalizeProductMediaInput } from '../../app/Support/productMedia';
import { sellerRouter } from '../../routes/sellerRoutes';
import { adminRouter } from '../../routes/adminRoutes';
import { tokenService } from '../../app/Services/tokenService';

describe('Product Multi-Image (Max 5) & Featured Listing Backend Rules', () => {
  let server: http.Server;
  let baseUrl = '';
  const testPrefix = `media_feat_${Date.now()}`;
  let sellerId = '';
  let sellerToken = '';
  let adminId = '';
  let adminToken = '';
  let createdProductId = '';

  beforeAll(async () => {
    await initializeDatabase();

    const seller = await db.createUser({
      name: 'Media Test Seller',
      store_name: 'Media Test Store',
      email: `${testPrefix}_seller@test.local`,
      phone: '01788000101',
      password_hash: 'hash',
      role: 'seller',
      business_type: 'Retailer',
      seller_status: 'approved',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    sellerId = seller.id;
    sellerToken = tokenService.generateAccessToken({
      userId: seller.id,
      email: seller.email,
      role: 'seller',
    });

    const superAdmin = await db.createUser({
      name: 'Media Test Super Admin',
      email: `${testPrefix}_admin@test.local`,
      phone: '01788000102',
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    adminId = superAdmin.id;
    adminToken = tokenService.generateAccessToken({
      userId: superAdmin.id,
      email: superAdmin.email,
      role: 'admin',
    });

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use('/api/seller', sellerRouter);
    app.use('/api/admin', adminRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (createdProductId) {
      await database.prepare('DELETE FROM products WHERE id = ?').run(createdProductId);
    }
    if (sellerId) {
      await database.prepare('DELETE FROM users WHERE id = ?').run(sellerId);
    }
    if (adminId) {
      await database.prepare('DELETE FROM users WHERE id = ?').run(adminId);
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('normalizes up to 5 valid unique product image URLs and flags >5 or unsafe URLs', () => {
    const ok = normalizeProductMediaInput({
      image_urls: [
        'https://cdn.example.com/1.webp',
        'https://cdn.example.com/2.webp',
        'https://cdn.example.com/1.webp',
        '/uploads/products/3.avif',
      ],
    });
    expect(ok.exceededLimit).toBe(false);
    expect(ok.invalidUrls).toEqual([]);
    expect(ok.image_urls).toEqual([
      'https://cdn.example.com/1.webp',
      'https://cdn.example.com/2.webp',
      '/uploads/products/3.avif',
    ]);
    expect(ok.image_url).toBe('https://cdn.example.com/1.webp');

    const over = normalizeProductMediaInput({
      image_urls: [
        'https://cdn.example.com/1.webp',
        'https://cdn.example.com/2.webp',
        'https://cdn.example.com/3.webp',
        'https://cdn.example.com/4.webp',
        'https://cdn.example.com/5.webp',
        'https://cdn.example.com/6.webp',
      ],
    });
    expect(over.exceededLimit).toBe(true);
    expect(over.image_urls).toHaveLength(5);

    const unsafe = normalizeProductMediaInput({
      image_urls: ['javascript:alert(1)', 'https://cdn.example.com/ok.jpg'],
    });
    expect(unsafe.invalidUrls).toEqual(['javascript:alert(1)']);
    expect(unsafe.image_urls).toEqual(['https://cdn.example.com/ok.jpg']);
  });

  it('POST /api/seller/products rejects >5 images, persists 5 images in SQLite, and forces is_featured=false', async () => {
    const overRes = await fetch(`${baseUrl}/api/seller/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sellerToken}`,
      },
      body: JSON.stringify({
        title: 'Over Limit Camera',
        price: 5500,
        stock: 15,
        weight_kg: 1.2,
        image_urls: [
          'https://cdn.example.com/p1.jpg',
          'https://cdn.example.com/p2.jpg',
          'https://cdn.example.com/p3.jpg',
          'https://cdn.example.com/p4.jpg',
          'https://cdn.example.com/p5.jpg',
          'https://cdn.example.com/p6.jpg',
        ],
      }),
    });
    expect(overRes.status).toBe(400);

    const createRes = await fetch(`${baseUrl}/api/seller/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sellerToken}`,
      },
      body: JSON.stringify({
        title: '5 Image Smartwatch',
        price: 3200,
        stock: 20,
        weight_kg: 0.4,
        is_featured: true,
        image_urls: [
          'https://cdn.example.com/watch-1.jpg',
          'https://cdn.example.com/watch-2.jpg',
          'https://cdn.example.com/watch-3.jpg',
          'https://cdn.example.com/watch-4.jpg',
          'https://cdn.example.com/watch-5.jpg',
        ],
      }),
    });
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    expect(createdJson.success).toBe(true);
    createdProductId = createdJson.product.id;

    expect(createdJson.product.is_featured).toBe(false);
    expect(createdJson.product.image_url).toBe('https://cdn.example.com/watch-1.jpg');
    expect(createdJson.product.image_urls).toHaveLength(5);

    const dbRow: any = await database.prepare('SELECT * FROM products WHERE id = ?').get(createdProductId);
    const parsed = parseProductRow(dbRow);
    expect(parsed.image_urls).toEqual([
      'https://cdn.example.com/watch-1.jpg',
      'https://cdn.example.com/watch-2.jpg',
      'https://cdn.example.com/watch-3.jpg',
      'https://cdn.example.com/watch-4.jpg',
      'https://cdn.example.com/watch-5.jpg',
    ]);
    expect(parsed.is_featured).toBe(false);
  });

  it('Manage Products toggle updates is_featured cleanly while preserving image_urls', async () => {
    expect(createdProductId).toBeTruthy();

    const sellerToggleRes = await fetch(`${baseUrl}/api/seller/products/${createdProductId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sellerToken}`,
      },
      body: JSON.stringify({ is_featured: true }),
    });
    expect(sellerToggleRes.status).toBe(200);
    const sellerJson = await sellerToggleRes.json();
    expect(sellerJson.product.is_featured).toBe(true);
    expect(sellerJson.product.image_urls).toHaveLength(5);

    const adminToggleRes = await fetch(`${baseUrl}/api/admin/products/${createdProductId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ is_featured: false }),
    });
    expect(adminToggleRes.status).toBe(200);
    const adminJson = await adminToggleRes.json();
    expect(adminJson.product.is_featured).toBe(false);
    expect(adminJson.product.image_urls).toHaveLength(5);

    const finalRecord = db.getAllProducts().find((p) => p.id === createdProductId);
    expect(finalRecord?.is_featured).toBe(false);
    expect(finalRecord?.image_urls).toHaveLength(5);
  });
});
