import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import http from 'http';
import { db, User, Order } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import { adminRouter } from '../../routes/adminRoutes';
import { tokenService } from '../../app/Services/tokenService';
import {
  getAnalyticsModuleData,
  getAnalyticsOverview,
  invalidateAnalyticsCache,
} from '../../app/Services/analyticsService';
import {
  computeCommissionFreeWindow,
  getCommissionFreeStatus,
  isOrderInCommissionFreeWindow,
} from '../../src/utils/commissionFree';

async function invokeAdminRoute(
  method: 'GET' | 'POST',
  path: string,
  actor: User,
  body?: Record<string, any>
): Promise<{ status: number; json: any }> {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/admin', adminRouter);

  const token = tokenService.generateAccessToken({
    userId: actor.id,
    email: actor.email,
    role: actor.role,
  });

  const server = await new Promise<http.Server>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const addr = server.address() as { port: number };
    const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Cookie: `access_token=${token}; csrf_token=test-csrf-token`,
        'X-CSRF-Token': 'test-csrf-token',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe('New Seller Commission-Free Period — Backend Engine, Financial Accuracy, RBAC & Audit Logs', () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const createdUserIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdOrderIds: string[] = [];

  let originalSettings: any;
  let superAdmin: User;
  let generalAdmin: User;
  let unauthorizedEmployee: User;
  let commissionEmployee: User;

  beforeAll(async () => {
    originalSettings = JSON.parse(JSON.stringify(await db.getCommissionSettings()));

    superAdmin = await db.createUser({
      name: `CF Super Admin ${unique}`,
      email: `cf_super_${unique}@armarket.com`,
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
    createdUserIds.push(superAdmin.id);

    generalAdmin = await db.createUser({
      name: `CF General Admin ${unique}`,
      email: `cf_gen_${unique}@armarket.com`,
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'general_admin',
      permissions: ['order-management'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(generalAdmin.id);

    unauthorizedEmployee = await db.createUser({
      name: `CF Restricted Emp ${unique}`,
      email: `cf_emp_no_${unique}@armarket.com`,
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['order-management'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(unauthorizedEmployee.id);

    commissionEmployee = await db.createUser({
      name: `CF Permitted Emp ${unique}`,
      email: `cf_emp_yes_${unique}@armarket.com`,
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['commission-settings'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(commissionEmployee.id);
  });

  afterAll(async () => {
    if (originalSettings) {
      await db.updateCommissionSettings(originalSettings);
    }
    for (const oid of createdOrderIds) {
      try {
        await database.prepare('DELETE FROM orders WHERE id = ?').run(oid);
      } catch {}
    }
    for (const pid of createdProductIds) {
      try {
        await database.prepare('DELETE FROM products WHERE id = ?').run(pid);
      } catch {}
    }
    for (const uid of createdUserIds) {
      try {
        await database.prepare('DELETE FROM users WHERE id = ?').run(uid);
      } catch {}
    }
    try {
      await database.prepare("DELETE FROM activity_logs WHERE actor_email LIKE ?").run(`cf_%_${unique}@armarket.com`);
    } catch {}
  });

  it('computes Days and Months countdown boundaries accurately (Dec 1 + 30 Days -> Dec 31 expiry; Jan 31 + 1 Month -> Feb 28)', () => {
    const decWindow = computeCommissionFreeWindow('2026-12-01T00:00:00.000Z', 30, 'days');
    expect(decWindow.start_at).toBe('2026-12-01T00:00:00.000Z');
    expect(decWindow.end_at).toBe('2026-12-31T00:00:00.000Z');

    const decSeller = {
      commission_free_start_at: decWindow.start_at,
      commission_free_end_at: decWindow.end_at,
      commission_free_duration_value: 30,
      commission_free_duration_unit: 'days' as const,
    };
    expect(isOrderInCommissionFreeWindow(decSeller, '2026-12-01T00:00:00.000Z')).toBe(true);
    expect(isOrderInCommissionFreeWindow(decSeller, '2026-12-30T23:59:59.000Z')).toBe(true);
    expect(isOrderInCommissionFreeWindow(decSeller, '2026-12-31T00:00:00.000Z')).toBe(false);

    const janWindow = computeCommissionFreeWindow('2026-01-31T10:00:00.000Z', 1, 'months');
    expect(janWindow.end_at).toBe('2026-02-28T10:00:00.000Z');
  });

  it('protects existing sellers, snapshots window strictly at registration when ON, and stays immutable when global settings change or seller is suspended/locked', async () => {
    // 1. Toggle OFF: newly created seller gets NO free window
    await db.updateCommissionSettings({
      new_seller_commission_free_enabled: false,
      new_seller_commission_free_duration: 30,
      new_seller_commission_free_unit: 'days',
    });

    const preExistingSeller = await db.createUser({
      name: `Pre Seller ${unique}`,
      email: `cf_pre_${unique}@example.com`,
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
    createdUserIds.push(preExistingSeller.id);
    expect(preExistingSeller.commission_free_start_at).toBeNull();
    expect(preExistingSeller.commission_free_end_at).toBeNull();
    expect(getCommissionFreeStatus(preExistingSeller).isActive).toBe(false);

    // 2. Toggle ON with 15 Days: existing seller STILL unaffected; new seller gets immutable 15-day snapshot
    await db.updateCommissionSettings({
      new_seller_commission_free_enabled: true,
      new_seller_commission_free_duration: 15,
      new_seller_commission_free_unit: 'days',
    });

    const reloadedPre = (await db.findUserById(preExistingSeller.id))!;
    expect(reloadedPre.commission_free_end_at).toBeNull();

    const newSeller = await db.createUser({
      name: `New Seller ${unique}`,
      email: `cf_new_${unique}@example.com`,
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
    createdUserIds.push(newSeller.id);

    expect(newSeller.commission_free_start_at).toBe(newSeller.created_at);
    expect(newSeller.commission_free_duration_value).toBe(15);
    expect(newSeller.commission_free_duration_unit).toBe('days');
    const expectedEnd = new Date(new Date(newSeller.created_at).getTime() + 15 * 86400000).toISOString();
    expect(newSeller.commission_free_end_at).toBe(expectedEnd);
    expect(getCommissionFreeStatus(newSeller).isActive).toBe(true);

    // 3. Changing duration & turning toggle OFF does NOT revoke/alter already-registered seller's window
    await db.updateCommissionSettings({
      new_seller_commission_free_enabled: false,
      new_seller_commission_free_duration: 90,
      new_seller_commission_free_unit: 'days',
    });
    const reloadedNew = (await db.findUserById(newSeller.id))!;
    expect(reloadedNew.commission_free_end_at).toBe(expectedEnd);
    expect(reloadedNew.commission_free_duration_value).toBe(15);

    // 4. Suspending / locking account does NOT pause or extend the timer
    await db.updateUser(newSeller.id, {
      is_suspended: true,
      is_locked: true,
      seller_status: 'suspended',
    });
    const suspendedSeller = (await db.findUserById(newSeller.id))!;
    expect(suspendedSeller.commission_free_end_at).toBe(expectedEnd);
    const afterExpiryTs = new Date(new Date(expectedEnd).getTime() + 60_000).toISOString();
    expect(getCommissionFreeStatus(suspendedSeller, afterExpiryTs).isActive).toBe(false);
    expect(getCommissionFreeStatus(suspendedSeller, afterExpiryTs).isExpired).toBe(true);
  });

  it('applies 0% Seller/Category/Platform commission during window while charging COD & Delivery normally, then activates normal priority automatically after expiry', async () => {
    await db.updateCommissionSettings({
      platform_commission_enabled: true,
      category_commission_enabled: true,
      seller_commission_enabled: true,
      retailer_commission_percent: 3,
      cod_commission_percent: 2,
      cod_fee: 15,
      new_seller_commission_free_enabled: true,
      new_seller_commission_free_duration: 30,
      new_seller_commission_free_unit: 'days',
      category_commissions: [
        {
          category_id: 'cat-fashion',
          category_name: 'Fashion & Apparel',
          category_commission_percent: 6,
          is_active: true,
          updated_at: new Date().toISOString(),
        },
      ],
    });

    const seller = await db.createUser({
      name: `Zero Comm Seller ${unique}`,
      email: `cf_zero_${unique}@example.com`,
      password_hash: 'hash',
      role: 'seller',
      business_type: 'Retailer',
      seller_status: 'approved',
      seller_commission_percent: 10,
      seller_commission_active: true,
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(seller.id);

    // Register a custom seller rule to verify Seller-wise 10% is ALSO waived during free period
    const currentSettings = await db.getCommissionSettings();
    await db.updateCommissionSettings({
      seller_commissions: [
        ...(currentSettings.seller_commissions || []),
        {
          seller_id: seller.id,
          seller_name: seller.name,
          seller_commission_percent: 10,
          seller_commission_active: true,
          updated_at: new Date().toISOString(),
        },
      ],
    });

    const prod = await db.createProduct({
      seller_id: seller.id,
      seller_name: seller.name,
      title: `CF Test Item ${unique}`,
      description: 'Commission-free test item',
      category: 'Fashion & Apparel',
      price: 10000,
      stock: 20,
      status: 'active',
      image_url: '/uploads/item.jpg',
    });
    createdProductIds.push(prod.id);

    const inWindowTime = new Date(new Date(seller.commission_free_start_at!).getTime() + 2 * 86400000).toISOString();
    const afterWindowTime = new Date(new Date(seller.commission_free_end_at!).getTime() + 60_000).toISOString();

    // Order placed inside Commission-Free window: 0% platform/category/seller commission, COD & delivery normal
    const freeBreakdown = await db.calculateOrderCommissionBreakdown({
      items: [
        {
          product_id: prod.id,
          title: prod.title,
          quantity: 1,
          price: 10000,
          seller_id: seller.id,
        },
      ],
      orderCreatedAt: inWindowTime,
      isCod: true,
      deliveryFee: 80,
      fallbackTotalAmount: 10080,
    });

    expect(freeBreakdown.commission_free_applied).toBe(true);
    expect(freeBreakdown.marketplace_commission_type).toBe('none');
    expect(freeBreakdown.marketplace_commission_percent).toBe(0);
    expect(freeBreakdown.marketplace_commission_amount).toBe(0);
    // COD = 10000 * 2% + 15 = 215
    expect(freeBreakdown.cod_commission_amount).toBe(215);
    expect(freeBreakdown.seller_earnings).toBe(9785);

    // Order placed AFTER Commission-Free window expires: Seller-wise 10% automatically activates!
    const normalBreakdown = await db.calculateOrderCommissionBreakdown({
      items: [
        {
          product_id: prod.id,
          title: prod.title,
          quantity: 1,
          price: 10000,
          seller_id: seller.id,
        },
      ],
      orderCreatedAt: afterWindowTime,
      isCod: true,
      deliveryFee: 80,
      fallbackTotalAmount: 10080,
    });

    expect(normalBreakdown.commission_free_applied).toBe(false);
    expect(normalBreakdown.marketplace_commission_type).toBe('seller');
    expect(normalBreakdown.marketplace_commission_percent).toBe(10);
    expect(normalBreakdown.marketplace_commission_amount).toBe(1000);
    expect(normalBreakdown.cod_commission_amount).toBe(215);
    expect(normalBreakdown.seller_earnings).toBe(8785);

    // Persist delivered order placed during free window (even if delivered after end_at -> stays 0%!)
    const { order: placedFreeOrder } = await db.createOrderWithInventoryStrict({
      id: `#ARCF${unique.slice(0, 6)}1`,
      buyer_id: superAdmin.id,
      buyer_name: 'Order Placed In Window',
      buyer_phone: '01700000001',
      buyer_address: 'Dhaka',
      items: [
        {
          product_id: prod.id,
          title: prod.title,
          quantity: 1,
          price: 10000,
          seller_id: seller.id,
        },
      ],
      total_amount: 10080,
      sale_amount: freeBreakdown.sale_amount,
      shipping_cost: 80,
      is_cod: true,
      marketplace_commission_type: freeBreakdown.marketplace_commission_type,
      marketplace_commission_percent: freeBreakdown.marketplace_commission_percent,
      marketplace_commission_amount: freeBreakdown.marketplace_commission_amount,
      commission_free_applied: true,
      cod_fee: freeBreakdown.cod_fee,
      cod_commission_amount: freeBreakdown.cod_commission_amount,
      seller_earnings: freeBreakdown.seller_earnings,
      payment_method: 'Cash on Delivery',
      status: 'delivered',
    });
    createdOrderIds.push(placedFreeOrder.id);

    const snapshot = await db.computeSellerFinancialSnapshot(seller.id);
    expect(snapshot.totalCommissionDeducted).toBe(0);
    expect(snapshot.totalCodFeeDeducted).toBe(215);
    expect(snapshot.netRevenue).toBe(9785);

    invalidateAnalyticsCache();
    const overview = await getAnalyticsOverview({ preset: 'this_year', sellerId: seller.id }, superAdmin);
    expect(overview.kpis.totalPlatformRevenue.current).toBeGreaterThanOrEqual(215);

    const revModule = await getAnalyticsModuleData(
      'revenue-profit',
      { preset: 'this_year', sellerId: seller.id },
      superAdmin
    ) as any;
    expect(revModule.data.revenueSources.platformCommission).toBe(0);
    expect(revModule.data.revenueSources.codCharges).toBe(215);
    expect(revModule.data.kpis.totalPlatformRevenue.current).toBe(215);
  });

  it('enforces Super Admin / authorized employee RBAC (403 vs 200), strict validation (400), and persists SQLite audit logs', async () => {
    // Unauthorized General Admin -> 403
    const genGet = await invokeAdminRoute('GET', '/api/admin/commission-settings', generalAdmin);
    expect(genGet.status).toBe(403);

    const genPost = await invokeAdminRoute('POST', '/api/admin/commission-settings', generalAdmin, {
      new_seller_commission_free_enabled: true,
      new_seller_commission_free_duration: 30,
      new_seller_commission_free_unit: 'days',
    });
    expect(genPost.status).toBe(403);

    // Unauthorized Employee -> 403
    const empNoRes = await invokeAdminRoute('GET', '/api/admin/commission-settings', unauthorizedEmployee);
    expect(empNoRes.status).toBe(403);

    // Authorized Employee with 'commission-settings' -> 200
    const empYesRes = await invokeAdminRoute('GET', '/api/admin/commission-settings', commissionEmployee);
    expect(empYesRes.status).toBe(200);
    expect(empYesRes.json.success).toBe(true);

    // Invalid negative duration -> 400
    const badDur = await invokeAdminRoute('POST', '/api/admin/commission-settings', superAdmin, {
      new_seller_commission_free_enabled: true,
      new_seller_commission_free_duration: -5,
      new_seller_commission_free_unit: 'days',
    });
    expect(badDur.status).toBe(400);

    // Invalid unit -> 400
    const badUnit = await invokeAdminRoute('POST', '/api/admin/commission-settings', superAdmin, {
      new_seller_commission_free_enabled: true,
      new_seller_commission_free_duration: 30,
      new_seller_commission_free_unit: 'years',
    });
    expect(badUnit.status).toBe(400);

    // Valid Super Admin update -> 200 + persisted SQLite settings + SQLite audit log
    const validSave = await invokeAdminRoute('POST', '/api/admin/commission-settings', superAdmin, {
      new_seller_commission_free_enabled: true,
      new_seller_commission_free_duration: 2,
      new_seller_commission_free_unit: 'months',
    });
    expect(validSave.status).toBe(200);
    expect(validSave.json.settings.new_seller_commission_free_enabled).toBe(true);
    expect(validSave.json.settings.new_seller_commission_free_duration).toBe(2);
    expect(validSave.json.settings.new_seller_commission_free_unit).toBe('months');
    expect(Array.isArray(validSave.json.auditLogs)).toBe(true);
    expect(validSave.json.auditLogs[0].action).toBe('Commission Settings Updated');
    expect(validSave.json.auditLogs[0].actor_email).toBe(superAdmin.email);

    // Verify /api/admin/activity-logs surfaces persisted commission_settings audit logs
    const logsRes = await invokeAdminRoute('GET', '/api/admin/activity-logs', superAdmin);
    expect(logsRes.status).toBe(200);
    expect(
      logsRes.json.logs.some(
        (l: any) => l.action === 'Commission Settings Updated' && l.user === superAdmin.email
      )
    ).toBe(true);
  });
});
