import { test, expect, type Page } from './fixtures';
import { skipMyraIntro } from './fixtures';

/**
 * Document assistance with the server's fictional documents: choose, read,
 * check, see next steps and the action plan, and keep the work across a reload.
 */
const PASSWORD = 'correct horse battery staple';

async function newAccount(page: Page): Promise<void> {
  await page.goto('/account');
  await page.locator('#create-email').fill(`docs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

const stepHeading = (page: Page, step: number) =>
  page.getByRole('heading', { name: new RegExp(`step ${step} of 5`, 'i') });

async function openDocument(page: Page, title: RegExp): Promise<void> {
  await page.goto('/dashboard/employment-notice');
  await page.getByRole('button', { name: title }).first().click();
}

test.describe('document assistance', () => {
  test('a chosen fictional document is read, corrected, planned from and remembered', async ({ page }) => {
    await newAccount(page);
    await page.goto('/dashboard/employment-notice');
    await expect(page.getByRole('list', { name: 'Sample documents' }).getByRole('listitem')).toHaveCount(3);
    await expect(page.locator('input[type="file"]')).toHaveCount(0);

    await openDocument(page, /^Open: Employment/);
    await expect(stepHeading(page, 3)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/FICT-2026-0417/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Continue to check and correct' }).click();
    await page.getByRole('button', { name: 'This is correct' }).first().click();
    await page.getByRole('button', { name: 'Continue to summary' }).click();
    await expect(page.getByRole('list', { name: 'Details you checked' })).toBeVisible();

    await page.getByRole('link', { name: 'See your action plan' }).click();
    await expect(page.getByRole('list', { name: 'Your action plan' })).toBeVisible();
    await expect(page.getByText(/^Showing the sample document: Employment/)).toBeVisible();

    // After a reload the same document still holds the confirmation.
    await openDocument(page, /^Open: Employment/);
    await expect(stepHeading(page, 3)).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Continue to check and correct' }).click();
    await page.getByRole('button', { name: 'Continue to summary' }).click();
    await expect(page.getByRole('list', { name: 'Details you checked' })).toBeVisible();
  });

  test('a court notice gets court wording and no employment reply', async ({ page }) => {
    await newAccount(page);
    await openDocument(page, /^Open: Court/);
    await expect(stepHeading(page, 3)).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Continue to check and correct' }).click();
    await page.getByRole('button', { name: 'Continue to summary' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Document walkthrough' })).toBeVisible();
    await expect(page.getByText(/does not confirm that a hearing is scheduled/i)).toBeVisible();
    await expect(page.getByRole('textbox', { name: /draft response/i })).toHaveCount(0);
  });

  test("another account cannot read the first account's opened document", async ({ page, browser }) => {
    await newAccount(page);
    const opened = page.waitForResponse((response) => response.url().endsWith('/open') && response.status() === 200);
    await openDocument(page, /^Open: Employment/);
    const { caseId, documentId } = await (await opened).json();
    // Let the read finish: the engine reads one document at a time for everyone.
    await expect(stepHeading(page, 3)).toBeVisible({ timeout: 20_000 });

    const other = await browser.newContext();
    await skipMyraIntro(other);
    const otherPage = await other.newPage();
    await newAccount(otherPage);
    const latest = await otherPage.request.get(`/api/cases/${caseId}/documents/${documentId}/extractions/latest`);
    expect(latest.status()).toBe(404);
    await other.close();
  });
});
