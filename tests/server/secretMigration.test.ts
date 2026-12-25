// @vitest-environment node
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { APP_KEY, OLD_KEY } = vi.hoisted(() => {
  const keys = { APP_KEY: 'a1'.repeat(32), OLD_KEY: 'the former key, not in hex' };
  process.env.APP_KEY = keys.APP_KEY;
  // The app must ignore this one.
  process.env.APP_ENCRYPTION_KEY = keys.OLD_KEY;
  return keys;
});

import { getTableColumns, getTableName, is } from 'drizzle-orm';
import { SQLiteTable } from 'drizzle-orm/sqlite-core';
import * as schema from '../../app/Models/schema';
import {
  getCommunicationRuntimeConfig,
  invalidateCommunicationSettingsCache,
} from '../../app/Services/communicationSettingsService';
import { getCourierConfig, getCourierSettingsMasked } from '../../app/Services/courier/courierSettingsService';
import { decryptSecret, deriveKey, encryptSecret, openSecret, sealSecret } from '../../app/Services/cryptoService';
import { getIvrSettings, saveIvrSettings } from '../../app/Services/ivrService';
import { migrateStoredSecrets, SECRET_COLUMNS, warnAboutUnreadableSecrets } from '../../app/Services/secretMigrationService';
import { PLATFORM_SETTINGS_FILE } from '../../config/paths';
import { database } from '../../database/drizzle';

const PLAIN: Record<string, string> = {
  sms_api_key_enc: 'sms-key-plain',
  sms_api_secret_enc: 'sms-secret-plain',
  email_smtp_pass_enc: 'smtp-pass-plain ü',
  email_api_key_enc: 'email-key-plain',
  username_enc: 'courier-user-plain',
  password_enc: 'courier-pass-plain',
  api_key_enc: 'courier-key-plain',
  payout_account_number_enc: '99887766554433',
  recipient_enc: '8801712345678',
};
const CALLING_KEY = 'calling-key-plain-123';
const old = (plain: string) => sealSecret(plain, deriveKey(OLD_KEY));
const migrate = (options = {}) => migrateStoredSecrets({ appKey: APP_KEY, legacyKey: OLD_KEY, ...options });

const readFile = () => JSON.parse(fs.readFileSync(PLATFORM_SETTINGS_FILE, 'utf-8'));
const saveCallingKey = (encryptedAuthKey: string) =>
  fs.writeFileSync(
    PLATFORM_SETTINGS_FILE,
    JSON.stringify({ advancePayment: { enabled: true }, ipNumberApi: { gatewayUrl: 'https://pbx.example.com', encryptedAuthKey, apiAuthKey: '••••' } })
  );

async function snapshot() {
  const rows: Record<string, any[]> = {};
  for (const { table, id } of SECRET_COLUMNS) rows[table] = await database.prepare(`SELECT * FROM ${table} ORDER BY ${id}`).all();
  return { rows, file: readFile() };
}
const set = (table: string, column: string, value: string | null) => database.prepare(`UPDATE ${table} SET ${column} = ?`).run(value);

beforeEach(async () => {
  // These create the default rows.
  await getCommunicationRuntimeConfig();
  await getCourierSettingsMasked();
  await database.prepare('DELETE FROM sms_delivery_checks').run();
  const now = new Date().toISOString();
  await database
    .prepare('INSERT INTO sms_delivery_checks (log_id, tracking_id, recipient_enc, attempts, next_check_at, created_at) VALUES (?, ?, ?, 0, ?, ?)')
    .run('log-1', 'track-1', 'pending', now, now);
  for (const { table, columns } of SECRET_COLUMNS) for (const column of columns) await set(table, column, old(PLAIN[column]));
  saveCallingKey(old(CALLING_KEY));
  invalidateCommunicationSettingsCache();
});
afterEach(() => vi.restoreAllMocks());

describe('moving saved credentials to APP_KEY', () => {
  it('covers every encrypted column of the schema', () => {
    const inSchema = (Object.values(schema) as unknown[])
      .filter((table): table is SQLiteTable => is(table, SQLiteTable))
      .flatMap((table) => Object.values(getTableColumns(table)).map((column) => `${getTableName(table)}.${column.name}`))
      .filter((name) => /_enc(rypted)?$/.test(name));
    const covered = SECRET_COLUMNS.flatMap(({ table, columns }) => columns.map((column) => `${table}.${column}`));
    expect(covered.sort()).toEqual([...new Set(inSchema)].sort());
  });

  it('makes every credential usable with APP_KEY alone and changes nothing else', async () => {
    expect((await getCommunicationRuntimeConfig()).sms_api_key).toBe('');
    const before = await snapshot();

    expect(await migrate()).toEqual({ total: 10, current: 0, migrated: 10, failures: [] });

    invalidateCommunicationSettingsCache();
    expect(await getCommunicationRuntimeConfig()).toMatchObject({
      sms_api_key: PLAIN.sms_api_key_enc,
      sms_api_secret: PLAIN.sms_api_secret_enc,
      email_smtp_pass: PLAIN.email_smtp_pass_enc,
      email_api_key: PLAIN.email_api_key_enc,
    });
    expect((await getCourierConfig()).payout.accountNumber).toBe(PLAIN.payout_account_number_enc);
    expect(getIvrSettings().apiAuthKey).toBe(CALLING_KEY);

    const after = await snapshot();
    for (const { table, columns } of SECRET_COLUMNS) {
      expect(after.rows[table]).toHaveLength(before.rows[table].length);
      after.rows[table].forEach((row, index) => {
        for (const column of columns) {
          expect(decryptSecret(row[column])).toBe(PLAIN[column]);
          row[column] = before.rows[table][index][column];
        }
      });
    }
    after.file.ipNumberApi.encryptedAuthKey = before.file.ipNumberApi.encryptedAuthKey;
    expect(after).toEqual(before);
  });

  it('can be repeated, and finishes a half-done migration without touching finished values', async () => {
    const done = encryptSecret(PLAIN.sms_api_key_enc);
    await set('communication_settings', 'sms_api_key_enc', done);
    expect(await migrate()).toMatchObject({ current: 1, migrated: 9, failures: [] });
    expect((await snapshot()).rows.communication_settings[0].sms_api_key_enc).toBe(done);

    const finished = await snapshot();
    expect(await migrate()).toEqual({ total: 10, current: 10, migrated: 0, failures: [] });
    expect(await migrate({ legacyKey: undefined })).toMatchObject({ current: 10, failures: [] });
    expect(await snapshot()).toEqual(finished);
  });

  it('skips empty values', async () => {
    await set('communication_settings', 'sms_api_key_enc', '');
    await set('courier_settings', 'password_enc', null);
    fs.rmSync(PLATFORM_SETTINGS_FILE);
    expect(await migrate()).toMatchObject({ total: 7, migrated: 7, failures: [] });
    expect(fs.existsSync(PLATFORM_SETTINGS_FILE)).toBe(false);
  });

  it('only reports in a dry run', async () => {
    const before = await snapshot();
    expect(await migrate({ dryRun: true })).toMatchObject({ migrated: 10, failures: [] });
    expect(await snapshot()).toEqual(before);
  });

  it.each([
    ['missing', undefined, /APP_ENCRYPTION_KEY is not set/],
    ['wrong', 'another key', /cannot be read with APP_KEY or APP_ENCRYPTION_KEY/],
  ])('changes nothing when the old key is %s', async (_, legacyKey, reason) => {
    const before = await snapshot();
    const report = await migrate({ legacyKey });
    expect(report).toMatchObject({ total: 10, migrated: 0 });
    expect(report.failures).toHaveLength(10);
    for (const failure of report.failures) expect(failure.reason).toMatch(reason);
    expect(await snapshot()).toEqual(before);
  });

  it.each([
    ['changed', () => old('x').replace(/.$/, (last) => (last === '0' ? '1' : '0'))],
    ['not encrypted', () => 'plain-text-credential'],
  ])('changes nothing when one value is %s, and names its place without its content', async (_, value) => {
    const broken = value();
    await set('courier_settings', 'api_key_enc', broken);
    const before = await snapshot();
    const report = await migrate();
    expect(report.migrated).toBe(0);
    expect(report.failures.map(({ where }) => where)).toEqual([expect.stringContaining('courier_settings.api_key_enc')]);
    expect(JSON.stringify(report)).not.toContain(broken);
    expect(await snapshot()).toEqual(before);
  });

  it('needs APP_KEY', async () => {
    const before = await snapshot();
    await expect(migrate({ appKey: ' ' })).rejects.toThrow('APP_KEY');
    expect(await snapshot()).toEqual(before);
  });

  it('rolls the database back when the settings file cannot be written', async () => {
    const before = await snapshot();
    vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw new Error('disk full');
    });
    await expect(migrate()).rejects.toThrow('disk full');
    vi.restoreAllMocks();
    expect(await snapshot()).toEqual(before);
    expect(fs.readdirSync(path.dirname(PLATFORM_SETTINGS_FILE)).filter((name) => name.endsWith('.tmp'))).toEqual([]);
    expect(await migrate()).toMatchObject({ migrated: 10, failures: [] });
  });

  it('does not touch or quote a damaged settings file', async () => {
    fs.writeFileSync(PLATFORM_SETTINGS_FILE, '{"secret-text');
    await expect(migrate()).rejects.toThrow(/^The platform settings file is not valid JSON\. Nothing was changed\.$/);
    expect(fs.readFileSync(PLATFORM_SETTINGS_FILE, 'utf-8')).toBe('{"secret-text');
  });

  it('converts a calling key from the first versions, and refuses a wrong secret', async () => {
    const cbc = (secret: string) => {
      const iv = Buffer.alloc(16, 7);
      const cipher = crypto.createCipheriv('aes-256-cbc', crypto.createHash('sha256').update(secret).digest(), iv);
      return `${iv.toString('hex')}:${cipher.update(CALLING_KEY, 'utf8', 'hex')}${cipher.final('hex')}`;
    };
    vi.stubEnv('PBX_ENCRYPTION_SECRET', 'first-secret');
    saveCallingKey(cbc('other-secret'));
    expect((await migrate()).failures).toHaveLength(1);

    saveCallingKey(cbc('first-secret'));
    expect((await migrate()).failures).toEqual([]);
    vi.unstubAllEnvs();
    expect(getIvrSettings().apiAuthKey).toBe(CALLING_KEY);
    expect(readFile().ipNumberApi.encryptedAuthKey).toMatch(/^enc:v1:/);
  });
});

describe('the app before and after the migration', () => {
  it('encrypts with APP_KEY and ignores APP_ENCRYPTION_KEY', () => {
    expect(process.env.APP_ENCRYPTION_KEY).toBe(OLD_KEY);
    expect(openSecret(encryptSecret('value'), deriveKey(APP_KEY))).toBe('value');
    expect(decryptSecret(old('value'))).toBe('');
  });

  it('keeps an unreadable calling key when other calling settings are saved', async () => {
    const stored = readFile().ipNumberApi.encryptedAuthKey;
    saveIvrSettings({ supportTransferExt: '202' });
    expect(readFile().ipNumberApi).toMatchObject({ encryptedAuthKey: stored, supportTransferExt: '202' });
    for (const apiAuthKey of ['', '••••••••']) {
      expect(() => saveIvrSettings({ gatewayUrl: 'https://other.example.com', apiAuthKey })).toThrow('Enter the API key again');
    }
    await migrate();
    expect(getIvrSettings().apiAuthKey).toBe(CALLING_KEY);
  });

  it('warns at startup only while credentials are unreadable', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await warnAboutUnreadableSecrets();
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toContain('10 saved credentials');
    await migrate();
    await warnAboutUnreadableSecrets();
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('refuses to save credentials in production without APP_KEY', async () => {
    vi.resetModules();
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('APP_KEY', '');
    vi.stubEnv('JWT_SECRET', 'j'.repeat(64));
    const fresh = await import('../../app/Services/cryptoService');
    expect(() => fresh.encryptSecret('value')).toThrow('Set a permanent APP_KEY');
    expect(fresh.encryptSecret('')).toBe('');
    expect(fresh.decryptSecret(old('value'))).toBe('');
    vi.unstubAllEnvs();
    vi.resetModules();
  });
});

describe('npm run keys:migrate', () => {
  it('reports counts, sets the exit code and never prints a secret or a key', () => {
    const root = path.resolve(__dirname, '../..');
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'armarket-keys-'));
    const file = path.join(folder, 'platform_settings.json');
    fs.writeFileSync(file, JSON.stringify({ ipNumberApi: { encryptedAuthKey: old(CALLING_KEY) } }));
    const run = (args: string[], keys: Record<string, string>) => {
      const result = spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), path.join(root, 'scripts/migrate-encryption-key.ts'), ...args], {
        cwd: folder,
        encoding: 'utf-8',
        env: { PATH: process.env.PATH, HOME: folder, DATA_DIR: folder, DB_CONNECTION: 'sqlite', DB_PATH: path.join(folder, 'app.db'), ...keys },
      });
      const output = result.stdout + result.stderr;
      for (const secret of [CALLING_KEY, OLD_KEY, APP_KEY, 'enc:v1:']) expect(output).not.toContain(secret);
      return { status: result.status, output };
    };
    const both = { APP_KEY, APP_ENCRYPTION_KEY: OLD_KEY };
    try {
      expect(run([], { APP_ENCRYPTION_KEY: OLD_KEY })).toMatchObject({ status: 1, output: expect.stringContaining('Set APP_KEY') });
      expect(run([], { APP_KEY })).toMatchObject({ status: 1, output: expect.stringContaining('Nothing was changed.') });
      expect(run(['--check'], both)).toMatchObject({ status: 1, output: expect.stringContaining('To migrate: 1') });
      expect(run([], both)).toMatchObject({ status: 0, output: expect.stringContaining('Migrated and verified: 1') });
      expect(run(['--check'], { APP_KEY })).toMatchObject({ status: 0, output: expect.stringContaining('Already encrypted with APP_KEY: 1') });
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  }, 60_000);
});
