import { test, expect, type Page } from './fixtures';
import { skipMyraIntro } from './fixtures';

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
    await skipMyraIntro(other);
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
      await expect(page.getByText(/^Showing the sample document: Employment/)).toBeVisible();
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
  test('finishing the review updates the plan and the dashboard, and a correction sticks', async ({ page }) => {
    await newAccount(page);
    const finishReview = async (confirmAll: boolean): Promise<void> => {
      await page.goto('/dashboard/employment-notice');
      await page.getByRole('button', { name: /^Open: Employment/ }).click();
      await expect(page.getByRole('heading', { name: /step 3 of 5/i })).toBeVisible({ timeout: 20_000 });
      await page.getByRole('button', { name: 'Continue to check and correct' }).click();
      const confirm = page.getByRole('button', { name: 'This is correct' });
      if (confirmAll) {
        await expect(confirm.first()).toBeVisible();
        for (let left = await confirm.count(); left > 0; left -= 1) {
          await confirm.first().click();
          await expect(confirm).toHaveCount(left - 1);
        }
      }
      await page.getByRole('button', { name: 'Continue to summary' }).click();
      await page.getByRole('link', { name: 'See your action plan' }).click();
      await expect(savedNote(page)).toBeVisible();
    };
    const checked = page.getByRole('checkbox', { name: /Check the details Myra found/ });

    await finishReview(true);
    await expect(checked).toBeChecked();
    await expect(page.getByText('Done from what you did in this app.')).toBeVisible();
    // Reviewing and preparing are not sending.
    await expect(page.getByRole('checkbox', { name: /Send your reply/ })).not.toBeChecked();

    await page.goto('/dashboard');
    const path = page.getByRole('navigation', { name: 'Your path' });
    await expect(path.getByRole('listitem').filter({ hasText: 'Review documents' })).toContainText(
      'Done from your activity',
    );
    await expect(path.getByRole('listitem').filter({ hasText: 'Next steps' })).toContainText('Not started');

    // The person's "not done" wins over what the app saw, and survives a reload.
    await finishReview(false);
    const saved = page.waitForResponse(
      (response) => response.url().includes('/api/progress/plan/doc_') && response.request().method() === 'PUT',
    );
    await checked.click();
    expect((await saved).status()).toBe(200);
    await finishReview(false);
    await expect(checked).not.toBeChecked();
  });
});
