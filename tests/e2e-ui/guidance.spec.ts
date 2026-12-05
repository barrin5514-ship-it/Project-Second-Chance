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
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await expect(page.getByRole('heading', { name: /check what the review found/i })).toBeVisible();
    await page.getByRole('button', { name: /explore on my own/i }).click();
    await expect(page.getByText(/guidance is available whenever you want it/i)).toBeVisible();
    await page.getByRole('button', { name: /show guidance choices/i }).click();
    await expect(page.getByRole('button', { name: /guide me step by step/i })).toBeVisible();
  });

  test('honors the onboarding guided or independent choice without asking twice', async ({ page }) => {
    await page.goto('/dashboard?guidance=guided', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /start with the fictional notice/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /would you like me to guide you through this/i })).toHaveCount(0);

    await page.goto('/dashboard?guidance=independent', { waitUntil: 'networkidle' });
    await expect(page.getByText(/guidance is available whenever you want it/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /show guidance choices/i })).toBeVisible();
  });

  test('opens the actual Legal Support Center from the human-support step', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /guide me step by step/i }).click();
    for (let i = 0; i < 3; i += 1) {
      await page.getByRole('button', { name: 'Next step', exact: true }).click();
    }
    await expect(page.getByRole('heading', { name: /find qualified human support/i })).toBeVisible();
    await page.getByRole('button', { name: /open legal support/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/legal-support$/);
    await expect(page.getByRole('heading', { level: 1, name: /legal support center/i })).toBeVisible();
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

  test('completes the local guided tour without submitting or starting live Myra', async ({ page }) => {
    const liveRequests: string[] = [];
    page.on('request', (request) => {
      if (/\/api\/anam\/session-token/.test(request.url())) liveRequests.push(request.url());
    });
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /guide me step by step/i }).click();
    for (let i = 0; i < 4; i += 1) {
      await page.getByRole('button', { name: 'Next step', exact: true }).click();
    }
    await page.getByRole('button', { name: /finish guided tour/i }).click();
    const completion = page.getByRole('heading', { name: /you worked through the guided steps/i });
    await expect(completion).toBeVisible();
    await expect(completion).toBeFocused();
    await expect(page.getByText(/nothing was submitted, filed or sent/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /open live myra/i })).toHaveAttribute('href', '/myra');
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
