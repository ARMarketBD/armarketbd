import fs from 'fs';
import path from 'path';
import { DATA_DIR } from '../../config/paths';
import http from 'http';
import express from 'express';
import cookieParser from 'cookie-parser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, User } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import { adminRouter } from '../../routes/adminRoutes';
import { sellerRouter } from '../../routes/sellerRoutes';
import { tokenService } from '../../app/Services/tokenService';
import { sellerDeductionService } from '../../app/Services/sellerDeductionService';
import { DEDUCTION_PERMISSION_KEYS } from '../../src/utils/rbacCatalog';

describe('Seller Deduction & Penalty Management System (ACID + RBAC + Lifecycle)', () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const createdUserIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdSettingIds: string[] = [];
  const createdWithdrawalIds: string[] = [];
  const createdRoleIds: string[] = [];

  let testServer: http.Server;
  let baseUrl = '';
  let superAdminUser: User;
  let superAdminToken = '';

  let sellerA: User;
  let sellerAToken = '';
  let sellerB: User;
  let sellerBToken = '';
  let buyerUser: User;
  let productId = '';

  const makeAuthHeaders = (token: string) => ({
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  });

  async function seedDeliveredOrderForSeller(
    seller: User,
    totalAmount: number,
    status: 'pending' | 'confirmed' | 'shipped' | 'delivered' = 'delivered'
  ): Promise<string> {
    const order = await db.createOrder({
      buyer_id: buyerUser.id,
      buyer_name: 'Buyer Test',
      buyer_phone: '01700000001',
      buyer_address: 'Dhaka',
      buyer_district: 'Dhaka',
      buyer_thana: 'Dhanmondi',
      payment_method: 'cod',
      payment_status: status === 'delivered' ? 'full_verified' : 'cod_pending',
      requires_advance: false,
      advance_amount: 0,
      paid_amount: status === 'delivered' ? totalAmount : 0,
      due_amount: status === 'delivered' ? 0 : totalAmount,
      total_amount: totalAmount,
      total_product_price: totalAmount,
      seller_earnings: totalAmount,
      status,
      items: [
        {
          product_id: productId,
          seller_id: seller.id,
          title: 'Deduction Test Item',
          quantity: 1,
          price: totalAmount,
        },
      ],
    });
    createdOrderIds.push(order.id);
    return order.id;
  }

  beforeAll(async () => {
    let sa = await db.findUserByEmail('admin@armarket.com') || await db.findUserById('usr_armarket_super_admin');
    if (!sa) {
      sa = await db.createUser({
        name: 'AR Super Admin',
        email: 'admin@armarket.com',
        password_hash: 'hash',
        role: 'admin',
        admin_type: 'super_admin',
        role_id: 'role_super_admin',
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
    }
    superAdminUser = sa;
    superAdminToken = tokenService.generateAccessToken({
      userId: sa.id,
      email: sa.email,
      role: 'admin',
      sessionVersion: Number(sa.session_version || 1),
    });

    sellerA = await db.createUser({
      name: `Seller A ${unique}`,
      email: `seller_a_${unique}@test.local`,
      password_hash: 'hash',
      role: 'seller',
      store_name: `Alpha Store ${unique}`,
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
    createdUserIds.push(sellerA.id);
    sellerAToken = tokenService.generateAccessToken({
      userId: sellerA.id,
      email: sellerA.email,
      role: 'seller',
      sessionVersion: Number(sellerA.session_version || 1),
    });

    sellerB = await db.createUser({
      name: `Seller B ${unique}`,
      email: `seller_b_${unique}@test.local`,
      password_hash: 'hash',
      role: 'seller',
      store_name: `Beta Store ${unique}`,
      business_type: 'Wholesaler',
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
    createdUserIds.push(sellerB.id);
    sellerBToken = tokenService.generateAccessToken({
      userId: sellerB.id,
      email: sellerB.email,
      role: 'seller',
      sessionVersion: Number(sellerB.session_version || 1),
    });

    buyerUser = await db.createUser({
      name: `Buyer ${unique}`,
      email: `buyer_${unique}@test.local`,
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
    });
    createdUserIds.push(buyerUser.id);

    const product = await db.createProduct({
      seller_id: sellerA.id,
      title: `Deduction Product ${unique}`,
      description: 'Test product',
      price: 500,
      stock: 50,
      status: 'active',
      category: 'Electronics',
      image_url: 'https://example.com/item.jpg',
    });
    productId = product.id;
    createdProductIds.push(productId);

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/admin', adminRouter);
    app.use('/api/seller', sellerRouter);

    await new Promise<void>((resolve) => {
      testServer = app.listen(0, '127.0.0.1', () => {
        const addr = testServer.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      if (testServer) testServer.close(() => resolve());
      else resolve();
    });

    // Clean up deduction data created for test sellers & settings
    for (const sid of createdUserIds) {
      await database.prepare('DELETE FROM seller_deduction_invoices WHERE seller_id = ?').run(sid);
      await database.prepare('DELETE FROM seller_deduction_adjustments WHERE seller_id = ?').run(sid);
      await database.prepare('DELETE FROM seller_deduction_records WHERE seller_id = ?').run(sid);
      await database.prepare('DELETE FROM seller_deduction_schedules WHERE seller_id = ?').run(sid);
      await database.prepare('DELETE FROM seller_outstanding_balances WHERE seller_id = ?').run(sid);
      await database.prepare('DELETE FROM seller_deduction_exemptions WHERE seller_id = ?').run(sid);
      await database.prepare('DELETE FROM seller_deduction_audit_logs WHERE seller_id = ?').run(sid);
    }
    for (const setId of createdSettingIds) {
      await database.prepare('DELETE FROM seller_deduction_schedules WHERE setting_id = ?').run(setId);
      await database.prepare('DELETE FROM seller_deduction_settings WHERE id = ?').run(setId);
    }
    for (const wid of createdWithdrawalIds) {
      try {
        await database.prepare('DELETE FROM seller_withdrawals WHERE id = ?').run(wid);
      } catch {}
    }
    for (const oid of createdOrderIds) {
      await database.prepare('DELETE FROM orders WHERE id = ?').run(oid);
    }
    for (const pid of createdProductIds) {
      await database.prepare('DELETE FROM products WHERE id = ?').run(pid);
    }
    for (const rid of createdRoleIds) {
      await database.prepare('DELETE FROM rbac_roles WHERE id = ?').run(rid);
    }
    for (const uid of createdUserIds) {
      await database.prepare('DELETE FROM users WHERE id = ?').run(uid);
    }

    const cleanJsonList = (file: string, idSet: Set<string>) => {
      if (idSet.size === 0) return;
      try {
        const fpath = path.join(DATA_DIR, file);
        if (!fs.existsSync(fpath)) return;
        const arr = JSON.parse(fs.readFileSync(fpath, 'utf-8'));
        if (!Array.isArray(arr)) return;
        const filtered = arr.filter((row: any) => !idSet.has(String(row?.id || '')));
        fs.writeFileSync(fpath, JSON.stringify(filtered, null, 2), 'utf-8');
      } catch {}
    };
    cleanJsonList('seller_withdrawals.json', new Set(createdWithdrawalIds));
    cleanJsonList('orders.json', new Set(createdOrderIds));
    cleanJsonList('products.json', new Set(createdProductIds));
    cleanJsonList('users.json', new Set(createdUserIds));
  });

  it('Automatic deduction defaults to active, anchors timer to confirmed_at (not created_at), executes once after 30 days with notification & invoice, and cancels when cancelled', async () => {
    // Seed Seller A with ৳1,000 delivered balance
    await seedDeliveredOrderForSeller(sellerA, 1000, 'delivered');

    // Create 30-day ৳200 automatic deduction rule WITHOUT sending is_active or cancel_on_completed
    const createRuleRes = await fetch(`${baseUrl}/api/admin/deductions/settings`, {
      method: 'POST',
      headers: makeAuthHeaders(superAdminToken),
      body: JSON.stringify({
        name: `30-Day Processing Fee ${unique}`,
        trigger_type: 'order_confirmed',
        duration_value: 30,
        duration_unit: 'days',
        amount: 200,
        reason: 'Standard 30-day post-confirmation fee',
      }),
    });
    const ruleData = await createRuleRes.json();
    expect(createRuleRes.status).toBe(201);
    expect(ruleData.success).toBe(true);
    expect(ruleData.setting.is_active).toBe(true);
    const settingId = ruleData.setting.id as string;
    createdSettingIds.push(settingId);

    // Order 1 created 40 days ago (pending), confirmed NOW -> timer MUST start from confirmed_at, NOT created_at
    const fortyDaysAgoIso = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
    const ord1Id = await seedDeliveredOrderForSeller(sellerA, 500, 'pending');
    await database.prepare('UPDATE orders SET created_at = ? WHERE id = ?').run(fortyDaysAgoIso, ord1Id);
    const ord1Cached = db.findOrderById(ord1Id);
    if (ord1Cached) ord1Cached.created_at = fortyDaysAgoIso;

    await db.updateOrderStatus(ord1Id, 'confirmed');

    // Re-confirming Order 1 should NEVER create a second schedule
    await db.updateOrderStatus(ord1Id, 'confirmed');

    const beforeDue = await sellerDeductionService.processScheduledDeductionQueue();
    const schedRows1 = await database
      .prepare('SELECT * FROM seller_deduction_schedules WHERE order_id = ? AND setting_id = ?')
      .all(ord1Id, settingId) as any[];
    expect(schedRows1.length).toBe(1);
    expect(schedRows1[0].status).toBe('pending');
    expect(beforeDue.executed).toBe(0);

    const confirmedOrder1 = db.findOrderById(ord1Id)!;
    expect(confirmedOrder1.status_history?.confirmed_at).toBeTruthy();
    expect(schedRows1[0].trigger_time).toBe(confirmedOrder1.status_history?.confirmed_at);
    expect(schedRows1[0].trigger_time).not.toBe(fortyDaysAgoIso);

    // Order 2 confirmed then cancelled -> schedule must become cancelled
    const ord2Id = await seedDeliveredOrderForSeller(sellerA, 400, 'pending');
    await db.updateOrderStatus(ord2Id, 'confirmed');
    await db.updateOrderStatus(ord2Id, 'cancelled');

    const schedRows2 = await database
      .prepare('SELECT * FROM seller_deduction_schedules WHERE order_id = ? AND setting_id = ?')
      .all(ord2Id, settingId) as any[];
    expect(schedRows2.length).toBe(1);
    expect(schedRows2[0].status).toBe('cancelled');

    // Simulate 30 days elapsed for Order 1 schedule
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    await database
      .prepare('UPDATE seller_deduction_schedules SET scheduled_execution_time = ? WHERE id = ?')
      .run(pastIso, schedRows1[0].id);

    const run1 = await sellerDeductionService.processScheduledDeductionQueue();
    expect(run1.executed).toBeGreaterThanOrEqual(1);

    // Run queue a second time immediately -> duplicate check must skip!
    const run2 = await sellerDeductionService.processScheduledDeductionQueue();
    expect(run2.executed).toBe(0);

    // Verify exactly 1 automatic deduction record of ৳200 and 1 invoice
    const autoRecords = await database
      .prepare('SELECT * FROM seller_deduction_records WHERE related_order_id = ? AND setting_id = ?')
      .all(ord1Id, settingId) as any[];
    expect(autoRecords.length).toBe(1);
    expect(Number(autoRecords[0].total_amount)).toBe(200);
    expect(Number(autoRecords[0].deducted_from_balance)).toBe(200);

    const invoices = await database
      .prepare('SELECT * FROM seller_deduction_invoices WHERE deduction_id = ?')
      .all(autoRecords[0].id) as any[];
    expect(invoices.length).toBe(1);

    // Verify seller notification includes deduction amount and reason
    const updatedSellerA = (await db.findUserById(sellerA.id))!;
    const notif = (updatedSellerA.notifications || []).find(
      (n: any) => n.transaction_id === autoRecords[0].transaction_id
    );
    expect(notif).toBeTruthy();
    expect(notif?.title).toBe('Automatic Account Deduction');
    expect(notif?.message).toContain('200');
    expect(notif?.message).toContain('Standard 30-day post-confirmation fee');

    // Disable rule so it doesn't interfere with later manual/settlement tests
    await fetch(`${baseUrl}/api/admin/deductions/settings/${settingId}/toggle`, {
      method: 'PATCH',
      headers: makeAuthHeaders(superAdminToken),
      body: JSON.stringify({ is_active: false }),
    });
  });

  it('Permanently exempts orders that reach Shipped (including Delivered/Completed afterwards), cancels Rejected orders, and still deducts non-Shipped orders (Ready for Shipment or Delivered without Shipped)', async () => {
    // Seed Seller A with extra delivered balance
    await seedDeliveredOrderForSeller(sellerA, 1500, 'delivered');

    const createRuleRes = await fetch(`${baseUrl}/api/admin/deductions/settings`, {
      method: 'POST',
      headers: makeAuthHeaders(superAdminToken),
      body: JSON.stringify({
        name: `7-Day Dispatch Rule ${unique}`,
        trigger_type: 'order_confirmed',
        duration_value: 7,
        duration_unit: 'days',
        amount: 150,
        reason: 'Unshipped after 7 days from confirmation',
      }),
    });
    const ruleData = await createRuleRes.json();
    expect(createRuleRes.status).toBe(201);
    const ruleId = ruleData.setting.id as string;
    createdSettingIds.push(ruleId);

    const pastIso = new Date(Date.now() - 60_000).toISOString();

    // Case 1: Confirmed -> Shipped -> Delivered -> Completed (permanently exempt via shipped_at)
    const ordShippedId = await seedDeliveredOrderForSeller(sellerA, 600, 'pending');
    await db.updateOrderStatus(ordShippedId, 'confirmed');
    await db.updateOrderStatus(ordShippedId, 'shipped');
    const afterShip = db.findOrderById(ordShippedId)!;
    expect(afterShip.status_history?.shipped_at).toBeTruthy();

    await db.updateOrderStatus(ordShippedId, 'delivered');
    await db.updateOrderStatus(ordShippedId, 'completed');
    const afterComplete = db.findOrderById(ordShippedId)!;
    expect(afterComplete.status_history?.shipped_at).toBe(afterShip.status_history?.shipped_at);

    const schedShipped = await database
      .prepare('SELECT * FROM seller_deduction_schedules WHERE order_id = ? AND setting_id = ?')
      .get(ordShippedId, ruleId) as any;
    expect(schedShipped.status).toBe('cancelled');

    // Case 2: Confirmed -> Ready for Shipment (NOT Shipped -> MUST NOT be exempt)
    const ordReadyId = await seedDeliveredOrderForSeller(sellerA, 600, 'pending');
    await db.updateOrderStatus(ordReadyId, 'confirmed');
    await db.updateOrderStatus(ordReadyId, 'ready_for_shipment');
    const readyOrder = db.findOrderById(ordReadyId)!;
    expect(readyOrder.status_history?.shipped_at).toBeUndefined();

    const schedReady = await database
      .prepare('SELECT * FROM seller_deduction_schedules WHERE order_id = ? AND setting_id = ?')
      .get(ordReadyId, ruleId) as any;
    expect(schedReady.status).toBe('pending');
    await database
      .prepare('UPDATE seller_deduction_schedules SET scheduled_execution_time = ? WHERE id = ?')
      .run(pastIso, schedReady.id);

    // Case 3: Confirmed -> Delivered directly WITHOUT passing through Shipped (MUST NOT be exempt)
    const ordDirectDelivId = await seedDeliveredOrderForSeller(sellerA, 600, 'pending');
    await db.updateOrderStatus(ordDirectDelivId, 'confirmed');
    await db.updateOrderStatus(ordDirectDelivId, 'delivered');
    const directDelivOrder = db.findOrderById(ordDirectDelivId)!;
    expect(directDelivOrder.status_history?.shipped_at).toBeUndefined();

    const schedDirectDeliv = await database
      .prepare('SELECT * FROM seller_deduction_schedules WHERE order_id = ? AND setting_id = ?')
      .get(ordDirectDelivId, ruleId) as any;
    expect(schedDirectDeliv.status).toBe('pending');
    await database
      .prepare('UPDATE seller_deduction_schedules SET scheduled_execution_time = ? WHERE id = ?')
      .run(pastIso, schedDirectDeliv.id);

    // Case 4: Confirmed -> Rejected (exempt / cancelled)
    const ordRejectedId = await seedDeliveredOrderForSeller(sellerA, 600, 'pending');
    await db.updateOrderStatus(ordRejectedId, 'confirmed');
    await db.updateOrderStatus(ordRejectedId, 'rejected');
    const schedRejected = await database
      .prepare('SELECT * FROM seller_deduction_schedules WHERE order_id = ? AND setting_id = ?')
      .get(ordRejectedId, ruleId) as any;
    expect(schedRejected.status).toBe('cancelled');

    // Run processor
    const res = await sellerDeductionService.processScheduledDeductionQueue();
    expect(res.executed).toBe(2);

    // Verify deduction records exist ONLY for Case 2 (ready_for_shipment) & Case 3 (delivered without shipped)
    const shippedDed = await database
      .prepare('SELECT * FROM seller_deduction_records WHERE related_order_id = ? AND setting_id = ?')
      .all(ordShippedId, ruleId) as any[];
    expect(shippedDed.length).toBe(0);

    const rejectedDed = await database
      .prepare('SELECT * FROM seller_deduction_records WHERE related_order_id = ? AND setting_id = ?')
      .all(ordRejectedId, ruleId) as any[];
    expect(rejectedDed.length).toBe(0);

    const readyDed = await database
      .prepare('SELECT * FROM seller_deduction_records WHERE related_order_id = ? AND setting_id = ?')
      .all(ordReadyId, ruleId) as any[];
    expect(readyDed.length).toBe(1);
    expect(Number(readyDed[0].total_amount)).toBe(150);

    const directDelivDed = await database
      .prepare('SELECT * FROM seller_deduction_records WHERE related_order_id = ? AND setting_id = ?')
      .all(ordDirectDelivId, ruleId) as any[];
    expect(directDelivDed.length).toBe(1);
    expect(Number(directDelivDed[0].total_amount)).toBe(150);

    // Disable rule before subsequent tests
    await fetch(`${baseUrl}/api/admin/deductions/settings/${ruleId}/toggle`, {
      method: 'PATCH',
      headers: makeAuthHeaders(superAdminToken),
      body: JSON.stringify({ is_active: false }),
    });
  });

  it('Prevents negative balance, leaves escrow & pending withdrawals intact, blocks withdrawal during outstanding, settles FIFO on delivered order, and accurately reverses', async () => {
    // Seller B starts with delivered earnings + ৳500 escrow (un-delivered) + ৳50 pending withdrawal
    await seedDeliveredOrderForSeller(sellerB, 200, 'delivered');
    await seedDeliveredOrderForSeller(sellerB, 500, 'confirmed'); // Escrow locked!

    const initialFin = await sellerDeductionService.getSellerAvailableBalance(sellerB.id);
    const initialNet = initialFin.totalEarnings;
    expect(initialNet).toBeGreaterThan(100);

    const wRes = await db.executeSellerWithdrawalTransaction({
      sellerId: sellerB.id,
      amount: 50,
      availableNetRevenue: initialNet,
      paymentMethod: {
        id: 'pm_test',
        provider: 'bKash',
        account_number: '01711111111',
        account_holder_name: sellerB.name,
      },
    });
    expect(wRes.success).toBe(true);
    if (wRes.withdrawal) createdWithdrawalIds.push(wRes.withdrawal.id);

    const availBefore = await sellerDeductionService.getSellerAvailableBalance(sellerB.id);
    const startingAvail = Math.round((initialNet - 50) * 100) / 100;
    expect(availBefore.availableBalance).toBe(startingAvail);
    expect(availBefore.escrowLockedAmount).toBe(500);
    expect(availBefore.pendingWithdrawalsAmount).toBe(50);

    // Invalid manual deduction (amount <= 0 or empty reason) must be rejected 400
    const badAmountRes = await fetch(`${baseUrl}/api/admin/deductions/manual`, {
      method: 'POST',
      headers: makeAuthHeaders(superAdminToken),
      body: JSON.stringify({
        sellerId: sellerB.id,
        amount: 0,
        category: 'Policy Violation',
        reason: 'Invalid amount test',
      }),
    });
    expect(badAmountRes.status).toBe(400);

    const badReasonRes = await fetch(`${baseUrl}/api/admin/deductions/manual`, {
      method: 'POST',
      headers: makeAuthHeaders(superAdminToken),
      body: JSON.stringify({
        sellerId: sellerB.id,
        amount: 100,
        category: 'Policy Violation',
        reason: '   ',
      }),
    });
    expect(badReasonRes.status).toBe(400);

    // Valid penalty exceeding startingAvail -> clamps balance at ৳0 and creates exact shortfall outstanding
    const penaltyAmount = startingAvail + 200;
    const idempKey = `manual_test_${unique}`;
    const penRes = await fetch(`${baseUrl}/api/admin/deductions/manual`, {
      method: 'POST',
      headers: makeAuthHeaders(superAdminToken),
      body: JSON.stringify({
        sellerId: sellerB.id,
        amount: penaltyAmount,
        category: 'Policy Violation',
        reason: 'Counterfeit listing penalty',
        idempotencyKey: idempKey,
      }),
    });
    const penData = await penRes.json();
    expect(penRes.status).toBe(201);
    expect(penData.success).toBe(true);
    expect(penData.deduction.deducted_from_balance).toBe(startingAvail);
    expect(penData.deduction.outstanding_amount_created).toBe(200);
    expect(penData.deduction.new_balance).toBe(0);
    expect(penData.deduction.status).toBe('partially_deducted');

    // Duplicate replay with same idempotencyKey must NOT deduct twice
    const replayRes = await fetch(`${baseUrl}/api/admin/deductions/manual`, {
      method: 'POST',
      headers: makeAuthHeaders(superAdminToken),
      body: JSON.stringify({
        sellerId: sellerB.id,
        amount: penaltyAmount,
        category: 'Policy Violation',
        reason: 'Counterfeit listing penalty',
        idempotencyKey: idempKey,
      }),
    });
    const replayData = await replayRes.json();
    expect(replayData.duplicatePrevented).toBe(true);

    // Escrow and pending withdrawal are untouched; available balance is ৳0 and outstanding is ৳200
    const afterPen = await sellerDeductionService.getSellerAvailableBalance(sellerB.id);
    expect(afterPen.availableBalance).toBe(0);
    expect(afterPen.totalOutstanding).toBe(200);
    expect(afterPen.escrowLockedAmount).toBe(500);
    expect(afterPen.pendingWithdrawalsAmount).toBe(50);

    // Withdrawal blocked while outstanding > 0
    const blockedWithdraw = await db.executeSellerWithdrawalTransaction({
      sellerId: sellerB.id,
      amount: 10,
      availableNetRevenue: initialNet,
      paymentMethod: {
        id: 'pm_test',
        provider: 'bKash',
        account_number: '01711111111',
        account_holder_name: sellerB.name,
      },
    });
    expect(blockedWithdraw.success).toBe(false);
    expect(blockedWithdraw.error).toMatch(/outstanding/i);

    // New order delivered -> auto-settles ৳200 outstanding max and leaves positive remainder
    const ordSettle = await seedDeliveredOrderForSeller(sellerB, 400, 'shipped');
    await db.updateOrderStatus(ordSettle, 'delivered');

    const afterSettle = await sellerDeductionService.getSellerAvailableBalance(sellerB.id);
    expect(afterSettle.totalOutstanding).toBe(0);
    expect(afterSettle.totalAdjustments).toBe(200);
    const settledAvail = afterSettle.availableBalance;
    expect(settledAvail).toBeGreaterThan(0);

    // Reversing the deduction restores all paid + adjusted amounts back to available balance
    const revRes = await fetch(
      `${baseUrl}/api/admin/deductions/${penData.deduction.id}/reverse`,
      {
        method: 'POST',
        headers: makeAuthHeaders(superAdminToken),
        body: JSON.stringify({ reason: 'Appeal accepted with verified documentation' }),
      }
    );
    const revData = await revRes.json();
    expect(revRes.status).toBe(200);
    expect(revData.success).toBe(true);
    expect(revData.refundedToBalance).toBe(penaltyAmount);

    const afterReverse = await sellerDeductionService.getSellerAvailableBalance(sellerB.id);
    expect(afterReverse.availableBalance).toBe(Math.round((settledAvail + penaltyAmount) * 100) / 100);
    expect(afterReverse.totalOutstanding).toBe(0);

    // Hard DELETE must return 405 Method Not Allowed
    const hardDelRes = await fetch(`${baseUrl}/api/admin/deductions/${penData.deduction.id}`, {
      method: 'DELETE',
      headers: makeAuthHeaders(superAdminToken),
    });
    expect(hardDelRes.status).toBe(405);
  });

  it('Enforces all 15 granular RBAC permissions, suspension blocking, and seller invoice isolation', async () => {
    expect(DEDUCTION_PERMISSION_KEYS.length).toBe(15);

    const roleId = `role_ded_test_${unique}`;
    createdRoleIds.push(roleId);
    const nowIso = new Date().toISOString();
    await database
      .prepare(
        'INSERT INTO rbac_roles (id, name, description, is_system_protected, is_template, permissions_json, created_by, created_at, updated_at) VALUES (?, ?, ?, 0, 0, ?, ?, ?, ?)'
      )
      .run(
        roleId,
        `Deduction Viewer ${unique}`,
        'Only dashboard view',
        JSON.stringify(['deduction:dashboard:view']),
        superAdminUser.id,
        nowIso,
        nowIso
      );

    const emp = await db.createUser({
      name: `Employee ${unique}`,
      email: `emp_ded_${unique}@test.local`,
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'employee',
      role_id: roleId,
      permissions: ['deduction:dashboard:view'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(emp.id);

    const empToken = tokenService.generateAccessToken({
      userId: emp.id,
      email: emp.email,
      role: 'admin',
      sessionVersion: Number(emp.session_version || 1),
    });

    // Allowed: deduction:dashboard:view
    const dashRes = await fetch(`${baseUrl}/api/admin/deductions/dashboard`, {
      headers: makeAuthHeaders(empToken),
    });
    expect(dashRes.status).toBe(200);

    // Denied 403 on all unauthorized deduction endpoints
    const forbiddenChecks = await Promise.all([
      fetch(`${baseUrl}/api/admin/deductions/settings`, { headers: makeAuthHeaders(empToken) }),
      fetch(`${baseUrl}/api/admin/deductions/manual`, {
        method: 'POST',
        headers: makeAuthHeaders(empToken),
        body: JSON.stringify({ sellerId: sellerA.id, amount: 50, reason: 'Blocked' }),
      }),
      fetch(`${baseUrl}/api/admin/deductions/records`, { headers: makeAuthHeaders(empToken) }),
      fetch(`${baseUrl}/api/admin/deductions/history`, { headers: makeAuthHeaders(empToken) }),
      fetch(`${baseUrl}/api/admin/deductions/invoices`, { headers: makeAuthHeaders(empToken) }),
    ]);
    for (const r of forbiddenChecks) {
      expect(r.status).toBe(403);
    }

    // Suspend employee -> even previously allowed route must fail 403
    await db.updateUser(emp.id, { is_suspended: true, suspension_reason: 'Audit lock' });
    const suspendedDashRes = await fetch(`${baseUrl}/api/admin/deductions/dashboard`, {
      headers: makeAuthHeaders(empToken),
    });
    expect(suspendedDashRes.status).toBe(403);

    // Seller A vs Seller B invoice isolation
    const sellerAInvoices = await sellerDeductionService.getDeductionInvoices({ sellerId: sellerA.id });
    expect(sellerAInvoices.length).toBeGreaterThan(0);
    const sellerAInvNum = sellerAInvoices[0].invoiceNumber;

    // Seller A can view own invoice
    const ownInvRes = await fetch(`${baseUrl}/api/seller/deductions/invoices/${sellerAInvNum}`, {
      headers: makeAuthHeaders(sellerAToken),
    });
    expect(ownInvRes.status).toBe(200);

    // Seller B gets 403 Forbidden trying to view Seller A's invoice
    const crossInvRes = await fetch(`${baseUrl}/api/seller/deductions/invoices/${sellerAInvNum}`, {
      headers: makeAuthHeaders(sellerBToken),
    });
    expect(crossInvRes.status).toBe(403);
  });
});
