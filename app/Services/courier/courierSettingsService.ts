import { INTEGRATION_SANDBOX } from '../../../config/app';
import { database } from '../../../database/drizzle';
import { isSameGateway, validateExternalGatewayUrl } from '../communicationSettingsService';
import { decryptSecret, encryptSecret, maskSecretPreview } from '../cryptoService';
import { isValidBangladeshMobile, normalizeMobileNumber } from '../smsService';
import { createPaperflyClient, PAPERFLY_DEFAULT_URL } from './paperflyClient';
import { CourierClient, CourierError } from './types';

export const COURIER_PROVIDER = 'paperfly';
export const PAYOUT_MODES = ['beftn', 'cash', 'bkash', 'rocket', 'nagad'] as const;

/** Encrypted columns and the request fields that set them. */
const SECRET_FIELDS = {
  username: 'username_enc',
  password: 'password_enc',
  api_key: 'api_key_enc',
  payout_account_number: 'payout_account_number_enc',
} as const;

const TEXT_FIELDS = {
  merchant_code: 60,
  warehouse_contact_name: 100,
  warehouse_phone: 20,
  warehouse_address: 300,
  warehouse_district: 60,
  warehouse_thana: 60,
  payout_account_name: 100,
  payout_bank_name: 100,
  payout_bank_branch: 100,
  payout_routing_number: 30,
} as const;

/** The login is sent with every request, so only https is allowed, except for the local test sandbox. */
function isSafeApiUrl(value: string): boolean {
  const url = new URL(value);
  return url.protocol === 'https:' || (INTEGRATION_SANDBOX && url.hostname === '127.0.0.1');
}

export class CourierSettingsError extends Error {
  readonly status = 400;
}

async function getRow(): Promise<any> {
  const read = async () => await database.prepare('SELECT * FROM courier_settings WHERE id = ?').get(COURIER_PROVIDER) as any;
  const existing = await read();
  if (existing) return existing;
  const now = new Date().toISOString();
  await database
    .prepare('INSERT OR IGNORE INTO courier_settings (id, provider, created_at, updated_at) VALUES (?, ?, ?, ?)')
    .run(COURIER_PROVIDER, COURIER_PROVIDER, now, now);
  return await read();
}

export interface CourierConfig {
  enabled: boolean;
  merchantCode: string;
  warehouse: { name: string; phone: string; address: string; district: string; thana: string };
  payout: { mode: string; accountName: string; accountNumber: string; bankName: string; bankBranch: string; routingNumber: string };
}

/** Server use only: holds the decrypted payout account. */
export async function getCourierConfig(): Promise<CourierConfig> {
  const row = await getRow();
  return {
    enabled: Boolean(row.is_enabled),
    merchantCode: row.merchant_code || '',
    warehouse: {
      name: row.warehouse_contact_name || '',
      phone: row.warehouse_phone || '',
      address: row.warehouse_address || '',
      district: row.warehouse_district || '',
      thana: row.warehouse_thana || '',
    },
    payout: {
      mode: row.payout_mode || '',
      accountName: row.payout_account_name || '',
      accountNumber: decryptSecret(row.payout_account_number_enc),
      bankName: row.payout_bank_name || '',
      bankBranch: row.payout_bank_branch || '',
      routingNumber: row.payout_routing_number || '',
    },
  };
}

/** Where sellers send their parcels. Null until every part of the address is saved. */
export async function getCentralWarehouse(): Promise<CourierConfig['warehouse'] | null> {
  const { warehouse } = await getCourierConfig();
  return Object.values(warehouse).every((value) => value.trim()) ? warehouse : null;
}

export async function getCourierClient(): Promise<CourierClient> {
  const row = await getRow();
  const credentials = {
    baseUrl: validateExternalGatewayUrl(row.api_base_url || PAPERFLY_DEFAULT_URL, false),
    username: decryptSecret(row.username_enc),
    password: decryptSecret(row.password_enc),
    apiKey: decryptSecret(row.api_key_enc),
  };
  if (!credentials.username || !credentials.password || !credentials.apiKey) {
    throw new CourierError('auth', 'Add the Paperfly username, password and API key in the courier settings.');
  }
  return createPaperflyClient(credentials);
}

/** Safe to send to the admin screen: secrets are only shown masked. */
export async function getCourierSettingsMasked() {
  const row = await getRow();
  const secrets = Object.fromEntries(
    Object.entries(SECRET_FIELDS).flatMap(([field, column]) => [
      [`has_${field}`, Boolean(row[column])],
      // Four letters of a password or username would give too much away.
      [`${field}_masked`, !row[column] ? '' : field === 'password' || field === 'username' ? '••••••••' : maskSecretPreview(row[column])],
    ])
  );
  const texts = Object.fromEntries(Object.keys(TEXT_FIELDS).map((field) => [field, row[field] || '']));
  return {
    provider: COURIER_PROVIDER,
    is_enabled: Boolean(row.is_enabled),
    api_base_url: row.api_base_url || PAPERFLY_DEFAULT_URL,
    ...secrets,
    ...texts,
    payout_mode: row.payout_mode || '',
    connection_status: row.connection_status,
    last_tested_at: row.last_tested_at,
    last_error: row.last_error,
    updated_at: row.updated_at,
  };
}

export async function saveCourierSettings(input: Record<string, unknown>, updatedBy: string) {
  const row = await getRow();
  const next: Record<string, string | number | null> = {};

  for (const [field, limit] of Object.entries(TEXT_FIELDS)) {
    if (input[field] === undefined) continue;
    const value = String(input[field] ?? '').trim();
    if (value.length > limit) throw new CourierSettingsError(`${field} must be ${limit} characters or fewer.`);
    next[field] = value;
  }
  if (next.warehouse_phone && !isValidBangladeshMobile(normalizeMobileNumber(String(next.warehouse_phone)))) {
    throw new CourierSettingsError('Enter a valid Bangladesh mobile number for the warehouse.');
  }
  if (input.payout_mode !== undefined) {
    const mode = String(input.payout_mode || '');
    if (mode && !PAYOUT_MODES.includes(mode as any)) throw new CourierSettingsError('Choose a valid payout method.');
    next.payout_mode = mode;
  }
  if (input.api_base_url !== undefined) {
    try {
      next.api_base_url = validateExternalGatewayUrl(String(input.api_base_url || PAPERFLY_DEFAULT_URL), false);
    } catch (err: any) {
      throw new CourierSettingsError(err?.message || 'The API address is not valid.');
    }
  }
  for (const [field, column] of Object.entries(SECRET_FIELDS)) {
    if (input[`clear_${field}`] === true) {
      next[column] = '';
      continue;
    }
    const value = String(input[field] ?? '').trim();
    // The screen shows saved secrets as dots, so dots or an empty field mean "keep the saved one".
    if (value && !/^[•*]/.test(value)) next[column] = encryptSecret(value);
  }
  const connectionChanged = ['api_base_url', 'username_enc', 'password_enc', 'api_key_enc'].some(
    (column) => next[column] !== undefined && next[column] !== row[column]
  );
  if (connectionChanged) Object.assign(next, { connection_status: 'disconnected', last_error: null });

  if (input.is_enabled !== undefined) next.is_enabled = input.is_enabled ? 1 : 0;
  const merged = { ...row, ...next };
  if (merged.is_enabled) {
    const required: Array<[string, string]> = [
      ['username_enc', 'username'],
      ['password_enc', 'password'],
      ['api_key_enc', 'API key'],
      ['merchant_code', 'merchant code'],
      ['warehouse_contact_name', 'central warehouse contact name'],
      ['warehouse_phone', 'central warehouse phone'],
      ['warehouse_address', 'central warehouse address'],
      ['warehouse_district', 'central warehouse district'],
      ['warehouse_thana', 'central warehouse thana'],
    ];
    const missing = required.filter(([column]) => !merged[column]).map(([, label]) => label);
    if (!isSafeApiUrl(String(merged.api_base_url || PAPERFLY_DEFAULT_URL))) missing.push('https:// API address');
    if (missing.length > 0) {
      throw new CourierSettingsError(`Before turning the courier on, add the Paperfly ${missing.join(', ')}.`);
    }
  }

  // Otherwise anyone who can edit this screen could send the hidden credentials to their own server.
  const keepsCredential = (['username_enc', 'password_enc', 'api_key_enc'] as const).some(
    (column) => row[column] && next[column] === undefined
  );
  if (next.api_base_url && keepsCredential && !isSameGateway(String(next.api_base_url), row.api_base_url || PAPERFLY_DEFAULT_URL)) {
    throw new CourierSettingsError('Enter the username, password and API key again when you change the API address.');
  }

  Object.assign(next, { updated_by: updatedBy, updated_at: new Date().toISOString() });
  await database
    .prepare(`UPDATE courier_settings SET ${Object.keys(next).map((column) => `${column} = ?`).join(', ')} WHERE id = ?`)
    .run(...Object.values(next), COURIER_PROVIDER);
  return await getCourierSettingsMasked();
}

/**
 * Paperfly has no test request, so this asks for an order that does not exist.
 * A clear answer proves that the address works and that the login was not refused.
 */
export async function testCourierConnection(): Promise<{ success: boolean; message: string }> {
  let error = '';
  try {
    const config = await getCourierConfig();
    if (!config.merchantCode) throw new CourierError('invalid', 'Add the AR Market BD Central Merchant Code in courier settings.');
    // trackOrder converts a recognized "order not found" response to null. Other refusals, including an invalid merchant code, must fail.
    await (await getCourierClient()).trackOrder('AR-CONNECTION-TEST', config.merchantCode);
  } catch (err: any) {
    error = err?.message || 'The connection test failed.';
  }
  await database
    .prepare('UPDATE courier_settings SET connection_status = ?, last_tested_at = ?, last_error = ? WHERE id = ?')
    .run(error ? 'error' : 'connected', new Date().toISOString(), error || null, COURIER_PROVIDER);
  return error
    ? { success: false, message: error }
    : { success: true, message: 'Paperfly answered and did not refuse the login.' };
}
