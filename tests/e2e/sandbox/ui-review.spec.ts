import { expect, test } from '@playwright/test';

const BASE_URL = 'http://localhost:4910';
const PASSWORD = 'E2e-only@2026#Pass';

const publicRoutes = [
  { name: 'home', path: '/' },
  { name: 'shop', path: '/shop' },
  { name: 'retail', path: '/retail' },
  { name: 'wholesale', path: '/wholesale' },
  { name: 'import', path: '/import' },
  { name: 'sellers', path: '/sellers' },
  { name: 'market-feed', path: '/market-feed' },
  { name: 'login', path: '/login' },
  { name: 'register', path: '/register' },
  { name: 'categories', path: '/categories' },
  { name: 'brands', path: '/brands' },
  { name: 'about', path: '/about' },
  { name: 'contact', path: '/contact' },
  { name: 'blog', path: '/blog' },
];

const accountRoutes = [
  { name: 'admin-dashboard', path: '/admin', email: 'admin@example.test' },
  { name: 'seller-dashboard', path: '/seller-dashboard', email: 'seller@example.test' },
  { name: 'customer-dashboard', path: '/customer-dashboard', email: 'buyer@example.test' },
  { name: 'checkout', path: '/checkout', email: 'buyer@example.test' },
];

const viewports = [
  { width: 360, height: 800 },
  { width: 768, height: 1024 },
  { width: 1280, height: 900 },
] as const;
const themes = ['light', 'dark'] as const;

test('captures and checks the core UI at mobile, tablet and desktop sizes in both themes', async ({ browser }, testInfo) => {
  test.setTimeout(480_000);

  for (const viewport of viewports) {
    for (const theme of themes) {
      const context = await browser.newContext({ baseURL: BASE_URL, viewport, colorScheme: theme });
      await context.addInitScript((selectedTheme) => {
        localStorage.setItem('theme', selectedTheme);
      }, theme);

      for (const route of publicRoutes) {
        const page = await context.newPage();
        const pageErrors: string[] = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto(route.path, { waitUntil: 'domcontentloaded' });
        await page.locator('body').waitFor({ state: 'visible' });
        await page.waitForTimeout(400);
        expect(await page.locator('html').evaluate((element) => element.classList.contains('dark'))).toBe(theme === 'dark');

        const screenshotPath = testInfo.outputPath(`ui-review/${route.name}-${viewport.width}-${theme}.png`);
        await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled' });

        const dimensions = await page.evaluate(() => ({
          viewport: window.innerWidth,
          document: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
        }));
        expect(Math.max(dimensions.document, dimensions.body), `${route.path} overflows at ${viewport.width}px in ${theme} mode`).toBeLessThanOrEqual(dimensions.viewport + 1);
        expect(pageErrors, `${route.path} raised browser errors`).toEqual([]);
        await page.close();
      }

      await context.close();
    }
  }

  // Authenticate once per account so the sandbox login rate limiter is not triggered by viewport checks.
  for (const route of accountRoutes) {
    const accountContext = await browser.newContext({ baseURL: BASE_URL });
    const login = await accountContext.request.post('/api/auth/login', {
      data: { email: route.email, password: PASSWORD },
    });
    expect(login.ok(), `Sandbox login failed for ${route.email} (HTTP ${login.status()})`).toBeTruthy();

    const page = await accountContext.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto('/');

    for (const viewport of viewports) {
      for (const theme of themes) {
        pageErrors.length = 0;
        await page.setViewportSize(viewport);
        await page.evaluate((selectedTheme) => localStorage.setItem('theme', selectedTheme), theme);
        await page.goto(route.path, { waitUntil: 'domcontentloaded' });
        await page.locator('body').waitFor({ state: 'visible' });
        await page.waitForTimeout(500);
        expect(await page.locator('html').evaluate((element) => element.classList.contains('dark'))).toBe(theme === 'dark');

        const screenshotPath = testInfo.outputPath(`ui-review/${route.name}-${viewport.width}-${theme}.png`);
        await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled' });

        const dimensions = await page.evaluate(() => ({
          viewport: window.innerWidth,
          document: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
        }));
        expect(Math.max(dimensions.document, dimensions.body), `${route.path} overflows at ${viewport.width}px in ${theme} mode`).toBeLessThanOrEqual(dimensions.viewport + 1);
        expect(pageErrors, `${route.path} raised browser errors`).toEqual([]);
      }
    }

    await accountContext.close();
  }
});

test('theme selector changes the theme and remembers the choice', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Change theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);

  await page.getByRole('button', { name: 'Change theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('cart and sign-in dialogs open and can be dismissed', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Cart' }).click();
  const cartDialog = page.getByRole('dialog');
  await expect(cartDialog).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('ui-review-dialogs/cart-dialog.png'), fullPage: true, animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(cartDialog).toBeHidden();

  await page.getByRole('button', { name: 'Login' }).first().click();
  const authDialog = page.getByRole('dialog');
  await expect(authDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(authDialog).toBeHidden();
});
