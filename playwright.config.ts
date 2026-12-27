import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4910;
const dataDir = path.join(os.tmpdir(), 'armarket-production-e2e');
const productionRun = process.env.PLAYWRIGHT_PRODUCTION === 'true';

const env = {
  APP_ENV: productionRun ? 'production' : 'local',
  NODE_ENV: productionRun ? 'production' : 'development',
  APP_DEBUG: 'false',
  APP_PORT: String(PORT),
  PORT: String(PORT),
  APP_URL: `http://127.0.0.1:${PORT}`,
  WEB_URL: `http://127.0.0.1:${PORT}`,
  VITE_SITE_URL: `http://127.0.0.1:${PORT}`,
  DATA_DIR: dataDir,
  DB_CONNECTION: 'pgsql',
  DB_HOST: '127.0.0.1',
  DB_PORT: '5432',
  DB_DATABASE: 'armarket',
  DB_USERNAME: 'armarket',
  DB_PASSWORD: 'armarket_test_only',
  DB_SSL: 'false',
  APP_KEY: 'a'.repeat(64),
  JWT_SECRET: 'production-e2e-jwt-secret-only-0123456789abcdef',
  BOOTSTRAP_ADMIN_EMAIL: 'admin@example.test',
  BOOTSTRAP_ADMIN_PASSWORD: 'E2e-only@2026#Pass',
  INTEGRATION_SANDBOX: 'true',
  E2E_ALLOW_LOCAL_SANDBOX: 'true',
};

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: 'list',
  timeout: 600_000,
  outputDir: './test-results/browser',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: 'bunx tsx tests/sandbox/start.ts',
      url: 'http://127.0.0.1:4901/_sandbox/state',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'bunx tsx tests/e2e/sandbox/seed.ts && bunx tsx bootstrap/app.ts',
      url: `http://127.0.0.1:${PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env,
    },
  ],
});
