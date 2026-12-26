import { expect, test } from '@playwright/test';
import { PAPERFLY_SANDBOX_AREAS, PAPERFLY_SANDBOX_LOGIN, PAPERFLY_SANDBOX_MERCHANT } from '../../sandbox/paperflySandbox';
import { E2E, openAs, PAPERFLY_URL, sandboxState } from './accounts';

// Issue #50: the Paperfly live test, against the sandbox.
test.describe.configure({ mode: 'serial' });

const openCourier = async (browser: any, tab: string) => {
  const page = await openAs(browser, E2E.admin, '/admin');
  await page.getByText('Manage Courier').first().click();
  await page.getByRole('tab', { name: tab }).click();
  return page;
};
const setOrderStatus = async (browser: any, order: string, status: string) => {
  const page = await openAs(browser, E2E.admin, '/admin');
  await page.getByText('Order Management').first().click();
  const row = page.getByRole('row').filter({ hasText: order });
  await row.locator('select').selectOption(status);
  return row;
};

test('an admin sets up Paperfly, matches thanas and turns it on', async ({ browser }) => {
  const page = await openCourier(browser, 'Settings');
  await page.getByLabel('Panel username').fill(PAPERFLY_SANDBOX_LOGIN.username);
  await page.getByLabel('Panel password').fill(PAPERFLY_SANDBOX_LOGIN.password);
  await page.getByLabel('API key (Paperflykey)').fill(PAPERFLY_SANDBOX_LOGIN.api_key);
  await page.getByLabel('AR Market merchant code').fill(PAPERFLY_SANDBOX_MERCHANT);
  await page.getByLabel('API address').fill(PAPERFLY_URL);
  await page.getByLabel('Payout method').selectOption('beftn');
  await page.getByLabel('Account number').fill('1234567890');
  await page.getByLabel('Bank name').fill('Test Bank');
  await page.getByLabel('Branch').fill('Dhaka');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Courier settings saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Test connection' }).click();
  await expect(page.getByText('Paperfly answered and did not refuse the login.')).toBeVisible();
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByRole('heading', { name: 'Paperfly is on' })).toBeVisible();

  await page.getByRole('tab', { name: 'Thana matching' }).click();
  await page.getByLabel('Paperfly thana list').fill(PAPERFLY_SANDBOX_AREAS.map((a) => `${a.district}, ${a.thana}`).join('\n'));
  await page.getByRole('button', { name: 'Import and match' }).click();
  await expect(page.getByText(`Imported ${PAPERFLY_SANDBOX_AREAS.length} thanas.`)).toBeVisible();
});

test('a seller adds pickup details and is registered', async ({ browser }) => {
  const page = await openAs(browser, E2E.seller, '/seller-dashboard');
  await page.getByRole('button', { name: 'Add pickup details' }).click();
  await page.getByLabel('Contact name').fill('E2E Seller');
  await page.getByLabel('Phone number').fill('01712345678');
  await page.locator('form select').nth(0).selectOption('Dhaka');
  await page.locator('form select').nth(1).selectOption('Banani');
  await page.getByLabel('Pickup address').fill('Road 1');
  await page.getByLabel('Product type').fill('Clothes');
  await page.getByRole('button', { name: 'Save pickup details' }).click();
  await expect(page.getByText('Pickup details saved.')).toBeVisible();
  await expect.poll(async () => (await sandboxState(PAPERFLY_URL)).merchants.length).toBe(1);
  const admin = await openCourier(browser, 'Sellers');
  await expect(admin.getByRole('row').filter({ hasText: 'E2E Shop' }).getByText('Registered')).toBeVisible();
});

test('a ready order is sent, tracked and delivered, and the customer sees it', async ({ browser, page }) => {
  await setOrderStatus(browser, E2E.order, 'ready_for_shipment');
  await expect.poll(async () => (await sandboxState(PAPERFLY_URL)).orders.length).toBe(1);
  const [parcel] = (await sandboxState(PAPERFLY_URL)).orders;
  expect(parcel.request).toMatchObject({ packagePrice: '1000', custPhone: '01812345678' });

  const progress = (step: string) =>
    fetch(`${PAPERFLY_URL}/_sandbox/progress`, { method: 'POST', body: JSON.stringify({ order: parcel.ref, step }) });
  await progress('picked');
  const admin = await openCourier(browser, 'Shipments');
  await admin.getByLabel('Shipment status').selectOption('');
  const row = admin.getByRole('row').filter({ hasText: E2E.order });
  await expect(row.getByText(parcel.tracking)).toBeVisible();
  await row.getByRole('button', { name: 'Check now' }).click();
  await expect(row.getByText('Picked up')).toBeVisible();

  await page.goto(`/track/${E2E.order.slice(1)}`);
  await expect(page.getByText(parcel.tracking)).toBeVisible();
  await expect(page.getByText('Picked up from the seller')).toBeVisible();

  await progress('delivered');
  await row.getByRole('button', { name: 'Check now' }).click();
  await expect(row.getByText('Delivered')).toBeVisible();
  await expect(page.getByText('Your parcel')).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`/api/orders/track/${E2E.order.slice(1)}`)).json()).order.status).toBe('delivered');
});

test('cancelling an order cancels the parcel at Paperfly', async ({ browser }) => {
  const row = await setOrderStatus(browser, E2E.cancelledOrder, 'ready_for_shipment');
  await expect.poll(async () => (await sandboxState(PAPERFLY_URL)).orders.length).toBe(2);
  await row.locator('select').selectOption('cancelled');
  await expect.poll(async () => (await sandboxState(PAPERFLY_URL)).orders[1].cancelled).toBe(true);
});
