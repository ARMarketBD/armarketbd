import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, getAllReviews, User } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import {
  LEVEL_PERMISSIONS,
  hasLevelPermission,
  canSeeLevelMenu,
  evaluateUserLevel,
  manualChangeUserLevel,
  computeSellerMetrics,
  computeCustomerMetrics,
  getPublicSellerLevelMap,
  getSellerLevelProgress,
  getCustomerLevelProgress,
  getLevelHistory,
  updateGracePeriodConfig,
  getLevelConfigs,
} from '../../app/Services/levelService';
import { buildPublicProfilePayload } from '../../app/Services/profileService';

describe('Seller & Customer Level Management System (Backend Engine & Privacy)', () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const createdUserIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdProductIds: string[] = [];

  let sellerUser: User;
  let buyerUser: User;
  let adminUser: User;
  let productId: string;

  beforeAll(async () => {
    const oldCreatedAt = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString();

    sellerUser = await db.createUser({
      name: `Seller Owner ${unique}`,
      email: `lvl_seller_${unique}@example.com`,
      password_hash: 'hash',
      role: 'seller',
      business_type: 'Retailer',
      seller_status: 'approved',
      store_name: `Level Studio ${unique}`,
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    sellerUser = (await db.updateUser(sellerUser.id, { created_at: oldCreatedAt }))!;
    createdUserIds.push(sellerUser.id);

    buyerUser = await db.createUser({
      name: `Loyalty Buyer ${unique}`,
      email: `lvl_buyer_${unique}@example.com`,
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

    adminUser = await db.createUser({
      name: `Super Admin ${unique}`,
      email: `lvl_admin_${unique}@example.com`,
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'super_admin',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(adminUser.id);

    const product = await db.createProduct({
      seller_id: sellerUser.id,
      seller_name: sellerUser.store_name,
      title: `Level Item ${unique}`,
      description: 'Test product for level metrics',
      price: 600,
      category: 'Electronics',
      stock: 50,
      status: 'active',
      vendor_type: 'Retailer',
    });
    productId = product.id;
    createdProductIds.push(productId);
  });

  afterAll(async () => {
    for (const oid of createdOrderIds) {
      await database.prepare('DELETE FROM orders WHERE id = ?').run(oid);
    }
    for (const pid of createdProductIds) {
      await database.prepare('DELETE FROM products WHERE id = ?').run(pid);
    }
    for (const uid of createdUserIds) {
      await database.prepare('DELETE FROM user_level_states WHERE user_id = ?').run(uid);
      await database.prepare('DELETE FROM level_history WHERE user_id = ?').run(uid);
      await database.prepare('DELETE FROM users WHERE id = ?').run(uid);
    }
  });

  it('initializes new accounts as Bronze – Not Qualified and upgrades automatically when thresholds are met', async () => {
    const initialSeller = await evaluateUserLevel(sellerUser.id);
    expect(initialSeller?.current_level).toBe('unqualified');

    const initialCustomer = await evaluateUserLevel(buyerUser.id);
    expect(initialCustomer?.current_level).toBe('unqualified');

    // Create 5 completed orders (each subtotal ৳600, shipping ৳100 => total_amount ৳700, product subtotal = ৳600)
    for (let i = 0; i < 5; i++) {
      const ord = await db.createOrder({
        buyer_id: buyerUser.id,
        buyer_name: buyerUser.name,
        buyer_phone: '01700000000',
        buyer_address: 'Dhaka',
        items: [
          {
            product_id: productId,
            title: `Level Item ${unique}`,
            quantity: 1,
            price: 600,
            seller_id: sellerUser.id,
          },
        ],
        total_amount: 700,
        delivery_fee: 100,
        status: 'delivered',
      } as any);
      createdOrderIds.push(ord.id);
    }

    // Also add 1 cancelled order — should NOT count toward completed orders or customer subtotal
    const cancelledOrd = await db.createOrder({
      buyer_id: buyerUser.id,
      buyer_name: buyerUser.name,
      buyer_phone: '01700000000',
      buyer_address: 'Dhaka',
      items: [
        {
          product_id: productId,
          title: `Level Item ${unique}`,
          quantity: 1,
          price: 5000,
          seller_id: sellerUser.id,
        },
      ],
      total_amount: 5100,
      delivery_fee: 100,
      status: 'cancelled',
    } as any);
    createdOrderIds.push(cancelledOrd.id);

    const allOrders = db.getAllOrders();
    const productsById = new Map(db.getAllProducts().map((p) => [p.id, p]));
    const allReviews = getAllReviews();

    const sellerMetrics = computeSellerMetrics(sellerUser, allOrders, productsById, allReviews);
    expect(sellerMetrics.completedOrders).toBe(5);
    expect(sellerMetrics.cancelledOrReturnedOrders).toBe(1);
    expect(sellerMetrics.completionRate).toBeGreaterThanOrEqual(80);

    const customerMetrics = computeCustomerMetrics(buyerUser, allOrders);
    expect(customerMetrics.completedOrders).toBe(5);
    expect(customerMetrics.totalPurchaseSubtotal).toBe(3000);

    const upgradedSeller = await evaluateUserLevel(sellerUser.id);
    expect(upgradedSeller?.current_level).toBe('bronze');

    const upgradedCustomer = await evaluateUserLevel(buyerUser.id);
    expect(upgradedCustomer?.current_level).toBe('bronze');

    const sellerProg = await getSellerLevelProgress(sellerUser.id);
    expect(sellerProg?.current_level).toBe('bronze');
    expect(sellerProg?.kyc_verified).toBe(true);

    const customerProg = await getCustomerLevelProgress(buyerUser.id);
    expect(customerProg?.current_level).toBe('bronze');
    expect(customerProg?.requirements.totalPurchase.current).toBe(3000);
  });

  it('enforces downgrade grace period and only downgrades after grace expires without recovery', async () => {
    const originalGrace = (await getLevelConfigs()).seller.grace_period_days;
    await updateGracePeriodConfig('seller', 30);

    const c1 = await db.createOrder({
      buyer_id: buyerUser.id,
      buyer_name: buyerUser.name,
      buyer_phone: '017',
      buyer_address: 'Dhaka',
      items: [{ product_id: productId, title: 'X', quantity: 1, price: 600, seller_id: sellerUser.id }],
      total_amount: 600,
      status: 'cancelled',
    } as any);
    const c2 = await db.createOrder({
      buyer_id: buyerUser.id,
      buyer_name: buyerUser.name,
      buyer_phone: '017',
      buyer_address: 'Dhaka',
      items: [{ product_id: productId, title: 'X', quantity: 1, price: 600, seller_id: sellerUser.id }],
      total_amount: 600,
      status: 'returned',
    } as any);
    createdOrderIds.push(c1.id, c2.id);

    const now = Date.now();
    const duringGrace = await evaluateUserLevel(sellerUser.id, now);
    expect(duringGrace?.current_level).toBe('bronze');
    expect(duringGrace?.eligible_level).toBe('unqualified');
    expect(duringGrace?.grace_expires_at).toBeTruthy();

    const afterGrace = await evaluateUserLevel(sellerUser.id, now + 31 * 24 * 60 * 60 * 1000);
    expect(afterGrace?.current_level).toBe('unqualified');

    await updateGracePeriodConfig('seller', originalGrace);
  });

  it('requires mandatory reason for manual level change, logs history, and notifies user', async () => {
    await expect(async () =>
      await manualChangeUserLevel({
        userId: sellerUser.id,
        roleScope: 'seller',
        newLevel: 'gold',
        reason: '   ',
        adminUser,
      })
    ).rejects.toThrow(/required/i);

    const updated = await manualChangeUserLevel({
      userId: sellerUser.id,
      roleScope: 'seller',
      newLevel: 'silver',
      reason: 'Outstanding vendor verification audit',
      adminUser,
    });
    expect(updated.current_level).toBe('silver');
    expect(updated.is_manual_override).toBe(true);

    const history = await getLevelHistory({ roleScope: 'seller', limit: 20 });
    expect(
      history.some(
        (h) =>
          h.user_id === sellerUser.id &&
          h.change_type === 'manual_change' &&
          h.new_level === 'silver' &&
          h.reason.includes('Outstanding vendor verification audit')
      )
    ).toBe(true);

    const refreshedSeller = await db.findUserById(sellerUser.id);
    const notifs = refreshedSeller?.notifications || [];
    expect(notifs.some((n) => String(n.message || n.msg || '').includes('Silver Seller'))).toBe(true);
  });

  it('strips KYC is_verified and Customer levels from public profile payloads while returning Seller Level 3D badge', async () => {
    const sellerPublic = await buildPublicProfilePayload(sellerUser.id);
    expect(sellerPublic).toBeTruthy();
    expect((sellerPublic?.profile as any).is_verified).toBeUndefined();
    expect(sellerPublic?.profile.seller_level).toBe('silver');
    expect(sellerPublic?.profile.seller_badge_url).toBe('/assets/badges/seller-silver.jfif');

    const buyerPublic = await buildPublicProfilePayload(buyerUser.id);
    expect(buyerPublic).toBeTruthy();
    expect((buyerPublic?.profile as any).is_verified).toBeUndefined();
    expect(buyerPublic?.profile.seller_level).toBeUndefined();
    expect(buyerPublic?.profile.seller_badge_url).toBeUndefined();

    const publicMap = await getPublicSellerLevelMap();
    expect(publicMap.sellerLevels[sellerUser.id]?.level).toBe('silver');
    expect(publicMap.sellerLevels[buyerUser.id]).toBeUndefined();
  }, 15000);

  it('enforces all 10 granular Employee Admin level:* permissions', () => {
    expect(LEVEL_PERMISSIONS.length).toBe(10);

    const restrictedEmployee: Partial<User> = {
      id: 'emp_1',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['level:view_dashboard', 'level:manage_badges'],
    };

    expect(canSeeLevelMenu(restrictedEmployee)).toBe(true);
    expect(hasLevelPermission(restrictedEmployee, 'level:view_dashboard')).toBe(true);
    expect(hasLevelPermission(restrictedEmployee, 'level:manage_badges')).toBe(true);
    expect(hasLevelPermission(restrictedEmployee, 'level:manual_seller_change')).toBe(false);
    expect(hasLevelPermission(restrictedEmployee, 'level:manage_customer_requirements')).toBe(false);

    const noLevelEmployee: Partial<User> = {
      id: 'emp_2',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['order-management'],
    };
    expect(canSeeLevelMenu(noLevelEmployee)).toBe(false);
  });
});
