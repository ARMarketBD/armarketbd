import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase, sqlite } from '../../database/drizzle';
import {
  getCommunicationSettingsMasked,
  invalidateCommunicationSettingsCache,
  saveEmailGatewaySettings,
  saveSmsGatewaySettings,
} from '../../app/Services/communicationSettingsService';
import { emailService } from '../../app/Services/emailService';
import { otpService } from '../../app/Services/otpService';
import { smsService } from '../../app/Services/smsService';

const API_KEY = 'TESTKEY123456789';
const USERNAME = 'sms-owner@example.test';
const PHONE = '+8801700000001';

const accepted = {
  statusCode: '200',
  status: 'Success',
  trxnId: 'TRXN1',
  responseResult: 'SMS Send Successfully',
  success_Data: [{ mobNumber: '8801700000001', trackingId: 'TRACK1', sms_Count: 1 }],
  error_Data: [{ res_Code: '200', error: '' }],
};

const fetchMock = vi.fn();
const reply = (body: unknown, status = 200) =>
  fetchMock.mockImplementation(
    async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  );
const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body);
const send = () => smsService.sendSms({ to: '01700000001', message: 'Your code: 483920', category: 'otp_registration' });
const logs = () => JSON.stringify(sqlite.prepare('SELECT * FROM communication_logs').all());

describe('MiMSMS provider', () => {
  beforeEach(() => {
    sqlite.exec('DELETE FROM communication_logs; DELETE FROM otp_verifications; DELETE FROM communication_settings;');
    invalidateCommunicationSettingsCache();
    saveSmsGatewaySettings({
      sms_enabled: true,
      sms_provider: 'mimsms',
      sms_api_key: API_KEY,
      sms_username: USERNAME,
      sms_sender_id: 'ARMARKET',
    });
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends a transactional SMS in the documented format', async () => {
    reply(accepted);
    const result = await send();

    expect(result).toMatchObject({ success: true, provider: 'mimsms', messageId: 'TRACK1' });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.mimsms.com/api/V2/SMS');
    expect(options.method).toBe('POST');
    expect(sentBody()).toEqual({
      apiKey: API_KEY,
      userName: USERNAME,
      senderName: 'ARMARKET',
      transactionType: 'T',
      mobileNumber: '8801700000001',
      message: 'Your code: 483920',
    });
    expect(logs()).toContain('TRACK1');
  });

  it('reads the tracking ID from a nested result and falls back to the transaction ID', async () => {
    reply({ ...accepted, success_Data: [accepted.success_Data] });
    expect((await send()).messageId).toBe('TRACK1');
    reply({ ...accepted, success_Data: [] });
    expect((await send()).messageId).toBe('TRXN1');
  });

  it.each([
    ['a failed status in an HTTP 200 body', { statusCode: '401', responseResult: 'Invalid API key' }, 200, /code 401.*Invalid API key/],
    ['a rejected number in an HTTP 200 body', { ...accepted, success_Data: [], error_Data: [{ res_Code: '206', error: 'Invalid number' }] }, 200, /code 206.*Invalid number/],
    ['an HTTP error', { statusCode: '200' }, 500, /HTTP 500/],
    ['a response that is not JSON', '<html>error</html>', 200, /Unexpected response/],
    ['an empty JSON response', {}, 200, /Unexpected response/],
  ])('treats %s as a failure', async (_name, body, status, error) => {
    reply(body, status);
    const result = await send();
    expect(result.success).toBe(false);
    expect(result.error).toMatch(error);
  });

  it('reports a timeout as a failure', async () => {
    fetchMock.mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
    expect(await send()).toMatchObject({ success: false, error: expect.stringContaining('timeout') });
  });

  it('keeps credentials, codes and phone numbers out of errors and logs', async () => {
    reply({ statusCode: '400', responseResult: `Rejected ${API_KEY} ${USERNAME} 8801700000001 Your code: 483920` });
    const { error } = await send();
    for (const text of [error, logs()]) {
      for (const secret of [API_KEY, USERNAME, '8801700000001', '483920']) expect(text).not.toContain(secret);
    }
  });

  it.each([
    ['username', { sms_username: '' }],
    ['Sender ID', { sms_sender_id: '' }],
    ['API key', { clear_sms_api_key: true }],
  ])('does not call MiMSMS without the %s', async (_name, change) => {
    saveSmsGatewaySettings(change);
    expect((await send()).success).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['registration', 'password_reset'] as const)('delivers a working %s OTP', async (purpose) => {
    reply(accepted);
    expect((await otpService.issueOtp({ phone: PHONE, purpose })).success).toBe(true);
    const otp = sentBody().message.match(/\b\d{6}\b/)[0];
    expect(logs()).not.toContain(otp);
    expect(otpService.verifyOtp({ phone: PHONE, otp, purpose }).success).toBe(true);
  });

  it('keeps the username when other settings change and never returns the API key', () => {
    saveSmsGatewaySettings({ sms_enabled: false });
    const view = getCommunicationSettingsMasked();
    expect(view).toMatchObject({ sms_provider: 'mimsms', sms_username: USERNAME, has_sms_api_key: true });
    expect(JSON.stringify(view)).not.toContain(API_KEY);
  });

  it('records settings changes and connection tests in the activity log', async () => {
    sqlite.exec('DELETE FROM activity_logs');
    reply(accepted);
    saveSmsGatewaySettings({ sms_enabled: true });
    expect(await smsService.testSmsConnection({ testPhone: PHONE })).toMatchObject({ status: 'connected' });
    saveEmailGatewaySettings({ email_sandbox_mode: true });
    await emailService.testEmailConnection({ testEmail: 'inbox@example.test' });

    const actions = (sqlite.prepare('SELECT action FROM activity_logs').all() as any[]).map((row) => row.action).sort();
    expect(actions).toEqual([
      'Tested Email Gateway Connection',
      'Tested SMS Gateway Connection',
      'Updated Email Gateway Settings',
      'Updated SMS Gateway Settings',
    ]);
  });

  it('adds the username column to an existing database and keeps its settings', () => {
    sqlite.exec('ALTER TABLE communication_settings DROP COLUMN sms_username');
    initializeDatabase();
    invalidateCommunicationSettingsCache();
    expect(getCommunicationSettingsMasked()).toMatchObject({
      sms_provider: 'mimsms',
      sms_username: '',
      sms_sender_id: 'ARMARKET',
      has_sms_api_key: true,
    });
  });

  it.each([
    ['ssl_wireless', 'https://smsplus.sslwireless.com/api/v3/send-sms', { status: 'SUCCESS' }],
    ['bulksmsbd', 'https://bulksmsbd.net/api/smsapi', { response_code: 202 }],
  ])('leaves the %s provider unchanged', async (provider, url, body) => {
    saveSmsGatewaySettings({ sms_provider: provider });
    reply(body);
    expect(await send()).toMatchObject({ success: true, provider });
    expect(fetchMock.mock.calls[0][0]).toBe(url);
    expect(sentBody()).not.toHaveProperty('userName');
  });
});
