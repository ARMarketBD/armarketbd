import { describe, expect, it } from 'vitest';
import { commissionService } from '../../src/services/commissionService';
import { getSalesWeek } from '../../src/utils/salesWeek';

const now = Date.now();
const daysAgo = (n: number) => new Date(now - n * 24 * 60 * 60 * 1000).toISOString();
const sellers = [{ id: 's1', name: 'Rina', store_name: 'Rina Store', shop_id: 'RTL-1', business_type: 'Retailer' }] as any[];
const order = (id: string, extra: object = {}) => ({
  id,
  items: [{ seller_id: 's1', category: 'Fashion' }],
  total_amount: 1100,
  sale_amount: 1000,
  marketplace_commission_amount: 50,
  marketplace_commission_type: 'platform',
  cod_commission_amount: 20,
  seller_earnings: 930,
  is_cod: true,
  status: 'delivered',
  created_at: daysAgo(0),
  ...extra,
});

describe('commission report', () => {
  it('has no rows when there are no orders', () => {
    expect(commissionService.getCommissionReport([], [])).toMatchObject({ total_orders_count: 0, total_sale_amount: 0 });
  });

  it('adds up real orders with the commission saved on them, without cancelled ones', () => {
    const report = commissionService.getCommissionReport(
      [order('AR1'), order('AR2', { status: 'cancelled' }), order('AR3', { created_at: daysAgo(40) })] as any[],
      sellers,
      'monthly'
    );
    expect(report).toMatchObject({
      total_orders_count: 1,
      total_sale_amount: 1000,
      total_marketplace_commission: 50,
      total_cod_commission: 20,
      total_seller_earnings: 930,
    });
    expect(report.orders[0]).toMatchObject({ order_number: 'AR1', seller_name: 'Rina Store', shop_id: 'RTL-1' });
  });
});

describe('seller sales week', () => {
  it('adds sales per day and compares with the week before', () => {
    const week = getSalesWeek([order('a'), order('b', { created_at: daysAgo(8), total_amount: 550 }), order('c', { status: 'returned' })], now);
    expect(week.total).toBe(1100);
    expect(week.changePercent).toBe(100);
    expect(week.points).toHaveLength(7);
    expect(week.points[6].value).toBe(1100);
  });
});
