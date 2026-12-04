import { expect, test } from '@playwright/test';

const ROUTES = ['/', '/account', '/cases', '/legal'] as const;

test.describe('sitewide simulated Myra helper', () => {
  for (const route of ROUTES) {
    test(`opens inside a 320px viewport and closes with Escape on ${route}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto(route);

      const opener = page.getByRole('button', { name: 'Ask Myra' });
      await expect(opener).toBeVisible({ timeout: 15_000 });
      await opener.click();

      const dialog = page.getByRole('dialog', { name: 'Ask Myra' });
      await expect(dialog).toBeVisible();

      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

      await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
    });
  }
});
