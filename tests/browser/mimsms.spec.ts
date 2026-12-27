import { expect, Page, test } from '@playwright/test';
import { MIMSMS_SANDBOX_LOGIN } from '../sandbox/mimsmsSandbox';
import { E2E, MIMSMS_URL, openAs, sandboxState } from '../e2e/sandbox/accounts';

// Issue #56: the MiMSMS live test, against the sandbox.
test.describe.configure({ mode: 'serial' });

const customer = { phone: '1755000001', to: '8801755000001', email: 'e2e-customer@example.test' };

async function receivedCode(): Promise<string> {
  const { messages } = await sandboxState(MIMSMS_URL);
  return messages.filter((message: any) => message.to === customer.to).pop()?.text.match(/\b\d{6}\b/)?.[0] || '';
}

async function enterCode(page: Page, code: string): Promise<void> {
  const boxes = page.locator('input[inputmode="numeric"][maxlength]');
  await expect(boxes.first()).toBeVisible();
  await boxes.first().focus();
  await page.keyboard.type(code);
  await page.getByRole('button', { name: /verify/i }).last().click();
}

test('an admin sets up MiMSMS, sends a test SMS and sees the balance', async ({ browser }) => {
  const page = await openAs(browser, E2E.admin, '/admin');
  await page.getByText('Communication Settings').first().click();
  await page.locator('select').filter({ has: page.locator('option[value=mimsms]') }).selectOption('mimsms');
  await page.getByLabel('Enable SMS Gateway').check();
  await page.getByLabel('MiMSMS Username').fill(MIMSMS_SANDBOX_LOGIN.username);
  await page.getByPlaceholder('Enter API Key').fill(MIMSMS_SANDBOX_LOGIN.api_key);
  await page.getByPlaceholder('ARMarketBD').fill(MIMSMS_SANDBOX_LOGIN.sender_id);
  await page.locator('input[type=url]').first().fill(`${MIMSMS_URL}/api/V2/SMS`);
  await page.getByRole('button', { name: 'Save SMS Settings' }).click();
  await expect(page.getByText('SMS Gateway settings saved successfully.')).toBeVisible();

  await page.getByRole('button', { name: 'Test SMS Connection' }).click();
  await expect(page.getByText('connected', { exact: true })).toBeVisible();
  expect((await sandboxState(MIMSMS_URL)).messages).toHaveLength(1);

  await page.getByRole('button', { name: 'Refresh Balance' }).click();
  await expect(page.getByText('999', { exact: true })).toBeVisible();
});

test('a customer registers with the OTP they receive', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign Up', exact: true }).first().click();
  await expect(page).toHaveURL(/\/register/);
  await page.getByPlaceholder('e.g. Alex Henderson').fill('E2E Customer');
  await page.getByPlaceholder('name@company.com').fill(customer.email);
  await page.getByPlaceholder('1712345678').fill(customer.phone);
  await page.getByPlaceholder('Choose secure password').fill(E2E.password);
  await page.getByPlaceholder('Confirm secure password').fill(E2E.password);
  await page.getByRole('button', { name: 'Verify & Register' }).click();
  await expect.poll(receivedCode).toMatch(/^\d{6}$/);
  await enterCode(page, await receivedCode());
  await expect
    .poll(async () => (await page.request.post('/api/auth/login', { data: { email: customer.email, password: E2E.password } })).status())
    .toBe(200);
});

test('the customer resets the password with a new OTP', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const registrationCode = await receivedCode();
  const newPassword = 'E2e-changed@2026#Pass';
  await page.goto('/login');
  await page.getByRole('button', { name: /forgot/i }).click();
  await page.getByPlaceholder('1712345678').fill(customer.phone);
  await page.getByRole('button', { name: 'Send Reset OTP' }).click();
  await expect.poll(async () => (await sandboxState(MIMSMS_URL)).messages.length).toBe(3);
  const code = await receivedCode();
  expect(code).not.toBe('');
  await enterCode(page, code);
  await page.getByPlaceholder('Enter new strong password').fill(newPassword);
  await page.getByPlaceholder('Confirm new password').fill(newPassword);
  await page.getByRole('button', { name: 'Save New Password' }).click();
  await expect
    .poll(async () => (await page.request.post('/api/auth/login', { data: { email: customer.email, password: newPassword } })).status())
    .toBe(200);
  expect(registrationCode).toMatch(/^\d{6}$/);
});
