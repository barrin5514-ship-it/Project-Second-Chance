import { expect, test } from '@playwright/test';

const ROUTES = ['/account', '/cases', '/legal'] as const;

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

  test('offers page-aware guidance on account pages without starting live Myra', async ({ page }) => {
    const tokenRequests: string[] = [];
    page.on('request', (request) => {
      if (/session-token|anam\.ai/i.test(request.url())) tokenRequests.push(request.url());
    });
    await page.goto('/account', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Ask Myra' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ask Myra' });
    await expect(dialog.getByRole('heading', { name: /create an account or sign in/i })).toBeVisible();
    await dialog.getByRole('button', { name: /guide me on this page/i }).click();
    await expect(dialog.getByText(/step 1 of 5/i)).toBeVisible();
    await expect(dialog.getByText(/password is never sent to myra/i)).toBeVisible();
    for (let i = 0; i < 4; i += 1) {
      await dialog.getByRole('button', { name: /next step/i }).click();
    }
    await dialog.getByRole('button', { name: /finish page guide/i }).click();
    await expect(dialog.getByRole('heading', { name: /you finished this page guide/i })).toBeVisible();
    expect(tokenRequests).toEqual([]);
  });
});
