import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase, database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import {
  getCommunicationSettingsMasked,
  invalidateCommunicationSettingsCache,
  saveSmsGatewaySettings,
} from '../../app/Services/communicationSettingsService';
import { processSmsDeliveryReports, readDeliveryResult, refreshSmsBalance } from '../../app/Services/mimsmsService';
import { dispatchOrderStatusNotifications } from '../../app/Services/notificationDispatchService';
import { notificationQueueService } from '../../app/Services/notificationQueueService';
import { smsService } from '../../app/Services/smsService';

const MINUTE = 60_000;
const fetchMock = vi.fn();
const answers: Record<string, unknown> = {};
const callsTo = (method: string) => fetchMock.mock.calls.filter(([url]) => String(url).endsWith(`/${method}`));
const logs = async () => await database.prepare('SELECT * FROM communication_logs').all() as any[];
const checks = async () => await database.prepare('SELECT * FROM sms_delivery_checks').all() as any[];
const smsJobs = async () => await database.prepare("SELECT * FROM notification_jobs WHERE channel = 'sms'").all() as any[];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T00:00:00Z') });
  await database.exec(
    'DELETE FROM communication_logs; DELETE FROM sms_delivery_checks; DELETE FROM notification_jobs; DELETE FROM communication_settings; DELETE FROM courier_shipments;'
  );
  invalidateCommunicationSettingsCache();
  await saveSmsGatewaySettings({
    sms_enabled: true,
    sms_provider: 'mimsms',
    sms_api_key: 'TESTKEY123456789',
    sms_username: 'sms-owner@example.test',
    sms_sender_id: 'ARMARKET',
  });
  Object.assign(answers, {
    SMS: { statusCode: '200', trxnId: 'T1', success_Data: [{ trackingId: 'TRACK1' }] },
    DlrApi: { statusCode: '200', operatorStatus: 'Pending' },
    BalanceCheck: { statusCode: '200', data: [{ balance: '1,500.50', expair_Date: '2027-01-01' }] },
  });
  fetchMock.mockReset().mockImplementation(async (url: string) => {
    const answer = answers[String(url).split('/').pop()!];
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify(answer));
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const send = () => smsService.sendSms({ to: '01700000001', message: 'Hello', category: 'otp_registration' });
const wait = (minutes: number) => vi.setSystemTime(Date.now() + minutes * MINUTE);

describe('SMS delivery reports', () => {
  it.each([
    ['Delivered', 'delivered'],
    ['DELIVRD - Delivered to handset', 'delivered'],
    ['Undelivered', 'undelivered'],
    ['Not Delivered', 'undelivered'],
    ['Delivery Failed', 'undelivered'],
    ['Pending', 'waiting'],
    ['Delivery pending', 'waiting'],
    ['', 'waiting'],
    [undefined, 'waiting'],
  ])('reads "%s" as %s', (text, result) => expect(readDeliveryResult(text)).toBe(result));

  it('waits 5 minutes, saves the result on the same log, and deletes the phone number', async () => {
    await send();
    expect(await logs()).toHaveLength(1);
    expect((await logs())[0].status).toBe('waiting');
    expect(JSON.stringify(await checks())).not.toContain('1700000001');

    wait(4);
    await processSmsDeliveryReports();
    expect(callsTo('DlrApi')).toHaveLength(0);

    wait(1);
    await processSmsDeliveryReports();
    expect(JSON.parse(callsTo('DlrApi')[0][1].body)).toMatchObject({ mobileNumber: '8801700000001', trackingId: 'TRACK1' });
    expect((await logs())[0].status).toBe('waiting');

    answers.DlrApi = { statusCode: '200', dlrCode: '0', operatorStatus: 'Delivered' };
    wait(10);
    await processSmsDeliveryReports();
    expect(await logs()).toHaveLength(1);
    expect((await logs())[0]).toMatchObject({ status: 'delivered', error_message: null });
    expect(await checks()).toHaveLength(0);
  });

  it('shows a failed delivery and never sends the message again', async () => {
    answers.DlrApi = { statusCode: '200', dlrCode: '0', operatorStatus: 'Undelivered 8801700000001' };
    await send();
    wait(5);
    await processSmsDeliveryReports();
    expect((await logs())[0]).toMatchObject({ status: 'undelivered' });
    expect((await logs())[0].error_message).not.toContain('8801700000001');
    await notificationQueueService.processPendingJobs();
    expect(callsTo('SMS')).toHaveLength(1);
  });

  it('stops after the last check and deletes the phone number', async () => {
    await send();
    for (let i = 0; i < 12; i++) {
      wait(1000);
      await processSmsDeliveryReports();
    }
    expect((await logs())[0].status).toBe('unconfirmed');
    expect(await checks()).toHaveLength(0);
    expect(callsTo('DlrApi').length).toBeLessThanOrEqual(6);
  });

  it('deletes the phone number even after switching to another provider', async () => {
    await send();
    await saveSmsGatewaySettings({ sms_provider: 'bulksmsbd' });
    wait(49 * 60);
    await processSmsDeliveryReports();
    expect(await checks()).toHaveLength(0);
    expect(callsTo('DlrApi')).toHaveLength(0);
  });
});

describe('SMS balance', () => {
  it('saves the balance and alerts once until it recovers', async () => {
    const notify = vi.spyOn(db, 'notifyAdmins').mockImplementation(() => undefined as any);
    await refreshSmsBalance();
    expect(await getCommunicationSettingsMasked()).toMatchObject({ sms_balance: 1500.5, sms_balance_expires_at: '2027-01-01' });
    expect(notify).not.toHaveBeenCalled();

    answers.BalanceCheck = { statusCode: '200', data: [{ balance: 50, expair_Date: '2027-01-01' }] };
    await refreshSmsBalance();
    await refreshSmsBalance();
    expect(notify).toHaveBeenCalledTimes(1);

    answers.BalanceCheck = { statusCode: '200', data: [{ balance: 900, expair_Date: '2027-01-01' }] };
    await refreshSmsBalance();
    answers.BalanceCheck = { statusCode: '200', data: [{ balance: 50, expair_Date: '2026-06-03' }] };
    await refreshSmsBalance();
    expect(notify).toHaveBeenCalledTimes(3);
    notify.mockRestore();
  });

  it('keeps the last balance and still sends SMS when the check fails', async () => {
    await refreshSmsBalance();
    for (const answer of [new Error('offline'), { statusCode: '401' }, { statusCode: '200', data: [] }]) {
      answers.BalanceCheck = answer;
      await expect(refreshSmsBalance()).rejects.toThrow();
    }
    expect((await getCommunicationSettingsMasked()).sms_balance).toBe(1500.5);
    expect((await send()).success).toBe(true);
  });

  it('clears the balance when the account changes', async () => {
    await refreshSmsBalance();
    await saveSmsGatewaySettings({ sms_sender_id: 'NEWNAME' });
    expect((await getCommunicationSettingsMasked()).sms_balance).toBe(1500.5);
    await saveSmsGatewaySettings({ sms_username: 'other@example.test' });
    expect((await getCommunicationSettingsMasked()).sms_balance).toBeNull();
  });
});

describe('order status SMS', () => {
  const order = { id: '#AR900001', buyer_name: 'Test', buyer_phone: '01700000001', items: [], updated_at: '1' };
  const change = async (from: string, to: string) =>
    await dispatchOrderStatusNotifications({ order, previousStatus: from, newStatus: to, skipInApp: true });

  it('is off until an admin turns it on', async () => {
    await change('pending', 'confirmed');
    expect(await smsJobs()).toHaveLength(0);
  });

  it('queues one SMS for each key update, and nothing for other or repeated updates', async () => {
    await saveSmsGatewaySettings({ sms_order_updates_enabled: true });
    await change('pending', 'confirmed');
    await change('confirmed', 'confirmed');
    await change('confirmed', 'packing');
    await change('packing', 'confirmed');
    await change('ready_for_shipment', 'shipped');
    await change('shipped', 'delivered');
    await change('delivered', 'cancelled');
    // The clock is frozen, so the jobs have no order of their own.
    const messages = (await smsJobs()).map((job) => JSON.parse(job.payload_json).message).sort();
    expect(messages).toEqual([
      'AR Market BD: Your order #AR900001 has been cancelled.',
      'AR Market BD: Your order #AR900001 has been delivered.',
      'AR Market BD: Your order #AR900001 has been shipped.',
      'AR Market BD: Your order #AR900001 is confirmed.',
    ]);
  });

  it('adds real tracking numbers and still fits in one SMS', async () => {
    await saveSmsGatewaySettings({ sms_order_updates_enabled: true });
    const add = database.prepare(
      `INSERT INTO courier_shipments (id, order_id, seller_id, merchant_order_ref, tracking_number, status, created_at, updated_at)
       VALUES (?, '#AR900001', ?, ?, ?, ?, ?, '')`
    );
    await add.run('s1', 'a', 'r1', '070719-1714-A3-A7', 'submitted', '1');
    await add.run('s2', 'b', 'r2', '070719-1714-A3-A8', 'submitted', '2');
    await add.run('s3', 'c', 'r3', '070719-1714-A3-A9', 'cancelled', '3');
    await change('ready_for_shipment', 'shipped');
    const { message } = JSON.parse((await smsJobs())[0].payload_json);
    expect(message).toContain('Tracking: 070719-1714-A3-A7, 070719-1714-A3-A8.');
    expect(message.length).toBeLessThanOrEqual(160);
  });

  it('does not repeat an SMS after a timeout, but retries a clear failure', async () => {
    await saveSmsGatewaySettings({ sms_order_updates_enabled: true });
    answers.SMS = new DOMException('timed out', 'TimeoutError');
    await change('pending', 'confirmed');
    await notificationQueueService.processPendingJobs();
    expect((await smsJobs())[0].status).toBe('permanent_failure');

    answers.SMS = { statusCode: '500' };
    await change('ready_for_shipment', 'shipped');
    await notificationQueueService.processPendingJobs();
    expect((await smsJobs()).find((job) => job.idempotency_key.endsWith('shipped')).status).toBe('failed');
  });

  it('never blocks the order update', async () => {
    await saveSmsGatewaySettings({ sms_order_updates_enabled: true });
    const queue = vi.spyOn(notificationQueueService, 'enqueueSmsNotification').mockImplementation(async () => {
      throw new Error('database busy');
    });
    await expect(change('pending', 'confirmed')).resolves.toBeDefined();
    queue.mockRestore();
  });
});

// Older SQLite files are upgraded in place. PostgreSQL and MySQL use database/migrations.
it.runIf(database.dialect === 'sqlite')('adds the new SMS columns to an existing database', async () => {
  await database.exec('ALTER TABLE communication_settings DROP COLUMN sms_balance; ALTER TABLE communication_settings DROP COLUMN sms_order_updates_enabled;');
  await initializeDatabase();
  invalidateCommunicationSettingsCache();
  expect(await getCommunicationSettingsMasked()).toMatchObject({
    sms_provider: 'mimsms',
    sms_balance: null,
    sms_order_updates_enabled: false,
  });
});
