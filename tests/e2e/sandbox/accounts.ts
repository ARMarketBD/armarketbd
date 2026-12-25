import type { Browser, Page } from '@playwright/test';

/** Made-up accounts that exist only in the temporary test database. */
export const E2E = {
  password: 'E2e-only@2026#Pass',
  admin: 'admin@example.test',
  seller: 'seller@example.test',
  order: '#AR60000001',
  cancelledOrder: '#AR60000002',
};
export const PAPERFLY_URL = 'http://127.0.0.1:4901';
export const MIMSMS_URL = 'http://127.0.0.1:4902';

export async function openAs(browser: Browser, email: string, path: string): Promise<Page> {
  const context = await browser.newContext();
  const login = await context.request.post('/api/auth/login', { data: { email, password: E2E.password } });
  if (!login.ok()) throw new Error(`Could not sign in as ${email}: ${login.status()}`);
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

export async function sandboxState(url: string): Promise<any> {
  return (await fetch(`${url}/_sandbox/state`)).json();
}
