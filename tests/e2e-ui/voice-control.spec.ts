import { expect, test } from '@playwright/test';

test.describe('application voice-control foundation', () => {
  test('opens voice help from the landing microphone icon without starting the microphone', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const trigger = page.getByRole('button', { name: /open voice help: local browser voice controls, not myra/i });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(page.getByRole('heading', { name: /voice help/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /start listening/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /pause guidance/i })).toBeVisible();
    await expect(page.locator('form')).toHaveCount(0);
  });

  test('starts voice help from the landing page without a provider or microphone request', async ({ page }) => {
    const providerRequests: string[] = [];
    page.on('request', (request) => {
      if (/anam\.ai|nuance|openai|anthropic/i.test(request.url())) providerRequests.push(request.url());
    });
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /start voice help/i })).toBeVisible();
    await page.getByRole('button', { name: /start voice help/i }).click();
    await expect(page.getByRole('heading', { name: /voice help/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /start listening/i })).toBeVisible();
    await expect(page.locator('form')).toHaveCount(0);
    await page.getByRole('textbox', { name: /type a command/i }).fill('read this page');
    await page.getByRole('button', { name: /run command/i }).click();
    await expect(page.getByRole('status').first()).toContainText(/reading the visible page content aloud/i);
    expect(providerRequests).toEqual([]);
  });

  test('switches the dashboard guide to guided mode from a typed voice command', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'How can I help you today?' }).click();
    await expect(page.getByRole('heading', { name: /voice help/i })).toBeVisible();
    await page.getByRole('textbox', { name: /type a command/i }).fill('guide me');
    await page.getByRole('button', { name: /run command/i }).click();
    await expect(page.getByRole('heading', { name: /start with the sample notice/i })).toBeVisible();
  });

  test('offers local voice help in the sitewide Myra panel without starting the live avatar', async ({ page }) => {
    await page.goto('/account', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /ask myra/i }).click();
    await expect(page.getByRole('heading', { name: /voice help/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /start listening/i })).toBeVisible();
    await expect(page.getByText(/live avatar is optional/i)).toBeVisible();
  });

  test('keeps voice help usable at 320px without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /start voice help/i }).click();
    await expect(page.getByRole('textbox', { name: /type a command/i })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
  });
});
