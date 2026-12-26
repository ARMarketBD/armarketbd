import nodemailer from 'nodemailer';
import { APP_URL, FRONTEND_URL, PLATFORM_NAME } from '../../config/app';
import { db } from '../Repositories/db';
import {
  EmailProviderKey,
  getCommunicationRuntimeConfig,
  recordCommunicationLog,
  updateEmailConnectionTestResult,
  validateExternalGatewayUrl,
  validateSmtpHost,
} from './communicationSettingsService';
import { maskEmailAddress, scrubSensitiveText } from './cryptoService';

export interface DevEmail {
  id: string;
  to: string;
  subject: string;
  previewUrl: string;
  token?: string;
  type: 'verification' | 'password_reset' | 'notification';
  sentAt: string;
}

export interface EmailDispatchResult {
  success: boolean;
  status?: string;
  sandbox?: boolean;
  provider: string;
  messageId?: string;
  message?: string;
  error?: string;
}

// Notification emails are restricted to lifecycle status updates. OTPs and account
// verification/password-reset links must use their dedicated SMS/authentication flows.
export const ALLOWED_NOTIFICATION_EMAIL_CATEGORIES = new Set([
  'order_status',
  'seller_status',
  'ticket_status',
]);

export function isAllowedNotificationEmailCategory(category: string): boolean {
  return ALLOWED_NOTIFICATION_EMAIL_CATEGORIES.has(String(category || '').trim().toLowerCase());
}

const devEmails: DevEmail[] = [];

async function dispatchViaEmailProvider(
  provider: EmailProviderKey,
  opts: {
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    smtpUser: string;
    smtpPass: string;
    apiUrl: string;
    apiKey: string;
    domain: string;
    senderAddress: string;
    senderName: string;
    to: string;
    subject: string;
    html: string;
    text?: string;
  }
): Promise<{ messageId?: string }> {
  const fromHeader = opts.senderAddress
    ? `"${opts.senderName || PLATFORM_NAME}" <${opts.senderAddress}>`
    : `"${opts.senderName || PLATFORM_NAME}" <no-reply@armarketbd.com>`;

  if (provider === 'custom_smtp') {
    const host = validateSmtpHost(opts.smtpHost, false);
    if (!opts.smtpUser || !opts.smtpPass) {
      throw new Error('Custom SMTP Username and Password are required.');
    }

    const transporter = nodemailer.createTransport({
      host,
      port: Number(opts.smtpPort) || 587,
      secure: Boolean(opts.smtpSecure) || Number(opts.smtpPort) === 465,
      auth: {
        user: opts.smtpUser,
        pass: opts.smtpPass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 12000,
    });

    await transporter.verify();
    const info = await transporter.sendMail({
      from: fromHeader,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    });
    return { messageId: info?.messageId };
  }

  if (!opts.apiKey) {
    throw new Error(`Email provider (${provider}) API Key is missing.`);
  }
  if (!opts.senderAddress) {
    throw new Error('Sender Email Address is required.');
  }

  if (provider === 'sendgrid') {
    const endpoint = validateExternalGatewayUrl(
      opts.apiUrl || 'https://api.sendgrid.com/v3/mail/send',
      false
    );
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: opts.to }] }],
        from: { email: opts.senderAddress, name: opts.senderName || PLATFORM_NAME },
        subject: opts.subject,
        content: [
          ...(opts.text ? [{ type: 'text/plain', value: opts.text }] : []),
          { type: 'text/html', value: opts.html },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      const errBody: any = await res.json().catch(() => ({}));
      const msg = errBody?.errors?.[0]?.message || errBody?.message || `SendGrid HTTP ${res.status}`;
      throw new Error(msg);
    }
    return { messageId: res.headers.get('x-message-id') || undefined };
  }

  if (provider === 'mailgun') {
    if (!opts.domain && !opts.apiUrl) {
      throw new Error('Mailgun Domain or API URL is required.');
    }
    const defaultUrl = `https://api.mailgun.net/v3/${encodeURIComponent(opts.domain)}/messages`;
    const endpoint = validateExternalGatewayUrl(opts.apiUrl || defaultUrl, false);
    const authHeader = Buffer.from(`api:${opts.apiKey}`, 'utf8').toString('base64');

    const form = new URLSearchParams();
    form.set('from', fromHeader);
    form.set('to', opts.to);
    form.set('subject', opts.subject);
    form.set('html', opts.html);
    if (opts.text) form.set('text', opts.text);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(12000),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || `Mailgun HTTP ${res.status}`);
    }
    return { messageId: data?.id };
  }

  // resend
  const endpoint = validateExternalGatewayUrl(
    opts.apiUrl || 'https://api.resend.com/emails',
    false
  );
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromHeader,
      to: [opts.to],
      subject: opts.subject,
      html: opts.html,
      ...(opts.text ? { text: opts.text } : {}),
    }),
    signal: AbortSignal.timeout(12000),
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || data?.error?.message || `Resend HTTP ${res.status}`);
  }
  return { messageId: data?.id };
}

export const emailService = {
  async sendEmail(params: {
    to: string;
    subject: string;
    html: string;
    text?: string;
    category: string;
    retryCount?: number;
    skipEnabledCheck?: boolean;
  }): Promise<EmailDispatchResult> {
    // The only non-notification exception is the explicit Super Admin connection test.
    if (params.category !== 'connection_test' && !isAllowedNotificationEmailCategory(params.category)) {
      return {
        success: true,
        status: 'skipped',
        provider: 'policy',
        message: `Email category '${params.category}' is not enabled for notification delivery.`,
      };
    }

    const cfg = await getCommunicationRuntimeConfig();
    const to = String(params.to || '').trim().toLowerCase();
    const maskedRecipient = maskEmailAddress(to);

    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      const errMsg = 'Invalid recipient email address.';
      await recordCommunicationLog({
        channel: 'email',
        category: params.category,
        provider: cfg.email_provider,
        recipientMasked: maskedRecipient,
        status: 'failed',
        errorMessage: errMsg,
        retryCount: params.retryCount || 0,
      });
      return { success: false, provider: cfg.email_provider, error: errMsg };
    }

    if (cfg.email_sandbox_mode) {
      const id = `sbx_mail_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      devEmails.unshift({
        id,
        to,
        subject: params.subject,
        previewUrl: '',
        type: 'notification',
        sentAt: new Date().toISOString(),
      });
      if (devEmails.length > 50) devEmails.length = 50;

      await recordCommunicationLog({
        channel: 'email',
        category: params.category,
        provider: cfg.email_provider,
        recipientMasked: maskedRecipient,
        status: 'sandbox',
        retryCount: params.retryCount || 0,
        metadata: { subject: params.subject, sandbox: true },
      });

      return {
        success: true,
        sandbox: true,
        provider: cfg.email_provider,
        messageId: id,
      };
    }

    // Use the canonical MAIL_* settings when SMTP is selected and the admin gateway is not configured.
    // Retain SMTP_* as a backwards-compatible fallback for existing deployments.
    const mailer = String(process.env.MAIL_MAILER || '').trim().toLowerCase();
    const mailHost = process.env.MAIL_HOST || process.env.SMTP_HOST;
    const mailUser = process.env.MAIL_USERNAME || process.env.SMTP_USER;
    const mailPass = process.env.MAIL_PASSWORD || process.env.SMTP_PASS;
    const mailPort = Number(process.env.MAIL_PORT || process.env.SMTP_PORT || 587);
    const useEnvSmtp =
      !cfg.email_enabled &&
      !cfg.email_smtp_host &&
      (mailer === 'smtp' || (!mailer && Boolean(process.env.SMTP_HOST))) &&
      Boolean(mailHost && mailUser && mailPass);

    if (!params.skipEnabledCheck && !cfg.email_enabled && !useEnvSmtp) {
      const errMsg =
        'Email Gateway is disabled. Enable Email delivery or Sandbox Mode in Super Admin Communication Settings.';
      await recordCommunicationLog({
        channel: 'email',
        category: params.category,
        provider: cfg.email_provider,
        recipientMasked: maskedRecipient,
        status: 'failed',
        errorMessage: errMsg,
        retryCount: params.retryCount || 0,
      });
      return { success: false, provider: cfg.email_provider, error: errMsg };
    }

    const effectiveProvider: EmailProviderKey = useEnvSmtp ? 'custom_smtp' : cfg.email_provider;
    const secretsToScrub = [cfg.email_smtp_pass, cfg.email_api_key, mailPass || ''];

    try {
      const result = await dispatchViaEmailProvider(effectiveProvider, {
        smtpHost: useEnvSmtp ? String(mailHost || '') : cfg.email_smtp_host,
        smtpPort: useEnvSmtp ? mailPort : cfg.email_smtp_port,
        smtpSecure: useEnvSmtp ? (String(process.env.MAIL_SCHEME || '').toLowerCase() === 'smtps' || mailPort === 465) : cfg.email_smtp_secure,
        smtpUser: useEnvSmtp ? String(mailUser || '') : cfg.email_smtp_user,
        smtpPass: useEnvSmtp ? String(mailPass || '') : cfg.email_smtp_pass,
        apiUrl: cfg.email_api_url,
        apiKey: cfg.email_api_key,
        domain: cfg.email_domain,
        senderAddress: cfg.email_sender_address || (useEnvSmtp ? String(process.env.MAIL_FROM_ADDRESS || mailUser || '') : ''),
        senderName: cfg.email_sender_name || process.env.MAIL_FROM_NAME || PLATFORM_NAME,
        to,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });

      await recordCommunicationLog({
        channel: 'email',
        category: params.category,
        provider: effectiveProvider,
        recipientMasked: maskedRecipient,
        status: 'sent',
        retryCount: params.retryCount || 0,
        metadata: {
          subject: params.subject,
          ...(result.messageId ? { messageId: result.messageId } : {}),
        },
      });

      return {
        success: true,
        sandbox: false,
        provider: effectiveProvider,
        messageId: result.messageId,
      };
    } catch (err: any) {
      const cleanErr = scrubSensitiveText(err?.message || 'Email provider delivery failed.', secretsToScrub);
      await recordCommunicationLog({
        channel: 'email',
        category: params.category,
        provider: effectiveProvider,
        recipientMasked: maskedRecipient,
        status: 'failed',
        errorMessage: cleanErr,
        retryCount: params.retryCount || 0,
        metadata: { subject: params.subject },
        secretsToScrub,
      });

      return {
        success: false,
        provider: effectiveProvider,
        error: cleanErr,
      };
    }
  },

  async testEmailConnection(params: {
    testEmail: string;
    actor?: { id?: string; name?: string; email?: string; role?: string; ip?: string };
  }): Promise<EmailDispatchResult> {
    const cleanEmail = String(params.testEmail || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const errMsg = 'Please enter a valid recipient email address.';
      await updateEmailConnectionTestResult('error', errMsg);
      return { success: false, status: 'error', provider: (await getCommunicationRuntimeConfig()).email_provider, error: errMsg, message: errMsg };
    }

    const res = await this.sendEmail({
      to: cleanEmail,
      subject: `Test Email Connection - ${PLATFORM_NAME}`,
      html: `
        <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
          <div style="background: #008080; color: #ffffff; padding: 14px 18px; border-radius: 8px; font-weight: bold;">
            ${PLATFORM_NAME} — Email Gateway Verification
          </div>
          <p style="color: #334155; font-size: 14px; line-height: 1.6; margin-top: 16px;">
            Your centralized Email Gateway connection is configured properly and delivering messages.
          </p>
          <p style="color: #64748b; font-size: 12px;">Sent at: ${new Date().toISOString()}</p>
        </div>
      `,
      text: `${PLATFORM_NAME} Email Gateway connection verified at ${new Date().toISOString()}.`,
      category: 'connection_test',
      skipEnabledCheck: true,
    });

    if (res.success) {
      await updateEmailConnectionTestResult(res.sandbox ? 'sandbox' : 'connected', null);
    } else {
      await updateEmailConnectionTestResult('error', res.error || 'Email connection test failed.');
    }

    await db.recordActivityLog({
      action: 'Tested Email Gateway Connection',
      category: 'system',
      actor_id: params.actor?.id,
      actor_name: params.actor?.name || 'Admin',
      actor_email: params.actor?.email,
      actor_role: params.actor?.role || 'admin',
      ip: params.actor?.ip,
      status: res.success ? 'success' : 'failed',
      details: res.success
        ? `Test Email succeeded (${res.sandbox ? 'Sandbox Mode' : res.provider}) to ${maskEmailAddress(cleanEmail)}`
        : `Test Email failed (${res.provider}): ${res.error}`,
    });

    return {
      ...res,
      status: res.success ? (res.sandbox ? 'sandbox' : 'connected') : 'error',
      message: res.success ? 'Email gateway connection verified successfully.' : (res.error || 'Connection failed'),
    };
  },

  /**
   * Sends Account Email Verification with token
   */
  async sendVerificationEmail(email: string, token: string, name: string): Promise<void> {
    const verifyUrl = `${FRONTEND_URL}?verify_token=${token}`;
    const subject = 'Verify Your Email Address - AR Market BD';
    const html = `
      <div style="font-family: sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <div style="background-color: #008080; padding: 16px; border-radius: 8px; text-align: center; color: white; margin-bottom: 24px;">
          <h1 style="margin: 0; font-size: 20px;">AR Market BD</h1>
        </div>
        <h2 style="color: #1e293b; font-size: 18px;">Welcome, ${name}!</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6;">
          Thank you for creating an account on AR Market BD. Please verify your email address to unlock full multi-vendor buyer and wholesale trading features.
        </p>
        <div style="margin: 28px 0; text-align: center;">
          <a href="${verifyUrl}" style="background-color: #008080; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block; font-size: 14px;">
            Verify Email Address
          </a>
        </div>
        <p style="color: #94a3b8; font-size: 12px;">This link will expire in 24 hours. If you did not create this account, you can safely ignore this email.</p>
      </div>
    `;

    devEmails.unshift({
      id: `mail_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      to: email,
      subject,
      previewUrl: verifyUrl,
      token,
      type: 'verification',
      sentAt: new Date().toISOString(),
    });
    if (devEmails.length > 50) devEmails.length = 50;

    await this.sendEmail({
      to: email,
      subject,
      html,
      category: 'email_verification',
    }).catch(() => {});
  },

  /**
   * Sends Password Reset Email with secure short-lived token
   */
  async sendPasswordResetEmail(email: string, token: string, name: string): Promise<void> {
    const resetUrl = `${FRONTEND_URL}?reset_token=${token}`;
    const subject = 'Reset Your Password - AR Market BD';
    const html = `
      <div style="font-family: sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
        <div style="background-color: #008080; padding: 16px; border-radius: 8px; text-align: center; color: white; margin-bottom: 24px;">
          <h1 style="margin: 0; font-size: 20px;">AR Market BD Security</h1>
        </div>
        <h2 style="color: #1e293b; font-size: 18px;">Hello ${name},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6;">
          We received a request to reset your AR Market BD account password. Click the secure button below to choose a new password.
        </p>
        <div style="margin: 28px 0; text-align: center;">
          <a href="${resetUrl}" style="background-color: #008080; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block; font-size: 14px;">
            Reset Password
          </a>
        </div>
        <p style="color: #94a3b8; font-size: 12px;">This link will expire in 1 hour. If you did not request this, please ensure your account is protected.</p>
      </div>
    `;

    devEmails.unshift({
      id: `mail_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      to: email,
      subject,
      previewUrl: resetUrl,
      token,
      type: 'password_reset',
      sentAt: new Date().toISOString(),
    });
    if (devEmails.length > 50) devEmails.length = 50;

    await this.sendEmail({
      to: email,
      subject,
      html,
      category: 'password_reset',
    }).catch(() => {});
  },

  getDevEmails(): Array<Omit<DevEmail, 'token' | 'previewUrl'>> {
    return devEmails.slice(0, 20).map(({ id, to, subject, type, sentAt }) => ({
      id,
      to: maskEmailAddress(to),
      subject,
      type,
      sentAt,
    }));
  },

  clearDevEmails(): void {
    devEmails.length = 0;
  },
};
