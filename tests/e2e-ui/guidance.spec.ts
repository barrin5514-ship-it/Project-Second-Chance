import { expect, test } from '@playwright/test';

test.describe('universal guidance', () => {
  test('offers guided or independent navigation and keeps the journey available across pages', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    const chooser = page.getByRole('heading', {
      name: /would you like me to guide you through this/i,
    });
    await expect(chooser).toBeVisible();
    await page.getByRole('button', { name: /guide me step by step/i }).click();
    await expect(page.getByRole('heading', { name: /start with the fictional notice/i })).toBeVisible();
    await page.getByRole('button', { name: /open document review/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/review$/);
    await expect(page.getByRole('heading', { name: /start with the fictional notice/i })).toBeVisible();
    await page.getByRole('button', { name: /next step/i }).click();
    await expect(page.getByRole('heading', { name: /check what the review found/i })).toBeVisible();
    await page.getByRole('button', { name: /explore on my own/i }).click();
    await expect(page.getByText(/guidance is available whenever you want it/i)).toBeVisible();
    await page.getByRole('button', { name: /show guidance choices/i }).click();
    await expect(page.getByRole('button', { name: /guide me step by step/i })).toBeVisible();
  });

  test('does not start the live avatar or request microphone permission from the guided tour', async ({ page }) => {
    const liveRequests: string[] = [];
    page.on('request', (request) => {
      if (/\/api\/anam\/session-token/.test(request.url())) liveRequests.push(request.url());
    });
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /guide me step by step/i }).click();
    await expect(page.getByText(/does not start the live avatar/i)).toBeVisible();
    expect(liveRequests).toEqual([]);
  });

  test('guided panel remains usable at 320px without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /guide me step by step/i }).click();
    await expect(page.getByRole('heading', { name: /start with the fictional notice/i })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
  });
});
