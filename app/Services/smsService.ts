import {
  getCommunicationRuntimeConfig,
  recordCommunicationLog,
  SmsProviderKey,
  updateSmsConnectionTestResult,
  validateExternalGatewayUrl,
} from './communicationSettingsService';
import { maskPhoneNumber, scrubSensitiveText } from './cryptoService';
import { trackSmsDelivery } from './mimsmsService';
import { db } from '../Repositories/db';

export interface SmsDispatchResult {
  success: boolean;
  status?: string;
  sandbox?: boolean;
  provider: string;
  messageId?: string;
  message?: string;
  error?: string;
  maybeSent?: boolean;
}

export interface SandboxSmsPreview {
  id: string;
  toMasked: string;
  toNormalized: string;
  category: string;
  provider: string;
  createdAt: string;
  // Intentionally kept strictly in server memory for QA/tests, never exposed to public endpoints or Communication Logs
  bodyPreview: string;
}

const sandboxOutbox: SandboxSmsPreview[] = [];

/**
 * Normalizes Bangladesh & international mobile numbers to +8801XXXXXXXXX or +<country><digits>.
 */
export function normalizeMobileNumber(rawPhone: string): string {
  const raw = String(rawPhone || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';

  // BD formats: 01XXXXXXXXX (11 digits), 1XXXXXXXXX (10 digits), 8801XXXXXXXXX (13 digits)
  if (digits.length === 10 && digits.startsWith('1')) {
    return `+880${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('01')) {
    return `+88${digits}`;
  }
  if (digits.length === 13 && digits.startsWith('8801')) {
    return `+${digits}`;
  }
  if (raw.startsWith('+') && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return '';
}

export function isValidBangladeshMobile(normalizedPhone: string): boolean {
  return /^\+8801[3-9]\d{8}$/.test(normalizedPhone);
}

async function dispatchViaProvider(
  provider: SmsProviderKey,
  opts: {
    apiUrl: string;
    apiKey: string;
    apiSecret: string;
    username: string;
    senderId: string;
    to: string;
    message: string;
  }
): Promise<{ messageId?: string; trackingId?: string }> {
  const { apiUrl, apiKey, apiSecret, username, senderId, to, message } = opts;

  if (!apiKey) {
    throw new Error(`SMS provider (${provider}) API Key is missing. Configure credentials in Communication Settings.`);
  }

  if (provider === 'ssl_wireless') {
    const endpoint = validateExternalGatewayUrl(
      apiUrl || 'https://smsplus.sslwireless.com/api/v3/send-sms',
      false
    );
    const msisdn = to.replace(/^\+/, '');
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        api_token: apiKey,
        sid: senderId || 'ARMARKETBD',
        msisdn,
        sms: message,
        csms_id: `ar_${Date.now()}`,
      }),
      signal: AbortSignal.timeout(12000),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || String(data?.status || '').toUpperCase() === 'FAILED') {
      throw new Error(data?.error_message || data?.message || `SSL Wireless HTTP ${res.status}`);
    }
    return { messageId: data?.smsinfo?.[0]?.csms_id || data?.reference_id };
  }

  if (provider === 'bulksmsbd') {
    const endpoint = validateExternalGatewayUrl(
      apiUrl || 'https://bulksmsbd.net/api/smsapi',
      false
    );
    const number = to.replace(/^\+/, '');
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        senderid: senderId || 'ARMARKETBD',
        number,
        message,
        type: 'text',
      }),
      signal: AbortSignal.timeout(12000),
    });

    const data: any = await res.json().catch(() => ({}));
    const code = Number(data?.response_code || 0);
    if (!res.ok || (code && code !== 202)) {
      throw new Error(data?.error_message || data?.success_message || `BulkSMSBD error (HTTP ${res.status}, code ${code})`);
    }
    return { messageId: data?.message_id ? String(data.message_id) : undefined };
  }

  if (provider === 'mimsms') {
    if (!username || !senderId) {
      throw new Error('MiMSMS username and Sender ID are required. Configure them in Communication Settings.');
    }
    const endpoint = validateExternalGatewayUrl(apiUrl || 'https://api.mimsms.com/api/V2/SMS', false);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        apiKey,
        userName: username,
        senderName: senderId,
        transactionType: 'T',
        mobileNumber: to.replace(/^\+/, ''),
        message,
      }),
      signal: AbortSignal.timeout(12000),
    });

    const data: any = await res.json().catch(() => ({}));
    const rejected = [data?.error_Data].flat(2).find((e: any) => e?.res_Code && String(e.res_Code) !== '200');
    // MiMSMS can answer HTTP 200 for a rejected message, so the body decides the result.
    if (!res.ok || String(data?.statusCode || '') !== '200' || rejected) {
      const code = rejected?.res_Code || data?.statusCode || 'none';
      const reason = String(rejected?.error || data?.responseResult || data?.message || 'Unexpected response')
        .split(username)
        .join('[REDACTED]')
        // This text reaches logs and the OTP requester, so drop anything that could be a code or phone number.
        .replace(/\d{4,}/g, '[REDACTED]')
        .slice(0, 200);
      throw new Error(`MiMSMS error (HTTP ${res.status}, code ${code}): ${reason}`);
    }
    const accepted = [data?.success_Data].flat(2).find((e: any) => e?.trackingId);
    return { messageId: accepted?.trackingId || data?.trxnId || undefined, trackingId: accepted?.trackingId };
  }

  if (provider === 'twilio') {
    if (!apiSecret) {
      throw new Error('Twilio Auth Token (API Secret) is required.');
    }
    const accountSid = apiKey;
    const defaultUrl = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
    const endpoint = validateExternalGatewayUrl(apiUrl || defaultUrl, false);
    const authHeader = Buffer.from(`${accountSid}:${apiSecret}`, 'utf8').toString('base64');

    const form = new URLSearchParams();
    form.set('To', to);
    form.set('From', senderId || '+15005550006');
    form.set('Body', message);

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
      throw new Error(data?.message || `Twilio HTTP ${res.status}`);
    }
    return { messageId: data?.sid };
  }

  // custom_http
  const endpoint = validateExternalGatewayUrl(apiUrl, false);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${apiKey}`,
    'x-api-key': apiKey,
  };
  if (apiSecret) {
    headers['x-api-secret'] = apiSecret;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      to,
      sender_id: senderId || 'AR Market BD',
      message,
    }),
    signal: AbortSignal.timeout(12000),
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || data?.message || `Custom SMS Gateway HTTP ${res.status}`);
  }
  return { messageId: data?.messageId || data?.id };
}

export const smsService = {
  async sendSms(params: {
    to: string;
    message: string;
    category: string;
    retryCount?: number;
    skipEnabledCheck?: boolean;
  }): Promise<SmsDispatchResult> {
    const cfg = await getCommunicationRuntimeConfig();
    const normalizedTo = normalizeMobileNumber(params.to);
    const maskedRecipient = maskPhoneNumber(normalizedTo || params.to);

    if (!normalizedTo) {
      const errMsg = 'Invalid mobile number format.';
      await recordCommunicationLog({
        channel: 'sms',
        category: params.category,
        provider: cfg.sms_provider,
        recipientMasked: maskedRecipient,
        status: 'failed',
        errorMessage: errMsg,
        retryCount: params.retryCount || 0,
      });
      return { success: false, provider: cfg.sms_provider, error: errMsg };
    }

    // Explicit Sandbox Mode: simulates delivery cleanly without masquerading as live carrier delivery
    if (cfg.sms_sandbox_mode) {
      const entry: SandboxSmsPreview = {
        id: `sbx_sms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        toMasked: maskedRecipient,
        toNormalized: normalizedTo,
        category: params.category,
        provider: `${cfg.sms_provider} (Sandbox)`,
        createdAt: new Date().toISOString(),
        bodyPreview: params.message,
      };
      sandboxOutbox.unshift(entry);
      if (sandboxOutbox.length > 50) sandboxOutbox.length = 50;

      await recordCommunicationLog({
        channel: 'sms',
        category: params.category,
        provider: cfg.sms_provider,
        recipientMasked: maskedRecipient,
        status: 'sandbox',
        retryCount: params.retryCount || 0,
        metadata: { sandbox: true },
      });

      return {
        success: true,
        sandbox: true,
        provider: cfg.sms_provider,
        messageId: entry.id,
      };
    }

    if (!params.skipEnabledCheck && !cfg.sms_enabled) {
      const errMsg =
        'SMS Gateway is disabled. Enable SMS delivery or activate Sandbox Test Mode in Super Admin Communication Settings.';
      await recordCommunicationLog({
        channel: 'sms',
        category: params.category,
        provider: cfg.sms_provider,
        recipientMasked: maskedRecipient,
        status: 'failed',
        errorMessage: errMsg,
        retryCount: params.retryCount || 0,
      });
      return { success: false, provider: cfg.sms_provider, error: errMsg };
    }

    try {
      const result = await dispatchViaProvider(cfg.sms_provider, {
        apiUrl: cfg.sms_api_url,
        apiKey: cfg.sms_api_key,
        apiSecret: cfg.sms_api_secret,
        username: cfg.sms_username,
        senderId: cfg.sms_sender_id,
        to: normalizedTo,
        message: params.message,
      });

      const log = await recordCommunicationLog({
        channel: 'sms',
        category: params.category,
        provider: cfg.sms_provider,
        recipientMasked: maskedRecipient,
        status: 'sent',
        retryCount: params.retryCount || 0,
        metadata: result.messageId ? { messageId: result.messageId } : undefined,
      });
      if (result.trackingId) await trackSmsDelivery(log.id, result.trackingId, normalizedTo);

      return {
        success: true,
        sandbox: false,
        provider: cfg.sms_provider,
        messageId: result.messageId,
      };
    } catch (err: any) {
      const cleanErr = scrubSensitiveText(err?.message || 'SMS provider request failed.', [
        cfg.sms_api_key,
        cfg.sms_api_secret,
      ]);

      await recordCommunicationLog({
        channel: 'sms',
        category: params.category,
        provider: cfg.sms_provider,
        recipientMasked: maskedRecipient,
        status: 'failed',
        errorMessage: cleanErr,
        retryCount: params.retryCount || 0,
        secretsToScrub: [cfg.sms_api_key, cfg.sms_api_secret],
      });

      return {
        success: false,
        provider: cfg.sms_provider,
        error: cleanErr,
        // After a timeout the provider may still have sent the message.
        maybeSent: err?.name === 'TimeoutError',
      };
    }
  },

  async testSmsConnection(params: {
    testPhone: string;
    actor?: { id?: string; name?: string; email?: string; role?: string; ip?: string };
  }): Promise<SmsDispatchResult> {
    const normalized = normalizeMobileNumber(params.testPhone);
    if (!normalized) {
      const errMsg = 'Please enter a valid mobile number (e.g. +8801712345678).';
      await updateSmsConnectionTestResult('error', errMsg);
      return { success: false, status: 'error', provider: (await getCommunicationRuntimeConfig()).sms_provider, error: errMsg, message: errMsg };
    }

    const res = await this.sendSms({
      to: normalized,
      message: 'AR Market BD SMS Gateway test message. Connection verified.',
      category: 'connection_test',
      skipEnabledCheck: true,
    });

    if (res.success) {
      await updateSmsConnectionTestResult(res.sandbox ? 'sandbox' : 'connected', null);
    } else {
      await updateSmsConnectionTestResult('error', res.error || 'SMS connection test failed.');
    }

    await db.recordActivityLog({
      action: 'Tested SMS Gateway Connection',
      category: 'system',
      actor_id: params.actor?.id,
      actor_name: params.actor?.name || 'Admin',
      actor_email: params.actor?.email,
      actor_role: params.actor?.role || 'admin',
      ip: params.actor?.ip,
      status: res.success ? 'success' : 'failed',
      details: res.success
        ? `Test SMS succeeded (${res.sandbox ? 'Sandbox Mode' : res.provider}) to ${maskPhoneNumber(normalized)}`
        : `Test SMS failed (${res.provider}): ${res.error}`,
    });

    return {
      ...res,
      status: res.success ? (res.sandbox ? 'sandbox' : 'connected') : 'error',
      message: res.success ? 'SMS gateway connection verified successfully.' : (res.error || 'Connection failed'),
    };
  },

  /**
   * Used strictly by automated unit/integration tests to verify formatted OTP SMS messages.
   */
  getSandboxOutboxForTesting(): SandboxSmsPreview[] {
    return [...sandboxOutbox];
  },

  clearSandboxOutbox(): void {
    sandboxOutbox.length = 0;
  },
};
