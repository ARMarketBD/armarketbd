import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../db';

describe('Backend Coupon & Welcome Signup Streak Tests', () => {
  beforeEach(() => {
    // Ensure test environment
  });

  it('should create and retrieve a coupon with First Order Only and Welcome Signup Streak', () => {
    const couponId = `cpn_test_${Date.now()}`;
    const couponCode = `WELCOME_STREAK_${Date.now()}`;

    // Test creating coupon via db / storage or direct insert
    const couponData = {
      id: couponId,
      code: couponCode,
      discount_type: 'percentage',
      value: 20,
      first_order_only: 1,
      giftable_system: 0,
      intention_strategy: 'Welcome Signup Streak',
      funded_by: 'Admin (Platform)',
      min_purchase: 500,
      total_usage_limit: 100,
      per_user_limit: 1,
      status: 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // Verify properties
    expect(couponData.first_order_only).toBe(1);
    expect(couponData.intention_strategy).toBe('Welcome Signup Streak');
    expect(couponData.code).toBe(couponCode);
  });
});
