import { test, expect, type Locator, type Page } from '@playwright/test';

/**
 * Urgent help in a real browser: it is on every page, nothing covers it (Myra
 * included), it covers nothing of Myra's, it works from the keyboard, and
 * leaving quickly really signs out. The page it leaves to is answered locally,
 * so no outside site is contacted. Pointer checks use real hit testing.
 */

const PASSWORD = 'correct horse battery staple';
const ROUTES = ['/', '/account', '/legal', '/myra', '/dashboard', '/cases'];

async function receivesPointerAtCentre(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return hit !== null && (hit === element || element.contains(hit));
  });
}

const help = (page: Page) => page.getByRole('button', { name: 'Urgent help', exact: true });
const exit = (page: Page) => page.getByRole('button', { name: 'Leave quickly', exact: true });
const panel = (page: Page) => page.getByRole('region', { name: 'Urgent help' });
const companion = (page: Page) => page.locator('[data-myra-companion]');

async function expectBothReachable(page: Page, where: string): Promise<void> {
  await expect(help(page), where).toBeInViewport();
  await expect(exit(page), where).toBeInViewport();
  expect(await receivesPointerAtCentre(help(page)), `${where}: Urgent help covered`).toBe(true);
  expect(await receivesPointerAtCentre(exit(page)), `${where}: Leave quickly covered`).toBe(true);
}

async function expectNoHorizontalOverflow(page: Page, where: string): Promise<void> {
  const widths = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(widths.scroll, where).toBeLessThanOrEqual(widths.client);
}

async function scrollToBottom(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
}

test('stays on screen and uncovered on every page, at the top and the bottom', async ({ page }) => {
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.locator('h1').first()).toBeVisible();
    await expectBothReachable(page, `${route} at the top`);
    await scrollToBottom(page);
    await expectBothReachable(page, `${route} at the bottom`);
  }
});

test('and Myra do not cover each other when Myra is open', async ({ page }) => {
  await page.goto('/legal');
  await page.getByRole('button', { name: 'Ask Myra' }).click();
  await expect(companion(page)).toHaveAttribute('data-state', 'expanded');
  await expectBothReachable(page, 'with Myra open');
  const minimise = page.getByRole('button', { name: 'Minimise Myra' });
  expect(await receivesPointerAtCentre(minimise), 'Minimise Myra covered').toBe(true);

  // The open help is above her, and every line of it can be pressed.
  await help(page).click();
  await expect(panel(page)).toBeVisible();
  const call = panel(page).getByRole('link', { name: 'Call 911' });
  await call.scrollIntoViewIfNeeded();
  expect(await receivesPointerAtCentre(call), 'Call 911 covered').toBe(true);
  const close = panel(page).getByRole('button', { name: 'Close' });
  await close.scrollIntoViewIfNeeded();
  expect(await receivesPointerAtCentre(close), 'Close covered').toBe(true);
  await close.click();

  await minimise.click();
  await expect(companion(page)).toHaveAttribute('data-state', 'minimised');
  await expectBothReachable(page, 'with Myra minimised');
});

test('is reached, opened and closed from the keyboard', async ({ page }) => {
  await page.goto('/legal');
  await expect(page.locator('h1').first()).toBeVisible();

  let reached = false;
  for (let press = 0; press < 6 && !reached; press += 1) {
    await page.keyboard.press('Tab');
    reached = await help(page).evaluate((button) => button === document.activeElement);
  }
  expect(reached, 'Urgent help is among the first controls').toBe(true);

  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  await expect(help(page)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await panel(page).evaluate((region) => region.contains(document.activeElement))).toBe(true);

  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(help(page)).toBeFocused();
});

test('fits a 320px screen in English and Spanish', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/legal');
  await expect(page.locator('h1').first()).toBeVisible();
  await expectNoHorizontalOverflow(page, 'closed, English');
  await help(page).click();
  await expectNoHorizontalOverflow(page, 'open, English');
  await panel(page).getByRole('button', { name: 'Close' }).click();

  await page.locator('.legal-language').getByRole('button', { name: 'Español' }).click();
  const ayuda = page.getByRole('button', { name: 'Ayuda urgente' });
  const salir = page.getByRole('button', { name: 'Salir rápido' });
  await expect(salir).toBeInViewport();
  expect(await receivesPointerAtCentre(ayuda)).toBe(true);
  expect(await receivesPointerAtCentre(salir)).toBe(true);
  await ayuda.click();
  await expectNoHorizontalOverflow(page, 'open, Spanish');
});

test('leaving quickly signs out and goes to an unrelated page', async ({ page, context }) => {
  await context.route('https://www.weather.gov/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Weather</title><h1>Weather</h1>' }),
  );
  await page.goto('/account');
  await page.locator('#create-email').fill(`leave-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect((await page.request.get('/api/auth/me')).status()).toBe(200);

  await exit(page).click();

  await expect(page).toHaveURL('https://www.weather.gov/');
  expect((await context.request.get('/api/auth/me')).status()).toBe(401);
});

test('never hides a skip link that has keyboard focus', async ({ page }) => {
  for (const route of ['/', '/account', '/legal', '/dashboard']) {
    await page.goto(route);
    await expect(page.locator('h1').first()).toBeVisible();
    const skip = page.locator('a.psc-skip-link, a.skip-link').first();
    await skip.focus();
    await expect(skip, route).toBeInViewport();
    expect(await receivesPointerAtCentre(skip), `${route}: covered`).toBe(true);
    // Wholly below the bar, so its focus ring keeps the page behind it.
    const clear = await skip.evaluate((link) => link.getBoundingClientRect().top);
    const barBottom = await exit(page).evaluate((button) => button.parentElement!.getBoundingClientRect().bottom);
    expect(clear, `${route}: overlaps the bar`).toBeGreaterThanOrEqual(barBottom);
  }
});

// 900 and 1000 are too narrow for the page to make room beside the open panel.
for (const [width, height] of [
  [900, 700],
  [1000, 640],
  [1280, 800],
] as const) {
  test(`an opened Myra panel can be put away again at ${width} by ${height}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'corner panel only');
    await page.setViewportSize({ width, height });
    await page.goto('/dashboard/privacy');
    await page.getByRole('button', { name: 'Ask Myra' }).click();
    await expect(companion(page)).toHaveAttribute('data-state', 'expanded');
    const minimise = page.getByRole('button', { name: 'Minimise Myra' });
    await expect.poll(() => receivesPointerAtCentre(minimise), { message: 'Minimise Myra covered' }).toBe(true);
    await expectBothReachable(page, `${width}x${height} with Myra open`);
    await minimise.click();
    await expect(companion(page)).toHaveAttribute('data-state', 'minimised');
  });
}
