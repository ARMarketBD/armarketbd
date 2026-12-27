import { expect, Page, test } from '@playwright/test';
import { E2E } from '../e2e/sandbox/accounts';

// Registration needs an SMS code, so it is tested in mimsms.spec.ts.
async function signIn(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Login', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Email Address or Phone Number').fill(email);
  await dialog.getByLabel('Password', { exact: true }).fill(password);
  await dialog.getByRole('button', { name: 'Sign In', exact: true }).click();
  return dialog;
}

test('an admin signs in from the home page and reaches the admin portal', async ({ page }) => {
  await signIn(page, E2E.admin, E2E.password);
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByText('Manage Courier').first()).toBeVisible();
});

test('a wrong password shows an error and does not sign in', async ({ page }) => {
  const dialog = await signIn(page, E2E.seller, 'WrongPassword123');
  await expect(dialog.getByText(/invalid|incorrect/i)).toBeVisible();
  expect((await page.request.get('/api/auth/me')).status()).toBe(401);
});

test('a visitor who is not signed in cannot open the admin portal', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByText('Admin Authorization Required')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign In as Admin' })).toBeVisible();
  await expect(page.getByText('Manage Courier')).toHaveCount(0);
});
