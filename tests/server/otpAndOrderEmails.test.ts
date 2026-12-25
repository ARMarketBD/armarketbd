import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sqlite } from '../../database/drizzle';
import { OTP_EXPIRY_MINUTES, OTP_MAX_ATTEMPTS, OTP_MAX_RESEND, OTP_RESEND_COOLDOWN_SECONDS } from '../../config/app';
import { emailService } from '../../app/Services/emailService';
import { dispatchOrderEventEmail, dispatchOrderStatusNotifications } from '../../app/Services/notificationDispatchService';
import { notificationQueueService } from '../../app/Services/notificationQueueService';
import { otpService } from '../../app/Services/otpService';
import { smsService } from '../../app/Services/smsService';

const phone = '+8801700000009';
const purpose = 'registration' as const;
const wait = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

describe('OTP rules', () => {
  let sent: string[] = [];
  const issue = (isResend = false) => otpService.issueOtp({ phone, purpose, isResend });
  const verify = (otp: string) => otpService.verifyOtp({ phone, otp, purpose });
  const wrong = (otp: string) => (otp === '111111' ? '222222' : '111111');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    sqlite.exec('DELETE FROM otp_verifications');
    sent = [];
    vi.spyOn(smsService, 'sendSms').mockImplementation(async ({ message }) => {
      sent.push(message.match(/\b\d{6}\b/)![0]);
      return { success: true, provider: 'test' };
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('accepts a correct code only once and stores no plain code', async () => {
    await issue();
    expect(JSON.stringify(sqlite.prepare('SELECT * FROM otp_verifications').all())).not.toContain(`"${sent[0]}"`);
    expect(verify(sent[0]).success).toBe(true);
    expect(verify(sent[0]).success).toBe(false);
  });

  it('rejects an expired code', async () => {
    await issue();
    wait(OTP_EXPIRY_MINUTES * 60);
    expect(verify(sent[0])).toMatchObject({ success: false, error: expect.stringContaining('expired') });
  });

  it('locks after too many wrong codes, even for the correct code', async () => {
    await issue();
    for (let i = 1; i < OTP_MAX_ATTEMPTS; i++) expect(verify(wrong(sent[0])).statusCode).toBe(400);
    expect(verify(wrong(sent[0])).statusCode).toBe(429);
    expect(verify(sent[0]).statusCode).toBe(429);
    wait(OTP_RESEND_COOLDOWN_SECONDS + 1);
    expect((await issue(true)).statusCode).toBe(429);
  });

  it('enforces the resend wait and limit, and cancels the earlier code', async () => {
    await issue();
    expect((await issue(true)).statusCode).toBe(429);
    for (let i = 0; i < OTP_MAX_RESEND; i++) {
      wait(OTP_RESEND_COOLDOWN_SECONDS + 1);
      expect((await issue(true)).success).toBe(true);
    }
    wait(OTP_RESEND_COOLDOWN_SECONDS + 1);
    expect((await issue(true)).statusCode).toBe(429);
    if (sent[0] !== sent.at(-1)) expect(verify(sent[0]).success).toBe(false);
    expect(verify(sent.at(-1)!).success).toBe(true);
  });

  it('hides gateway details when sending fails, and lets the customer try again at once', async () => {
    vi.mocked(smsService.sendSms).mockResolvedValueOnce({ success: false, provider: 'mimsms', error: 'MiMSMS error (code 401): bad key' });
    const failed = await issue();
    expect(failed).toMatchObject({ success: false, statusCode: 503 });
    expect(failed.error).not.toMatch(/mimsms|401|key/i);
    expect((await issue()).success).toBe(true);
  });
});

describe('order emails', () => {
  const order = {
    id: '#AR900002',
    buyer_name: '<b>Test</b>',
    buyer_email: 'buyer@example.test',
    grand_total: 1500,
    paid_amount: 300,
    due_amount: 1200,
    transaction_id: 'TRX1',
    items: [],
    updated_at: '1',
  };
  const jobs = () => sqlite.prepare("SELECT * FROM notification_jobs WHERE channel = 'email'").all() as any[];
  beforeEach(() => sqlite.exec('DELETE FROM notification_jobs; DELETE FROM communication_logs;'));
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['placed', 'We received your order', 'order_placed'],
    ['payment_approved', 'Your payment is approved', 'order_payment'],
    ['payment_rejected', 'Your payment could not be approved', 'order_payment'],
  ] as const)('sends the right email to the customer once when %s', (event, subject, category) => {
    expect(dispatchOrderEventEmail(order, event).queued).toBe(true);
    expect(dispatchOrderEventEmail(order, event).queued).toBe(false);
    expect(jobs()).toHaveLength(1);
    expect(jobs()[0]).toMatchObject({ recipient_address: 'buyer@example.test', category });
    expect(jobs()[0].subject).toContain(`${subject}: #AR900002`);
    expect(JSON.parse(jobs()[0].payload_json).html).not.toContain('<b>Test</b>');
  });

  it('sends a new email when the customer pays again after a rejection', () => {
    dispatchOrderEventEmail(order, 'payment_rejected');
    expect(dispatchOrderEventEmail({ ...order, transaction_id: 'TRX2' }, 'payment_rejected').queued).toBe(true);
  });

  it('sends nothing without an email address', () => {
    expect(dispatchOrderEventEmail({ ...order, buyer_email: '' }, 'placed').queued).toBe(false);
  });

  it('sends one email for each status change', () => {
    const change = () => dispatchOrderStatusNotifications({ order, previousStatus: 'packing', newStatus: 'shipped', skipInApp: true });
    change();
    change();
    expect(jobs()).toHaveLength(1);
  });

  it('retries a failed email, then records it as failed for admins', async () => {
    const send = vi.spyOn(emailService, 'sendEmail').mockResolvedValue({ success: false, provider: 'test', error: 'provider down' } as any);
    dispatchOrderEventEmail(order, 'placed');
    await notificationQueueService.processPendingJobs();
    expect(jobs()[0].status).toBe('failed');
    await notificationQueueService.processPendingJobs(10, false);
    await notificationQueueService.processPendingJobs(10, false);
    expect(jobs()[0].status).toBe('permanent_failure');
    expect(send).toHaveBeenCalledTimes(3);
    expect(sqlite.prepare("SELECT status FROM communication_logs WHERE status = 'permanent_failure'").all()).toHaveLength(1);
  });
});
