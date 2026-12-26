/**
 * Runs the live test steps of issues #50 (Paperfly) and #56 (MiMSMS) through the app's own API,
 * over real HTTP, against sandbox servers that follow the providers' documents.
 */
import http from 'node:http';
import cookieParser from 'cookie-parser';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.INTEGRATION_SANDBOX = 'true';
});

import { initializeDatabase, database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import { invalidateCommunicationSettingsCache } from '../../app/Services/communicationSettingsService';
import { runCourierWork, getCustomerShipments, listOrderShipments } from '../../app/Services/courier/courierShipmentService';
import { getCourierMerchant } from '../../app/Services/courier/courierMerchantService';
import { processSmsDeliveryReports } from '../../app/Services/mimsmsService';
import { notificationQueueService } from '../../app/Services/notificationQueueService';
import { tokenService } from '../../app/Services/tokenService';
import { adminRouter } from '../../routes/adminRoutes';
import { authRouter } from '../../routes/authRoutes';
import { sellerRouter } from '../../routes/sellerRoutes';
import { MIMSMS_SANDBOX_LOGIN, MimsmsSandbox } from '../sandbox/mimsmsSandbox';
import {
  PAPERFLY_SANDBOX_AREAS,
  PAPERFLY_SANDBOX_LOGIN,
  PAPERFLY_SANDBOX_MERCHANT,
  PaperflySandbox,
} from '../sandbox/paperflySandbox';

const paperfly = new PaperflySandbox();
const mimsms = new MimsmsSandbox();
const PASSWORD = 'Sandbox@2026#Pass';
let server: http.Server;
let base = '';
let admin: any;
let count = 0;

const addUser = async (role: string, extra = {}) =>
  await db.createUser({
    name: `Sandbox ${role}`,
    email: `sandbox_${role}_${++count}@example.test`,
    password_hash: 'test-only-hash',
    role,
    is_verified: true,
    two_factor_enabled: false,
    ...extra,
  } as any);
const bearer = (user: any) => `Bearer ${tokenService.generateAccessToken({ userId: user.id, email: user.email, role: user.role })}`;
const api = async (method: string, path: string, body?: object, user?: any) => {
  const res = await fetch(`${base}/api${path}`, {
    method,
    // Any bearer value is accepted instead of a CSRF cookie on the public sign-up routes.
    headers: { 'Content-Type': 'application/json', Authorization: user ? bearer(user) : 'Bearer none' },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as any };
};
const asAdmin = (method: string, path: string, body?: object) => api(method, `/admin${path}`, body, admin);
const wait = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000);

beforeAll(async () => {
  await initializeDatabase();
  await Promise.all([paperfly.start(), mimsms.start()]);
  admin = await addUser('admin', { admin_type: 'super_admin' });
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/seller', sellerRouter);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(async () => {
  await Promise.all([paperfly.stop(), mimsms.stop(), new Promise((resolve) => server.close(resolve))]);
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
  paperfly.reset();
  mimsms.reset();
});
afterEach(() => vi.useRealTimers());

describe('MiMSMS sandbox (issue #56)', () => {
  const settings = (extra = {}) =>
    asAdmin('PUT', '/communication/sms', {
      sms_enabled: true,
      sms_provider: 'mimsms',
      sms_api_url: `${mimsms.url}/api/V2/SMS`,
      sms_api_key: MIMSMS_SANDBOX_LOGIN.api_key,
      sms_username: MIMSMS_SANDBOX_LOGIN.username,
      sms_sender_id: MIMSMS_SANDBOX_LOGIN.sender_id,
      ...extra,
    });
  const logs = async () => (await asAdmin('GET', '/communication/logs?channel=sms&limit=50')).body.logs as any[];
  const customer = () => {
    const number = String(10000000 + ++count);
    return { phone: `017${number}`, to: `88017${number}`, email: `sandbox_customer_${count}@example.test` };
  };
  const register = ({ phone, email }: { phone: string; email: string }) =>
    api('POST', '/auth/register', { name: 'Sandbox Customer', email, phone, password: PASSWORD, confirmPassword: PASSWORD, role: 'buyer' });

  beforeEach(async () => {
    await database.exec('DELETE FROM communication_settings; DELETE FROM communication_logs; DELETE FROM sms_delivery_checks; DELETE FROM notification_jobs;');
    invalidateCommunicationSettingsCache();
    expect((await settings()).status).toBe(200);
  });

  it('sends the admin test SMS and shows a refused login honestly', async () => {
    expect((await asAdmin('POST', '/communication/sms/test', { testPhone: '01711000000' })).body).toMatchObject({ status: 'connected' });
    expect(mimsms.messages).toHaveLength(1);
    await settings({ sms_api_key: 'WRONGKEY12345678' });
    const failed = await asAdmin('POST', '/communication/sms/test', { testPhone: '01711000000' });
    expect(failed.status).toBe(400);
    expect(failed.body.error).toContain('401');
  });

  it('registers a customer with the OTP they receive, then resets the password with another', async () => {
    const person = customer();
    expect((await register(person)).body).toMatchObject({ requiresOtp: true });
    const code = mimsms.lastCodeFor(person.to)!;
    expect((await api('POST', '/auth/login', { email: person.email, password: PASSWORD })).status).toBe(403);
    const wrong = code === '111111' ? '222222' : '111111';
    expect((await api('POST', '/auth/register/verify-otp', { phone: person.phone, otp: wrong })).status).toBe(400);
    expect((await api('POST', '/auth/register/verify-otp', { phone: person.phone, otp: code })).status).toBe(200);
    expect((await api('POST', '/auth/login', { email: person.email, password: PASSWORD })).status).toBe(200);

    expect((await api('POST', '/auth/forgot-password/send-otp', { phone: person.phone })).status).toBe(200);
    const resetCode = mimsms.lastCodeFor(person.to)!;
    const verified = await api('POST', '/auth/forgot-password/verify-otp', { phone: person.phone, otp: resetCode });
    expect(verified.status).toBe(200);
    const newPassword = 'Changed@2026#Pass';
    const reset = await api('POST', '/auth/forgot-password/reset', {
      phone: person.phone,
      resetToken: verified.body.resetToken,
      password: newPassword,
      newPassword,
      confirmPassword: newPassword,
    });
    expect(reset.status).toBe(200);
    expect((await api('POST', '/auth/login', { email: person.email, password: newPassword })).status).toBe(200);
    expect((await api('POST', '/auth/login', { email: person.email, password: PASSWORD })).status).toBe(401);

    const saved = JSON.stringify(await logs());
    for (const secret of [code, resetCode, person.to, MIMSMS_SANDBOX_LOGIN.api_key]) expect(saved).not.toContain(secret);
  });

  it('keeps no account when the OTP cannot be sent, and lets the customer try again', async () => {
    const person = customer();
    mimsms.balance = 0;
    const failed = await register(person);
    expect(failed.status).toBe(503);
    expect(failed.body.error).not.toMatch(/mimsms|balance|402/i);
    expect(await db.findUserByEmail(person.email)).toBeUndefined();
    mimsms.balance = 10;
    expect((await register(person)).status).toBe(201);
  });

  it.each([
    ['Delivered', 'delivered'],
    ['Undelivered', 'undelivered'],
  ])('shows the delivery report "%s"', async (operatorStatus, status) => {
    await asAdmin('POST', '/communication/sms/test', { testPhone: '01711000000' });
    expect((await logs())[0].status).toBe('waiting');
    mimsms.deliver('8801711000000', operatorStatus);
    wait(6);
    await processSmsDeliveryReports();
    expect((await logs())[0].status).toBe(status);
  });

  it('shows the balance and warns admins once when it is low', async () => {
    expect((await asAdmin('POST', '/communication/sms/balance')).body.settings).toMatchObject({ sms_balance: 1000 });
    mimsms.balance = 5;
    const alerts = async () => (await db.findUserById(admin.id) as any).notifications.filter((n: any) => n.title === 'SMS balance is low').length;
    const before = await alerts();
    await asAdmin('POST', '/communication/sms/balance');
    await asAdmin('POST', '/communication/sms/balance');
    expect(await alerts()).toBe(before + 1);
  });

  it('does not text the customer about order status changes', async () => {
    await settings({ sms_order_updates_enabled: true });
    const buyer = await addUser('buyer');
    const order = await db.createOrder({
      id: `#AR${40000000 + ++count}`,
      buyer_id: buyer.id,
      buyer_name: 'Customer',
      buyer_phone: '01811000000',
      items: [],
      total_amount: 100,
      status: 'pending',
    } as any);
    await asAdmin('PATCH', `/orders/${encodeURIComponent(order.id)}/status`, { status: 'confirmed' });
    await notificationQueueService.processPendingJobs(20);
    expect(mimsms.messages).toHaveLength(0);
    expect(await database.prepare("SELECT * FROM notification_jobs WHERE channel = 'sms'").all()).toHaveLength(0);
  });
});

describe('Paperfly sandbox (issue #50)', () => {
  let seller: any;
  let buyer: any;
  const settings = (extra = {}) =>
    asAdmin('PUT', '/courier/settings', {
      ...PAPERFLY_SANDBOX_LOGIN,
      merchant_code: PAPERFLY_SANDBOX_MERCHANT,
      api_base_url: paperfly.url,
      payout_mode: 'beftn',
      payout_account_name: 'AR Market',
      payout_account_number: '1234567890',
      payout_bank_name: 'Test Bank',
      payout_bank_branch: 'Dhaka',
      is_enabled: true,
      ...extra,
    });
  const addPickup = () =>
    api(
      'PUT',
      '/seller/courier/pickup',
      {
        contact_name: 'Seller',
        contact_phone: '01712345678',
        pickup_address: 'Road 1',
        pickup_district: 'Dhaka',
        pickup_thana: 'Banani',
        product_nature: 'Clothes',
      },
      seller
    );
  const readyOrder = async () => {
    const order = await db.createOrder({
      id: `#AR${50000000 + ++count}`,
      buyer_id: buyer.id,
      buyer_name: 'Sandbox Customer',
      buyer_phone: '01812345678',
      buyer_address: 'House 2',
      buyer_district: 'Dhaka',
      buyer_thana: 'Dhanmondi',
      items: [{ product_id: 'p', title: 'Shirt', quantity: 1, price: 900, seller_id: seller.id }],
      total_amount: 1000,
      grand_total: 1000,
      due_amount: 1000,
      payment_choice: 'cod',
      status: 'packing',
    } as any);
    await asAdmin('PATCH', `/orders/${encodeURIComponent(order.id)}/status`, { status: 'ready_for_shipment' });
    await runCourierWork();
    return order.id as string;
  };
  const shipment = async (orderId: string) => (await listOrderShipments(orderId))[0];

  beforeEach(async () => {
    await database.exec(
      'DELETE FROM courier_shipment_events; DELETE FROM courier_shipments; DELETE FROM courier_merchants; DELETE FROM courier_settings; DELETE FROM courier_thana_map; DELETE FROM courier_areas;'
    );
    seller = await addUser('seller', { seller_status: 'approved', store_name: 'Sandbox Shop' });
    buyer = await addUser('buyer');
    expect((await settings()).status).toBe(200);
    await asAdmin('POST', '/courier/thanas/import', { text: PAPERFLY_SANDBOX_AREAS.map((a) => `${a.district},${a.thana}`).join('\n') });
  });

  it('tells a good login from a refused one', async () => {
    expect((await asAdmin('POST', '/courier/settings/test')).body.result.success).toBe(true);
    await settings({ password: 'wrong-password' });
    expect((await asAdmin('POST', '/courier/settings/test')).body.result).toMatchObject({ success: false });
  });

  it('registers a seller, then sends, tracks and delivers an order', async () => {
    expect((await addPickup()).status).toBe(200);
    await runCourierWork();
    const code = (await getCourierMerchant(seller.id))!.merchant_code!;
    expect(paperfly.merchants.has(code)).toBe(true);

    const id = await readyOrder();
    const sent = await shipment(id);
    const order = paperfly.orders.get(sent.merchant_order_ref)!;
    expect(sent).toMatchObject({ status: 'submitted', tracking_number: order.tracking });
    expect(order.request).toMatchObject({ merchantCode: code, packagePrice: '1000', customerThana: 'Dhanmondi', custPhone: '01812345678' });

    paperfly.progress(sent.merchant_order_ref, 'picked');
    expect((await asAdmin('POST', `/courier/shipments/${sent.id}/check`)).status).toBe(200);
    expect(db.findOrderById(id)!.status).toBe('shipped');
    expect((await getCustomerShipments(id))[0]).toMatchObject({ tracking_number: order.tracking, events: [{ type: 'picked' }] });

    paperfly.progress(sent.merchant_order_ref, 'delivered', '2026-06-02 10:00:00');
    wait(31);
    await runCourierWork();
    expect(db.findOrderById(id)!.status).toBe('delivered');
    expect((await asAdmin('POST', `/courier/shipments/${sent.id}/check`)).status).toBe(400);
  });

  it('cancels an order at the courier', async () => {
    await addPickup();
    await runCourierWork();
    const id = await readyOrder();
    await asAdmin('PATCH', `/orders/${encodeURIComponent(id)}/status`, { status: 'cancelled' });
    await runCourierWork();
    expect((await shipment(id)).status).toBe('cancelled');
    expect(paperfly.orders.get((await shipment(id)).merchant_order_ref)!.cancelled).toBe(true);
  });

  it('continues after an admin enters a merchant code that was not returned', async () => {
    paperfly.returnsMerchantCode = false;
    await addPickup();
    await runCourierWork();
    expect((await getCourierMerchant(seller.id))!.status).toBe('needs_code');
    const id = await readyOrder();
    expect((await shipment(id)).status).toBe('failed');
    const [code] = [...paperfly.merchants.keys()];
    expect((await asAdmin('PUT', `/courier/sellers/${seller.id}/merchant-code`, { merchant_code: code })).status).toBe(200);
    await runCourierWork();
    expect((await shipment(id)).status).toBe('submitted');
  });

  it('creates one parcel when the connection drops after Paperfly accepted it', async () => {
    await addPickup();
    await runCourierWork();
    paperfly.failNext('/NewOrderUpload', 'drop');
    const id = await readyOrder();
    expect(await shipment(id)).toMatchObject({ status: 'pending', needs_check: 1 });
    wait(2);
    await runCourierWork();
    expect((await shipment(id)).status).toBe('submitted');
    expect(paperfly.orders.size).toBe(1);
    expect(paperfly.requests.filter((request) => request.path === '/NewOrderUpload')).toHaveLength(1);
  });

  it('retries after an outage', async () => {
    await addPickup();
    await runCourierWork();
    paperfly.failNext('/NewOrderUpload', { status: 503, body: 'maintenance' });
    const id = await readyOrder();
    wait(2);
    await runCourierWork();
    expect((await shipment(id)).status).toBe('submitted');
  });
});
