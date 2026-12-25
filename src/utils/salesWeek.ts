const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_SALES = ['cancelled', 'canceled', 'rejected', 'returned', 'rto'];

/** Sales per day in Bangladesh time for the last 7 days, compared with the 7 days before. */
export function getSalesWeek(orders: Array<{ created_at?: string; status?: string; total_amount?: number }>, now = Date.now()) {
  const dayOf = (time: number) => new Date(time + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const totals = new Map<string, number>();
  for (const order of orders) {
    const time = Date.parse(order.created_at || '');
    if (Number.isNaN(time) || NOT_SALES.includes(String(order.status).toLowerCase())) continue;
    totals.set(dayOf(time), (totals.get(dayOf(time)) || 0) + Number(order.total_amount || 0));
  }
  const days = Array.from({ length: 14 }, (_, i) => dayOf(now - (13 - i) * DAY_MS));
  const sum = (list: string[]) => list.reduce((all, day) => all + (totals.get(day) || 0), 0);
  const total = sum(days.slice(7));
  const previous = sum(days.slice(0, 7));
  return {
    total,
    changePercent: previous > 0 ? Math.round(((total - previous) / previous) * 1000) / 10 : null,
    points: days.slice(7).map((day) => ({
      label: new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
      value: totals.get(day) || 0,
    })),
  };
}
