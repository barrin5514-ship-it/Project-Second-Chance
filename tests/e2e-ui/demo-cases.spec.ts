import { expect, test } from '@playwright/test';

test.describe('fictional demo cases', () => {
  test('shows six isolated fictional cases, selects one and resets the preview', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /^sample cases$/i })).toBeVisible();
    const cases = page.getByRole('list', { name: /example case list/i });
    await expect(cases.getByRole('listitem')).toHaveCount(6);
    await cases.getByRole('button', { name: /morgan/i }).click();
    const detail = page.getByRole('region', { name: /morgan sample case details/i });
    await expect(detail).toContainText(/rental denial follow-up/i);
    await expect(detail).toContainText(/sample record/i);
    await page.getByRole('button', { name: /reset view/i }).click();
    await expect(page.getByRole('region', { name: /jordan sample case details/i })).toBeVisible();
    await expect(page.getByText(/no real account data was changed/i)).toBeVisible();
  });

  test('does not overflow at 320px and keeps the fictional label visible', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /^sample cases$/i })).toBeVisible();
    await expect(page.getByText(/sample record/i).first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
  });
});
