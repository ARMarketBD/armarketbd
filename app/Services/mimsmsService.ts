import { SMS_LOW_BALANCE_ALERT } from '../../config/app';
import { database } from '../../database/drizzle';
import { db } from '../Repositories/db';
import {
  CommunicationRuntimeConfig,
  getCommunicationRuntimeConfig,
  invalidateCommunicationSettingsCache,
  validateExternalGatewayUrl,
} from './communicationSettingsService';
import { decryptSecret, encryptSecret, scrubSensitiveText } from './cryptoService';

const DEFAULT_SMS_URL = 'https://api.mimsms.com/api/V2/SMS';
const MINUTE = 60_000;
/** Reports are ready about 5 minutes after sending. Each entry is the wait before the next check. */
const REPORT_DELAYS_MINUTES = [5, 10, 30, 120, 480, 960];
/** The phone number is deleted after this time even if no final result arrives. */
const REPORT_MAX_AGE_MS = 48 * 60 * MINUTE;
const BALANCE_CHECK_INTERVAL_MS = 6 * 60 * MINUTE;
const EXPIRY_ALERT_DAYS = 7;

export type SmsDeliveryResult = 'delivered' | 'undelivered' | 'waiting';

async function post(cfg: CommunicationRuntimeConfig, method: string, body: Record<string, unknown>): Promise<any> {
  if (cfg.sms_provider !== 'mimsms') throw new Error('MiMSMS is not the selected SMS provider.');
  if (!cfg.sms_api_key || !cfg.sms_username) throw new Error('MiMSMS username and API key are required.');
  const base = validateExternalGatewayUrl(cfg.sms_api_url || DEFAULT_SMS_URL, false);
  const res = await fetch(new URL(method, base).toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ apiKey: cfg.sms_api_key, userName: cfg.sms_username, ...body }),
    signal: AbortSignal.timeout(12000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || String(data?.statusCode || '') !== '200') {
    throw new Error(`MiMSMS error (HTTP ${res.status}, code ${data?.statusCode || 'none'}).`);
  }
  return data;
}

/** MiMSMS lists code 0 for both delivered and failed messages, so only the text is used. */
export function readDeliveryResult(operatorStatus: unknown): SmsDeliveryResult {
  const text = String(operatorStatus || '').toLowerCase();
  if (/undeliver|not deliver|fail|reject|expire|invalid|block/.test(text)) return 'undelivered';
  return /deliver/.test(text) && !/deliver(y|ing) (pending|progress)|pending/.test(text) ? 'delivered' : 'waiting';
}

/** Never throws: the SMS is already sent, and an error here would make the queue send it again. */
export async function trackSmsDelivery(logId: string, trackingId: string, phone: string): Promise<void> {
  try {
    const now = Date.now();
    await database
      .prepare(
        `INSERT OR IGNORE INTO sms_delivery_checks (log_id, tracking_id, recipient_enc, attempts, next_check_at, created_at)
         VALUES (?, ?, ?, 0, ?, ?)`
      )
      .run(
        logId,
        trackingId,
        encryptSecret(phone.replace(/^\+/, '')),
        new Date(now + REPORT_DELAYS_MINUTES[0] * MINUTE).toISOString(),
        new Date(now).toISOString()
      );
    await database.prepare("UPDATE communication_logs SET status = 'waiting' WHERE id = ?").run(logId);
  } catch (err) {
    console.warn('[MiMSMS] Could not track an SMS delivery report:', scrubSensitiveText(err));
  }
}

async function finishCheck(logId: string, status: 'delivered' | 'undelivered' | 'unconfirmed', detail: string | null): Promise<void> {
  await database.prepare('UPDATE communication_logs SET status = ?, error_message = ? WHERE id = ?').run(status, detail, logId);
  await database.prepare('DELETE FROM sms_delivery_checks WHERE log_id = ?').run(logId);
}

let checkingReports = false;

export async function processSmsDeliveryReports(limit = 20): Promise<number> {
  if (checkingReports) return 0;
  checkingReports = true;
  let finished = 0;
  try {
    const now = Date.now();
    const cutoff = new Date(now - REPORT_MAX_AGE_MS).toISOString();
    const expired = await database.prepare('SELECT log_id FROM sms_delivery_checks WHERE created_at <= ?').all(cutoff) as any[];
    for (const row of expired) {
      await finishCheck(row.log_id, 'unconfirmed', 'No delivery report was received.');
      finished += 1;
    }

    const cfg = await getCommunicationRuntimeConfig();
    if (cfg.sms_provider !== 'mimsms') return finished;
    const due = await database
      .prepare('SELECT * FROM sms_delivery_checks WHERE next_check_at <= ? ORDER BY next_check_at LIMIT ?')
      .all(new Date(now).toISOString(), limit) as any[];

    for (const row of due) {
      let result: SmsDeliveryResult = 'waiting';
      let detail = '';
      try {
        const data = await post(cfg, 'DlrApi', {
          mobileNumber: decryptSecret(row.recipient_enc),
          trackingId: row.tracking_id,
        });
        result = readDeliveryResult(data.operatorStatus);
        detail = String(data.operatorStatus || '').replace(/\d{4,}/g, '[REDACTED]').slice(0, 200);
      } catch {
        // Try again at the next scheduled time.
      }
      const attempts = Number(row.attempts) + 1;
      if (result !== 'waiting') {
        await finishCheck(row.log_id, result, result === 'undelivered' ? detail || 'Not delivered.' : null);
        finished += 1;
      } else if (attempts >= REPORT_DELAYS_MINUTES.length) {
        await finishCheck(row.log_id, 'unconfirmed', 'No final delivery report was received.');
        finished += 1;
      } else {
        await database
          .prepare('UPDATE sms_delivery_checks SET attempts = ?, next_check_at = ? WHERE log_id = ?')
          .run(attempts, new Date(Date.now() + REPORT_DELAYS_MINUTES[attempts] * MINUTE).toISOString(), row.log_id);
      }
    }
  } finally {
    checkingReports = false;
  }
  return finished;
}

export interface SmsBalance {
  balance: number;
  expiresAt: string | null;
  checkedAt: string;
}

/** Reads the balance and alerts admins once each time it becomes low or close to expiry. */
export async function refreshSmsBalance(): Promise<SmsBalance> {
  const data = await post(await getCommunicationRuntimeConfig(), 'BalanceCheck', {});
  const entry = [data.data].flat(2)[0] as any;
  const balance = Number(String(entry?.balance ?? '').replace(/,/g, '').trim() || NaN);
  if (!Number.isFinite(balance)) throw new Error('MiMSMS returned a balance that could not be read.');
  const expiresAt = entry?.expair_Date ? String(entry.expair_Date).slice(0, 40) : null;
  const checkedAt = new Date().toISOString();

  const reasons: string[] = [];
  if (balance < SMS_LOW_BALANCE_ALERT) reasons.push('low');
  const expiryMs = expiresAt ? Date.parse(expiresAt) : NaN;
  if (Number.isFinite(expiryMs) && expiryMs - Date.now() < EXPIRY_ALERT_DAYS * 24 * 60 * MINUTE) reasons.push('expiry');

  const row = await database.prepare("SELECT sms_balance_alerts FROM communication_settings WHERE id = 'default'").get() as any;
  const alreadySent = String(row?.sms_balance_alerts || '').split(',');
  await database
    .prepare(
      `UPDATE communication_settings
       SET sms_balance = ?, sms_balance_expires_at = ?, sms_balance_checked_at = ?, sms_balance_alerts = ?
       WHERE id = 'default'`
    )
    .run(balance, expiresAt, checkedAt, reasons.join(','));
  invalidateCommunicationSettingsCache();

  const notify = async (title: string, message: string) => await db.notifyAdmins(title, message, 'alert', 'communication-sms');
  if (reasons.includes('low') && !alreadySent.includes('low')) {
    await notify('SMS balance is low', `The MiMSMS balance is ${balance}. Add credit so OTP messages keep working.`);
  }
  if (reasons.includes('expiry') && !alreadySent.includes('expiry')) {
    await notify('SMS credit expires soon', `The MiMSMS credit expires on ${expiresAt}. Renew it so OTP messages keep working.`);
  }
  return { balance, expiresAt, checkedAt };
}

let lastBalanceAttempt = 0;

export async function runMimsmsMaintenance(): Promise<void> {
  await processSmsDeliveryReports();
  const cfg = await getCommunicationRuntimeConfig();
  const isReady = cfg.sms_enabled && cfg.sms_provider === 'mimsms' && cfg.sms_api_key && cfg.sms_username;
  if (!isReady || Date.now() - lastBalanceAttempt < BALANCE_CHECK_INTERVAL_MS) return;
  lastBalanceAttempt = Date.now();
  await refreshSmsBalance();
}

let timer: NodeJS.Timeout | null = null;

export function startMimsmsWorker(): void {
  if (timer) return;
  timer = setInterval(() => {
    runMimsmsMaintenance().catch((err) => console.warn('[MiMSMS] Background check failed:', scrubSensitiveText(err)));
  }, MINUTE);
  timer.unref?.();
}
