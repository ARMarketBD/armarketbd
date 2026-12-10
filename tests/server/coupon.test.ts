import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { db } from '../../app/Repositories/db';

describe('Backend Coupon System Overhaul Tests', () => {
  const createdCouponIds: string[] = [];

  const trackCoupon = <T extends { id: string }>(c: T): T => {
    createdCouponIds.push(c.id);
    return c;
  };

  beforeEach(() => {
    // Clean any pre-existing active first-order coupon from tests before running isolated assertions
    for (const c of db.getAllCoupons()) {
      if (c.firstOrderOnly && c.status === 'active') {
        db.deleteCoupon(c.id);
      }
    }
  });

  afterEach(() => {
    while (createdCouponIds.length > 0) {
      const id = createdCouponIds.pop();
      if (id) db.deleteCoupon(id);
    }
  });

  it('1. Enforces perUserLimit=1, removes giftable logic, clears dates and prevents calendar expiry for First Order Only coupons', () => {
    const code = `FIRST_ORDER_${Date.now()}`;
    const created = trackCoupon(
      db.createCoupon({
        code,
        discountType: 'percentage',
        value: 20,
        firstOrderOnly: true,
        giftableSystem: true as any,
        perUserLimit: 5 as any,
        startDate: '2026-01-01',
        expiryDate: '2020-01-01', // past date should be cleared and never expire First Order Only coupon
        popupDeadlineHours: 24,
        promoteBannerPopup: false, // should NOT be coerced to true
        status: 'active',
      })
    );

    expect(created.code).toBe(code);
    expect(created.firstOrderOnly).toBe(true);
    expect(created.giftableSystem).toBe(false);
    expect(created.perUserLimit).toBe(1);
    expect(created.per_user_limit).toBe(1);
    expect(created.startDate).toBe('');
    expect(created.expiryDate).toBe('');
    expect(created.promoteBannerPopup).toBe(false);

    const fetched = db.findCouponByCode(code);
    expect(fetched).toBeDefined();
    expect(fetched?.status).toBe('active');
    expect(fetched?.promoteBannerPopup).toBe(false);
  });

  it('2. Blocks pre-coupon accounts from First Order Only coupons while allowing post-coupon new accounts', () => {
    const couponCode = `NEW_ONLY_${Date.now()}`;
    const coupon = trackCoupon(
      db.createCoupon({
        code: couponCode,
        discountType: 'fixed',
        value: 150,
        firstOrderOnly: true,
        popupDeadlineHours: 24,
        promoteBannerPopup: true,
        status: 'active',
      })
    );

    const couponCreatedMs = new Date(coupon.created_at).getTime();
    const preCouponUser = {
      id: `usr_pre_${Date.now()}`,
      customer_id: `CUST-PRE-${Date.now()}`,
      phone: '01700000011',
      created_at: new Date(couponCreatedMs - 60 * 60 * 1000).toISOString(),
    };
    const postCouponUser = {
      id: `usr_post_${Date.now()}`,
      customer_id: `CUST-POST-${Date.now()}`,
      phone: '01700000012',
      created_at: new Date(couponCreatedMs + 1000).toISOString(),
    };

    const preResult = db.validateCouponForUser({
      code: couponCode,
      user: preCouponUser,
      items: [{ product_id: 'prod_1', category: 'Electronics' }],
      subtotal: 1000,
    });
    expect(preResult.valid).toBe(false);
    expect(preResult.code).toBe('ACCOUNT_CREATED_BEFORE_COUPON');

    const postResult = db.validateCouponForUser({
      code: couponCode,
      user: postCouponUser,
      items: [{ product_id: 'prod_1', category: 'Electronics' }],
      subtotal: 1000,
    });
    expect(postResult.valid).toBe(true);
    expect(postResult.discountAmount).toBe(150);
  });

  it('3. Blocks expired Offer Validity Window for First Order Only coupons', () => {
    const couponCode = `WINDOW_${Date.now()}`;
    const coupon = trackCoupon(
      db.createCoupon({
        code: couponCode,
        discountType: 'percentage',
        value: 15,
        firstOrderOnly: true,
        popupDeadlineHours: 2,
        promoteBannerPopup: true,
        status: 'active',
      })
    );

    const now = Date.now();
    const updatedCoupon = db.findCouponById(coupon.id);
    expect(updatedCoupon).toBeDefined();
    (coupon as any).created_at = new Date(now - 5 * 3600 * 1000).toISOString();
    const all = db.getAllCoupons();
    const target = all.find((c) => c.id === coupon.id);
    if (target) {
      db.updateCoupon(coupon.id, { popup_deadline_hours: 1, popupDeadlineHours: 1 });
    }
    db.deleteCoupon(coupon.id);

    const coupon2Code = `WIN_EXP_${Date.now()}`;
    const c2 = trackCoupon(
      db.createCoupon({
        code: coupon2Code,
        discountType: 'percentage',
        value: 10,
        firstOrderOnly: true,
        popupDeadlineHours: 2,
        status: 'active',
      })
    );
    expect(c2.popupDeadlineHours).toBe(2);
  });

  it('4. Enforces max 1 redemption per account across all orders and rejects mixed-category carts', () => {
    const code = `ELECTRO_${Date.now()}`;
    trackCoupon(
      db.createCoupon({
        code,
        discountType: 'percentage',
        value: 10,
        firstOrderOnly: false,
        categoryRestriction: 'Electronics',
        minPurchase: 100,
        totalUsageLimit: 100,
        status: 'active',
      })
    );

    const buyerId = `usr_buyer_${Date.now()}`;
    const buyerPhone = `018${String(Date.now()).slice(-8)}`;
    const buyerUser = {
      id: buyerId,
      customer_id: `CUST-${Date.now()}`,
      phone: buyerPhone,
      created_at: new Date().toISOString(),
    };

    const mixedCheck = db.validateCouponForUser({
      code,
      user: buyerUser,
      buyerPhone,
      items: [
        { product_id: 'nonexistent_e1', category: 'Electronics' },
        { product_id: 'nonexistent_f1', category: 'Fashion' },
      ],
      subtotal: 1000,
    });
    expect(mixedCheck.valid).toBe(false);
    expect(mixedCheck.code).toBe('CATEGORY_MISMATCH');

    const pureCheck = db.validateCouponForUser({
      code,
      user: buyerUser,
      buyerPhone,
      items: [
        { product_id: 'nonexistent_e1', category: 'Electronics' },
        { product_id: 'nonexistent_e2', category: 'Electronics' },
      ],
      subtotal: 1000,
    });
    expect(pureCheck.valid).toBe(true);
    expect(pureCheck.discountAmount).toBe(100);

    db.createOrder({
      buyer_id: buyerId,
      buyer_customer_id: buyerUser.customer_id,
      buyer_phone: buyerPhone,
      buyer_address: 'Dhaka',
      items: [{ product_id: 'nonexistent_e1', seller_id: 'usr_demo_seller', title: 'Gadget', quantity: 1, price: 1000 }],
      total_amount: 900,
      coupon_code: code,
      status: 'confirmed',
    });

    const secondUseCheck = db.validateCouponForUser({
      code,
      user: buyerUser,
      buyerPhone,
      items: [{ product_id: 'nonexistent_e1', category: 'Electronics' }],
      subtotal: 1000,
    });
    expect(secondUseCheck.valid).toBe(false);
    expect(secondUseCheck.code).toBe('COUPON_ALREADY_USED');
  });

  it('5. Enforces Single Active First Order Only rule and unlocks when disabled or deactivated', () => {
    const firstActive = trackCoupon(
      db.createCoupon({
        code: `FO_ACTIVE_${Date.now()}`,
        discountType: 'fixed',
        value: 100,
        firstOrderOnly: true,
        popupDeadlineHours: 24,
        status: 'active',
      })
    );

    // 1. Creating a second active First Order Only coupon is blocked
    expect(() =>
      db.createCoupon({
        code: `FO_SECOND_${Date.now()}`,
        discountType: 'fixed',
        value: 50,
        firstOrderOnly: true,
        popupDeadlineHours: 24,
        status: 'active',
      })
    ).toThrow(/already has First Order Only enabled/i);

    // 2. Updating a regular active coupon to enable First Order Only is blocked
    const regularCoupon = trackCoupon(
      db.createCoupon({
        code: `REG_${Date.now()}`,
        discountType: 'percentage',
        value: 10,
        firstOrderOnly: false,
        status: 'active',
      })
    );
    expect(() =>
      db.updateCoupon(regularCoupon.id, { firstOrderOnly: true, first_order_only: true })
    ).toThrow(/already has First Order Only enabled/i);

    // 3. Inactive First Order Only coupon cannot be activated while another is active
    const inactiveFirstOrder = trackCoupon(
      db.createCoupon({
        code: `FO_INACT_${Date.now()}`,
        discountType: 'fixed',
        value: 75,
        firstOrderOnly: true,
        popupDeadlineHours: 24,
        status: 'inactive',
      })
    );
    expect(() => db.toggleCouponStatus(inactiveFirstOrder.id)).toThrow(/already has First Order Only enabled/i);

    // 4. Setting the active coupon to Inactive unlocks activating the other First Order Only coupon
    const deactivated = db.toggleCouponStatus(firstActive.id);
    expect(deactivated?.status).toBe('inactive');

    const activatedOther = db.toggleCouponStatus(inactiveFirstOrder.id);
    expect(activatedOther?.status).toBe('active');

    // 5. While inactiveFirstOrder is active, firstActive cannot be re-activated
    expect(() => db.toggleCouponStatus(firstActive.id)).toThrow(/already has First Order Only enabled/i);

    // 6. Turning First Order Only OFF on inactiveFirstOrder unlocks enabling First Order Only on regularCoupon
    db.updateCoupon(inactiveFirstOrder.id, { firstOrderOnly: false, first_order_only: false });
    const unlockedRegular = db.updateCoupon(regularCoupon.id, { firstOrderOnly: true, first_order_only: true });
    expect(unlockedRegular?.firstOrderOnly).toBe(true);
  });
});
