import { expect, test } from '@playwright/test';

const ROUTES = ['/', '/account', '/legal', '/dashboard', '/dashboard/review', '/dashboard/privacy'];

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
});
