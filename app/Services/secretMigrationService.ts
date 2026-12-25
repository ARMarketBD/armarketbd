import crypto from 'crypto';
import fs from 'fs';
import { APP_KEY, NODE_ENV } from '../../config/app';
import { PLATFORM_SETTINGS_FILE } from '../../config/paths';
import { database } from '../../database/drizzle';
import { deriveKey, isEncryptedSecret, openSecret, sealSecret } from './cryptoService';

/** Every database column written with encryptSecret(). A test compares this list with the schema. */
export const SECRET_COLUMNS = [
  {
    table: 'communication_settings',
    id: 'id',
    columns: ['sms_api_key_enc', 'sms_api_secret_enc', 'email_smtp_pass_enc', 'email_api_key_enc'],
  },
  { table: 'courier_settings', id: 'id', columns: ['username_enc', 'password_enc', 'api_key_enc', 'payout_account_number_enc'] },
  { table: 'sms_delivery_checks', id: 'log_id', columns: ['recipient_enc'] },
] as const;

export interface SecretMigrationReport {
  /** Saved values found, not counting empty ones. */
  total: number;
  /** Already readable with APP_KEY. */
  current: number;
  /** Re-encrypted, or with `dryRun` the number that would be. */
  migrated: number;
  /** Places and reasons only, never a value. When there is any, nothing was changed. */
  failures: Array<{ where: string; reason: string }>;
}

export interface SecretMigrationOptions {
  appKey: string;
  /** The former APP_ENCRYPTION_KEY. */
  legacyKey?: string;
  dryRun?: boolean;
}

/** The first versions saved the calling key (IVR) as `iv:data` in AES-CBC, or as plain text. */
function openFirstCallingKey(stored: string): string | null {
  if (!stored.includes(':')) return stored;
  try {
    const secret = process.env.PBX_ENCRYPTION_SECRET || 'armarket_bd_secure_pbx_crypto_vault_key_2026_32bytes!';
    const [iv, data] = stored.split(':');
    const decipher = crypto.createDecipheriv('aes-256-cbc', deriveSha256(secret), Buffer.from(iv, 'hex'));
    const plain = decipher.update(data, 'hex', 'utf8') + decipher.final('utf8');
    // CBC does not detect a wrong key reliably, so refuse anything that cannot be a key.
    return /^[\x20-\x7e]+$/.test(plain) ? plain : null;
  } catch {
    return null;
  }
}
const deriveSha256 = (raw: string) => crypto.createHash('sha256').update(raw).digest();

function readSettingsFile(): Record<string, any> {
  if (!fs.existsSync(PLATFORM_SETTINGS_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(PLATFORM_SETTINGS_FILE, 'utf-8')) || {};
  } catch {
    // The parser's own message quotes the file.
    throw new Error('The platform settings file is not valid JSON. Nothing was changed.');
  }
}

/** Replaces the file in one step, so a crash leaves either the old or the new one. */
function writeSettingsFile(settings: Record<string, any>): void {
  const temporary = `${PLATFORM_SETTINGS_FILE}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, JSON.stringify(settings, null, 2), { mode: fs.statSync(PLATFORM_SETTINGS_FILE).mode });
    fs.renameSync(temporary, PLATFORM_SETTINGS_FILE);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

/**
 * Re-encrypts every saved secret with APP_KEY. All or nothing: one unreadable value leaves everything as it was.
 * Safe to repeat, because values that APP_KEY can already read are left alone.
 * The app must be stopped: it keeps the settings file in memory and would write the old value back.
 */
export async function migrateStoredSecrets(options: SecretMigrationOptions): Promise<SecretMigrationReport> {
  if (!options.appKey.trim()) throw new Error('Set APP_KEY to the permanent key first.');
  const appKey = deriveKey(options.appKey);
  const legacyKey = options.legacyKey?.trim() ? deriveKey(options.legacyKey) : null;
  const report: SecretMigrationReport = { total: 0, current: 0, migrated: 0, failures: [] };

  /** Returns the plain value when it has to be encrypted again. */
  const examine = (where: string, stored: unknown, openOther?: (value: string) => string | null): string | null => {
    const value = String(stored ?? '').trim();
    if (!value) return null;
    report.total += 1;
    if (openSecret(value, appKey) !== null) {
      report.current += 1;
      return null;
    }
    const encrypted = isEncryptedSecret(value);
    const plain = encrypted ? legacyKey && openSecret(value, legacyKey) : (openOther?.(value) ?? null);
    if (plain) {
      report.migrated += 1;
      return plain;
    }
    const reason = !encrypted
      ? 'is not in a known encrypted format'
      : legacyKey
        ? 'cannot be read with APP_KEY or APP_ENCRYPTION_KEY'
        : 'cannot be read with APP_KEY, and APP_ENCRYPTION_KEY is not set';
    report.failures.push({ where, reason });
    return null;
  };

  await database.transaction(async () => {
    const updates: Array<{ table: string; id: string; column: string; rowId: string; old: string; plain: string }> = [];
    for (const { table, id, columns } of SECRET_COLUMNS) {
      const rows = await database.prepare(`SELECT ${id}, ${columns.join(', ')} FROM ${table} ORDER BY ${id}`).all();
      for (const row of rows) {
        for (const column of columns) {
          const plain = examine(`${table}.${column} (${row[id]})`, row[column]);
          if (plain !== null) updates.push({ table, id, column, rowId: row[id], old: row[column], plain });
        }
      }
    }
    const settings = readSettingsFile();
    const callingKey = examine('platform settings file: calling API key', settings.ipNumberApi?.encryptedAuthKey, openFirstCallingKey);

    if (report.failures.length > 0) {
      report.migrated = 0;
      return;
    }
    if (options.dryRun) return;

    for (const { table, id, column, rowId, old, plain } of updates) {
      const { changes } = await database
        .prepare(`UPDATE ${table} SET ${column} = ? WHERE ${id} = ? AND ${column} = ?`)
        .run(sealSecret(plain, appKey), rowId, old);
      const saved = await database.prepare(`SELECT ${column} AS value FROM ${table} WHERE ${id} = ?`).get(rowId);
      if (changes !== 1 || openSecret(saved?.value, appKey) !== plain) {
        throw new Error(`${table}.${column} (${rowId}) could not be verified. Nothing was changed.`);
      }
    }
    // Last, because a file cannot be rolled back. If the commit then fails, running again finishes the work.
    if (callingKey !== null) {
      settings.ipNumberApi.encryptedAuthKey = sealSecret(callingKey, appKey);
      writeSettingsFile(settings);
      if (openSecret(readSettingsFile().ipNumberApi?.encryptedAuthKey, appKey) !== callingKey) {
        throw new Error('The calling API key could not be verified. Run the migration again.');
      }
    }
  });
  return report;
}

/** Without this, SMS, email, courier or calls would stop working after a key change and nothing would say why. */
export async function warnAboutUnreadableSecrets(): Promise<void> {
  if (!APP_KEY.trim()) {
    if (NODE_ENV === 'production') console.warn('[Encryption] APP_KEY is not set, so integration credentials cannot be saved or read.');
    return;
  }
  try {
    const { failures } = await migrateStoredSecrets({ appKey: APP_KEY, dryRun: true });
    if (failures.length > 0) {
      console.error(`[Encryption] ${failures.length} saved credentials cannot be read with APP_KEY. See docs/encryption-key.md.`);
    }
  } catch (error) {
    console.error('[Encryption] Saved credentials could not be checked:', error instanceof Error ? error.message : 'unknown error');
  }
}
