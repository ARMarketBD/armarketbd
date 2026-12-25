import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { DATA_DIR } from '../../config/paths';
import { initializeDatabase, database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import { sellerRouter } from '../../routes/sellerRoutes';
import { adminRouter } from '../../routes/adminRoutes';
import { handleCheckout } from '../../routes/checkoutRoutes';
import { tokenService } from '../../app/Services/tokenService';
import { buildPublicProfilePayload } from '../../app/Services/profileService';
import { isProductPubliclyLive } from '../../src/utils/inventory';

describe('Low Stock Alert, Manual Admin Notify, Out-of-Stock Auto-Hide & Restock Auto-Live System', () => {
  let server: http.Server;
  let baseUrl = '';

  const testPrefix = `lowstock_test_${Date.now()}`;
  const createdProductIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdUserIds: string[] = [];

  let sellerId = '';
  let sellerToken = '';
  let buyerId = '';
  let buyerToken = '';
  let buyer2Id = '';
  let buyer2Token = '';
  let adminId = '';
  let adminToken = '';
  let restrictedSubAdminId = '';
  let restrictedSubAdminToken = '';
  let allowedSubAdminId = '';
  let allowedSubAdminToken = '';

  beforeAll(async () => {
    await initializeDatabase();

    const superAdmin = await db.createUser({
      name: 'Low Stock Super Admin',
      email: `${testPrefix}_superadmin@test.local`,
      phone: '01799000001',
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
    createdUserIds.push(adminId);
    adminToken = tokenService.generateAccessToken({
      userId: adminId,
      email: superAdmin.email,
      role: 'admin',
    });

    const restrictedSubAdmin = await db.createUser({
      name: 'Restricted Sub Admin',
      email: `${testPrefix}_subrestricted@test.local`,
      phone: '01799000002',
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['manage-categories'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    restrictedSubAdminId = restrictedSubAdmin.id;
    createdUserIds.push(restrictedSubAdminId);
    restrictedSubAdminToken = tokenService.generateAccessToken({
      userId: restrictedSubAdminId,
      email: restrictedSubAdmin.email,
      role: 'admin',
    });

    const allowedSubAdmin = await db.createUser({
      name: 'Inventory Sub Admin',
      email: `${testPrefix}_suballowed@test.local`,
      phone: '01799000003',
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['low-stock-products'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    allowedSubAdminId = allowedSubAdmin.id;
    createdUserIds.push(allowedSubAdminId);
    allowedSubAdminToken = tokenService.generateAccessToken({
      userId: allowedSubAdminId,
      email: allowedSubAdmin.email,
      role: 'admin',
    });

    const seller = await db.createUser({
      name: 'Tariqul Islam',
      email: `${testPrefix}_seller@test.local`,
      phone: '01799112233',
      password_hash: 'hash',
      role: 'seller',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
      seller_status: 'approved',
      business_type: 'Retailer',
      store_name: 'Dhaka Craft Supply',
      shop_id: `RTL-${Date.now().toString().slice(-5)}`,
    });
    sellerId = seller.id;
    createdUserIds.push(sellerId);
    sellerToken = tokenService.generateAccessToken({
      userId: sellerId,
      email: seller.email,
      role: 'seller',
    });

    const buyer = await db.createUser({
      name: 'Nusrat Jahan',
      email: `${testPrefix}_buyer@test.local`,
      phone: '01811223344',
      password_hash: 'hash',
      role: 'buyer',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
      customer_id: `CUST-${Date.now().toString().slice(-5)}`,
    });
    buyerId = buyer.id;
    createdUserIds.push(buyerId);
    buyerToken = tokenService.generateAccessToken({
      userId: buyerId,
      email: buyer.email,
      role: 'buyer',
    });

    const buyer2 = await db.createUser({
      name: 'Karim Ahmed',
      email: `${testPrefix}_buyer2@test.local`,
      phone: '01811223399',
      password_hash: 'hash',
      role: 'buyer',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
      customer_id: `CUST2-${Date.now().toString().slice(-5)}`,
    });
    buyer2Id = buyer2.id;
    createdUserIds.push(buyer2Id);
    buyer2Token = tokenService.generateAccessToken({
      userId: buyer2Id,
      email: buyer2.email,
      role: 'buyer',
    });

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/seller', sellerRouter);
    app.use('/api/admin', adminRouter);
    app.post('/api/checkout', handleCheckout);
    app.get('/api/products/public', (_req, res) => {
      const publicProducts = db
        .getAllProducts()
        .filter((p) => isProductPubliclyLive(p));
      res.json({ success: true, products: publicProducts });
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));

    for (const pid of createdProductIds) {
      try {
        await database.prepare('DELETE FROM low_stock_notifications WHERE product_id = ?').run(pid);
        await db.deleteProductAdmin(pid);
      } catch {}
    }
    for (const oid of createdOrderIds) {
      try {
        await database.prepare('DELETE FROM orders WHERE id = ?').run(oid);
      } catch {}
    }
    for (const uid of createdUserIds) {
      try {
        await database.prepare('DELETE FROM activity_logs WHERE actor_id = ?').run(uid);
        await database.prepare('DELETE FROM users WHERE id = ?').run(uid);
      } catch {}
    }

    const orderIdSet = new Set(createdOrderIds);
    const prodIdSet = new Set(createdProductIds);
    const userIdSet = new Set(createdUserIds);
    const cleanJsonList = (file: string, idSet: Set<string>) => {
      try {
        const fpath = path.join(DATA_DIR, file);
        if (!fs.existsSync(fpath)) return;
        const arr = JSON.parse(fs.readFileSync(fpath, 'utf-8'));
        if (!Array.isArray(arr)) return;
        const filtered = arr.filter((row: any) => !idSet.has(String(row?.id || '')));
        fs.writeFileSync(fpath, JSON.stringify(filtered, null, 2), 'utf-8');
      } catch {}
    };
    cleanJsonList('orders.json', orderIdSet);
    cleanJsonList('products.json', prodIdSet);
    cleanJsonList('users.json', userIdSet);
  });

  it('triggers low-stock notification at stock <= 10, clears above 10, and auto-hides at 0', async () => {
    const prod = await db.createProduct({
      seller_id: sellerId,
      seller_name: 'Dhaka Craft Supply',
      vendor_type: 'Retailer',
      title: `${testPrefix} Ceramic Vase`,
      description: 'Handcrafted ceramic vase for inventory tests',
      category: 'Home & Living',
      brand: `${testPrefix}Brand`,
      sku: `SKU-${Date.now()}-1`,
      price: 1200,
      stock: 11,
      status: 'active',
      image_url: '/uploads/vase.png',
    });
    createdProductIds.push(prod.id);

    // Stock = 11 -> NOT low stock
    expect((await db.getLowStockProductsWithSellers()).some((p) => p.id === prod.id)).toBe(false);
    let sellerUser = await db.findUserById(sellerId);
    expect(
      (sellerUser?.notifications || []).some((n: any) => n.product_id === prod.id && n.category === 'low_stock')
    ).toBe(false);

    // Reduce stock to exact threshold boundary: 10 -> triggers low-stock alert & Admin list entry
    const updated10 = await db.updateProduct(prod.id, { stock: 10 });
    expect(updated10?.stock).toBe(10);
    expect(updated10?.status).toBe('active');

    const adminListAt10 = await db.getLowStockProductsWithSellers();
    const rowAt10 = adminListAt10.find((p) => p.id === prod.id);
    expect(rowAt10).toBeTruthy();
    expect(rowAt10?.seller_name).toBe('Tariqul Islam');
    expect(rowAt10?.store_name).toBe('Dhaka Craft Supply');
    expect(rowAt10?.seller_phone).toBe('01799112233');
    expect(rowAt10?.seller_email).toBe(`${testPrefix}_seller@test.local`);
    expect(rowAt10?.notification_count).toBe(1);

    sellerUser = await db.findUserById(sellerId);
    const lowNotif = (sellerUser?.notifications || []).find(
      (n: any) => n.product_id === prod.id && n.category === 'low_stock'
    );
    expect(lowNotif).toBeTruthy();
    expect(lowNotif?.current_stock).toBe(10);
    expect(lowNotif?.read).toBe(false);

    // Increase stock to 12 -> clears low-stock notification immediately and removes from Admin list
    await db.updateProduct(prod.id, { stock: 12 });
    expect((await db.getLowStockProductsWithSellers()).some((p) => p.id === prod.id)).toBe(false);
    sellerUser = await db.findUserById(sellerId);
    expect(
      (sellerUser?.notifications || []).some(
        (n: any) => n.product_id === prod.id && (n.category === 'low_stock' || n.category === 'out_of_stock')
      )
    ).toBe(false);

    // Drop to 0 -> marks status 'out_of_stock', removes from Admin Low Stock list & hides from public profile/catalog
    const updatedZero = await db.updateProduct(prod.id, { stock: 0 });
    expect(updatedZero?.stock).toBe(0);
    expect(updatedZero?.status).toBe('out_of_stock');
    expect((await db.getLowStockProductsWithSellers()).some((p) => p.id === prod.id)).toBe(false);
    expect(isProductPubliclyLive(updatedZero!)).toBe(false);

    const profileRes = await buildPublicProfilePayload(sellerId, null);
    expect(profileRes?.products.some((p: any) => p.id === prod.id)).toBe(false);

    // Restock 0 -> 8 via Seller API -> auto-live (status = 'active') + low-stock alert active
    const restockRes = await fetch(`${baseUrl}/api/seller/products/${prod.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sellerToken}`,
      },
      body: JSON.stringify({ stock: 8, status: 'out_of_stock' }),
    });
    expect(restockRes.status).toBe(200);
    const restockJson = await restockRes.json();
    expect(restockJson.product.stock).toBe(8);
    expect(restockJson.product.status).toBe('active');
    expect((await db.getLowStockProductsWithSellers()).some((p) => p.id === prod.id)).toBe(true);

    const profileAfterRestock = await buildPublicProfilePayload(sellerId, null);
    expect(profileAfterRestock?.products.some((p: any) => p.id === prod.id)).toBe(true);
  });

  it('deducts stock atomically during checkout, triggers low-stock at <=10, auto-hides at 0, and restores auto-live on cancellation/return', async () => {
    const prod = await db.createProduct({
      seller_id: sellerId,
      seller_name: 'Dhaka Craft Supply',
      vendor_type: 'Retailer',
      title: `${testPrefix} Brass Lamp`,
      description: 'Brass lamp for checkout inventory tests',
      category: 'Lighting',
      sku: `SKU-${Date.now()}-2`,
      price: 2500,
      stock: 14,
      status: 'active',
      weight_kg: 1,
    });
    createdProductIds.push(prod.id);

    // Checkout #1: Buy 6 units -> remaining stock = 8 (<= 10 triggers low stock notification!)
    const checkout1 = await fetch(`${baseUrl}/api/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({
        buyer_name: 'Nusrat Jahan',
        buyer_phone: '01811223344',
        delivery_address: 'House 10, Road 4, Dhanmondi, Dhaka',
        selectedDistrict: 'Dhaka',
        payment_method: 'Cash on Delivery',
        idempotency_key: `idem_1_${Date.now()}`,
        items: [{ product_id: prod.id, quantity: 6 }],
      }),
    });
    expect(checkout1.status).toBe(200);
    const order1Data = await checkout1.json();
    createdOrderIds.push(order1Data.order.id);

    const afterCheckout1 = db.getAllProducts().find((p) => p.id === prod.id);
    expect(afterCheckout1?.stock).toBe(8);
    expect(afterCheckout1?.status).toBe('active');

    const sellerUser = await db.findUserById(sellerId);
    expect(
      (sellerUser?.notifications || []).some(
        (n: any) => n.product_id === prod.id && n.category === 'low_stock' && n.current_stock === 8
      )
    ).toBe(true);

    // Checkout #2: Buy remaining 8 units -> stock hits 0, status becomes 'out_of_stock', hidden from public catalog
    const checkout2 = await fetch(`${baseUrl}/api/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({
        buyer_name: 'Nusrat Jahan',
        buyer_phone: '01811223344',
        delivery_address: 'House 10, Road 4, Dhanmondi, Dhaka',
        selectedDistrict: 'Dhaka',
        payment_method: 'Cash on Delivery',
        idempotency_key: `idem_2_${Date.now()}`,
        items: [{ product_id: prod.id, quantity: 8 }],
      }),
    });
    expect(checkout2.status).toBe(200);
    const order2Data = await checkout2.json();
    createdOrderIds.push(order2Data.order.id);

    const afterCheckout2 = db.getAllProducts().find((p) => p.id === prod.id);
    expect(afterCheckout2?.stock).toBe(0);
    expect(afterCheckout2?.status).toBe('out_of_stock');

    const publicCatalogRes = await fetch(`${baseUrl}/api/products/public`);
    const publicCatalogJson = await publicCatalogRes.json();
    expect(publicCatalogJson.products.some((p: any) => p.id === prod.id)).toBe(false);

    // Checkout #3 while out of stock must fail with OUT_OF_STOCK
    const checkout3 = await fetch(`${baseUrl}/api/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({
        buyer_name: 'Nusrat Jahan',
        buyer_phone: '01811223344',
        delivery_address: 'House 10, Road 4, Dhanmondi, Dhaka',
        selectedDistrict: 'Dhaka',
        payment_method: 'Cash on Delivery',
        idempotency_key: `idem_3_${Date.now()}`,
        items: [{ product_id: prod.id, quantity: 1 }],
      }),
    });
    expect(checkout3.status).toBe(400);
    const checkout3Json = await checkout3.json();
    expect(checkout3Json.code).toBe('OUT_OF_STOCK');

    // Cancel order #2 (8 units) -> restores stock 0 -> 8 and automatically restores status = 'active' (Auto-Live!)
    await db.updateOrderStatus(order2Data.order.id, 'cancelled');
    const afterCancelOrder2 = db.getAllProducts().find((p) => p.id === prod.id);
    expect(afterCancelOrder2?.stock).toBe(8);
    expect(afterCancelOrder2?.status).toBe('active');

    const publicAfterRestoreRes = await fetch(`${baseUrl}/api/products/public`);
    const publicAfterRestoreJson = await publicAfterRestoreRes.json();
    expect(publicAfterRestoreJson.products.some((p: any) => p.id === prod.id)).toBe(true);

    // Return order #1 (6 units) -> restores stock 8 -> 14 and clears low stock alert!
    await db.updateOrderStatus(order1Data.order.id, 'returned');
    const afterReturnOrder1 = db.getAllProducts().find((p) => p.id === prod.id);
    expect(afterReturnOrder1?.stock).toBe(14);
    expect(afterReturnOrder1?.status).toBe('active');
    expect((await db.getLowStockProductsWithSellers()).some((p) => p.id === prod.id)).toBe(false);
  });

  it('prevents overselling under concurrent order requests using immediate transactions', async () => {
    const raceProd = await db.createProduct({
      seller_id: sellerId,
      seller_name: 'Dhaka Craft Supply',
      vendor_type: 'Retailer',
      title: `${testPrefix} Limited Silk Scarf`,
      description: 'Silk scarf for concurrency tests',
      category: 'Fashion',
      sku: `SKU-${Date.now()}-3`,
      price: 1500,
      stock: 5,
      status: 'active',
      weight_kg: 0.5,
    });
    createdProductIds.push(raceProd.id);

    const [resA, resB] = await Promise.all([
      fetch(`${baseUrl}/api/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${buyerToken}`,
        },
        body: JSON.stringify({
          buyer_name: 'Nusrat Jahan',
          buyer_phone: '01811223344',
          delivery_address: 'House 10, Road 4, Dhanmondi, Dhaka',
          selectedDistrict: 'Dhaka',
          payment_method: 'Cash on Delivery',
          idempotency_key: `idem_race_a_${Date.now()}`,
          items: [{ product_id: raceProd.id, quantity: 4 }],
        }),
      }),
      fetch(`${baseUrl}/api/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${buyer2Token}`,
        },
        body: JSON.stringify({
          buyer_name: 'Karim Ahmed',
          buyer_phone: '01811223399',
          delivery_address: 'House 20, Road 8, Banani, Dhaka',
          selectedDistrict: 'Dhaka',
          payment_method: 'Cash on Delivery',
          idempotency_key: `idem_race_b_${Date.now()}`,
          items: [{ product_id: raceProd.id, quantity: 4 }],
        }),
      }),
    ]);

    const jsonA = await resA.json();
    const jsonB = await resB.json();
    if (jsonA?.order?.id) createdOrderIds.push(jsonA.order.id);
    if (jsonB?.order?.id) createdOrderIds.push(jsonB.order.id);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 400]);

    const afterRace = db.getAllProducts().find((p) => p.id === raceProd.id);
    expect(afterRace?.stock).toBe(1);
    expect(afterRace?.status).toBe('active');
  });

  it('enforces Admin RBAC and supports manual Send Notification without duplicating stacked alerts', async () => {
    const lowProd = await db.createProduct({
      seller_id: sellerId,
      seller_name: 'Dhaka Craft Supply',
      vendor_type: 'Retailer',
      title: `${testPrefix} Leather Journal`,
      description: 'Leather journal for admin RBAC notify tests',
      category: 'Stationery',
      sku: `SKU-${Date.now()}-4`,
      price: 650,
      stock: 4,
      status: 'active',
    });
    createdProductIds.push(lowProd.id);

    // 1. Restricted sub-admin gets 403
    const forbiddenRes = await fetch(`${baseUrl}/api/admin/products/low-stock`, {
      headers: { Authorization: `Bearer ${restrictedSubAdminToken}` },
    });
    expect(forbiddenRes.status).toBe(403);

    // 2. Sub-admin with 'low-stock-products' permission gets 200
    const allowedRes = await fetch(`${baseUrl}/api/admin/products/low-stock`, {
      headers: { Authorization: `Bearer ${allowedSubAdminToken}` },
    });
    expect(allowedRes.status).toBe(200);
    const allowedJson = await allowedRes.json();
    expect(allowedJson.success).toBe(true);
    expect(allowedJson.products.some((p: any) => p.id === lowProd.id)).toBe(true);

    // 3. Super admin sends manual notification
    const notifyRes = await fetch(`${baseUrl}/api/admin/products/${lowProd.id}/low-stock-notify`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(notifyRes.status).toBe(200);
    const notifyJson = await notifyRes.json();
    expect(notifyJson.success).toBe(true);
    expect(notifyJson.meta.last_source).toBe('admin_manual');
    expect(notifyJson.meta.notification_count).toBeGreaterThanOrEqual(2);

    // Seller should only have ONE active low_stock notification for this product (deduplicated)
    const sellerNotifsRes = await fetch(`${baseUrl}/api/seller/notifications`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(sellerNotifsRes.status).toBe(200);
    const sellerNotifsJson = await sellerNotifsRes.json();
    const matchingAlerts = sellerNotifsJson.notifications.filter(
      (n: any) => n.product_id === lowProd.id && n.category === 'low_stock'
    );
    expect(matchingAlerts).toHaveLength(1);
    expect(matchingAlerts[0].source).toBe('admin_manual');
    expect(matchingAlerts[0].title).toContain('Admin Low Stock Reminder');

    // 4. Seller overview stats reports accurate lowStockProducts count
    const statsRes = await fetch(`${baseUrl}/api/seller/overview-stats`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(statsRes.status).toBe(200);
    const statsJson = await statsRes.json();
    expect(statsJson.lowStockProducts).toBeGreaterThanOrEqual(1);

    // 5. Once seller restocks above 10 via Admin or Seller, manual notify returns 400
    await db.updateProduct(lowProd.id, { stock: 25 });
    const postRestockNotifyRes = await fetch(`${baseUrl}/api/admin/products/${lowProd.id}/low-stock-notify`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(postRestockNotifyRes.status).toBe(400);
  });
});
