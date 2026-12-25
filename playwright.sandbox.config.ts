import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/** End-to-end tests with sandbox providers and a separate, temporary data folder. Never touches storage/data. */
const PORT = 4910;
const dataDir = (process.env.SANDBOX_DATA_DIR ||= path.join(os.tmpdir(), `armarket-e2e-${Date.now()}`));
const env = {
  NODE_ENV: 'development',
  INTEGRATION_SANDBOX: 'true',
  PORT: String(PORT),
  APP_URL: `http://localhost:${PORT}`,
  DATA_DIR: dataDir,
  DB_CONNECTION: 'sqlite',
  DB_DATABASE: path.join(dataDir, 'sqlite.db'),
  JWT_ACCESS_SECRET: 'e2e-only-access-secret-0123456789abcdef',
  JWT_REFRESH_SECRET: 'e2e-only-refresh-secret-0123456789abcdef',
  APP_ENCRYPTION_KEY: 'e'.repeat(64),
};

export default defineConfig({
  testDir: './tests/e2e/sandbox',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  timeout: 45_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'only-on-failure',
    // Set PLAYWRIGHT_CHROMIUM to use an installed browser instead of Playwright's own.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {},
    ...devices['Desktop Chrome'],
  },
  webServer: [
    { command: 'npx tsx tests/sandbox/start.ts', url: 'http://127.0.0.1:4902/_sandbox/state', reuseExistingServer: false },
    {
      command: 'npx tsx tests/e2e/sandbox/seed.ts && npx tsx bootstrap/server.ts',
      url: `http://localhost:${PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env,
    },
  ],
});
