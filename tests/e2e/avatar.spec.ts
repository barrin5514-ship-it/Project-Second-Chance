import { expect, test } from '@playwright/test';

/**
 * The old Nuance/Mira prototype at /mira is retired. Myra's live avatar is now
 * the Anam-backed experience on /myra. These checks protect the migration and
 * ensure no Nuance policy links remain on the current page.
 */
test.describe('retired Nuance route', () => {
  test('sends /mira visitors to the current Myra page', async ({ page }) => {
    await page.goto('/mira');
    await expect(page).toHaveURL(/\/myra$/);
  });

  test('current Myra page does not show Nuance provider links', async ({ page }) => {
    await page.goto('/myra');
    await expect(page.getByRole('link', { name: /nuance/i })).toHaveCount(0);
    await expect(page.locator('a[href*="nuancelabs"]')).toHaveCount(0);
    await expect(page.getByRole('main')).not.toContainText(/Nuance Labs/i);
  });
});
