import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../../app/Repositories/db';
import {
  resolveBstRange,
  toBstDateStr,
  getAnalyticsOverview,
  getAnalyticsModuleData,
  hasAnalyticsPermission,
  hasFinancialAnalyticsPermission,
  invalidateAnalyticsCache,
} from '../../app/Services/analyticsService';
import type { User } from '../../app/Repositories/db';

function makeAdmin(overrides: Partial<User> = {}): User {
  return {
    id: 'adm_test_1',
    name: 'Test Admin',
    email: 'admin-test@armarket.com',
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
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('Analytics & Reports Engine (BST UTC+6, SQLite, Financial Separation & RBAC)', () => {
  beforeEach(() => {
    invalidateAnalyticsCache();
  });

  it('converts UTC timestamps to Bangladesh Standard Time (UTC+6) dates accurately', () => {
    // 2026-06-15 19:00 UTC == 2026-06-16 01:00 BST (+6h)
    expect(toBstDateStr('2026-06-15T19:00:00.000Z')).toBe('2026-06-16');
    // 2026-06-15 17:30 UTC == 2026-06-15 23:30 BST (+6h)
    expect(toBstDateStr('2026-06-15T17:30:00.000Z')).toBe('2026-06-15');
  });

  it('resolves BST date filter presets and aligns equal-length previous periods', () => {
    const r7 = resolveBstRange('last_7_days');
    expect(r7.preset).toBe('last_7_days');
    expect(r7.timezoneLabel).toBe('Asia/Dhaka (UTC+6)');

    const custom = resolveBstRange('custom', '2026-05-10', '2026-05-01');
    // Automatically orders start <= end
    expect(custom.startDate).toBe('2026-05-01');
    expect(custom.endDate).toBe('2026-05-10');
    // Previous 10-day window: 2026-04-21 to 2026-04-30
    expect(custom.prevStartDate).toBe('2026-04-21');
    expect(custom.prevEndDate).toBe('2026-04-30');
  });

  it('enforces dual-level Admin RBAC for general vs sensitive financial analytics', async () => {
    const superAdmin = makeAdmin({ admin_type: 'super_admin', permissions: ['all'] });
    const generalAdmin = makeAdmin({ admin_type: 'general_admin', permissions: ['all'] });
    const generalAnalyticsEmp = makeAdmin({
      id: 'emp_gen',
      admin_type: 'employee',
      permissions: ['analytics-reports', 'order-management'],
    });
    const financialEmp = makeAdmin({
      id: 'emp_fin',
      admin_type: 'employee',
      permissions: ['analytics-reports', 'analytics-financial'],
    });
    const restrictedEmp = makeAdmin({
      id: 'emp_none',
      admin_type: 'employee',
      permissions: ['order-management'],
    });

    expect(hasAnalyticsPermission(superAdmin)).toBe(true);
    expect(hasFinancialAnalyticsPermission(superAdmin)).toBe(true);
    expect(hasFinancialAnalyticsPermission(generalAdmin)).toBe(true);

    expect(hasAnalyticsPermission(generalAnalyticsEmp)).toBe(true);
    expect(hasFinancialAnalyticsPermission(generalAnalyticsEmp)).toBe(false);

    expect(hasAnalyticsPermission(financialEmp)).toBe(true);
    expect(hasFinancialAnalyticsPermission(financialEmp)).toBe(true);

    expect(hasAnalyticsPermission(restrictedEmp)).toBe(false);
    expect(hasFinancialAnalyticsPermission(restrictedEmp)).toBe(false);

    // Overview masks sensitive financial KPIs for employee without analytics-financial
    const empOverview = await getAnalyticsOverview({ preset: 'last_30_days' }, generalAnalyticsEmp);
    expect(empOverview.permissions.canViewFinancial).toBe(false);
    expect(empOverview.kpis.totalPlatformRevenue.restricted).toBe(true);
    expect(empOverview.kpis.netProfitLoss.restricted).toBe(true);
    expect(empOverview.kpis.pendingPayments.restricted).toBe(true);
    expect(empOverview.kpis.totalOrders.restricted).toBeUndefined();

    // Revenue & Profit and Payment & Financial throw 403 for employee without financial permission
    await expect(async () =>
      await getAnalyticsModuleData('revenue-profit', { preset: 'last_30_days' }, generalAnalyticsEmp)
    ).rejects.toThrow(/Financial Analytics permission/i);
    await expect(async () =>
      await getAnalyticsModuleData('payment-financial', { preset: 'last_30_days' }, generalAnalyticsEmp)
    ).rejects.toThrow(/Financial Analytics permission/i);

    // Employee WITH analytics-financial succeeds
    const finData = await getAnalyticsModuleData('revenue-profit', { preset: 'last_30_days' }, financialEmp);
    expect(finData.success).toBe(true);
    expect(finData.permissions.canViewFinancial).toBe(true);
  });

  it('persists SQLite platform expenses and deducts them from Net Profit accurately', async () => {
    const superAdmin = makeAdmin();
    const todayBst = toBstDateStr(new Date());

    const beforeMod = await getAnalyticsModuleData('revenue-profit', { preset: 'today' }, superAdmin);
    const beforeExpenses = Number(beforeMod.data.kpis.totalExpenses.current || 0);
    const beforeProfit = Number(beforeMod.data.kpis.netProfit.current || 0);

    const created = await db.createPlatformExpense({
      category: 'marketing',
      title: `Vitest Analytics Ad Spend ${Date.now()}`,
      amount: 1250,
      expense_date: todayBst,
      notes: 'Automated analytics test expense',
      created_by: 'test-runner',
    });
    invalidateAnalyticsCache();

    try {
      const afterMod = await getAnalyticsModuleData('revenue-profit', { preset: 'today' }, superAdmin);
      const afterExpenses = Number(afterMod.data.kpis.totalExpenses.current || 0);
      const afterProfit = Number(afterMod.data.kpis.netProfit.current || 0);

      expect(afterExpenses).toBeCloseTo(beforeExpenses + 1250, 2);
      expect(afterProfit).toBeCloseTo(beforeProfit - 1250, 2);
      expect(
        afterMod.data.expenseLedger.some((e: any) => e.id === created.id && e.amount === 1250)
      ).toBe(true);
    } finally {
      const deleted = await db.deletePlatformExpense(created.id);
      expect(deleted).toBe(true);
      invalidateAnalyticsCache();
    }
  });

  it('records real product_view / page_view / checkout_start telemetry events in SQLite', async () => {
    const superAdmin = makeAdmin();
    const beforeMkt = await getAnalyticsModuleData('marketing-traffic', { preset: 'today' }, superAdmin);
    const beforeViews = Number(beforeMkt.data.kpis.totalViews.current || 0);
    const beforeCheckout = Number(beforeMkt.data.kpis.checkoutStarts || 0);

    await db.recordAnalyticsEvent({
      event_type: 'page_view',
      page_path: '/shop',
      referrer_source: 'search',
      device_type: 'mobile',
      session_id: 'vitest_sess_1',
    });
    await db.recordAnalyticsEvent({
      event_type: 'checkout_start',
      page_path: '/checkout',
      referrer_source: 'search',
      device_type: 'mobile',
      session_id: 'vitest_sess_1',
    });
    invalidateAnalyticsCache();

    const afterMkt = await getAnalyticsModuleData('marketing-traffic', { preset: 'today' }, superAdmin);
    expect(Number(afterMkt.data.kpis.totalViews.current)).toBeGreaterThanOrEqual(beforeViews + 1);
    expect(Number(afterMkt.data.kpis.checkoutStarts)).toBeGreaterThanOrEqual(beforeCheckout + 1);
  });

  it('returns structured Business Health Score (0-100) and all 10 module payloads without fake metrics', async () => {
    const superAdmin = makeAdmin();
    const modules = [
      'business-overview',
      'sales',
      'revenue-profit',
      'orders',
      'sellers',
      'customers',
      'products-categories',
      'payment-financial',
      'delivery-operations',
      'marketing-traffic',
    ] as const;

    for (const mod of modules) {
      const res = await getAnalyticsModuleData(mod, { preset: 'last_30_days' }, superAdmin);
      expect(res.success).toBe(true);
      expect(res.moduleKey).toBe(mod);
      expect(res.window.timezoneLabel).toBe('Asia/Dhaka (UTC+6)');
    }

    const overviewMod = await getAnalyticsModuleData('business-overview', { preset: 'last_30_days' }, superAdmin);
    expect(overviewMod.data.healthScore).toBeGreaterThanOrEqual(0);
    expect(overviewMod.data.healthScore).toBeLessThanOrEqual(100);
    expect(overviewMod.data.healthFactors).toHaveLength(8);
  });
});
