import crypto from 'crypto';
import net from 'net';
import { database } from '../../database/drizzle';
import { db } from '../Repositories/db';
import {
  EMAIL_DEFAULT_PROVIDER,
  EMAIL_ENABLED_DEFAULT,
  PLATFORM_NAME,
  SMS_DEFAULT_PROVIDER,
  SMS_ENABLED_DEFAULT,
} from '../../config/app';
import {
  decryptSecret,
  encryptSecret,
  maskSecretPreview,
  scrubSensitiveText,
} from './cryptoService';

export type SmsProviderKey = 'ssl_wireless' | 'bulksmsbd' | 'mimsms' | 'twilio' | 'custom_http';
export type EmailProviderKey = 'custom_smtp' | 'sendgrid' | 'mailgun' | 'resend';

export interface CommunicationRuntimeConfig {
  sms_enabled: boolean;
  sms_provider: SmsProviderKey;
  sms_api_url: string;
  sms_api_key: string;
  sms_api_secret: string;
  sms_username: string;
  sms_order_updates_enabled: boolean;
  sms_balance: number | null;
  sms_balance_expires_at: string | null;
  sms_balance_checked_at: string | null;
  sms_sender_id: string;
  sms_sandbox_mode: boolean;
  sms_connection_status: string;
  sms_last_tested_at: string | null;
  sms_last_error: string | null;
  email_enabled: boolean;
  email_provider: EmailProviderKey;
  email_smtp_host: string;
  email_smtp_port: number;
  email_smtp_secure: boolean;
  email_smtp_user: string;
  email_smtp_pass: string;
  email_api_url: string;
  email_api_key: string;
  email_domain: string;
  email_sender_address: string;
  email_sender_name: string;
  email_sandbox_mode: boolean;
  email_connection_status: string;
  email_last_tested_at: string | null;
  email_last_error: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface CommunicationSettingsMaskedView {
  sms_enabled: boolean;
  sms_provider: SmsProviderKey;
  sms_api_url: string;
  has_sms_api_key: boolean;
  sms_api_key_masked: string;
  has_sms_api_secret: boolean;
  sms_api_secret_masked: string;
  sms_username: string;
  sms_order_updates_enabled: boolean;
  sms_balance: number | null;
  sms_balance_expires_at: string | null;
  sms_balance_checked_at: string | null;
  sms_sender_id: string;
  sms_sandbox_mode: boolean;
  sms_connection_status: string;
  sms_last_tested_at: string | null;
  sms_last_error: string | null;
  email_enabled: boolean;
  email_provider: EmailProviderKey;
  email_smtp_host: string;
  email_smtp_port: number;
  email_smtp_secure: boolean;
  email_smtp_user: string;
  has_email_smtp_pass: boolean;
  email_smtp_pass_masked: string;
  email_api_url: string;
  has_email_api_key: boolean;
  email_api_key_masked: string;
  email_domain: string;
  email_sender_address: string;
  email_sender_name: string;
  email_sandbox_mode: boolean;
  email_connection_status: string;
  email_last_tested_at: string | null;
  email_last_error: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface CommunicationLogEntry {
  id: string;
  channel: 'sms' | 'email' | 'in_app';
  category: string;
  provider: string;
  recipient_masked: string;
  status: string;
  error_message: string | null;
  retry_count: number;
  metadata_json: string | null;
  created_at: string;
}

const VALID_SMS_PROVIDERS: SmsProviderKey[] = ['ssl_wireless', 'bulksmsbd', 'mimsms', 'twilio', 'custom_http'];
const VALID_EMAIL_PROVIDERS: EmailProviderKey[] = ['custom_smtp', 'sendgrid', 'mailgun', 'resend'];

let cachedRow: any | null = null;

function isPrivateOrMetadataIp(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!clean) return true;
  if (clean === '169.254.169.254' || clean === 'metadata.google.internal' || clean === 'metadata') {
    return true;
  }
  const ipVer = net.isIP(clean);
  if (ipVer === 4) {
    const parts = clean.split('.').map(Number);
    // Block AWS/GCP link-local metadata 169.254.x.x & 0.0.0.0
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 0) return true;
  }
  return false;
}

export function validateExternalGatewayUrl(rawUrl: string, allowEmpty = true): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    if (allowEmpty) return '';
    throw new Error('Gateway API URL is required.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid Gateway URL format. Must start with https:// or http://.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Gateway URL must use http:// or https:// protocol.');
  }
  if (isPrivateOrMetadataIp(parsed.hostname)) {
    throw new Error('Gateway URL hostname is blocked by security policy.');
  }
  return parsed.toString();
}

/** True when both addresses belong to the same server, so a saved key may be sent to either. */
export function isSameGateway(a: string, b: string): boolean {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}

export function validateSmtpHost(rawHost: string, allowEmpty = true): string {
  const trimmed = String(rawHost || '').trim();
  if (!trimmed) {
    if (allowEmpty) return '';
    throw new Error('SMTP Host is required.');
  }
  if (/[\s/\\]/.test(trimmed) || isPrivateOrMetadataIp(trimmed)) {
    throw new Error('Invalid or restricted SMTP Host.');
  }
  return trimmed;
}

function normalizeSmsProvider(val: unknown): SmsProviderKey {
  const s = String(val || '').trim().toLowerCase() as SmsProviderKey;
  return VALID_SMS_PROVIDERS.includes(s) ? s : 'ssl_wireless';
}

function normalizeEmailProvider(val: unknown): EmailProviderKey {
  const s = String(val || '').trim().toLowerCase() as EmailProviderKey;
  return VALID_EMAIL_PROVIDERS.includes(s) ? s : 'custom_smtp';
}

async function ensureSettingsRow(): Promise<any> {
  if (cachedRow) return cachedRow;

  const existing = await database.prepare("SELECT * FROM communication_settings WHERE id = 'default'").get() as any;
  if (existing) {
    cachedRow = existing;
    return existing;
  }

  const nowIso = new Date().toISOString();
  const defaultSmsProvider = normalizeSmsProvider(SMS_DEFAULT_PROVIDER);
  const defaultEmailProvider = normalizeEmailProvider(EMAIL_DEFAULT_PROVIDER);

  await database
    .prepare(
      `INSERT OR IGNORE INTO communication_settings (
        id, sms_enabled, sms_provider, sms_api_url, sms_api_key_enc, sms_api_secret_enc,
        sms_sender_id, sms_sandbox_mode, sms_connection_status,
        email_enabled, email_provider, email_smtp_host, email_smtp_port, email_smtp_secure,
        email_smtp_user, email_smtp_pass_enc, email_api_url, email_api_key_enc,
        email_domain, email_sender_address, email_sender_name, email_sandbox_mode, email_connection_status,
        updated_by, updated_at
      ) VALUES (
        'default', ?, ?, '', '', '',
        'AR Market BD', 0, 'disconnected',
        ?, ?, '', 587, 0,
        '', '', '', '',
        '', '', ?, 0, 'disconnected',
        'system', ?
      )`
    )
    .run(
      SMS_ENABLED_DEFAULT ? 1 : 0,
      defaultSmsProvider,
      EMAIL_ENABLED_DEFAULT ? 1 : 0,
      defaultEmailProvider,
      PLATFORM_NAME,
      nowIso
    );

  const created = await database.prepare("SELECT * FROM communication_settings WHERE id = 'default'").get() as any;
  cachedRow = created;
  return created;
}

export function invalidateCommunicationSettingsCache(): void {
  cachedRow = null;
}

export async function getCommunicationRuntimeConfig(): Promise<CommunicationRuntimeConfig> {
  const row = await ensureSettingsRow();
  return {
    sms_enabled: Boolean(row.sms_enabled),
    sms_provider: normalizeSmsProvider(row.sms_provider),
    sms_api_url: String(row.sms_api_url || ''),
    sms_api_key: decryptSecret(row.sms_api_key_enc),
    sms_api_secret: decryptSecret(row.sms_api_secret_enc),
    sms_username: String(row.sms_username || ''),
    sms_order_updates_enabled: Boolean(row.sms_order_updates_enabled),
    sms_balance: row.sms_balance ?? null,
    sms_balance_expires_at: row.sms_balance_expires_at || null,
    sms_balance_checked_at: row.sms_balance_checked_at || null,
    sms_sender_id: String(row.sms_sender_id || ''),
    sms_sandbox_mode: Boolean(row.sms_sandbox_mode),
    sms_connection_status: String(row.sms_connection_status || 'disconnected'),
    sms_last_tested_at: row.sms_last_tested_at || null,
    sms_last_error: row.sms_last_error || null,
    email_enabled: Boolean(row.email_enabled),
    email_provider: normalizeEmailProvider(row.email_provider),
    email_smtp_host: String(row.email_smtp_host || ''),
    email_smtp_port: Number(row.email_smtp_port || 587),
    email_smtp_secure: Boolean(row.email_smtp_secure),
    email_smtp_user: String(row.email_smtp_user || ''),
    email_smtp_pass: decryptSecret(row.email_smtp_pass_enc),
    email_api_url: String(row.email_api_url || ''),
    email_api_key: decryptSecret(row.email_api_key_enc),
    email_domain: String(row.email_domain || ''),
    email_sender_address: String(row.email_sender_address || ''),
    email_sender_name: String(row.email_sender_name || PLATFORM_NAME),
    email_sandbox_mode: Boolean(row.email_sandbox_mode),
    email_connection_status: String(row.email_connection_status || 'disconnected'),
    email_last_tested_at: row.email_last_tested_at || null,
    email_last_error: row.email_last_error || null,
    updated_by: row.updated_by || null,
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

export async function getCommunicationSettingsMasked(): Promise<CommunicationSettingsMaskedView> {
  const row = await ensureSettingsRow();
  const smsKeyEnc = String(row.sms_api_key_enc || '');
  const smsSecretEnc = String(row.sms_api_secret_enc || '');
  const emailSmtpPassEnc = String(row.email_smtp_pass_enc || '');
  const emailApiKeyEnc = String(row.email_api_key_enc || '');

  return {
    sms_enabled: Boolean(row.sms_enabled),
    sms_provider: normalizeSmsProvider(row.sms_provider),
    sms_api_url: String(row.sms_api_url || ''),
    has_sms_api_key: Boolean(smsKeyEnc),
    sms_api_key_masked: smsKeyEnc ? maskSecretPreview(smsKeyEnc) : '',
    has_sms_api_secret: Boolean(smsSecretEnc),
    sms_api_secret_masked: smsSecretEnc ? maskSecretPreview(smsSecretEnc) : '',
    sms_username: String(row.sms_username || ''),
    sms_order_updates_enabled: Boolean(row.sms_order_updates_enabled),
    sms_balance: row.sms_balance ?? null,
    sms_balance_expires_at: row.sms_balance_expires_at || null,
    sms_balance_checked_at: row.sms_balance_checked_at || null,
    sms_sender_id: String(row.sms_sender_id || ''),
    sms_sandbox_mode: Boolean(row.sms_sandbox_mode),
    sms_connection_status: String(row.sms_connection_status || 'disconnected'),
    sms_last_tested_at: row.sms_last_tested_at || null,
    sms_last_error: row.sms_last_error || null,
    email_enabled: Boolean(row.email_enabled),
    email_provider: normalizeEmailProvider(row.email_provider),
    email_smtp_host: String(row.email_smtp_host || ''),
    email_smtp_port: Number(row.email_smtp_port || 587),
    email_smtp_secure: Boolean(row.email_smtp_secure),
    email_smtp_user: String(row.email_smtp_user || ''),
    has_email_smtp_pass: Boolean(emailSmtpPassEnc),
    email_smtp_pass_masked: emailSmtpPassEnc ? maskSecretPreview(emailSmtpPassEnc) : '',
    email_api_url: String(row.email_api_url || ''),
    has_email_api_key: Boolean(emailApiKeyEnc),
    email_api_key_masked: emailApiKeyEnc ? maskSecretPreview(emailApiKeyEnc) : '',
    email_domain: String(row.email_domain || ''),
    email_sender_address: String(row.email_sender_address || ''),
    email_sender_name: String(row.email_sender_name || PLATFORM_NAME),
    email_sandbox_mode: Boolean(row.email_sandbox_mode),
    email_connection_status: String(row.email_connection_status || 'disconnected'),
    email_last_tested_at: row.email_last_tested_at || null,
    email_last_error: row.email_last_error || null,
    updated_by: row.updated_by || null,
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

function isMaskedOrUnchangedSecretInput(rawInput: unknown, existingEnc: string): boolean {
  if (rawInput === undefined || rawInput === null) return true;
  const trimmed = String(rawInput).trim();
  if (!trimmed) return true;
  if (/^[•*]+/.test(trimmed)) return true;
  if (existingEnc && trimmed === maskSecretPreview(existingEnc)) return true;
  return false;
}

export async function saveSmsGatewaySettings(
  payload: {
    sms_enabled?: boolean;
    sms_provider?: string;
    sms_api_url?: string;
    sms_api_key?: string;
    sms_api_secret?: string;
    clear_sms_api_key?: boolean;
    clear_sms_api_secret?: boolean;
    sms_username?: string;
    sms_order_updates_enabled?: boolean;
    sms_sender_id?: string;
    sms_sandbox_mode?: boolean;
  },
  actor?: { id?: string; name?: string; email?: string; role?: string; ip?: string }
): Promise<CommunicationSettingsMaskedView> {
  return database.transaction(async () => {
    const current = await ensureSettingsRow();
    const provider = payload.sms_provider ? normalizeSmsProvider(payload.sms_provider) : normalizeSmsProvider(current.sms_provider);
    const apiUrl =
      payload.sms_api_url !== undefined
        ? validateExternalGatewayUrl(payload.sms_api_url, true)
        : String(current.sms_api_url || '');

    let nextKeyEnc = String(current.sms_api_key_enc || '');
    if (payload.clear_sms_api_key) {
      nextKeyEnc = '';
    } else if (!isMaskedOrUnchangedSecretInput(payload.sms_api_key, nextKeyEnc)) {
      nextKeyEnc = encryptSecret(payload.sms_api_key);
    }

    let nextSecretEnc = String(current.sms_api_secret_enc || '');
    if (payload.clear_sms_api_secret) {
      nextSecretEnc = '';
    } else if (!isMaskedOrUnchangedSecretInput(payload.sms_api_secret, nextSecretEnc)) {
      nextSecretEnc = encryptSecret(payload.sms_api_secret);
    }

    const smsEnabled = payload.sms_enabled !== undefined ? (payload.sms_enabled ? 1 : 0) : Number(current.sms_enabled || 0);
    const smsSandbox = payload.sms_sandbox_mode !== undefined ? (payload.sms_sandbox_mode ? 1 : 0) : Number(current.sms_sandbox_mode || 0);
    const username = payload.sms_username !== undefined ? String(payload.sms_username).trim().slice(0, 120) : String(current.sms_username || '');
    const orderUpdates =
      payload.sms_order_updates_enabled !== undefined
        ? (payload.sms_order_updates_enabled ? 1 : 0)
        : Number(current.sms_order_updates_enabled || 0);
    // A saved balance belongs to one account, so clear it when the account changes.
    const accountChanged =
      provider !== current.sms_provider || username !== String(current.sms_username || '') || nextKeyEnc !== current.sms_api_key_enc;
    const senderId = payload.sms_sender_id !== undefined ? String(payload.sms_sender_id).trim().slice(0, 40) : String(current.sms_sender_id || '');
    const nowIso = new Date().toISOString();

    // Reset connection status to 'disconnected' (or 'sandbox') when configuration changes until verified
    const nextStatus = smsSandbox ? 'sandbox' : 'disconnected';

    await database
      .prepare(
        `UPDATE communication_settings
       SET sms_enabled = ?, sms_provider = ?, sms_api_url = ?, sms_api_key_enc = ?, sms_api_secret_enc = ?,
           sms_username = ?, sms_order_updates_enabled = ?, sms_sender_id = ?, sms_sandbox_mode = ?, sms_connection_status = ?, sms_last_error = NULL,
           updated_by = ?, updated_at = ?
       WHERE id = 'default'`
      )
      .run(
        smsEnabled,
        provider,
        apiUrl,
        nextKeyEnc,
        nextSecretEnc,
        username,
        orderUpdates,
        senderId,
        smsSandbox,
        nextStatus,
        actor?.email || actor?.id || 'admin',
        nowIso
      );

    if (accountChanged) {
      await database
        .prepare(
          `UPDATE communication_settings
         SET sms_balance = NULL, sms_balance_expires_at = NULL, sms_balance_checked_at = NULL, sms_balance_alerts = NULL
         WHERE id = 'default'`
        )
        .run();
    }

    invalidateCommunicationSettingsCache();

    await db.recordActivityLog({
      action: 'Updated SMS Gateway Settings',
      category: 'system',
      actor_id: actor?.id,
      actor_name: actor?.name || 'Admin',
      actor_email: actor?.email,
      actor_role: actor?.role || 'admin',
      ip: actor?.ip,
      status: 'success',
      details: `Provider=${provider}, Enabled=${Boolean(smsEnabled)}, Sandbox=${Boolean(smsSandbox)}, SenderID=${senderId || 'unset'}`,
    });

    return await getCommunicationSettingsMasked();
  });
}

export async function saveEmailGatewaySettings(
  payload: {
    email_enabled?: boolean;
    email_provider?: string;
    email_smtp_host?: string;
    email_smtp_port?: number;
    email_smtp_secure?: boolean;
    email_smtp_user?: string;
    email_smtp_pass?: string;
    clear_email_smtp_pass?: boolean;
    email_api_url?: string;
    email_api_key?: string;
    clear_email_api_key?: boolean;
    email_domain?: string;
    email_sender_address?: string;
    email_sender_name?: string;
    email_sandbox_mode?: boolean;
  },
  actor?: { id?: string; name?: string; email?: string; role?: string; ip?: string }
): Promise<CommunicationSettingsMaskedView> {
  const current = await ensureSettingsRow();
  const provider = payload.email_provider
    ? normalizeEmailProvider(payload.email_provider)
    : normalizeEmailProvider(current.email_provider);

  const smtpHost =
    payload.email_smtp_host !== undefined
      ? validateSmtpHost(payload.email_smtp_host, true)
      : String(current.email_smtp_host || '');

  const smtpPortRaw = payload.email_smtp_port !== undefined ? Number(payload.email_smtp_port) : Number(current.email_smtp_port || 587);
  const smtpPort = Number.isFinite(smtpPortRaw) && smtpPortRaw >= 1 && smtpPortRaw <= 65535 ? Math.floor(smtpPortRaw) : 587;
  const smtpSecure = payload.email_smtp_secure !== undefined ? (payload.email_smtp_secure ? 1 : 0) : Number(current.email_smtp_secure || 0);
  const smtpUser = payload.email_smtp_user !== undefined ? String(payload.email_smtp_user).trim() : String(current.email_smtp_user || '');

  let nextSmtpPassEnc = String(current.email_smtp_pass_enc || '');
  if (payload.clear_email_smtp_pass) {
    nextSmtpPassEnc = '';
  } else if (!isMaskedOrUnchangedSecretInput(payload.email_smtp_pass, nextSmtpPassEnc)) {
    nextSmtpPassEnc = encryptSecret(payload.email_smtp_pass);
  }

  const apiUrl =
    payload.email_api_url !== undefined
      ? validateExternalGatewayUrl(payload.email_api_url, true)
      : String(current.email_api_url || '');

  let nextApiKeyEnc = String(current.email_api_key_enc || '');
  if (payload.clear_email_api_key) {
    nextApiKeyEnc = '';
  } else if (!isMaskedOrUnchangedSecretInput(payload.email_api_key, nextApiKeyEnc)) {
    nextApiKeyEnc = encryptSecret(payload.email_api_key);
  }

  const emailDomain = payload.email_domain !== undefined ? String(payload.email_domain).trim() : String(current.email_domain || '');
  const senderAddress =
    payload.email_sender_address !== undefined
      ? String(payload.email_sender_address).trim()
      : String(current.email_sender_address || '');
  if (senderAddress && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderAddress)) {
    throw new Error('Sender Email address must be valid.');
  }

  const senderName =
    payload.email_sender_name !== undefined
      ? String(payload.email_sender_name).trim() || PLATFORM_NAME
      : String(current.email_sender_name || PLATFORM_NAME);

  const emailEnabled = payload.email_enabled !== undefined ? (payload.email_enabled ? 1 : 0) : Number(current.email_enabled || 0);
  const emailSandbox = payload.email_sandbox_mode !== undefined ? (payload.email_sandbox_mode ? 1 : 0) : Number(current.email_sandbox_mode || 0);
  const nowIso = new Date().toISOString();
  const nextStatus = emailSandbox ? 'sandbox' : 'disconnected';

  await database
    .prepare(
      `UPDATE communication_settings
       SET email_enabled = ?, email_provider = ?, email_smtp_host = ?, email_smtp_port = ?, email_smtp_secure = ?,
           email_smtp_user = ?, email_smtp_pass_enc = ?, email_api_url = ?, email_api_key_enc = ?,
           email_domain = ?, email_sender_address = ?, email_sender_name = ?, email_sandbox_mode = ?,
           email_connection_status = ?, email_last_error = NULL, updated_by = ?, updated_at = ?
       WHERE id = 'default'`
    )
    .run(
      emailEnabled,
      provider,
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser,
      nextSmtpPassEnc,
      apiUrl,
      nextApiKeyEnc,
      emailDomain,
      senderAddress,
      senderName,
      emailSandbox,
      nextStatus,
      actor?.email || actor?.id || 'admin',
      nowIso
    );

  invalidateCommunicationSettingsCache();

  await db.recordActivityLog({
    action: 'Updated Email Gateway Settings',
    category: 'system',
    actor_id: actor?.id,
    actor_name: actor?.name || 'Admin',
    actor_email: actor?.email,
    actor_role: actor?.role || 'admin',
    ip: actor?.ip,
    status: 'success',
    details: `Provider=${provider}, Enabled=${Boolean(emailEnabled)}, Sandbox=${Boolean(emailSandbox)}, Sender=${senderAddress || 'unset'}`,
  });

  return await getCommunicationSettingsMasked();
}

export async function updateSmsConnectionTestResult(status: 'connected' | 'error' | 'sandbox' | 'disconnected', errorMessage?: string | null): Promise<void> {
  await ensureSettingsRow();
  const nowIso = new Date().toISOString();
  await database
    .prepare(
      `UPDATE communication_settings
       SET sms_connection_status = ?, sms_last_tested_at = ?, sms_last_error = ?, updated_at = ?
       WHERE id = 'default'`
    )
    .run(status, nowIso, errorMessage ? scrubSensitiveText(errorMessage) : null, nowIso);
  invalidateCommunicationSettingsCache();
}

export async function updateEmailConnectionTestResult(status: 'connected' | 'error' | 'sandbox' | 'disconnected', errorMessage?: string | null): Promise<void> {
  await ensureSettingsRow();
  const nowIso = new Date().toISOString();
  await database
    .prepare(
      `UPDATE communication_settings
       SET email_connection_status = ?, email_last_tested_at = ?, email_last_error = ?, updated_at = ?
       WHERE id = 'default'`
    )
    .run(status, nowIso, errorMessage ? scrubSensitiveText(errorMessage) : null, nowIso);
  invalidateCommunicationSettingsCache();
}

export async function recordCommunicationLog(input: {
  channel: 'sms' | 'email' | 'in_app';
  category: string;
  provider: string;
  recipientMasked: string;
  status: string;
  errorMessage?: string | null;
  retryCount?: number;
  metadata?: Record<string, unknown>;
  secretsToScrub?: string[];
}): Promise<CommunicationLogEntry> {
  const id = `clog_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const nowIso = new Date().toISOString();

  // Strictly scrub any secrets, OTPs, passwords, or reset tokens from metadata & errors
  let cleanMetaJson: string | null = null;
  if (input.metadata) {
    const sanitized: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input.metadata)) {
      const kl = k.toLowerCase();
      if (kl.includes('otp') || kl.includes('password') || kl.includes('secret') || kl.includes('token') || kl.includes('api_key')) {
        continue;
      }
      sanitized[k] = typeof v === 'string' ? scrubSensitiveText(v, input.secretsToScrub) : v;
    }
    cleanMetaJson = JSON.stringify(sanitized);
  }

  const cleanErr = input.errorMessage ? scrubSensitiveText(input.errorMessage, input.secretsToScrub) : null;

  await database
    .prepare(
      `INSERT INTO communication_logs (
        id, channel, category, provider, recipient_masked, status, error_message, retry_count, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.channel,
      input.category,
      input.provider,
      input.recipientMasked,
      input.status,
      cleanErr,
      Number(input.retryCount || 0),
      cleanMetaJson,
      nowIso
    );

  return {
    id,
    channel: input.channel,
    category: input.category,
    provider: input.provider,
    recipient_masked: input.recipientMasked,
    status: input.status,
    error_message: cleanErr,
    retry_count: Number(input.retryCount || 0),
    metadata_json: cleanMetaJson,
    created_at: nowIso,
  };
}

export async function listCommunicationLogs(filters?: {
  channel?: string;
  category?: string;
  status?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{ logs: CommunicationLogEntry[]; total: number }> {
  const conditions: string[] = [];
  const params: any[] = [];

  if (filters?.channel && filters.channel !== 'all') {
    conditions.push('channel = ?');
    params.push(filters.channel);
  }
  if (filters?.category && filters.category !== 'all') {
    conditions.push('category = ?');
    params.push(filters.category);
  }
  if (filters?.status && filters.status !== 'all') {
    conditions.push('status = ?');
    params.push(filters.status);
  }
  if (filters?.search && filters.search.trim()) {
    const q = `%${filters.search.trim()}%`;
    conditions.push('(recipient_masked LIKE ? OR provider LIKE ? OR category LIKE ? OR COALESCE(error_message, \'\') LIKE ?)');
    params.push(q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(200, Math.max(1, Number(filters?.limit || 50)));
  const offset = Math.max(0, Number(filters?.offset || 0));

  const countRow = await database.prepare(`SELECT COUNT(*) AS cnt FROM communication_logs ${whereClause}`).get(...params) as { cnt?: number };
  const rows = await database
    .prepare(`SELECT * FROM communication_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as unknown as CommunicationLogEntry[];

  return {
    logs: rows,
    total: Number(countRow?.cnt || 0),
  };
}
