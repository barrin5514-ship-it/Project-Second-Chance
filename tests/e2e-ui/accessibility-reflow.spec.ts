import { expect, test, type Page } from '@playwright/test';

const ROUTES = ['/', '/account', '/legal', '/dashboard', '/dashboard/review', '/dashboard/privacy'];

/** Urgent help and quick exit come first on every page; the next Tab reaches the skip link. */
async function tabPastUrgentHelp(page: Page): Promise<void> {
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Urgent help', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Leave quickly', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
}

test.describe('text resize and reflow', () => {
  test('stays within the viewport at 200% text size on a 320px screen', async ({ page }) => {
    for (const route of ROUTES) {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      await expect(page.getByRole('heading').first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, `${route} should not scroll horizontally at 200% text size`).toBe(false);
    }
  });

  test('stays within the viewport with WCAG text-spacing overrides on a 320px screen', async ({ page }) => {
    for (const route of ROUTES) {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.addStyleTag({
        content:
          '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }',
      });
      await expect(page.getByRole('heading').first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, `${route} should not scroll horizontally with WCAG text spacing`).toBe(false);
    }
  });
  test('provides keyboard skip links on account, legal and cases pages', async ({ page }) => {
    const targets: Array<[string, string]> = [
      ['/account', '#account-content'],
      ['/legal', '#legal-form'],
      ['/cases', '#cases-main'],
    ];
    for (const [route, target] of targets) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await tabPastUrgentHelp(page);
      const skip = page.getByRole('link', { name: /skip to main content/i });
      await expect(skip).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator(target)).toBeFocused();
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.closest('header') !== null)).toBe(false);
    }
  });
  test('signed-in cases skip link targets content after the header', async ({ page }) => {
    await page.route('**/api/auth/csrf', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ csrfToken: 'test-csrf' }) }),
    );
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ user: { id: 'usr_test', email: 'test@example.test' } }),
      }),
    );
    await page.route('**/api/cases', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ accountId: 'usr_test', cases: [] }) }),
    );
    await page.goto('/cases', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: /private cases/i })).toBeVisible();
    await tabPastUrgentHelp(page);
    await expect(page.getByRole('link', { name: /skip to main content/i })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#cases-content')).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('header') !== null)).toBe(false);
  });
});
