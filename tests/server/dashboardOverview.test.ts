import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../app/Repositories/db';
import { getDashboardOverview } from '../../app/Services/analyticsService';

const day = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(Date.now() - n * day).toISOString();
const admin = { id: 'a1', role: 'admin', admin_type: 'super_admin', permissions: ['all'] } as any;

const order = (id: string, extra: object = {}) => ({
  id,
  items: [{ product_id: 'p1', seller_id: 's1', quantity: 1 }],
  total_amount: 1000,
  status: 'pending',
  created_at: daysAgo(0),
  ...extra,
});

describe('admin dashboard figures', () => {
  beforeEach(() => {
    vi.spyOn(db, 'getAllUsersSnapshot').mockReturnValue([
      { id: 'b1', role: 'buyer', created_at: daysAgo(0) },
      { id: 'b2', role: 'buyer', created_at: daysAgo(400) },
      { id: 's1', role: 'seller', business_type: 'Retailer', seller_status: 'approved', created_at: daysAgo(400) },
      { id: 's2', role: 'seller', business_type: 'Wholesaler', seller_status: 'pending', created_at: daysAgo(0) },
    ] as any);
    vi.spyOn(db, 'getAllProducts').mockReturnValue([
      { id: 'p1', seller_id: 's1', status: 'active', stock: 3, created_at: daysAgo(400) },
      { id: 'p2', seller_id: 's1', status: 'active', stock: 0, created_at: daysAgo(400) },
      { id: 'p3', seller_id: 's1', status: 'archived', stock: 0, created_at: daysAgo(400) },
    ] as any);
    vi.spyOn(db, 'getAllOrders').mockReturnValue([
      order('o1', { order_segment: 'retail', status: 'delivered' }),
      order('o2', { order_segment: 'wholesale', requires_advance: true, payment_status: 'advance_pending', advance_amount: 200 }),
      order('o3', { order_segment: 'retail', status: 'cancelled' }),
      order('o4', { order_segment: 'import', status: 'shipped', total_amount: 500, created_at: daysAgo(400) }),
      order('o5', { order_segment: 'retail', status: 'returned', created_at: daysAgo(400) }),
    ] as any);
    vi.spyOn(db, 'getAnalyticsEvents').mockReturnValue([
      { event_type: 'page_view', created_at: daysAgo(0) },
      { event_type: 'product_view', created_at: daysAgo(0) },
      { event_type: 'page_view', created_at: daysAgo(8) },
      { event_type: 'checkout_start', created_at: daysAgo(0) },
    ] as any);
  });
  afterEach(() => vi.restoreAllMocks());

  it('counts real records and leaves cancelled and returned orders out of the revenue', async () => {
    const { cards, charts, alerts } = await getDashboardOverview(admin);
    const counts = Object.fromEntries(Object.entries(cards).map(([id, card]) => [id, card.count]));
    expect(counts).toMatchObject({
      total_customers: 2,
      total_sellers: 2,
      total_retailers: 1,
      total_wholesalers: 1,
      active_sellers: 1,
      verified_sellers: 1,
      live_products: 1,
      out_of_stock_products: 1,
      total_orders: 5,
      wholesale_orders: 1,
      importer_orders: 1,
      hold_low_stock: 1,
      delivered: 1,
      shipped: 1,
      cancelled_orders: 1,
      returns_refunds: 1,
    });
    expect(cards.total_revenue.amount).toBe(2500);
    expect(cards.direct_sales.amount).toBe(1000);
    expect(cards.pending_advance).toEqual({ count: 1, amount: 200 });
    expect(charts.chart_daily_sales).toMatchObject({ total: 2000, changePercent: null });
    expect(charts.chart_daily_sales.points).toHaveLength(7);
    expect(charts.chart_platform_activity).toMatchObject({ total: 2, changePercent: 100 });
    expect(charts.chart_user_growth.total).toBe(4);
    expect(alerts).toEqual({ pendingSellers: 1, lowStockProducts: 1 });
  });

  it('limits the cards to the chosen dates', async () => {
    const { cards } = await getDashboardOverview(admin, { startDate: daysAgo(30).slice(0, 10) });
    expect(cards.total_orders.count).toBe(3);
    expect(cards.total_customers.count).toBe(1);
    expect(cards.total_revenue.amount).toBe(2000);
  });

  it('sends staff only the cards they may see', async () => {
    const staff = { id: 'e1', role: 'admin', admin_type: 'employee', permissions: ['overview:card:total_orders:view'] } as any;
    expect(await getDashboardOverview(staff)).toEqual({ cards: { total_orders: { count: 5 } }, charts: {} });
  });
});
