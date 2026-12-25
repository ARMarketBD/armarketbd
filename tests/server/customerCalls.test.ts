import { forEachAsync } from '../../app/Support/asyncCollections';
import fs from 'node:fs';
import http from 'node:http';
import cookieParser from 'cookie-parser';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase, parseOrderRow, database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import { listCalls } from '../../app/Services/callLogService';
import {
  dispatchOutboundIvrCall,
  getIvrSettings,
  getLiveCallMonitor,
  handleIvrCallback,
  runIvrRetryCron,
  saveIvrSettings,
  triggerTestCall,
} from '../../app/Services/ivrService';
import { tokenService } from '../../app/Services/tokenService';
import { PLATFORM_SETTINGS_FILE } from '../../config/paths';
import { adminRouter } from '../../routes/adminRoutes';
import { ivrWebhookRouter } from '../../routes/ivrWebhookRoutes';

const KEY = 'calling-test-key-1234567890';
const SECRET = 'test-only-webhook-secret-0123456789abcdef';
const realFetch = globalThis.fetch;
const provider = vi.fn();
let accept: () => Promise<Response>;
const users: string[] = [];
const created: string[] = [];
let buyer: any;

const addUser = async (role: string, extra = {}) => {
  const user = await db.createUser({
    name: role,
    email: `calls_${role}_${users.length}_${Date.now()}@example.test`,
    password_hash: 'test-only-hash',
    role,
    is_verified: true,
    two_factor_enabled: false,
    ...extra,
  } as any);
  users.push(user.id);
  return user;
};
const addOrder = async (extra = {}) => {
  const order = await db.createOrder({
    id: `#AR${20000000 + created.length}`,
    buyer_id: buyer.id,
    buyer_name: 'Customer Name',
    buyer_phone: '01812345678',
    items: [{ product_id: 'p', title: 'Shirt', quantity: 1, price: 500, seller_id: 's' }],
    total_amount: 500,
    status: 'pending',
    ...extra,
  } as any);
  created.push(order.id);
  return order.id;
};
const order = (id: string) => db.findOrderById(id)!;
const calls = async () => (await listCalls({})).calls;
const wait = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000);
const call = async (id: string) => (await dispatchOutboundIvrCall(id, { initiatedBy: 'staff@example.test' })) as any;

beforeAll(async () => {
  await initializeDatabase();
  buyer = await addUser('buyer');
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T00:00:00Z') });
  await database.exec('DELETE FROM call_events; DELETE FROM call_logs;');
  await forEachAsync(created, async (id) => await db.updateOrder(id, { status: 'cancelled' }));
  saveIvrSettings({ gatewayUrl: 'https://calls.example.com/v1', apiAuthKey: KEY, autoRetryPolicy: true, maxRetries: 2, retryInterval: 15 });
  let number = 0;
  accept = async () => new Response(JSON.stringify({ call_id: `P${++number}` }));
  provider.mockReset().mockImplementation(() => accept());
  vi.stubGlobal('fetch', provider);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
afterAll(async () => await forEachAsync(users, async (id) => await db.deleteUser(id)));

describe('placing a call', () => {
  it('calls the customer of the order and saves the call without the full number', async () => {
    const id = await addOrder();
    const result = await call(id);
    expect(result.success).toBe(true);
    const [url, options] = provider.mock.calls[0];
    expect(url).toBe('https://calls.example.com/v1/calls/dispatch');
    expect(options.headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(options.body)).toMatchObject({ call_id: result.callId, order_id: id, customer_phone: '+8801812345678' });
    expect((await calls())[0]).toMatchObject({ status: 'initiated', order_id: id, provider_call_id: 'P1', initiated_by: 'staff@example.test' });
    expect(JSON.stringify(await database.prepare('SELECT * FROM call_logs').all())).not.toMatch(/1812345678/);
    expect(order(id)).toMatchObject({ ivr_status: 'calling', ivr_attempts: 1 });
  });

  it('places one call when staff click twice', async () => {
    const id = await addOrder();
    const results = await Promise.all([call(id), call(id)]);
    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['cannot be reached', () => Promise.reject(Object.assign(new TypeError('x'), { cause: { code: 'ECONNREFUSED' } })), 'failed'],
    ['refuses', async () => new Response(JSON.stringify({ error: `Bad ${KEY} 01812345678` }), { status: 400 }), 'failed'],
    ['refuses with HTTP 200', async () => new Response(JSON.stringify({ success: false, message: 'No credit' })), 'failed'],
    ['does not answer', () => Promise.reject(new DOMException('timeout', 'TimeoutError')), 'unknown'],
    ['has a server error', async () => new Response('oops', { status: 502 }), 'unknown'],
  ])('reports the failure when the provider %s', async (_name, answer, status) => {
    accept = answer as any;
    const id = await addOrder();
    const result = await call(id);
    expect(result.success).toBe(false);
    expect(result.error).not.toMatch(/calling-test-key|01812345678/);
    expect((await calls())[0].status).toBe(status);
    expect(order(id).ivr_attempts || 0).toBe(0);
  });

  it('makes no request without a provider, a valid number, or an order that needs a call', async () => {
    for (const extra of [{ status: 'confirmed' }, { status: 'shipped' }, { buyer_phone: '123' }, { requires_advance: true, payment_status: 'advance_pending' }]) {
      expect((await call(await addOrder(extra))).success).toBe(false);
    }
    expect((await call('#MISSING')).success).toBe(false);
    saveIvrSettings({ gatewayUrl: '' });
    expect((await call(await addOrder())).error).toMatch(/provider/);
    expect(provider).not.toHaveBeenCalled();
  });

  it('never shows a call that was not made', async () => {
    const id = await addOrder();
    const shown = (await getLiveCallMonitor()).activeCalls.find((item) => item.orderId === id)!;
    expect(shown).toMatchObject({ callStatus: null, attempts: 0 });
    expect(order(id).ivr_attempts || 0).toBe(0);
    expect(await calls()).toHaveLength(0);
  });

  it('keeps test calls away from orders', async () => {
    expect((await triggerTestCall('01712345678')).success).toBe(true);
    expect((await handleIvrCallback({ call_id: 'P1', digits: '2' })).success).toBe(true);
    expect((await calls())[0]).toMatchObject({ purpose: 'test', order_id: null });
  });
});

describe('call events', () => {
  it.each([
    ['1', 'confirmed'],
    ['2', 'cancelled'],
  ])('key %s makes the order %s, once', async (digits, status) => {
    const id = await addOrder();
    await call(id);
    const notify = vi.spyOn(db, 'notifyAdmins');
    await handleIvrCallback({ call_id: 'P1', event: 'dtmf_keypress', digits });
    expect((await handleIvrCallback({ call_id: 'P1', event: 'dtmf_keypress', digits })).ignored).toBe(true);
    await handleIvrCallback({ call_id: 'P1', call_status: 'completed', duration_seconds: 21 });
    expect(order(id).status).toBe(status);
    expect(notify).toHaveBeenCalledTimes(1);
    expect((await calls())[0]).toMatchObject({ status: 'completed', digits, duration_seconds: 21 });
    notify.mockRestore();
  });

  it('cannot cancel an order that staff already sent', async () => {
    const id = await addOrder();
    await call(id);
    await db.updateOrder(id, { status: 'packing' });
    await handleIvrCallback({ call_id: 'P1', digits: '2' });
    expect(order(id).status).toBe('packing');
  });

  it('ignores the order number in the event, and refuses unknown calls', async () => {
    const [first, second] = [await addOrder(), await addOrder()];
    await call(first);
    await handleIvrCallback({ call_id: 'P1', order_id: second, digits: '2' } as any);
    expect(order(first).status).toBe('cancelled');
    expect(order(second).status).toBe('pending');
    expect((await handleIvrCallback({ call_id: 'nope', digits: '1' })).status).toBe(404);
    expect((await handleIvrCallback({ call_id: 'P1', event: 'strange' })).status).toBe(400);
  });

  it('never moves a finished call back', async () => {
    await call(await addOrder());
    await handleIvrCallback({ call_id: 'P1', call_status: 'busy' });
    await handleIvrCallback({ call_id: 'P1', call_status: 'ringing' });
    expect((await calls())[0].status).toBe('busy');
  });

  it('handles an event again if it failed the first time', async () => {
    const id = await addOrder();
    await call(id);
    const update = vi.spyOn(db, 'updateOrder').mockImplementationOnce(() => {
      throw new Error('busy');
    });
    await expect(async () => await handleIvrCallback({ call_id: 'P1', digits: '1' })).rejects.toThrow();
    update.mockRestore();
    await handleIvrCallback({ call_id: 'P1', digits: '1' });
    expect(order(id).status).toBe('confirmed');
  });

  it('saves a call that a customer started', async () => {
    await handleIvrCallback({ call_id: 'IN1', direction: 'inbound', phone: '01912345678', call_status: 'ringing' });
    await handleIvrCallback({ call_id: 'IN1', direction: 'inbound', phone: '01912345678', call_status: 'completed' });
    expect(await calls()).toHaveLength(1);
    expect((await calls())[0]).toMatchObject({ direction: 'inbound', status: 'completed', order_id: null });
  });
});

describe('automatic retries', () => {
  it('calls again after the wait, then asks staff to review', async () => {
    const id = await addOrder();
    await call(id);
    await handleIvrCallback({ call_id: 'P1', call_status: 'no_answer' });
    expect(order(id).ivr_status).toBe('unanswered');
    await runIvrRetryCron();
    expect(provider).toHaveBeenCalledTimes(1);
    wait(16);
    await runIvrRetryCron();
    await runIvrRetryCron();
    expect(provider).toHaveBeenCalledTimes(2);
    expect((await calls())[0].purpose).toBe('retry');
    await handleIvrCallback({ call_id: 'P2', call_status: 'completed' });
    expect(order(id).status).toBe('manual_review_needed');
    wait(60);
    await runIvrRetryCron();
    expect(provider).toHaveBeenCalledTimes(2);
  });

  it('never dials an order that staff handle by phone, and never repeats an unclear call', async () => {
    const byHand = await addOrder();
    await db.updateOrder(byHand, { ivr_status: 'unanswered', ivr_next_retry: '2026-01-01T00:00:00Z' });
    accept = () => Promise.reject(new DOMException('timeout', 'TimeoutError'));
    await call(await addOrder());
    wait(120);
    await runIvrRetryCron();
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('closes a call that never gets a result, and accepts a late answer', async () => {
    const id = await addOrder();
    await call(id);
    wait(31);
    await runIvrRetryCron();
    expect((await calls())[0].status).toBe('unknown');
    expect(order(id).ivr_status).toBe('failed');
    await handleIvrCallback({ call_id: 'P1', digits: '1' });
    expect(order(id).status).toBe('confirmed');
  });

  it('keeps the call state in the database for a restart', async () => {
    const id = await addOrder();
    await call(id);
    await handleIvrCallback({ call_id: 'P1', call_status: 'busy' });
    const stored = parseOrderRow(await database.prepare('SELECT * FROM orders WHERE id = ?').get(id));
    expect(stored).toMatchObject({ ivr_status: 'busy', ivr_attempts: 1, ivr_next_retry: order(id).ivr_next_retry });
    expect(stored).not.toHaveProperty('call_state');
  });
});

describe('settings, webhook and permissions', () => {
  let server: http.Server;
  let base = '';
  beforeAll(async () => {
    const app = express();
    app.use(express.json(), cookieParser());
    app.use('/api/admin', adminRouter);
    app.use('/api/ivr', ivrWebhookRouter);
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as any).port}`;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));
  const request = async (method: string, path: string, headers: Record<string, string>, body?: object) => {
    const res = await realFetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json().catch(() => null)) as any };
  };
  const as = (user: any) => ({
    Authorization: `Bearer ${tokenService.generateAccessToken({ userId: user.id, email: user.email, role: user.role })}`,
  });

  it('accepts events only with the right secret', async () => {
    const id = await addOrder();
    await call(id);
    const send = (secret?: string) =>
      request('POST', '/api/ivr/callback', secret ? { 'X-IVR-Webhook-Secret': secret } : {}, { call_id: 'P1', digits: '1' });
    vi.stubEnv('IVR_WEBHOOK_SECRET', '');
    expect((await send(SECRET)).status).toBe(401);
    vi.stubEnv('IVR_WEBHOOK_SECRET', SECRET);
    expect((await send()).status).toBe(401);
    expect((await send(SECRET.replace('t', 'x'))).status).toBe(401);
    expect(order(id).status).toBe('pending');
    expect((await send(SECRET)).status).toBe(200);
    expect(order(id).status).toBe('confirmed');
  });

  it('lets only permitted staff call customers or see the history', async () => {
    const viewer = await addUser('admin', { admin_type: 'employee', permissions: ['module:confirmation-calls:view'] });
    const caller = await addUser('admin', { admin_type: 'employee', permissions: ['module:confirmation-calls:view', 'module:confirmation-calls:edit'] });
    const other = await addUser('admin', { admin_type: 'employee', permissions: ['module:coupon:edit'] });
    const id = await addOrder();
    const dial = (user: any) => request('POST', '/api/admin/ivr/dispatch-call', as(user), { order_id: id, phone: '01999999999' });
    expect((await dial(viewer)).status).toBe(403);
    expect((await dial(other)).status).toBe(403);
    expect((await dial(caller)).status).toBe(200);
    // The number comes from the order, never from the request.
    expect(JSON.parse(provider.mock.calls[0][1].body).customer_phone).toBe('+8801812345678');
    expect((await request('GET', '/api/admin/ivr/calls', as(viewer))).body.total).toBe(1);
    expect((await request('GET', '/api/admin/ivr/calls', as(other))).status).toBe(403);
    expect((await request('POST', '/api/admin/ivr/simulate-keypress', as(caller), { order_id: id, keypress: '2' })).status).toBe(404);
  });

  it('lets only calling staff change the provider key', async () => {
    const categories = await addUser('admin', { admin_type: 'employee', permissions: ['module:category:view', 'module:category:edit'] });
    const calling = await addUser('admin', { admin_type: 'employee', permissions: ['module:ip-number-api:view', 'module:ip-number-api:edit'] });
    const path = '/api/admin/platform-settings';
    const settings = { gatewayUrl: 'https://other.example.com', apiAuthKey: 'another-key-123456' };
    expect((await request('POST', path, as(categories), { section: 'ipNumberApi', data: settings })).status).toBe(403);
    expect((await request('POST', path, as(categories), { data: { ipNumberApi: settings } })).status).toBe(403);
    expect(getIvrSettings().apiAuthKey).toBe(KEY);
    const saved = await request('POST', path, as(calling), { section: 'ipNumberApi', data: settings });
    expect(saved.body.settings.ipNumberApi).toMatchObject({ gatewayUrl: settings.gatewayUrl, isConfigured: true });
    expect(JSON.stringify(saved.body)).not.toContain(settings.apiAuthKey);
    expect((await request('GET', path, as(calling))).status).toBe(200);
    const unsafe = await request('POST', path, as(calling), { section: 'ipNumberApi', data: { gatewayUrl: 'http://x.example.com' } });
    expect(unsafe.status).toBe(400);
  });

  it('does not let calling staff change other settings, or other staff change calling settings indirectly', async () => {
    const calling = await addUser('admin', { admin_type: 'employee', permissions: ['module:ip-number-api:edit'] });
    const categories = await addUser('admin', { admin_type: 'employee', permissions: ['module:category:edit'] });
    const path = '/api/admin/platform-settings';
    const advancePayment = { accountsInfo: { bkashNumber: '01999999999' } };
    const both = { ipNumberApi: { maxRetries: 2 }, advancePayment };
    expect((await request('POST', path, as(calling), { data: both })).status).toBe(403);
    expect((await request('POST', path, as(calling), { section: 'advancePayment', data: { ...advancePayment, ipNumberApi: {} } })).status).toBe(403);
    expect((await request('POST', path, as(categories), { section: ['ipNumberApi'], data: { gatewayUrl: 'https://evil.example.com' } })).status).toBe(403);
    expect((await request('POST', path, as(categories), { data: { ipNumberApi: null } })).status).toBe(403);
    expect((await request('POST', path, as(calling), { data: { ipNumberApi: { maxRetries: 2 } } })).status).toBe(200);
    expect(getIvrSettings()).toMatchObject({ gatewayUrl: 'https://calls.example.com/v1', apiAuthKey: KEY });
  });

  it('does not keep a refused key in the settings file', async () => {
    const owner = await addUser('admin', { admin_type: 'super_admin' });
    const path = '/api/admin/platform-settings';
    const refused = { gatewayUrl: 'http://x.example.com', apiAuthKey: 'refused-plain-key-123456' };
    expect((await request('POST', path, as(owner), { data: { ipNumberApi: refused } })).status).toBe(400);
    expect((await request('POST', path, as(owner), { section: 'seo', data: { keywords: 'test' } })).status).toBe(200);
    expect(fs.readFileSync(PLATFORM_SETTINGS_FILE, 'utf-8')).not.toContain(refused.apiAuthKey);
  });

  it('asks for the key again before sending it to another address', () => {
    expect(() => saveIvrSettings({ gatewayUrl: 'https://evil.example.com' })).toThrow(/key again/);
    saveIvrSettings({ gatewayUrl: '' });
    expect(() => saveIvrSettings({ gatewayUrl: 'https://evil.example.com', apiAuthKey: '••••7890' })).toThrow(/key again/);
    saveIvrSettings({ gatewayUrl: 'https://other.example.com', apiAuthKey: 'another-key-123456' });
    saveIvrSettings({ gatewayUrl: 'https://other.example.com/v2' });
    expect(getIvrSettings()).toMatchObject({ gatewayUrl: 'https://other.example.com/v2', apiAuthKey: 'another-key-123456' });
  });

  it('refuses an unsafe provider address and treats old example values as not set up', () => {
    for (const gatewayUrl of ['http://calls.example.com', 'https://169.254.169.254', 'not a url']) {
      expect(() => saveIvrSettings({ gatewayUrl })).toThrow();
    }
    expect(getIvrSettings().apiAuthKey).toBe(KEY);
    saveIvrSettings({ gatewayUrl: 'https://api.your-pbx-provider.com/v1', apiAuthKey: 'pbx_live_key_9938a8e104fbd73a8829' });
    expect(getIvrSettings()).toMatchObject({ gatewayUrl: '', apiAuthKey: '' });
  });
});
