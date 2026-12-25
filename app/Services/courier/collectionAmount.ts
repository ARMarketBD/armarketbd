import type { Order, OrderItem } from '../../Repositories/db';

/** The amount the customer still owes for the whole order. */
export function getOrderAmountDue(order: Order): number {
  const total = Number(order.grand_total ?? order.total_amount ?? 0);
  if (order.payment_choice === 'full' || order.payment_status === 'full_verified') return 0;
  const due = order.due_amount ?? order.dueAmount;
  const amount = due !== undefined && due !== null ? Number(due) : total - Number(order.paid_amount ?? order.paidAmount ?? 0);
  return Math.max(0, Math.round(amount * 100) / 100);
}

/**
 * Divides the amount due between the sellers' parcels, by the value of each seller's items.
 * Works in poisha, so the parts always add up to exactly the amount due.
 */
export function splitCollectionAmount(order: Order, itemsBySeller: Map<string, OrderItem[]>): Map<string, number> {
  const due = Math.round(getOrderAmountDue(order) * 100);
  const sellers = [...itemsBySeller.keys()].sort();
  const values = sellers.map((seller) =>
    itemsBySeller
      .get(seller)!
      .reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0) + Number(item.import_shipping_cost || 0), 0)
  );
  const total = values.reduce((sum, value) => sum + value, 0);
  const exact = values.map((value) => (total > 0 ? (due * value) / total : due / sellers.length));
  const parts = exact.map(Math.floor);
  // Give the poisha lost by rounding down to the parts that lost the most.
  let left = due - parts.reduce((sum, part) => sum + part, 0);
  const byLoss = exact.map((value, index) => ({ index, loss: value - parts[index] })).sort((a, b) => b.loss - a.loss || a.index - b.index);
  for (const { index } of byLoss) {
    if (left <= 0) break;
    parts[index] += 1;
    left -= 1;
  }
  return new Map(sellers.map((seller, index) => [seller, parts[index] / 100]));
}
