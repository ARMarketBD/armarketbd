// @vitest-environment node
import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { NetworkConnectionConfig } from '../../config/database';
import { resolveConnection } from '../../database/connection';
import { createTestDatabase } from '../../database/testDatabase';

/** Starts the real server as its own process, the way production does, on the engine under test. */
const ROOT = path.resolve(__dirname, '../..');
const PASSWORD = 'database-password-for-test';
const ADMIN = { email: 'root@example.test', password: 'a-long-test-password' };
const configured = resolveConnection();
const folders: string[] = [];
const running = new Set<ChildProcess>();

afterEach(() => {
  for (const child of running) child.kill('SIGKILL');
});
afterAll(() => {
  for (const folder of folders) fs.rmSync(folder, { recursive: true, force: true });
});

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
  });

async function databaseSettings(folder: string): Promise<Record<string, string>> {
  if (configured.driver === 'sqlite') return { DB_CONNECTION: 'sqlite', DB_PATH: path.join(folder, 'app.db') };
  const target = await createTestDatabase(configured as NetworkConnectionConfig);
  return {
    DB_CONNECTION: target.driver,
    DB_HOST: target.host,
    DB_PORT: String(target.port),
    DB_DATABASE: target.database,
    DB_USERNAME: target.username,
    DB_PASSWORD: target.password,
    DB_SSL: String(target.ssl),
    DB_SSL_VERIFY: String(target.sslVerify),
  };
}

function newFolder(): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'armarket-process-'));
  folders.push(folder);
  return folder;
}

async function start(folder: string, settings: Record<string, string>) {
  const port = await freePort();
  const child = spawn(process.execPath, ['--import', import.meta.resolve('tsx'), path.join(ROOT, 'bootstrap/app.ts')], {
    cwd: folder,
    env: {
      PATH: process.env.PATH,
      HOME: folder,
      NODE_ENV: 'production',
      APP_ENV: 'production',
      APP_PORT: String(port),
      APP_URL: `http://127.0.0.1:${port}`,
      JWT_SECRET: 'only-for-this-test-0123456789abcdef0123456789abcdef',
      BOOTSTRAP_ADMIN_EMAIL: ADMIN.email,
      BOOTSTRAP_ADMIN_PASSWORD: ADMIN.password,
      ...settings,
    },
  });
  running.add(child);
  let output = '';
  child.stdout.on('data', (data) => (output += data));
  child.stderr.on('data', (data) => (output += data));
  const exit = new Promise<number | null>((resolve) =>
    child.once('exit', (code) => {
      running.delete(child);
      resolve(code);
    })
  );
  const base = `http://127.0.0.1:${port}`;
  return {
    exit,
    output: () => output,
    async ready() {
      for (let i = 0; i < 300; i++) {
        if (child.exitCode !== null) throw new Error(`The app stopped:\n${output}`);
        const response = await fetch(`${base}/api/health`).catch(() => undefined);
        if (response?.ok) return response.json();
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error(`The app did not become ready:\n${output}`);
    },
    async stop() {
      child.kill('SIGTERM');
      return exit;
    },
    async call(method: string, url: string, body?: object, token?: string) {
      const response = await fetch(base + url, {
        method,
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body && JSON.stringify(body),
      });
      return { status: response.status, body: await response.json().catch(() => undefined), cookies: response.headers.getSetCookie() };
    },
  };
}

async function signIn(app: Awaited<ReturnType<typeof start>>): Promise<string> {
  const { status, cookies } = await app.call('POST', '/api/auth/login', ADMIN);
  expect(status).toBe(200);
  return /access_token=([^;]+)/.exec(cookies.join('\n'))![1];
}

describe(`the server on ${configured.driver}`, () => {
  it('starts on an empty database, serves customers, and keeps everything over a restart', async () => {
    const folder = newFolder();
    const settings = await databaseSettings(folder);

    const first = await start(folder, settings);
    expect(await first.ready()).toMatchObject({ database: { driver: configured.driver, status: 'ok' } });
    const token = await signIn(first);
    expect((await first.call('GET', '/api/auth/me', undefined, token)).status).toBe(200);

    const created = await first.call('POST', '/api/admin/products', { title: 'Lamp', price: 250, category: 'Home', stock: 5 }, token);
    expect(created.body).toMatchObject({ success: true });
    const productId = created.body.product.id;
    expect((await first.call('POST', '/api/admin/analytics/expenses', { category: 'other', title: 'Rent', amount: 1200.5, expense_date: '2026-01-01' }, token)).status).toBeLessThan(300);

    const checkout = await first.call('POST', '/api/checkout', {
      cart: [{ product: { id: productId }, quantity: 2 }],
      selectedDistrict: 'Dhaka',
      selectedThana: 'Dhanmondi',
      buyer_name: 'Test Buyer',
      buyer_phone: '01700000000',
      delivery_address: 'House 1, Road 1',
    }, token);
    expect(checkout.body).toMatchObject({ success: true });
    expect(await first.stop(), first.output()).toBe(0);

    const second = await start(folder, settings);
    await second.ready();
    const again = await signIn(second);
    const { body: products } = await second.call('GET', '/api/admin/products', undefined, again);
    expect(products.products.find((product: any) => product.id === productId)).toMatchObject({ title: 'Lamp', stock: 3 });
    const { body: orders } = await second.call('GET', '/api/admin/orders', undefined, again);
    expect(orders.orders).toHaveLength(1);
    const { body: expenses } = await second.call('GET', '/api/admin/analytics/expenses', undefined, again);
    expect(expenses.expenses).toMatchObject([{ title: 'Rent', amount: 1200.5 }]);
    expect(await second.stop(), second.output()).toBe(0);

    for (const output of [first.output(), second.output()]) {
      expect(output).not.toMatch(/CRITICAL|Background workers failed|Forced shutdown/);
      if (settings.DB_PASSWORD) expect(output).not.toContain(settings.DB_PASSWORD);
    }
    const sqliteFiles = fs.readdirSync(folder, { recursive: true, encoding: 'utf-8' }).filter((name) => /\.(db|sqlite)$/.test(name));
    expect(sqliteFiles).toHaveLength(configured.driver === 'sqlite' ? 1 : 0);
  }, 60_000);

  it.runIf(configured.driver !== 'sqlite')('stops with a useful message, without the password, when the database is unreachable', async () => {
    const folder = newFolder();
    const app = await start(folder, {
      DB_CONNECTION: configured.driver, DB_HOST: '127.0.0.1', DB_PORT: String(await freePort()),
      DB_DATABASE: 'armarket', DB_USERNAME: 'armarket', DB_PASSWORD: PASSWORD, DB_CONNECT_TIMEOUT: '2000',
    });
    expect(await app.exit).not.toBe(0);
    expect(app.output()).toContain('127.0.0.1');
    expect(app.output()).not.toContain(PASSWORD);
    expect(fs.existsSync(path.join(folder, 'storage/data/sqlite.db'))).toBe(false);
  }, 60_000);

  it.runIf(configured.driver !== 'sqlite')('stops, without the password, when the login is wrong', async () => {
    const settings = await databaseSettings(newFolder());
    const app = await start(newFolder(), { ...settings, DB_PASSWORD: PASSWORD });
    expect(await app.exit).not.toBe(0);
    expect(app.output()).not.toContain(PASSWORD);
  }, 60_000);
});
