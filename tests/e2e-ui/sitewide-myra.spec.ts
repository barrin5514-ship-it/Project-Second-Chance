import { expect, test } from '@playwright/test';

const ROUTES = ['/account', '/cases', '/legal'] as const;

test.describe('sitewide Myra companion', () => {
  for (const route of ROUTES) {
    test(`opens inside a 320px viewport and closes with Escape on ${route}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto(route);

      const myra = page.locator('[data-myra-companion]');
      const toggle = page.locator('.myra-companion-toggle');
      await expect(toggle).toHaveAccessibleName('Ask Myra', { timeout: 15_000 });
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(myra).toHaveAttribute('data-state', 'expanded');

      await expect(async () => {
        const box = (await myra.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(320.5);
      }).toPass();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

      await expect(toggle).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(myra).toHaveAttribute('data-state', 'minimised');
      await expect(toggle).toBeFocused();
    });
  }

  test('offers page-aware guidance on account pages without starting live Myra', async ({ page }) => {
    const tokenRequests: string[] = [];
    page.on('request', (request) => {
      if (/session-token|anam\.ai/i.test(request.url())) tokenRequests.push(request.url());
    });
    await page.goto('/account', { waitUntil: 'networkidle' });
    await page.locator('.myra-companion-toggle').click();
    const myra = page.locator('[data-myra-companion]');
    await myra.getByRole('button', { name: /guide me on this page/i }).click();
    await expect(myra.getByRole('heading', { name: /create an account or sign in/i })).toBeVisible();
    await expect(myra.getByText(/step 1 of 5/i)).toBeVisible();
    await expect(myra.getByText(/password is never sent to myra/i)).toBeVisible();
    for (let i = 0; i < 4; i += 1) {
      await myra.getByRole('button', { name: /next step/i }).click();
    }
    await myra.getByRole('button', { name: /finish page guide/i }).click();
    await expect(myra.getByRole('heading', { name: /you finished this page guide/i })).toBeVisible();
    expect(tokenRequests).toEqual([]);
  });
});
