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
      await page.keyboard.press('Tab');
      const skip = page.getByRole('link', { name: /skip to main content/i });
      await expect(skip).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator(target)).toBeFocused();
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.closest('header') !== null)).toBe(false);
    }
  });
});
