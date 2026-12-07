import { test, expect, type Page } from '@playwright/test';

/** Action plan ticks are kept with the signed-in account, and only that account. */
const PASSWORD = 'correct horse battery staple';

async function newAccount(page: Page): Promise<void> {
  await page.goto('/account');
  await page.locator('#create-email').fill(`plan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

const keep = (page: Page) => page.getByRole('checkbox', { name: /Keep the original notice/ });
const savedNote = (page: Page) => page.getByText('Ticks are saved to your account.');

async function tickAndWait(page: Page): Promise<void> {
  const saved = page.waitForResponse(
    (response) => response.url().includes('/api/progress/plan/') && response.request().method() === 'PUT',
  );
  await keep(page).click();
  expect((await saved).status()).toBe(200);
}

test.describe('saved action plan ticks', () => {
  test('a tick survives a reload and is not shown to another account', async ({ page, browser }) => {
    await newAccount(page);
    await page.goto('/dashboard/action-plan');
    await expect(savedNote(page)).toBeVisible();
    await tickAndWait(page);

    await page.reload();
    await expect(keep(page)).toBeChecked();

    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await newAccount(otherPage);
    await otherPage.goto('/dashboard/action-plan');
    await expect(savedNote(otherPage)).toBeVisible();
    await expect(keep(otherPage)).not.toBeChecked();
    await other.close();
  });

  test('ticks for an opened document are kept with that document, apart from the sample', async ({ page }) => {
    const openPlan = async (confirmOne: boolean): Promise<void> => {
      await page.goto('/dashboard/employment-notice');
      await page.getByRole('button', { name: /^Open: Employment/ }).click();
      await expect(page.getByRole('heading', { name: /step 3 of 5/i })).toBeVisible({ timeout: 20_000 });
      await page.getByRole('button', { name: 'Continue to check and correct' }).click();
      if (confirmOne) await page.getByRole('button', { name: 'This is correct' }).first().click();
      await page.getByRole('button', { name: 'Continue to summary' }).click();
      await page.getByRole('link', { name: 'See your action plan' }).click();
      await expect(page.getByText(/^Showing the fictional document: Employment/)).toBeVisible();
      await expect(savedNote(page)).toBeVisible();
    };

    await newAccount(page);
    await openPlan(true);
    const saved = page.waitForResponse(
      (response) => response.url().includes('/api/progress/plan/doc_') && response.request().method() === 'PUT',
    );
    await keep(page).click();
    expect((await saved).status()).toBe(200);

    // A fresh load, then the same document again.
    await openPlan(false);
    await expect(keep(page)).toBeChecked();

    // The sample's plan is a different subject and has no tick.
    await page.goto('/dashboard/action-plan');
    await expect(savedNote(page)).toBeVisible();
    await expect(keep(page)).not.toBeChecked();
  });
});
