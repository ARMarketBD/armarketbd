import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const run = promisify(execFile);
const ROOT = path.resolve(__dirname, '../..');
const TSX = path.join(ROOT, 'node_modules/tsx/dist/cli.mjs');
const PASSWORD = 'test-only-Admin-pass-2026';
const PUBLISHED_PASSWORD = 'Password123!';

// Every process runs in its own temporary folder, so real project data is never read or changed.
describe('admin login across restarts', { timeout: 60000 }, () => {
  let dir: string;

  const start = (script: string, env: Record<string, string>) =>
    run(process.execPath, [TSX, '--tsconfig', path.join(ROOT, 'tsconfig.json'), path.join(ROOT, script)], {
      cwd: dir,
      env: {
        PATH: process.env.PATH,
        NODE_ENV: 'test',
        DB_CONNECTION: 'sqlite',
        DB_DATABASE: path.join(dir, 'storage/data/sqlite.db'),
        JWT_ACCESS_SECRET: 'test-only-access-secret-0123456789abcdef',
        JWT_REFRESH_SECRET: 'test-only-refresh-secret-0123456789abcdef',
        ...env,
      } as NodeJS.ProcessEnv,
    });
  const createAdmin = (email: string, password = PASSWORD) =>
    start('scripts/create-admin.ts', { BOOTSTRAP_ADMIN_EMAIL: email, BOOTSTRAP_ADMIN_PASSWORD: password });
  const bootstrapAdmin = (email: string, password = PASSWORD) =>
    start('tests/server/fixtures/bootstrapAdmin.ts', { APP_ENV: 'production', BOOTSTRAP_ADMIN_EMAIL: email, BOOTSTRAP_ADMIN_PASSWORD: password });
  const login = async (...attempts: { email: string; password: string; role?: string }[]) => {
    const { stdout } = await start('tests/server/fixtures/loginAttempt.ts', { LOGIN_ATTEMPTS: JSON.stringify(attempts) });
    return JSON.parse(stdout.split('RESULT:')[1]);
  };
  const seedUser = (id: string, email: string, role: string, password: string) => {
    const now = new Date().toISOString();
    fs.writeFileSync(
      path.join(dir, 'storage/data/users.json'),
      JSON.stringify([
        { id, name: 'Test', email, role, password_hash: bcrypt.hashSync(password, 4), is_verified: true, created_at: now, updated_at: now },
      ])
    );
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'armarket-admin-login-'));
    fs.mkdirSync(path.join(dir, 'storage/data'), { recursive: true });
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));


  it('automatically creates the configured production admin once without rotating its password on restart', async () => {
    await bootstrapAdmin('owner@example.test');
    await bootstrapAdmin('owner@example.test');
    const [valid, wrong] = await login(
      { email: 'owner@example.test', password: PASSWORD },
      { email: 'owner@example.test', password: 'another-wrong-password' }
    );
    expect(valid).toMatchObject({ status: 200, role: 'admin', adminStatus: 200 });
    expect(wrong).toMatchObject({ status: 401, adminStatus: 401 });
  });

  it('does not promote an existing non-admin account during bootstrap', async () => {
    seedUser('usr_customer', 'owner@example.test', 'buyer', 'Customer-pass-1');
    await expect(bootstrapAdmin('owner@example.test')).rejects.toThrow(/non-admin/);
    const [customer] = await login({ email: 'owner@example.test', password: 'Customer-pass-1' });
    expect(customer).toMatchObject({ status: 200, role: 'buyer', adminStatus: 403 });
  });

  it('requires both bootstrap credentials in production', async () => {
    await expect(start('tests/server/fixtures/bootstrapAdmin.ts', { APP_ENV: 'production' }))
      .rejects.toThrow(/BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD/);
  });

  it('creates an admin on a new database who can sign in, and rejects a wrong password', async () => {
    await createAdmin('owner@example.test');
    const [valid, wrong] = await login(
      { email: 'owner@example.test', password: PASSWORD },
      { email: 'owner@example.test', password: 'wrong-password' }
    );
    expect(valid).toMatchObject({ status: 200, role: 'admin', adminStatus: 200 });
    expect(wrong).toMatchObject({ status: 401, error: 'Invalid email or password.', adminStatus: 401 });
  });

  it.each(['admin@armarketbd.com', 'admin@armarket.com'])('keeps a recovered %s working after every restart', async (email) => {
    seedUser('usr_existing_admin', email, 'admin', email === 'admin@armarket.com' ? 'Admin@2026#Secure' : PUBLISHED_PASSWORD);
    await createAdmin(email);
    for (let restart = 0; restart < 2; restart++) {
      expect((await login({ email, password: PASSWORD }))[0]).toMatchObject({ status: 200, role: 'admin', adminStatus: 200 });
    }
  });

  it('still disables an account that uses a published demo password', async () => {
    seedUser('usr_demo_admin', 'admin@armarketbd.com', 'admin', PUBLISHED_PASSWORD);
    for (let restart = 0; restart < 2; restart++) {
      expect((await login({ email: 'admin@armarketbd.com', password: PUBLISHED_PASSWORD }))[0].status).toBe(401);
    }
    const row: any = new DatabaseSync(path.join(dir, 'storage/data/sqlite.db'), { readOnly: true })
      .prepare('SELECT is_banned FROM users WHERE id = ?')
      .get('usr_demo_admin');
    expect(row.is_banned).toBe(1);
  });

  it('keeps an existing customer unchanged and out of the admin area', async () => {
    seedUser('usr_customer', 'customer@example.test', 'buyer', 'Customer-pass-1');
    await createAdmin('owner@example.test');
    const [customer] = await login({ email: 'customer@example.test', password: 'Customer-pass-1', role: 'admin' });
    expect(customer).toMatchObject({ status: 200, role: 'buyer', adminStatus: 403 });
  });

  it('refuses a password that starts or ends with a space, because sign-in removes it', async () => {
    await expect(createAdmin('owner@example.test', ` ${PASSWORD}`)).rejects.toThrow(/space/);
  });
});
