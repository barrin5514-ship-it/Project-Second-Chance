import { expect, test } from '@playwright/test';

test.describe('Legal Support Center', () => {
  test('lists official directories with limitations and no provider sharing', async ({ page }) => {
    const providerRequests: string[] = [];
    page.on('request', (request) => {
      if (/anam\.ai|nuance|openai|anthropic/i.test(request.url())) providerRequests.push(request.url());
    });
    await page.goto('/dashboard/legal-support', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1, name: /legal support center/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /find qualified human support/i })).toBeVisible();
    const links = page.getByRole('link', { name: /open the official directory/i });
    await expect(links).toHaveCount(6);
    for (let i = 0; i < 6; i += 1) {
      await expect(links.nth(i)).toHaveAttribute('target', '_blank');
      await expect(links.nth(i)).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await expect(page.getByText(/general legal information, not legal advice/i)).toBeVisible();
    await expect(page.getByText(/does not check eligibility, guarantee representation/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /read this introduction aloud/i })).toBeVisible();
    expect(providerRequests).toEqual([]);
  });

  test('is readable at 320px without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/dashboard/legal-support', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /find qualified human support/i })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
  });
});
