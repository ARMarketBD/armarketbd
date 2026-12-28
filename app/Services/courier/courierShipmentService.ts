import { mapAsync } from '../../Support/asyncCollections';
import crypto from 'crypto';
import { database } from '../../../database/drizzle';
import { db, onOrderStatusChange, Order, OrderItem } from '../../Repositories/db';
import { invalidateAnalyticsCache } from '../analyticsService';
import { evaluateUserLevel } from '../levelService';
import { dispatchOrderStatusNotifications } from '../notificationDispatchService';
import { splitCollectionAmount } from './collectionAmount';
import { RETRY_DELAYS_MS } from './courierMerchantService';
import { COURIER_PROVIDER, CourierSettingsError, getCourierClient, getCourierConfig } from './courierSettingsService';
import { findCourierArea } from './thanaMapService';
import { CourierError, CourierEvent } from './types';

const MAX_ATTEMPTS = 5;
const TRACKING_INTERVAL_MS = 30 * 60_000;
const INTERRUPTED_AFTER_MS = 10 * 60_000;

export type ShipmentStatus =
  | 'pending'
  | 'processing'
  | 'submitted'
  | 'picked'
  | 'in_transit'
  | 'out_for_delivery'
  | 'on_hold'
  | 'delivered'
  | 'partial'
  | 'returned'
  | 'cancelled'
  | 'failed';

export interface CourierShipment {
  id: string;
  order_id: string;
  seller_id: string;
  merchant_code: string | null;
  merchant_order_ref: string;
  tracking_number: string | null;
  pickup_type: 'seller' | 'warehouse';
  product_size: string;
  delivery_option: string;
  cod_amount: number;
  status: ShipmentStatus;
  attempts: number;
  max_attempts: number;
  next_run_at: string | null;
  last_error: string | null;
  error_code: string | null;
  needs_check: number;
  cancel_state: 'requested' | 'failed' | null;
  cancel_attempts: number;
  review_status: 'pending' | 'resolved' | null;
  review_outcome: 'delivered' | 'returned' | null;
  review_note: string | null;
  submitted_at: string | null;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Saved by earlier versions, which refused to send a parcel until its seller had a Paperfly account. */
const LEGACY_SELLER_CODE = 'seller_not_registered';
const LEGACY_SELLER_ERROR = 'The seller is not registered with Paperfly yet.';

const READY_STATUSES = ['ready_for_shipment', 'ready_for_bangladesh_delivery'];
/** With the courier and not finished yet. */
const ACTIVE_STATUSES = ['submitted', 'picked', 'in_transit', 'out_for_delivery', 'on_hold'];
const FINAL_STATUSES = ['delivered', 'partial', 'returned', 'cancelled'];
const quoted = (values: string[]) => values.map((value) => `'${value}'`).join(', ');

const isoIn = (ms: number) => new Date(Date.now() + ms).toISOString();
const getShipment = async (id: string) =>
  await database.prepare('SELECT * FROM courier_shipments WHERE id = ?').get(id) as unknown as CourierShipment | undefined;

async function update(id: string, fields: Record<string, string | number | null>): Promise<void> {
  const values = { ...fields, updated_at: new Date().toISOString() };
  await database
    .prepare(`UPDATE courier_shipments SET ${Object.keys(values).map((name) => `${name} = ?`).join(', ')} WHERE id = ?`)
    .run(...Object.values(values), id);
}

export async function listOrderShipments(orderId: string): Promise<CourierShipment[]> {
  return await database
    .prepare('SELECT * FROM courier_shipments WHERE order_id = ? ORDER BY created_at, merchant_order_ref')
    .all(orderId) as unknown as CourierShipment[];
}

const liveShipments = async (orderId: string) => (await listOrderShipments(orderId)).filter((shipment) => shipment.status !== 'cancelled');

function groupItemsBySeller(order: Order): Map<string, OrderItem[]> {
  const groups = new Map<string, OrderItem[]>();
  for (const item of order.items || []) {
    const sellerId = item.seller_id || db.getAllProducts().find((product) => product.id === item.product_id)?.seller_id;
    if (!sellerId) continue;
    groups.set(sellerId, [...(groups.get(sellerId) || []), item]);
  }
  return groups;
}

/** Creates one shipment for each seller in the order. Running it again adds nothing. */
export async function createOrderShipments(orderId: string): Promise<CourierShipment[]> {
  return database.transaction(async () => {
    const order = db.findOrderById(orderId);
    if (!order) throw new CourierSettingsError('Order not found.');
    const groups = groupItemsBySeller(order);
    if (groups.size === 0) throw new CourierSettingsError('This order has no seller to pick up from.');
    if (order.requires_advance && !['advance_verified', 'full_verified'].includes(String(order.payment_status))) {
      throw new CourierSettingsError('Approve the advance payment before sending this order to the courier.');
    }

    const amounts = splitCollectionAmount(order, groups);
    const now = new Date().toISOString();
    const insert = database.prepare(
      `INSERT OR IGNORE INTO courier_shipments
       (id, provider, order_id, seller_id, merchant_order_ref, pickup_type, cod_amount, status, max_attempts, next_run_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
    );
    let number = (await listOrderShipments(order.id)).length;
    for (const [sellerId, items] of groups) {
      if ((await liveShipments(order.id)).some((shipment) => shipment.seller_id === sellerId)) continue;
      number += 1;
      await insert.run(
        crypto.randomUUID(),
        COURIER_PROVIDER,
        order.id,
        sellerId,
        `${order.id.replace(/[^A-Za-z0-9]/g, '')}-${number}`,
        'warehouse',
        amounts.get(sellerId)!,
        MAX_ATTEMPTS,
        now,
        now,
        now
      );
    }
    return await liveShipments(order.id);
  });
}

/** A problem that needs a correction. `code` lets the shipment continue by itself once it is fixed. */
class BlockedError extends CourierError {
  constructor(
    readonly code: string,
    message: string
  ) {
    super('invalid', message);
  }
}

async function buildSubmission(shipment: CourierShipment, order: Order) {
  const config = await getCourierConfig();
  const requireArea = async (district: string, thana: string, code: string) => {
    const area = await findCourierArea(district, thana);
    if (!area) throw new BlockedError(code, `The thana "${thana}" in ${district} has no matching Paperfly thana.`);
    return area;
  };

  const { merchantCode, warehouse } = config;
  if (!merchantCode) throw new BlockedError('central_merchant_missing', 'Add the AR Market BD Central Merchant Code in Manage Courier settings.');
  const missingWarehouse = ['name', 'phone', 'address', 'district', 'thana'].filter((field) => !String((warehouse as any)[field] || '').trim());
  if (missingWarehouse.length) throw new BlockedError('central_warehouse_missing', `Complete the Central Warehouse ${missingWarehouse.join(', ')} in Manage Courier settings.`);
  const pickup = { ...warehouse, ...await requireArea(warehouse.district, warehouse.thana, 'pickup_thana_unmatched') };

  const customer = {
    name: String(order.buyer_name || '').trim(),
    phone: String(order.buyer_phone || '').trim(),
    address: String(order.buyer_address || order.shipping_address || '').trim(),
    district: String(order.buyer_district || '').trim(),
    thana: String(order.buyer_thana || '').trim(),
  };
  const missing = (['name', 'phone', 'address', 'district', 'thana'] as const).filter((field) => !customer[field]);
  if (missing.length > 0) throw new BlockedError('customer_details', `The customer's ${missing.join(', ')} is missing.`);
  Object.assign(customer, await requireArea(customer.district, customer.thana, 'customer_thana_unmatched'));

  const items = groupItemsBySeller(order).get(shipment.seller_id) || [];
  const weight = items.reduce((sum, item) => sum + Number((item as any).weight_kg ?? 0.5) * Number(item.quantity || 1), 0);
  return {
    merchantCode,
    orderRef: shipment.merchant_order_ref,
    pickup: null,
    customer,
    productSize: shipment.product_size,
    productBrief: items.map((item) => `${item.title} x${item.quantity}`).join(', ').slice(0, 200),
    deliveryOption: shipment.delivery_option,
    collectAmount: shipment.cod_amount,
    weightKg: Math.round(weight * 100) / 100,
  };
}

async function markSubmitted(shipment: CourierShipment, merchantCode: string, trackingNumber: string | null): Promise<void> {
  await update(shipment.id, {
    status: 'submitted',
    merchant_code: merchantCode,
    tracking_number: trackingNumber,
    submitted_at: new Date().toISOString(),
    needs_check: 0,
    next_run_at: null,
    error_code: null,
    last_error: trackingNumber ? null : 'Paperfly has this order, but did not return its tracking number. Copy it from the Paperfly panel.',
  });
  await syncOrderSummary(shipment.order_id);
}

async function failShipment(shipment: CourierShipment, message: string, code: string | null = null): Promise<void> {
  await update(shipment.id, { status: 'failed', last_error: message, error_code: code, next_run_at: null });
  await db.notifyAdmins('Courier shipment needs attention', `Order ${shipment.order_id}: ${message}`, 'alert', 'manage-courier');
}

/** Sends one shipment. Safe to call twice: only one call can claim it. */
export async function submitShipment(id: string): Promise<void> {
  const claimed = await database
    .prepare(
      `UPDATE courier_shipments SET status = 'processing', updated_at = ?
       WHERE id = ? AND status = 'pending' AND cancel_state IS NULL`
    )
    .run(new Date().toISOString(), id) as { changes?: number };
  const shipment = await getShipment(id);
  if (!claimed.changes || !shipment) return;

  let merchantCode = '';
  try {
    merchantCode = (await getCourierConfig()).merchantCode;
    if (!merchantCode) throw new CourierError('invalid', 'Add the AR Market BD Central Merchant Code in Manage Courier settings.');
    const order = db.findOrderById(shipment.order_id);
    if (!order) throw new CourierError('invalid', 'The order no longer exists.');
    const client = await getCourierClient();
    if (shipment.needs_check) {
      // An earlier request may have worked. Ask before sending, so a parcel is never created twice.
      const events = await client.trackOrder(shipment.merchant_order_ref, merchantCode);
      if (events) {
        await markSubmitted(shipment, merchantCode, shipment.tracking_number);
        return;
      }
    }
    const input = await buildSubmission(shipment, order);
    merchantCode = input.merchantCode;
    // Saved before sending, so an interrupted request can be checked after a restart.
    await update(id, { merchant_code: merchantCode, needs_check: 1, attempts: shipment.attempts + 1 });
    const { trackingNumber } = await client.submitOrder(input);
    await markSubmitted(shipment, merchantCode, trackingNumber);
  } catch (err: any) {
    if (err instanceof BlockedError) {
      await failShipment(shipment, err.message, err.code);
      return;
    }
    if (!(err instanceof CourierError)) console.error('Courier submission error:', err?.name);
    const kind = err instanceof CourierError ? err.kind : 'invalid';
    const message = err instanceof CourierError ? err.message : 'The shipment could not be prepared.';
    const attempts = Math.max((await getShipment(id))!.attempts, shipment.attempts + 1);
    // A refusal while checking an earlier request does not prove that the parcel was not created.
    const refusedOrder = kind === 'invalid' && (await getShipment(id))!.attempts > shipment.attempts;
    const alreadyThere = refusedOrder && /already|duplicate|exist/i.test(message);
    const mayExist = kind === 'uncertain' || alreadyThere || (!refusedOrder && shipment.needs_check);
    const canRetry = kind === 'temporary' || kind === 'uncertain' || alreadyThere;
    await update(id, { attempts, needs_check: mayExist ? 1 : 0 });
    if (canRetry && attempts < shipment.max_attempts) {
      await update(id, { status: 'pending', last_error: message, next_run_at: isoIn(RETRY_DELAYS_MS[Math.min(attempts, RETRY_DELAYS_MS.length) - 1]) });
    } else {
      await failShipment(shipment, message);
    }
  }
}

export async function processPendingShipments(limit = 10): Promise<void> {
  if (!(await getCourierConfig()).enabled) return;
  const now = new Date().toISOString();
  // The legacy error was raised before the parcel was sent to Paperfly, so sending it now cannot create it twice.
  // Only orders still waiting for delivery: an admin may have sent an older one in another way.
  await database
    .prepare(
      `UPDATE courier_shipments
       SET status = 'pending', pickup_type = 'warehouse', merchant_code = NULL, attempts = 0, needs_check = 0,
           error_code = NULL, last_error = NULL, next_run_at = ?, updated_at = ?
       WHERE provider = ? AND status = 'failed' AND cancel_state IS NULL
         AND submitted_at IS NULL AND tracking_number IS NULL
         AND (error_code = ? OR last_error = ?)
         AND order_id IN (SELECT id FROM orders WHERE LOWER(status) IN (${quoted(READY_STATUSES)}))`
    )
    .run(now, now, COURIER_PROVIDER, LEGACY_SELLER_CODE, LEGACY_SELLER_ERROR);
  // Left over from a server stop. The request may have reached Paperfly, so it is checked first.
  await database
    .prepare(
      `UPDATE courier_shipments SET status = 'pending', needs_check = CASE WHEN merchant_code IS NULL THEN 0 ELSE 1 END, next_run_at = ?
       WHERE status = 'processing' AND updated_at < ?`
    )
    .run(now, isoIn(-INTERRUPTED_AFTER_MS));
  const due = await database
    .prepare(
      `SELECT id FROM courier_shipments
       WHERE provider = ? AND status = 'pending' AND cancel_state IS NULL AND next_run_at <= ? ORDER BY next_run_at LIMIT ?`
    )
    .all(COURIER_PROVIDER, new Date().toISOString(), limit) as Array<{ id: string }>;
  for (const { id } of due) await submitShipment(id);
}

export async function retryShipment(id: string): Promise<void> {
  return database.transaction(async () => {
    const shipment = await getShipment(id);
    if (!shipment) throw new CourierSettingsError('Shipment not found.');
    if (shipment.status !== 'failed') throw new CourierSettingsError('Only a failed shipment can be sent again.');
    const legacySellerRegistrationFailure =
      shipment.submitted_at === null &&
      shipment.tracking_number === null &&
      (shipment.error_code === LEGACY_SELLER_CODE || shipment.last_error === LEGACY_SELLER_ERROR);
    await update(id, {
      status: 'pending',
      attempts: 0,
      last_error: null,
      error_code: null,
      next_run_at: new Date().toISOString(),
      ...(legacySellerRegistrationFailure
        ? { pickup_type: 'warehouse', merchant_code: null, needs_check: 0 }
        : {}),
    });
  });
}

/** Lets shipments continue after an admin matches their thana. */
export async function releaseThanaShipments(): Promise<void> {
  await database
    .prepare(
      `UPDATE courier_shipments SET status = 'pending', next_run_at = ?, last_error = NULL, error_code = NULL
       WHERE status = 'failed' AND error_code IN ('customer_thana_unmatched', 'pickup_thana_unmatched')`
    )
    .run(new Date().toISOString());
}

export async function setTrackingNumber(id: string, value: unknown): Promise<void> {
  return database.transaction(async () => {
    const shipment = await getShipment(id);
    const trackingNumber = String(value ?? '').trim();
    if (!shipment) throw new CourierSettingsError('Shipment not found.');
    if (!shipment.submitted_at || shipment.tracking_number) throw new CourierSettingsError('This shipment does not need a tracking number.');
    if (!/^[\w-]{5,60}$/.test(trackingNumber)) throw new CourierSettingsError('Enter the tracking number from the Paperfly panel.');
    await update(id, { tracking_number: trackingNumber, last_error: null });
    await syncOrderSummary(shipment.order_id);
  });
}

// --- Tracking ---------------------------------------------------------------

const PROGRESS: ShipmentStatus[] = ['submitted', 'picked', 'in_transit', 'out_for_delivery'];

/** Works out the shipment status from everything the courier has reported. */
export function resolveShipmentStatus(events: CourierEvent[], current: ShipmentStatus): ShipmentStatus {
  const has = (type: string) => events.some((event) => event.type === type);
  if (has('returned')) return 'returned';
  if (has('partial')) return 'partial';
  if (has('delivered')) return 'delivered';
  if (has('on_hold')) return 'on_hold';
  const reported: ShipmentStatus = has('out_for_delivery')
    ? 'out_for_delivery'
    : has('in_transit') || has('received_at_point')
      ? 'in_transit'
      : has('picked')
        ? 'picked'
        : 'submitted';
  return PROGRESS.indexOf(reported) >= PROGRESS.indexOf(current) || current === 'on_hold' ? reported : current;
}

async function saveEvents(shipmentId: string, events: CourierEvent[]): Promise<void> {
  return database.transaction(async () => {
    const now = new Date().toISOString();
    const sameEvent = database.prepare('SELECT 1 FROM courier_shipment_events WHERE shipment_id = ? AND event_type = ? AND message = ?');
    const insert = database.prepare(
      `INSERT OR IGNORE INTO courier_shipment_events (id, shipment_id, event_type, message, occurred_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const event of events) {
      // Without a time from the courier, the same message means the same event.
      if (!event.occurredAt && await sameEvent.get(shipmentId, event.type, event.message)) continue;
      await insert.run(crypto.randomUUID(), shipmentId, event.type, event.message, event.occurredAt || now, now);
    }
  });
}

export async function syncShipment(id: string): Promise<void> {
  const shipment = await getShipment(id);
  if (!shipment || !ACTIVE_STATUSES.includes(shipment.status)) return;
  // Recorded first, so an outage does not cause a request every minute.
  await update(id, { last_synced_at: new Date().toISOString() });
  const config = await getCourierConfig();
  if (!config.merchantCode) throw new CourierError('invalid', 'Add the AR Market BD Central Merchant Code in Manage Courier settings.');
  const events = await (await getCourierClient()).trackOrder(shipment.merchant_order_ref, config.merchantCode);
  if (!events) return;
  await saveEvents(id, events);

  const latest = (await getShipment(id))!;
  if (!ACTIVE_STATUSES.includes(latest.status)) return;
  const status = resolveShipmentStatus(events, latest.status);
  const isClosedWithoutResult = events.some((event) => event.type === 'closed') && !FINAL_STATUSES.includes(status);
  if (isClosedWithoutResult && !latest.last_error) {
    await update(id, { last_error: 'Paperfly closed this parcel without a delivery result. Check the Paperfly panel.' });
  }
  if (status === latest.status) return;

  await update(id, {
    status,
    ...(status === 'delivered' ? { delivered_at: events.find((event) => event.type === 'delivered')?.occurredAt || new Date().toISOString() } : {}),
    ...(status === 'returned' || status === 'partial' ? { review_status: 'pending' } : {}),
  });
  if (status === 'returned' || status === 'partial') await notifyReviewNeeded({ ...latest, status });
  await updateOrderFromShipments(latest.order_id);
}

/** Checks one parcel at once, for an admin who does not want to wait for the next check. */
export async function checkShipmentNow(id: string): Promise<void> {
  const shipment = await getShipment(id);
  if (!shipment) throw new CourierSettingsError('Shipment not found.');
  if (!ACTIVE_STATUSES.includes(shipment.status)) throw new CourierSettingsError('Only a parcel that is with the courier can be checked.');
  try {
    await syncShipment(id);
  } catch (err) {
    if (err instanceof CourierError) throw new CourierSettingsError(err.message);
    throw err;
  }
}

export async function syncActiveShipments(limit = 20): Promise<void> {
  if (!(await getCourierConfig()).enabled) return;
  const due = await database
    .prepare(
      `SELECT id FROM courier_shipments
       WHERE provider = ? AND status IN (${quoted(ACTIVE_STATUSES)}) AND COALESCE(last_synced_at, submitted_at) <= ?
       ORDER BY COALESCE(last_synced_at, submitted_at) LIMIT ?`
    )
    .all(COURIER_PROVIDER, isoIn(-TRACKING_INTERVAL_MS), limit) as Array<{ id: string }>;
  for (const { id } of due) {
    try {
      await syncShipment(id);
    } catch (err: any) {
      if (!(err instanceof CourierError)) throw err;
      // Every other request would fail in the same way, so wait for the next run.
      if (err.kind !== 'invalid') return;
    }
  }
}

// --- Orders -----------------------------------------------------------------

/** Keeps the tracking summary that order lists and reports read from the order. */
async function syncOrderSummary(orderId: string): Promise<void> {
  return database.transaction(async () => {
    const shipments = (await liveShipments(orderId)).filter((shipment) => shipment.submitted_at);
    if (shipments.length === 0) return;
    const all = (status: ShipmentStatus) => shipments.every((shipment) => shipment.status === status);
    const numbers = shipments.map((shipment) => shipment.tracking_number).filter(Boolean);
    await db.updateOrder(orderId, {
      courier_dispatch: {
        provider: COURIER_PROVIDER,
        tracking_id: numbers.join(', '),
        dispatched_at: shipments[0].submitted_at,
        courier_status: all('delivered') ? 'delivered' : all('submitted') ? 'pending' : 'in_transit',
        last_sync_at: new Date().toISOString(),
      },
    });
  });
}

async function setOrderStatus(orderId: string, status: string): Promise<void> {
  return database.transaction(async () => {
    const order = db.findOrderById(orderId);
    if (!order) return;
    const previousStatus = String(order.status).toLowerCase();
    if (previousStatus === status) return;
    const updated = await db.updateOrderStatus(orderId, status);
    if (!updated) return;
    await dispatchOrderStatusNotifications({ order: updated, previousStatus, newStatus: status, actorRole: 'system' });
    invalidateAnalyticsCache();
    for (const userId of new Set([updated.buyer_id, ...groupItemsBySeller(updated).keys()])) {
      if (userId) await evaluateUserLevel(userId);
    }
  });
}

/** Moves the order forward from real courier progress. It never moves an order back. */
export async function updateOrderFromShipments(orderId: string): Promise<void> {
  await syncOrderSummary(orderId);
  const order = db.findOrderById(orderId);
  if (!order || ![...READY_STATUSES, 'shipped'].includes(String(order.status).toLowerCase())) return;
  const shipments = await liveShipments(orderId);
  const hasLeft = shipments.some((shipment) => shipment.submitted_at && shipment.status !== 'submitted');
  if (!hasLeft) return;
  await setOrderStatus(orderId, 'shipped');

  const coversEverySeller = shipments.length >= groupItemsBySeller(order).size;
  const result = (shipment: CourierShipment) =>
    shipment.status === 'delivered' ? 'delivered' : shipment.review_status === 'resolved' ? shipment.review_outcome : null;
  const results = shipments.map(result);
  if (!coversEverySeller || results.some((value) => !value)) return;
  await setOrderStatus(orderId, results.every((value) => value === 'returned') ? 'returned' : 'delivered');
}

/** True while a returned or partly delivered parcel in the order waits for an admin's decision. */
export async function hasPendingCourierReview(orderId: string): Promise<boolean> {
  return (await liveShipments(orderId)).some((shipment) => shipment.review_status === 'pending');
}

async function notifyReviewNeeded(shipment: CourierShipment): Promise<void> {
  return database.transaction(async () => {
    const order = db.findOrderById(shipment.order_id);
    const what = shipment.status === 'returned' ? 'was returned' : 'was only partly delivered';
    await db.notifyAdmins('Courier parcel needs review', `A parcel in order ${shipment.order_id} ${what}. Record the result.`, 'alert', 'manage-courier');
    if (order?.buyer_id) {
      await db.addUserNotification(order.buyer_id, `A parcel in your order ${shipment.order_id} ${what}. Our team is checking it.`, 'warning', 'Delivery update');
    }
    await db.addUserNotification(
      shipment.seller_id,
      `Your parcel for order ${shipment.order_id} ${what}. Earnings for this order are on hold until our team finishes the review.`,
      'warning',
      'Delivery update'
    );
  });
}

export async function resolveShipmentReview(id: string, input: { outcome?: unknown; note?: unknown }, reviewedBy: string): Promise<void> {
  return database.transaction(async () => {
    const shipment = await getShipment(id);
    if (!shipment) throw new CourierSettingsError('Shipment not found.');
    if (shipment.review_status !== 'pending') throw new CourierSettingsError('This shipment is not waiting for a review.');
    if (input.outcome !== 'delivered' && input.outcome !== 'returned') throw new CourierSettingsError('Choose delivered or returned.');
    const note = String(input.note ?? '').trim().slice(0, 500);
    if (!note) throw new CourierSettingsError('Add a short note about the result.');
    await update(id, {
      review_status: 'resolved',
      review_outcome: input.outcome,
      review_note: note,
      reviewed_by: reviewedBy,
      reviewed_at: new Date().toISOString(),
    });
    await db.addUserNotification(
      shipment.seller_id,
      input.outcome === 'delivered'
        ? `The review of your parcel for order ${shipment.order_id} is finished. It counts as delivered.`
        : `The review of your parcel for order ${shipment.order_id} is finished. It counts as returned, so there are no earnings for it.`,
      'info',
      'Delivery review finished'
    );
    await updateOrderFromShipments(shipment.order_id);
  });
}

// --- Cancellation -----------------------------------------------------------

/** Cancels every parcel of a cancelled order. Parcels never sent to the courier are cancelled at once. */
export async function cancelOrderShipments(orderId: string): Promise<void> {
  return database.transaction(async () => {
    for (const shipment of await liveShipments(orderId)) {
      if (FINAL_STATUSES.includes(shipment.status) || shipment.cancel_state === 'requested') continue;
      const neverSent = ['pending', 'failed'].includes(shipment.status) && !shipment.needs_check;
      await update(
        shipment.id,
        neverSent
          ? { status: 'cancelled', cancelled_at: new Date().toISOString(), next_run_at: null }
          : { cancel_state: 'requested', cancel_attempts: 0, next_run_at: new Date().toISOString() }
      );
    }
  });
}

export async function processShipmentCancellations(limit = 10): Promise<void> {
  const due = await database
    .prepare(
      `SELECT * FROM courier_shipments
       WHERE provider = ? AND cancel_state = 'requested' AND (status <> 'processing' OR updated_at < ?)
         AND COALESCE(next_run_at, '') <= ? ORDER BY next_run_at LIMIT ?`
    )
    .all(COURIER_PROVIDER, isoIn(-INTERRUPTED_AFTER_MS), new Date().toISOString(), limit) as unknown as CourierShipment[];

  for (const shipment of due) {
    const cancelled = { status: 'cancelled', cancel_state: null, cancelled_at: new Date().toISOString(), next_run_at: null, last_error: null };
    const stop = async (message: string) => {
      await update(shipment.id, { cancel_state: 'failed', last_error: message, next_run_at: null });
      await db.notifyAdmins('Courier cancellation failed', `Order ${shipment.order_id}: ${message}`, 'alert', 'manage-courier');
    };
    if (FINAL_STATUSES.includes(shipment.status)) {
      await stop(`The parcel is already ${shipment.status}, so it cannot be cancelled.`);
      continue;
    }
    try {
      const config = await getCourierConfig();
      if (!config.merchantCode) throw new CourierError('invalid', 'Add the AR Market BD Central Merchant Code in Manage Courier settings.');
      const client = await getCourierClient();
      if (!shipment.submitted_at && !(await client.trackOrder(shipment.merchant_order_ref, config.merchantCode))) {
        await update(shipment.id, cancelled);
        continue;
      }
      await client.cancelOrder(shipment.merchant_order_ref, config.merchantCode);
      await update(shipment.id, cancelled);
    } catch (err: any) {
      const message = err instanceof CourierError ? err.message : 'The cancellation failed.';
      if (err instanceof CourierError && err.kind === 'invalid' && /already.*cancel/i.test(message)) {
        await update(shipment.id, cancelled);
        continue;
      }
      const attempts = shipment.cancel_attempts + 1;
      const canRetry = err instanceof CourierError && (err.kind === 'temporary' || err.kind === 'uncertain');
      if (canRetry && attempts < MAX_ATTEMPTS) {
        await update(shipment.id, { cancel_attempts: attempts, last_error: message, next_run_at: isoIn(RETRY_DELAYS_MS[attempts - 1]) });
      } else {
        await stop(message);
      }
    }
  }
}

export async function retryShipmentCancellation(id: string): Promise<void> {
  return database.transaction(async () => {
    const shipment = await getShipment(id);
    if (!shipment) throw new CourierSettingsError('Shipment not found.');
    if (shipment.cancel_state !== 'failed') throw new CourierSettingsError('This shipment has no failed cancellation.');
    await update(id, { cancel_state: 'requested', cancel_attempts: 0, next_run_at: new Date().toISOString() });
  });
}

// --- Order changes and background work --------------------------------------

/** Called after every order status change, whoever made it. Never throws, so it cannot block the change. */
export async function handleOrderStatusForCourier(orderId: string, status: string): Promise<void> {
  try {
    if (READY_STATUSES.includes(status)) {
      if (!(await getCourierConfig()).enabled) return;
      await createOrderShipments(orderId);
    } else if (status === 'cancelled' || status === 'rejected') {
      await cancelOrderShipments(orderId);
    } else {
      return;
    }
    if (process.env.VITEST !== 'true') database.afterCommit(() => setImmediate(() => void runCourierWork()));
  } catch (err: any) {
    const message = err instanceof CourierSettingsError ? err.message : 'The courier shipment could not be created.';
    console.error('Courier order hook error:', err?.name);
    await db.notifyAdmins('Courier shipment needs attention', `Order ${orderId}: ${message}`, 'alert', 'manage-courier');
  }
}

onOrderStatusChange(handleOrderStatusForCourier);

let working = false;

export async function runCourierWork(): Promise<void> {
  if (working) return;
  working = true;
  try {
    for (const step of [processPendingShipments, processShipmentCancellations, syncActiveShipments]) {
      try {
        await step();
      } catch (err: any) {
        console.error(`Courier ${step.name} failed:`, err?.name);
      }
    }
  } finally {
    working = false;
  }
}

let timer: NodeJS.Timeout | null = null;

export function startCourierWorker(): void {
  if (timer) return;
  timer = setInterval(() => void runCourierWork(), 60_000);
  timer.unref?.();
}

// --- Views ------------------------------------------------------------------

/** What a customer may see: no seller, amount or internal error. */
export async function getCustomerShipments(orderId: string) {
  return await mapAsync((await liveShipments(orderId))
    .filter((shipment) => shipment.submitted_at), async (shipment, index) => ({
      parcel: index + 1,
      courier: 'Paperfly',
      tracking_number: shipment.tracking_number,
      status: shipment.status,
      events: await database
        .prepare('SELECT event_type AS type, occurred_at FROM courier_shipment_events WHERE shipment_id = ? ORDER BY occurred_at, created_at')
        .all(shipment.id),
    }));
}

export async function listShipments(filter: { status?: string; search?: string; page?: number; pageSize?: number }) {
  const where = ['provider = ?'];
  const params: Array<string | number> = [COURIER_PROVIDER];
  if (filter.status === 'attention') {
    where.push("(status = 'failed' OR cancel_state = 'failed' OR review_status = 'pending' OR (status NOT IN ('delivered', 'partial', 'returned', 'cancelled') AND last_error IS NOT NULL))");
  } else if (filter.status) {
    where.push('status = ?');
    params.push(filter.status);
  }
  if (filter.search) {
    where.push("(order_id LIKE ? ESCAPE '\\' OR tracking_number LIKE ? ESCAPE '\\')");
    const term = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
    params.push(term, term);
  }
  const pageSize = Math.min(100, Math.max(1, Number(filter.pageSize) || 20));
  const page = Math.max(1, Number(filter.page) || 1);
  const condition = where.join(' AND ');
  const { count } = await database.prepare(`SELECT COUNT(*) AS count FROM courier_shipments WHERE ${condition}`).get(...params) as any;
  const rows = await database
    .prepare(`SELECT * FROM courier_shipments WHERE ${condition} ORDER BY created_at DESC, merchant_order_ref LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize) as unknown as CourierShipment[];
  return {
    total: Number(count),
    page,
    page_size: pageSize,
    shipments: await mapAsync(rows, async (row) => {
      const seller = await db.findUserById(row.seller_id);
      return { ...row, seller_name: seller?.store_name || seller?.name || row.seller_id };
    }),
  };
}
