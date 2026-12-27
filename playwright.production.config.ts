import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4910;
const dataDir = path.join(os.tmpdir(), 'armarket-production-e2e');

const env = {
  APP_ENV: 'production',
  NODE_ENV: 'production',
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
  // The shared fixture script checks this flag; production config disables provider sandbox mode.
  INTEGRATION_SANDBOX: 'true',
};

export default defineConfig({
  testDir: './tests/e2e/sandbox',
  testMatch: ['auth.spec.ts', 'ui-review.spec.ts'],
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: 'list',
  timeout: 600_000,
  outputDir: './test-results/production',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'bunx tsx tests/e2e/sandbox/seed.ts && bunx tsx bootstrap/app.ts',
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env,
  },
});
