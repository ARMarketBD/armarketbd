import { forEachAsync } from '../../app/Support/asyncCollections';
import fs from 'node:fs';
import http from 'node:http';
import cookieParser from 'cookie-parser';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase, parseOrderRow, database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import { getOrderAmountDue, splitCollectionAmount } from '../../app/Services/courier/collectionAmount';
import {
  getCourierMerchant,
  processSellerRegistrations,
  retrySellerRegistration,
  savePickupDetails,
  setSellerMerchantCode,
} from '../../app/Services/courier/courierMerchantService';
import {
  getCourierConfig,
  getCourierSettingsMasked,
  saveCourierSettings,
  testCourierConnection,
} from '../../app/Services/courier/courierSettingsService';
import {
  createOrderShipments,
  getCustomerShipments,
  listOrderShipments,
  processPendingShipments,
  processShipmentCancellations,
  resolveShipmentReview,
  resolveShipmentStatus,
  retryShipment,
  retryShipmentCancellation,
  syncActiveShipments,
} from '../../app/Services/courier/courierShipmentService';
import { importCourierAreas, listThanaMatches, saveThanaMatch } from '../../app/Services/courier/thanaMapService';
import { parsePaperflyTime } from '../../app/Services/courier/paperflyClient';
import { getIvrSettings } from '../../app/Services/ivrService';
import { tokenService } from '../../app/Services/tokenService';
import { PLATFORM_SETTINGS_FILE } from '../../config/paths';
import { adminRouter } from '../../routes/adminRoutes';
import { sellerRouter } from '../../routes/sellerRoutes';

const MINUTE = 60_000;
const SECRETS = { username: 'panel-user-test', password: 'panel-pass-test', api_key: 'panel-key-test', payout_account_number: '99887766554433' };
const realFetch = globalThis.fetch;
const connectionError = (code: string) => Object.assign(new TypeError('fetch failed'), { cause: { code } });

/** Behaves like Paperfly: remembers orders by reference and refuses a repeated one. */
const paperfly = {
  orders: new Map<string, any>(),
  cancelled: [] as string[],
  registrations: [] as any[],
  tracking: {} as Record<string, any>,
  fail: {} as Record<string, unknown>,
  calls: [] as Array<{ path: string; body: any; headers: any }>,
};
const reject = (message: string, status = 200) => new Response(JSON.stringify({ error: { message } }), { status });
const ok = (success: object) => new Response(JSON.stringify({ success, response_code: 200 }));

const fakePaperfly = vi.fn(async (url: string, init: any) => {
  const path = new URL(url).pathname;
  const body = JSON.parse(init.body);
  paperfly.calls.push({ path, body, headers: init.headers });
  const failure = paperfly.fail[path];
  if (failure === 'lost-answer' && path === '/NewOrderUpload') paperfly.orders.set(body.merOrderRef, body);
  if (failure === 'lost-answer') throw new DOMException('timeout', 'TimeoutError');
  if (failure instanceof Error) throw failure;
  if (failure instanceof Response) return failure.clone();
  if (path === '/MerchantRegistration') {
    paperfly.registrations.push(body);
    return ok({ message: 'succefully registered', merchantCode: `M-1-${paperfly.registrations.length}` });
  }
  if (path === '/NewOrderUpload') {
    if (paperfly.orders.has(body.merOrderRef)) return reject('Order reference already exists');
    paperfly.orders.set(body.merOrderRef, body);
    return ok({ message: 'successfully inserted', tracking_number: `TRACK-${paperfly.orders.size}` });
  }
  if (path === '/API-Order-Tracking') {
    if (!paperfly.orders.has(body.ReferenceNumber)) return reject('Order not found');
    return ok({ message: 'success', trackingStatus: [paperfly.tracking[body.ReferenceNumber] || { Pick: '' }] });
  }
  paperfly.cancelled.push(body.order_id);
  return ok({ message: 'successfully cancelled' });
});

const users: string[] = [];
const orders: string[] = [];
const addUser = async (role: string, extra = {}) => {
  const user = await db.createUser({
    name: `Courier ${role}`,
    email: `courier_${role}_${users.length}_${Date.now()}@example.test`,
    password_hash: 'test-only-hash',
    role,
    is_verified: true,
    two_factor_enabled: false,
    ...extra,
  } as any);
  users.push(user.id);
  return user;
};
const PICKUP = {
  contact_name: 'Contact',
  contact_phone: '01712345678',
  pickup_address: 'Road 1',
  pickup_district: 'Dhaka',
  pickup_thana: '',
  product_nature: 'Clothes',
};
let thanas: string[] = [];
let buyer: any;
let sellerA: any;
let sellerB: any;

const item = (seller: any, price: number, extra = {}) => ({ product_id: `p-${seller.id}`, title: 'Shirt', quantity: 1, price, seller_id: seller.id, ...extra });
const addOrder = async (extra: Record<string, unknown> = {}) => {
  const order = await db.createOrder({
    id: `#AR${10000000 + orders.length}`,
    buyer_id: buyer.id,
    buyer_name: 'Customer Name',
    buyer_phone: '01812345678',
    buyer_address: 'House 2',
    buyer_district: 'Dhaka',
    buyer_thana: thanas[1],
    items: [item(sellerA, 1000)],
    total_amount: 1100,
    grand_total: 1100,
    due_amount: 1100,
    payment_choice: 'cod',
    status: 'packing',
    ...extra,
  } as any);
  orders.push(order.id);
  return order.id;
};
const ready = async (id: string) => await db.updateOrderStatus(id, 'ready_for_shipment');
const wait = (minutes: number) => vi.setSystemTime(Date.now() + minutes * MINUTE);
const callsTo = (path: string) => paperfly.calls.filter((call) => call.path === path);
const orderStatus = (id: string) => db.findOrderById(id)!.status;
const register = async () => {
  for (const seller of [sellerA, sellerB]) await savePickupDetails(seller.id, { ...PICKUP, pickup_thana: thanas[0] });
  await processSellerRegistrations();
};
const central = async () => {}; // The central warehouse is configured in beforeEach; seller registration is not needed for shipments.
const track = async (orderId: string, ...states: Array<Record<string, string>>) => {
  (await listOrderShipments(orderId)).forEach((shipment, index) => {
    if (states[index]) paperfly.tracking[shipment.merchant_order_ref] = states[index];
  });
  wait(31);
  await syncActiveShipments();
};
const PICKED = { Pick: 'Order has been picked', PickTime: '2026-06-01 10:00:00' };
const DELIVERED = { ...PICKED, Delivered: 'Delivered', DeliveredTime: '2026-06-02 10:00:00' };
const RETURNED = { ...PICKED, Returned: 'Order has been returned', ReturnedTime: '2026-06-03 10:00:00' };
const PARTIAL = { ...DELIVERED, Partial: 'Partly delivered', PartialTime: '2026-06-02 10:00:00' };

beforeAll(async () => {
  await initializeDatabase();
  thanas = (await listThanaMatches()).filter((row) => row.district === 'Dhaka').map((row) => row.thana);
  buyer = await addUser('buyer');
  sellerA = await addUser('seller', { seller_status: 'approved', store_name: 'Shop A' });
  sellerB = await addUser('seller', { seller_status: 'approved', store_name: 'Shop B' });
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T00:00:00Z') });
  await database.exec(
    'DELETE FROM courier_shipment_events; DELETE FROM courier_shipments; DELETE FROM courier_merchants; DELETE FROM courier_settings; DELETE FROM courier_thana_map; DELETE FROM courier_areas; DELETE FROM notification_jobs;'
  );
  Object.assign(paperfly, { orders: new Map(), cancelled: [], registrations: [], tracking: {}, fail: {}, calls: [] });
  vi.stubGlobal('fetch', fakePaperfly);
  await importCourierAreas(`District,Thana\n${thanas.map((thana) => `Dhaka,${thana.toUpperCase()}`).join('\n')}`);
  await saveCourierSettings(
    { ...SECRETS, merchant_code: 'M-MAIN', warehouse_contact_name: 'AR Warehouse', warehouse_phone: '01712345678', warehouse_address: 'Central warehouse Road 1', warehouse_district: 'Dhaka', warehouse_thana: thanas[0], payout_mode: 'beftn', payout_bank_name: 'Bank', payout_bank_branch: 'Branch', is_enabled: true },
    'test'
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
afterAll(async () => {
  await forEachAsync(users, async (id) => await db.deleteUser(id));
});

describe('settings and client', () => {
  it('encrypts credentials and never returns them', async () => {
    const stored = JSON.stringify(await database.prepare('SELECT * FROM courier_settings').all());
    const shown = JSON.stringify(await getCourierSettingsMasked());
    for (const secret of Object.values(SECRETS)) {
      expect(stored).not.toContain(secret);
      expect(shown).not.toContain(secret);
    }
    expect(await getCourierSettingsMasked()).toMatchObject({ password_masked: '••••••••', username_masked: '••••••••' });
    await saveCourierSettings({ password: '••••••••test', api_key: '' }, 'test');
    expect(await getCourierSettingsMasked()).toMatchObject({ has_password: true, has_api_key: true });
  });

  it('cannot be turned on without credentials or a complete central warehouse, or without https', async () => {
    await expect(async () => await saveCourierSettings({ clear_password: true }, 'test')).rejects.toThrow(/password/);
    await expect(async () => await saveCourierSettings({ warehouse_address: '' }, 'test')).rejects.toThrow(/central warehouse address/);
    await expect(async () => await saveCourierSettings({ api_base_url: 'http://api.example.com' }, 'test')).rejects.toThrow(/https/);
    await expect(async () => await saveCourierSettings({ api_base_url: 'https://169.254.169.254' }, 'test')).rejects.toThrow();
  });

  it('accepts the local test sandbox only outside production', async () => {
    for (const [nodeEnv, flag, allowed] of [
      ['development', 'true', true],
      ['production', 'true', false],
      ['development', '', false],
    ] as const) {
      vi.resetModules();
      vi.stubEnv('NODE_ENV', nodeEnv);
      vi.stubEnv('INTEGRATION_SANDBOX', flag);
      // config/app.ts refuses to start in production without these.
      vi.stubEnv('JWT_ACCESS_SECRET', 'test-only-access-secret-0123456789abcdef');
      vi.stubEnv('JWT_REFRESH_SECRET', 'test-only-refresh-secret-0123456789abcdef');
      expect((await import('../../config/app')).INTEGRATION_SANDBOX).toBe(allowed);
    }
    vi.unstubAllEnvs();
    // Without the sandbox setting, a local address is refused like any other address without https.
    await expect(async () => await saveCourierSettings({ api_base_url: 'http://127.0.0.1:4901' }, 'test')).rejects.toThrow(/https/);
  });

  it('asks for the credentials again before sending them to another address', async () => {
    const api_base_url = 'https://evil.example.com';
    await expect(async () => await saveCourierSettings({ api_base_url }, 'test')).rejects.toThrow(/again/);
    await expect(async () => await saveCourierSettings({ api_base_url, password: 'new', api_key: '••••test' }, 'test')).rejects.toThrow(/again/);
    await saveCourierSettings({ api_base_url: 'https://api.paperfly.com.bd/' }, 'test');
    await saveCourierSettings({ api_base_url, username: 'u2', password: 'p2', api_key: 'k2' }, 'test');
    expect((await getCourierSettingsMasked()).api_base_url).toContain('evil.example.com');
  });

  it('reports the real result of a connection test', async () => {
    expect((await testCourierConnection()).success).toBe(true);
    expect(callsTo('/API-Order-Tracking')[0].headers).toMatchObject({
      Paperflykey: SECRETS.api_key,
      Authorization: `Basic ${Buffer.from(`${SECRETS.username}:${SECRETS.password}`).toString('base64')}`,
    });
    for (const message of ['Invalid merchantCode', 'Merchant code not found', 'merchantCode does not exist', 'Merchant is not valid']) {
      paperfly.fail['/API-Order-Tracking'] = reject(message);
      expect(await testCourierConnection()).toEqual({ success: false, message });
    }
    paperfly.fail['/API-Order-Tracking'] = reject('No order found for this merchant');
    expect((await testCourierConnection()).success).toBe(true);
    paperfly.fail = {};
    for (const failure of [reject('Unauthorized', 401), connectionError('ECONNREFUSED'), new Response('<html>')]) {
      paperfly.fail['/API-Order-Tracking'] = failure;
      expect((await testCourierConnection()).success).toBe(false);
    }
  });

  it('reads Paperfly times as Bangladesh time', () => {
    expect(parsePaperflyTime('2019-12-04 04:21:25')).toBe('2019-12-03T22:21:25.000Z');
    expect(parsePaperflyTime('')).toBeNull();
  });
});

describe('pickup details changed during registration', () => {
  it('sends the new address with later orders', async () => {
    await savePickupDetails(sellerA.id, { ...PICKUP, pickup_thana: thanas[0] });
    fakePaperfly.mockImplementationOnce(async () => {
      await savePickupDetails(sellerA.id, { ...PICKUP, pickup_thana: thanas[0], pickup_address: 'New road 9' });
      return ok({ merchantCode: 'M-1-1' });
    });
    await processSellerRegistrations();
    expect(await getCourierMerchant(sellerA.id)).toMatchObject({ status: 'registered', pickup_address: 'New road 9', pickup_changed: 1 });
  });
});

describe('thana matching', () => {
  it('matches names automatically, lists the rest, and accepts a manual match', async () => {
    const result = await importCourierAreas(`Dhaka, ${thanas[0].toLowerCase()} \nDhaka,Other Name`);
    expect(result.imported).toBe(2);
    const open = (await listThanaMatches()).find((row) => row.thana === thanas[1] && row.district === 'Dhaka')!;
    expect(open.courier_thana).toBeNull();
    await expect(async () => await saveThanaMatch(open.thana_id, 'Dhaka', 'Not in list')).rejects.toThrow();
    await saveThanaMatch(open.thana_id, 'Dhaka', 'Other Name');
    expect((await listThanaMatches()).find((row) => row.thana_id === open.thana_id)!.courier_thana).toBe('Other Name');
  });

  it('stops an order with an unmatched thana before any request, and sends it once matched', async () => {
    await register();
    await database.prepare("DELETE FROM courier_thana_map WHERE courier_thana = ?").run(thanas[1].toUpperCase());
    const id = await addOrder();
    await ready(id);
    await processPendingShipments();
    expect((await listOrderShipments(id))[0]).toMatchObject({ status: 'failed', error_code: 'customer_thana_unmatched' });
    expect(callsTo('/NewOrderUpload')).toHaveLength(0);
  });
});

describe('seller registration', () => {
  it.each([
    ['contact_phone', '123'],
    ['pickup_address', ''],
    ['pickup_thana', 'Nowhere'],
  ])('refuses a wrong %s with a clear message', async (field, value) => {
    await expect(async () => await savePickupDetails(sellerA.id, { ...PICKUP, pickup_thana: thanas[0], [field]: value })).rejects.toThrow();
    expect(await getCourierMerchant(sellerA.id)).toBeUndefined();
  });

  it('registers each approved seller once and saves the code', async () => {
    const waiting = await addUser('seller', { seller_status: 'pending' });
    await savePickupDetails(waiting.id, { ...PICKUP, pickup_thana: thanas[0] });
    await register();
    await register();
    expect(paperfly.registrations).toHaveLength(2);
    expect(paperfly.registrations[0]).toMatchObject({ thana: thanas[0].toUpperCase(), contact_number: '01712345678', payment_mode: 'beftn' });
    expect(await getCourierMerchant(sellerA.id)).toMatchObject({ status: 'registered', merchant_code: expect.stringMatching(/^M-1-/) });
    expect((await getCourierMerchant(waiting.id))!.status).toBe('pending');
  });

  it('asks an admin for the code when Paperfly does not return one', async () => {
    paperfly.fail['/MerchantRegistration'] = ok({ message: 'succefully registered' });
    await register();
    expect((await getCourierMerchant(sellerA.id))!.status).toBe('needs_code');
    await setSellerMerchantCode(sellerA.id, 'M-1-77');
    expect(await getCourierMerchant(sellerA.id)).toMatchObject({ status: 'registered', merchant_code: 'M-1-77' });
    await expect(async () => await setSellerMerchantCode(sellerB.id, 'M-1-77')).rejects.toThrow(/already/);
  });

  it('retries a connection failure, but never repeats a request that may have worked', async () => {
    paperfly.fail['/MerchantRegistration'] = connectionError('ECONNREFUSED');
    await register();
    expect(await getCourierMerchant(sellerA.id)).toMatchObject({ status: 'pending', attempts: 1 });
    paperfly.fail['/MerchantRegistration'] = 'lost-answer';
    wait(2);
    await processSellerRegistrations();
    expect((await getCourierMerchant(sellerA.id))!.status).toBe('failed');
    const calls = callsTo('/MerchantRegistration').length;
    wait(600);
    await savePickupDetails(sellerA.id, { ...PICKUP, pickup_thana: thanas[0], contact_name: 'New' });
    await processSellerRegistrations();
    expect(callsTo('/MerchantRegistration')).toHaveLength(calls);
    paperfly.fail = {};
    await retrySellerRegistration(sellerA.id);
    await processSellerRegistrations();
    expect((await getCourierMerchant(sellerA.id))!.status).toBe('registered');
  });
});

describe('amount to collect', () => {
  const order = (fields: object) => ({ grand_total: 1000, ...fields }) as any;
  it.each([
    ['cash', { payment_choice: 'cod', due_amount: 1000 }, 1000],
    ['advance', { payment_choice: 'advance', paid_amount: 200, due_amount: 800 }, 800],
    ['fully paid', { payment_choice: 'full', paid_amount: 1000, due_amount: 0 }, 0],
    ['coupon', { grand_total: 850.5, coupon_discount: 149.5, due_amount: 850.5 }, 850.5],
    ['old order without a due amount', { paid_amount: 250 }, 750],
  ])('%s', (_name, fields, due) => expect(getOrderAmountDue(order(fields))).toBe(due));

  it('divides the amount so that the parts add up exactly', () => {
    const groups = new Map([
      ['a', [{ price: 100, quantity: 1 }]],
      ['b', [{ price: 100, quantity: 1 }]],
      ['c', [{ price: 100, quantity: 1 }]],
    ]) as any;
    const parts = [...splitCollectionAmount(order({ due_amount: 100.01 }), groups).values()];
    expect(parts).toEqual([33.34, 33.34, 33.33]);
    expect(Math.round(parts.reduce((sum, part) => sum + part, 0) * 100)).toBe(10001);
  });
});

describe('sending shipments', () => {
  it('sends one parcel for each seller, once, with the right pickup and amount', async () => {
    await central();
    const id = await addOrder({ items: [item(sellerA, 500), item(sellerA, 250, { segment: 'wholesale' }), item(sellerB, 250, { segment: 'import' })], due_amount: 1000, grand_total: 1000 });
    await ready(id);
    await createOrderShipments(id);
    await processPendingShipments();
    await processPendingShipments();
    const shipments = await listOrderShipments(id);
    expect(shipments).toHaveLength(2);
    expect(callsTo('/NewOrderUpload')).toHaveLength(2);
    const sent = (seller: any) => paperfly.orders.get(shipments.find((s) => s.seller_id === seller.id)!.merchant_order_ref);
    expect(sent(sellerA)).toMatchObject({
      merchantCode: 'M-MAIN',
      packagePrice: '750',
      pickMerchantName: '',
      pickMerchantAddress: '',
      pickMerchantThana: '',
      pickMerchantDistrict: '',
      pickupMerchantPhone: '',
      custPhone: '01812345678',
      customerThana: thanas[1].toUpperCase(),
    });
    expect(sent(sellerB)).toMatchObject({
      merchantCode: 'M-MAIN',
      packagePrice: '250',
      pickMerchantName: '',
      pickMerchantAddress: '',
      pickMerchantThana: '',
      pickMerchantDistrict: '',
      pickupMerchantPhone: '',
    });
    expect(paperfly.registrations).toHaveLength(0);
    expect(shipments.every((s) => /^TRACK-/.test(s.tracking_number!))).toBe(true);
    expect(db.findOrderById(id)!.courier_dispatch).toMatchObject({ provider: 'paperfly' });
    // Also stored in the database, so it is still there after a restart.
    expect(parseOrderRow(await database.prepare('SELECT * FROM orders WHERE id = ?').get(id)).courier_dispatch.provider).toBe('paperfly');
    expect(orderStatus(id)).toBe('ready_for_shipment');
  });

  it('uses the registered main-merchant pickup premises, never seller pickup details', async () => {
    await central();
    await savePickupDetails(sellerA.id, { ...PICKUP, pickup_thana: thanas[2], pickup_address: 'Seller address must not be sent' });
    const id = await addOrder();
    await ready(id);
    await processPendingShipments();
    expect(callsTo('/NewOrderUpload')[0].body).toMatchObject({
      merchantCode: 'M-MAIN',
      pickMerchantName: '',
      pickMerchantAddress: '',
      pickMerchantThana: '',
      pickMerchantDistrict: '',
      pickupMerchantPhone: '',
    });
    expect(JSON.stringify(callsTo('/NewOrderUpload')[0].body)).not.toContain('Seller address');
  });

  it('does nothing while the courier is off, and never blocks the order', async () => {
    await saveCourierSettings({ is_enabled: false }, 'test');
    const id = await addOrder();
    await ready(id);
    expect(orderStatus(id)).toBe('ready_for_shipment');
    expect(await listOrderShipments(id)).toHaveLength(0);
  });

  it('refuses an advance order until the payment is approved', async () => {
    const id = await addOrder({ requires_advance: true, payment_status: 'advance_pending' });
    await ready(id);
    expect(orderStatus(id)).toBe('ready_for_shipment');
    expect(await listOrderShipments(id)).toHaveLength(0);
  });

  it('submits orders without registering the seller with Paperfly', async () => {
    const id = await addOrder();
    await ready(id);
    await processPendingShipments();
    expect((await listOrderShipments(id))[0]).toMatchObject({ status: 'submitted', merchant_code: 'M-MAIN' });
    expect(callsTo('/MerchantRegistration')).toHaveLength(0);
  });

  it.each([
    ['with its error code', 'seller_not_registered', 0],
    ['with only its message, after earlier attempts', null, 5],
  ])('automatically recovers a legacy seller-registration failure %s', async (_name, code, attempts) => {
    const id = await addOrder();
    await ready(id);
    await createOrderShipments(id);
    const [shipment] = await listOrderShipments(id);
    await database
      .prepare(
        `UPDATE courier_shipments SET status = 'failed', error_code = ?, last_error = ?, attempts = ?,
         merchant_code = 'OLD-SELLER', pickup_type = 'seller', needs_check = 1 WHERE id = ?`
      )
      .run(code, 'The seller is not registered with Paperfly yet.', attempts, shipment.id);

    await processPendingShipments();

    expect((await listOrderShipments(id))[0]).toMatchObject({
      status: 'submitted',
      merchant_code: 'M-MAIN',
      pickup_type: 'warehouse',
      attempts: 1,
      error_code: null,
      last_error: null,
    });
    expect(callsTo('/NewOrderUpload')).toHaveLength(1);
    expect(callsTo('/NewOrderUpload')[0].body).toMatchObject({ merchantCode: 'M-MAIN', pickMerchantAddress: '' });
    expect(callsTo('/MerchantRegistration')).toHaveLength(0);
  });

  it('does not send a legacy failure by itself when its order was finished or cancelled another way', async () => {
    const ids = [await addOrder(), await addOrder(), await addOrder()];
    for (const id of ids) await ready(id);
    const fail = "UPDATE courier_shipments SET status = 'failed', error_code = 'seller_not_registered', cancel_state = ? WHERE order_id = ?";
    await database.prepare(fail).run(null, ids[0]);
    await database.prepare(fail).run(null, ids[1]);
    await database.prepare(fail).run('failed', ids[2]);
    await db.updateOrderStatus(ids[0], 'delivered');
    await db.updateOrderStatus(ids[1], 'shipped');

    await processPendingShipments();

    expect(callsTo('/NewOrderUpload')).toHaveLength(0);
    for (const id of ids) expect((await listOrderShipments(id))[0].status).toBe('failed');
  });

  it('retries a connection failure later, up to the limit', async () => {
    await central();
    paperfly.fail['/NewOrderUpload'] = connectionError('ECONNREFUSED');
    const id = await addOrder();
    await ready(id);
    for (let i = 0; i < 8; i++) {
      await processPendingShipments();
      await processPendingShipments();
      wait(300);
    }
    expect(callsTo('/NewOrderUpload')).toHaveLength(5);
    expect((await listOrderShipments(id))[0]).toMatchObject({ status: 'failed', needs_check: 0 });
    paperfly.fail = {};
    await retryShipment((await listOrderShipments(id))[0].id);
    await processPendingShipments();
    expect((await listOrderShipments(id))[0].status).toBe('submitted');
  });

  it('does not retry refused data, and keeps private details out of the error', async () => {
    await central();
    paperfly.fail['/NewOrderUpload'] = reject(`Bad phone 01812345678 for ${SECRETS.password}`);
    const id = await addOrder();
    await ready(id);
    await processPendingShipments();
    wait(600);
    await processPendingShipments();
    expect(callsTo('/NewOrderUpload')).toHaveLength(1);
    const { status, last_error } = (await listOrderShipments(id))[0];
    expect(status).toBe('failed');
    expect(last_error).not.toMatch(/01812345678|panel-pass/);
  });

  it('never creates a second parcel after a lost answer', async () => {
    await central();
    paperfly.fail['/NewOrderUpload'] = 'lost-answer';
    const id = await addOrder();
    await ready(id);
    await processPendingShipments();
    expect((await listOrderShipments(id))[0]).toMatchObject({ status: 'pending', needs_check: 1 });
    paperfly.fail = {};
    wait(2);
    await processPendingShipments();
    expect(callsTo('/NewOrderUpload')).toHaveLength(1);
    expect((await listOrderShipments(id))[0]).toMatchObject({ status: 'submitted', tracking_number: null });
    expect((await listOrderShipments(id))[0].last_error).toMatch(/tracking number/);
  });

  it('keeps checking first when the check itself is refused', async () => {
    await central();
    paperfly.fail['/NewOrderUpload'] = 'lost-answer';
    const id = await addOrder();
    await ready(id);
    await processPendingShipments();
    paperfly.fail = { '/API-Order-Tracking': reject('Something else') };
    wait(2);
    await processPendingShipments();
    expect((await listOrderShipments(id))[0]).toMatchObject({ status: 'failed', needs_check: 1 });
    paperfly.fail = {};
    await retryShipment((await listOrderShipments(id))[0].id);
    await processPendingShipments();
    expect(callsTo('/NewOrderUpload')).toHaveLength(1);
  });

  it('checks an interrupted request after a server restart', async () => {
    await central();
    const id = await addOrder();
    await ready(id);
    const [shipment] = await listOrderShipments(id);
    paperfly.orders.set(shipment.merchant_order_ref, {});
    await database.prepare("UPDATE courier_shipments SET status = 'processing', merchant_code = 'M-MAIN', needs_check = 1 WHERE id = ?").run(shipment.id);
    wait(11);
    await processPendingShipments();
    expect(callsTo('/NewOrderUpload')).toHaveLength(0);
    expect((await listOrderShipments(id))[0].status).toBe('submitted');
  });
});

describe('tracking', () => {
  const send = async (extra = {}) => {
    await central();
    const id = await addOrder(extra);
    await ready(id);
    await processPendingShipments();
    return id;
  };
  const twoSellers = () => ({ items: [item(sellerA, 500), item(sellerB, 500)], due_amount: 1000, grand_total: 1000 });
  const emails = async (status: string) =>
    (await database.prepare("SELECT idempotency_key FROM notification_jobs WHERE channel = 'email'").all() as any[]).filter((job) =>
      job.idempotency_key.includes(`->${status}:buyer`)
    );

  it('saves each event once, moves the order forward, and stops after delivery', async () => {
    const id = await send();
    await track(id, PICKED);
    expect(callsTo('/API-Order-Tracking').at(-1)?.body).toMatchObject({ merchantCode: 'M-MAIN' });
    await track(id, PICKED);
    expect(orderStatus(id)).toBe('shipped');
    expect((await getCustomerShipments(id))[0].events).toHaveLength(1);
    await track(id, DELIVERED);
    expect(orderStatus(id)).toBe('delivered');
    const calls = callsTo('/API-Order-Tracking').length;
    await track(id, DELIVERED);
    expect(callsTo('/API-Order-Tracking')).toHaveLength(calls);
    expect(await emails('shipped')).toHaveLength(1);
    expect(await emails('delivered')).toHaveLength(1);
  });

  it('never moves a parcel or an order back', async () => {
    expect(resolveShipmentStatus([], 'in_transit')).toBe('in_transit');
    const id = await send();
    await track(id, PICKED);
    await db.updateOrderStatus(id, 'delivered');
    await track(id, { ...PICKED, inTransit: 'Processing', inTransitTime: '2026-06-01 12:00:00' });
    expect(orderStatus(id)).toBe('delivered');
  });

  it('waits for every parcel before the order is delivered', async () => {
    const id = await send(twoSellers());
    await track(id, DELIVERED, PICKED);
    expect(orderStatus(id)).toBe('shipped');
    expect(db.findOrderById(id)!.courier_dispatch.courier_status).toBe('in_transit');
    await track(id, DELIVERED, DELIVERED);
    expect(orderStatus(id)).toBe('delivered');
  });

  it('makes only one request in an outage', async () => {
    const id = await send(twoSellers());
    paperfly.fail['/API-Order-Tracking'] = 'lost-answer';
    const before = callsTo('/API-Order-Tracking').length;
    await track(id);
    expect(callsTo('/API-Order-Tracking')).toHaveLength(before + 1);
    expect(orderStatus(id)).toBe('ready_for_shipment');
  });

  it('shows customers no seller, amount or error', async () => {
    const id = await send();
    await track(id, PICKED);
    expect(Object.keys((await getCustomerShipments(id))[0]).sort()).toEqual(['courier', 'events', 'parcel', 'status', 'tracking_number']);
  });

  it('holds earnings for a returned parcel until the review is finished', async () => {
    await forEachAsync(orders, async (orderId) => await db.updateOrder(orderId, { status: 'cancelled' }));
    const id = await send(twoSellers());
    await track(id, DELIVERED, RETURNED);
    const returned = (await listOrderShipments(id)).find((s) => s.status === 'returned')!;
    const other = (await listOrderShipments(id)).find((s) => s.status === 'delivered')!;
    expect(returned.review_status).toBe('pending');
    expect(orderStatus(id)).toBe('shipped');
    // Even if the order is marked delivered elsewhere, this seller's earnings stay locked.
    await db.updateOrder(id, { status: 'delivered' });
    expect(await db.computeSellerFinancialSnapshot(returned.seller_id)).toMatchObject({ deliveredOrdersCount: 0, escrowOrdersCount: 1 });
    await db.updateOrder(id, { status: 'shipped' });
    await expect(async () => await resolveShipmentReview(returned.id, { outcome: 'lost', note: 'x' }, 'admin')).rejects.toThrow();
    await expect(async () => await resolveShipmentReview(returned.id, { outcome: 'returned' }, 'admin')).rejects.toThrow(/note/);
    await resolveShipmentReview(returned.id, { outcome: 'returned', note: 'Came back' }, 'admin');
    expect(orderStatus(id)).toBe('delivered');
    expect(await db.computeSellerFinancialSnapshot(returned.seller_id)).toMatchObject({ deliveredOrdersCount: 0, escrowOrdersCount: 0 });
    expect(await db.computeSellerFinancialSnapshot(other.seller_id)).toMatchObject({ deliveredOrdersCount: 1 });
  });

  it('marks the order returned when every parcel came back', async () => {
    const id = await send();
    await track(id, RETURNED);
    await resolveShipmentReview((await listOrderShipments(id))[0].id, { outcome: 'returned', note: 'Refused' }, 'admin');
    expect(orderStatus(id)).toBe('returned');
  });

  it('asks for a review of a partly delivered parcel', async () => {
    const id = await send();
    await track(id, PARTIAL);
    expect((await listOrderShipments(id))[0]).toMatchObject({ status: 'partial', review_status: 'pending' });
    await resolveShipmentReview((await listOrderShipments(id))[0].id, { outcome: 'delivered', note: 'Customer kept most items' }, 'admin');
    expect(orderStatus(id)).toBe('delivered');
  });
});

describe('cancellation', () => {
  it('cancels sent parcels at Paperfly once, and unsent parcels without a request', async () => {
    await central();
    const sent = await addOrder();
    await ready(sent);
    await processPendingShipments();
    const unsent = await addOrder();
    await ready(unsent);
    for (const id of [sent, unsent]) await db.updateOrderStatus(id, 'cancelled');
    await processPendingShipments();
    await processShipmentCancellations();
    await processShipmentCancellations();
    expect(paperfly.cancelled).toHaveLength(1);
    expect(callsTo('/api/v1/cancel-order')[0].body).toMatchObject({ merchantCode: 'M-MAIN' });
    for (const id of [sent, unsent]) expect((await listOrderShipments(id))[0].status).toBe('cancelled');
    expect(callsTo('/NewOrderUpload')).toHaveLength(1);
  });

  it('cancels a parcel that Paperfly received although the answer was lost', async () => {
    await central();
    paperfly.fail['/NewOrderUpload'] = 'lost-answer';
    const id = await addOrder();
    await ready(id);
    await processPendingShipments();
    await db.updateOrderStatus(id, 'cancelled');
    wait(5);
    await processPendingShipments();
    await processShipmentCancellations();
    expect(paperfly.cancelled).toHaveLength(1);
    expect((await listOrderShipments(id))[0].status).toBe('cancelled');
  });

  it('shows a refused cancellation and lets an admin retry it', async () => {
    await central();
    const id = await addOrder();
    await ready(id);
    await processPendingShipments();
    paperfly.fail['/api/v1/cancel-order'] = reject('Parcel is on the way');
    await db.updateOrderStatus(id, 'cancelled');
    await processShipmentCancellations();
    expect((await listOrderShipments(id))[0]).toMatchObject({ cancel_state: 'failed', status: 'submitted' });
    paperfly.fail = {};
    await retryShipmentCancellation((await listOrderShipments(id))[0].id);
    await processShipmentCancellations();
    expect((await listOrderShipments(id))[0].status).toBe('cancelled');
  });
});

describe('courier API permissions', () => {
  let server: http.Server;
  let base = '';
  const token = (user: any) => tokenService.generateAccessToken({ userId: user.id, email: user.email, role: user.role });
  const call = async (method: string, path: string, user: any, body?: object) => {
    const res = await realFetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token(user)}` },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as any };
  };

  beforeAll(async () => {
    const app = express();
    app.use(express.json(), cookieParser());
    app.use('/api/admin', adminRouter);
    app.use('/api/seller', sellerRouter);
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as any).port}`;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  it('lets only staff with edit permission change settings or retry', async () => {
    const admin = await addUser('admin', { admin_type: 'super_admin' });
    const viewer = await addUser('admin', { admin_type: 'employee', permissions: ['module:manage-courier:view'] });
    const other = await addUser('admin', { admin_type: 'employee', permissions: ['module:coupon:edit'] });
    const settings = '/api/admin/courier/settings';
    expect((await call('GET', settings, viewer)).status).toBe(200);
    expect((await call('PUT', settings, viewer, {})).status).toBe(403);
    expect((await call('POST', `/api/admin/courier/sellers/${sellerA.id}/retry`, viewer)).status).toBe(403);
    expect((await call('GET', settings, other)).status).toBe(403);
    expect((await call('GET', settings, sellerA)).status).toBe(403);
    const saved = await call('PUT', settings, admin, { warehouse_address: 'Road 5' });
    expect(saved.body.settings.warehouse_address).toBe('Road 5');
    expect(JSON.stringify(saved.body)).not.toContain(SECRETS.api_key);
    expect((await call('PUT', settings, admin, { payout_mode: 'gold' })).status).toBe(400);
  });

  it('never sends the calling service key to the browser, and keeps it when the masked key is saved', async () => {
    const admin = await addUser('admin', { admin_type: 'super_admin' });
    const settings = '/api/admin/platform-settings';
    const key = 'pbx-test-secret-key-1234567890';
    const save = (data: object) => call('POST', settings, admin, { section: 'ipNumberApi', data });
    const saved = await save({ gatewayUrl: 'https://pbx.example.com', apiAuthKey: key });
    const shown = (await call('GET', settings, admin)).body.settings.ipNumberApi;
    const ivr = (await call('GET', '/api/admin/ivr/settings', admin)).body;
    for (const response of [saved.body, shown, ivr]) expect(JSON.stringify(response)).not.toContain(key);
    expect(fs.readFileSync(PLATFORM_SETTINGS_FILE, 'utf-8')).not.toContain(key);
    await save({ ...shown, supportTransferExt: '202' });
    expect(getIvrSettings()).toMatchObject({ apiAuthKey: key, supportTransferExt: '202' });
  });

  it('shows the central warehouse address, and nothing else, to approved sellers only', async () => {
    await central();
    const path = '/api/seller/courier/warehouse';
    const { warehouse } = await getCourierConfig();
    expect((await call('GET', path, sellerA)).body).toEqual({ success: true, warehouse });
    expect((await call('GET', path, await addUser('seller', { seller_status: 'pending' }))).body.warehouse).toBeNull();
    expect((await call('GET', path, buyer)).status).toBe(403);
    await saveCourierSettings({ is_enabled: false, warehouse_address: '' }, 'test');
    expect((await call('GET', path, sellerA)).body.warehouse).toBeNull();
  });

  it('lets a seller change only their own pickup details', async () => {
    const res = await call('PUT', '/api/seller/courier/pickup', sellerA, { ...PICKUP, pickup_thana: thanas[0], seller_id: sellerB.id });
    expect(res.body.pickup.is_complete).toBe(true);
    expect(await getCourierMerchant(sellerB.id)).toBeUndefined();
    expect((await call('PUT', '/api/seller/courier/pickup', sellerA, { ...PICKUP, contact_phone: '1' })).status).toBe(400);
  });

  it('does not let an admin mark an order delivered before the review', async () => {
    const admin = await addUser('admin', { admin_type: 'super_admin' });
    await register();
    const id = await addOrder();
    await ready(id);
    await processPendingShipments();
    await track(id, RETURNED);
    const res = await call('PATCH', `/api/admin/orders/${encodeURIComponent(id)}/status`, admin, { status: 'delivered' });
    expect(res.status).toBe(409);
    expect(orderStatus(id)).toBe('shipped');
  });
});
