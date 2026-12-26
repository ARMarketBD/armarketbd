import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { database } from '../../database/drizzle';
import { OTP_EXPIRY_MINUTES, OTP_MAX_ATTEMPTS, OTP_MAX_RESEND, OTP_RESEND_COOLDOWN_SECONDS } from '../../config/app';
import { emailService } from '../../app/Services/emailService';
import { dispatchOrderEventEmail, dispatchOrderStatusNotifications, dispatchSellerStatusEmail, dispatchTicketStatusEmail } from '../../app/Services/notificationDispatchService';
import { notificationQueueService } from '../../app/Services/notificationQueueService';
import { otpService } from '../../app/Services/otpService';
import { smsService } from '../../app/Services/smsService';

const phone = '+8801700000009';
const purpose = 'registration' as const;
const wait = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

describe('OTP rules', () => {
  let sent: string[] = [];
  const issue = (isResend = false) => otpService.issueOtp({ phone, purpose, isResend });
  const verify = async (otp: string) => await otpService.verifyOtp({ phone, otp, purpose });
  const wrong = (otp: string) => (otp === '111111' ? '222222' : '111111');

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await database.exec('DELETE FROM otp_verifications');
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
    const emailSend = vi.spyOn(emailService, 'sendEmail');
    await issue();
    expect(emailSend).not.toHaveBeenCalled();
    expect(JSON.stringify(await database.prepare('SELECT * FROM otp_verifications').all())).not.toContain(`"${sent[0]}"`);
    expect((await verify(sent[0])).success).toBe(true);
    expect((await verify(sent[0])).success).toBe(false);
  });

  it('sends password reset OTP through SMS only', async () => {
    const emailSend = vi.spyOn(emailService, 'sendEmail');
    const smsSend = vi.mocked(smsService.sendSms);
    const result = await otpService.issueOtp({ phone, purpose: 'password_reset' });
    expect(result.success).toBe(true);
    expect(smsSend).toHaveBeenCalledTimes(1);
    expect(emailSend).not.toHaveBeenCalled();
  });

  it('rejects an expired code', async () => {
    await issue();
    wait(OTP_EXPIRY_MINUTES * 60);
    expect(await verify(sent[0])).toMatchObject({ success: false, error: expect.stringContaining('expired') });
  });

  it('locks after too many wrong codes, even for the correct code', async () => {
    await issue();
    for (let i = 1; i < OTP_MAX_ATTEMPTS; i++) expect((await verify(wrong(sent[0]))).statusCode).toBe(400);
    expect((await verify(wrong(sent[0]))).statusCode).toBe(429);
    expect((await verify(sent[0])).statusCode).toBe(429);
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
    if (sent[0] !== sent.at(-1)) expect((await verify(sent[0])).success).toBe(false);
    expect((await verify(sent.at(-1)!)).success).toBe(true);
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
  const jobs = async () => await database.prepare("SELECT * FROM notification_jobs WHERE channel = 'email'").all() as any[];
  beforeEach(async () => await database.exec('DELETE FROM notification_jobs; DELETE FROM communication_logs;'));
  afterEach(() => vi.restoreAllMocks());

  it.each(['placed', 'payment_approved', 'payment_rejected'] as const)(
    'does not send an email for order event %s',
    async (event) => {
      expect((await dispatchOrderEventEmail(order, event)).queued).toBe(false);
      expect(await jobs()).toHaveLength(0);
    }
  );

  it('does not queue non-allowlisted email categories', async () => {
    for (const category of ['email_verification', 'password_reset', 'order_placed', 'order_payment', 'otp_registration', 'otp_password_reset']) {
      const result = await notificationQueueService.enqueueEmailNotification({
        idempotencyKey: `blocked:${category}`,
        category,
        to: 'buyer@example.test',
        subject: 'Should not send',
        html: '<p>Blocked</p>',
      });
      expect(result.enqueued).toBe(false);
    }
    expect(await jobs()).toHaveLength(0);
  });

  it('does not send email verification or password reset messages through the email service', async () => {
    const verification = await emailService.sendEmail({
      to: 'buyer@example.test',
      subject: 'Verify account',
      html: '<p>Verify</p>',
      category: 'email_verification',
    });
    const reset = await emailService.sendEmail({
      to: 'buyer@example.test',
      subject: 'Reset password',
      html: '<p>Reset</p>',
      category: 'password_reset',
    });
    expect(verification).toMatchObject({ success: true, status: 'skipped', provider: 'policy' });
    expect(reset).toMatchObject({ success: true, status: 'skipped', provider: 'policy' });
  });

  it('skips legacy disallowed email jobs already waiting in the queue', async () => {
    const now = new Date().toISOString();
    await database.prepare(
      `INSERT INTO notification_jobs (
        id, idempotency_key, channel, category, recipient_address, recipient_user_id,
        subject, payload_json, status, attempts, max_attempts, next_run_at, last_error, created_at, updated_at
      ) VALUES (?, ?, 'email', 'order_placed', ?, NULL, ?, ?, 'pending', 0, 3, ?, NULL, ?, ?)`
    ).run('legacy-email-job', 'legacy-email-job-key', 'buyer@example.test', 'Old order email', JSON.stringify({ html: '<p>Old</p>' }), now, now, now);
    const send = vi.spyOn(emailService, 'sendEmail');
    await notificationQueueService.processPendingJobs(10, false);
    expect((await jobs())[0].status).toBe('skipped');
    expect(send).not.toHaveBeenCalled();
  });

  it('allows seller account verification status email', async () => {
    const result = await dispatchSellerStatusEmail({
      seller: { id: 'seller-1', name: 'Test Seller', email: 'seller@example.test', updated_at: '2026-12-26T10:01:00.000Z' },
      previousStatus: 'pending',
      newStatus: 'approved',
    });
    expect(result.queued).toBe(true);
    expect(await jobs()).toHaveLength(1);
    expect((await jobs())[0]).toMatchObject({ recipient_address: 'seller@example.test', category: 'seller_status' });
  });

  it('queues ticket status email and suppresses duplicate status events', async () => {
    const ticket = {
      id: 'TICKET-100',
      user_id: 'buyer-1',
      user_email: 'buyer@example.test',
      user_name: 'Test Buyer',
      subject: 'Delivery question',
      updated_at: '2026-12-26T10:00:00.000Z',
    };
    expect((await dispatchTicketStatusEmail({ ticket, previousStatus: 'pending', newStatus: 'resolved' })).queued).toBe(true);
    expect((await dispatchTicketStatusEmail({ ticket, previousStatus: 'pending', newStatus: 'resolved' })).queued).toBe(false);
    expect(await jobs()).toHaveLength(1);
    expect((await jobs())[0]).toMatchObject({ recipient_address: 'buyer@example.test', category: 'ticket_status' });
    expect(JSON.parse((await jobs())[0].payload_json).html).toContain('Delivery question');
  });

  it('sends nothing without an email address', async () => {
    expect((await dispatchOrderEventEmail({ ...order, buyer_email: '' }, 'placed')).queued).toBe(false);
  });

  it('sends one email for each status change', async () => {
    const change = async () => await dispatchOrderStatusNotifications({ order, previousStatus: 'packing', newStatus: 'shipped', skipInApp: true });
    await change();
    await change();
    expect(await jobs()).toHaveLength(1);
  });

  it('retries a failed email, then records it as failed for admins', async () => {
    const send = vi.spyOn(emailService, 'sendEmail').mockResolvedValue({ success: false, provider: 'test', error: 'provider down' } as any);
    await notificationQueueService.enqueueEmailNotification({
      idempotencyKey: 'retry-order-status-email',
      category: 'order_status',
      to: 'buyer@example.test',
      subject: 'Order status update',
      html: '<p>Order status changed</p>',
    });
    await notificationQueueService.processPendingJobs();
    expect((await jobs())[0].status).toBe('failed');
    await notificationQueueService.processPendingJobs(10, false);
    await notificationQueueService.processPendingJobs(10, false);
    expect((await jobs())[0].status).toBe('permanent_failure');
    expect(send).toHaveBeenCalledTimes(3);
    expect(await database.prepare("SELECT status FROM communication_logs WHERE status = 'permanent_failure'").all()).toHaveLength(1);
  });
});
