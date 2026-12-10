import { test, expect, type Page } from './fixtures';

/**
 * Case Review (docs/planning/CASE-REVIEW-SPEC-2026-12-09.md), end to end against
 * the real server and the fictional practice case pack. NOT run by the web
 * builder: it needs the server side of the same feature, which a separate
 * builder owns. Fictional data only; no provider, no microphone.
 */
const PASSWORD = 'correct horse battery staple';

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

async function createAccount(page: Page, email: string): Promise<void> {
  await page.goto('/account');
  await page.locator('#create-email').fill(email);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function openCase(page: Page): Promise<void> {
  await page.goto('/dashboard/case-review');
  await expect(page.getByRole('heading', { level: 1, name: 'Case Review' })).toBeVisible();
  await page.getByRole('button', { name: 'Open the practice case' }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'Timeline' })).toBeVisible();
}

test.describe('Case Review', () => {
  test('opens the fictional case and shows the timeline with text badges and the planted concerns', async ({ page }) => {
    await createAccount(page, uniqueEmail('case-review-open'));
    await openCase(page);

    const timeline = page.getByRole('list', { name: 'Timeline' });
    const events = timeline.getByRole('listitem');
    expect(await events.count()).toBeGreaterThan(3);
    // Every kind is named in words, not only coloured.
    await expect(timeline.getByText('Allegation').first()).toBeVisible();
    await expect(timeline.getByText('Court finding').first()).toBeVisible();

    await expect(page.getByRole('heading', { level: 3, name: 'Concerns to review' })).toBeVisible();
    const concerns = page.getByText('Question for an attorney');
    expect(await concerns.count()).toBeGreaterThan(0);
    // A point with no verified source says so in the exact sentence.
    await expect(page.getByText('No verified source is available in this app for this point.').first()).toBeVisible();
    // Never a finding.
    await expect(page.getByRole('main')).not.toContainText(/\b(violat\w*|illegal|unlawful|guilty|entitled|you will win|guarantee)\b/i);
  });

  test('shows the page an event came from, with the exact words', async ({ page }) => {
    await createAccount(page, uniqueEmail('case-review-page'));
    await openCase(page);
    const first = page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').first();
    const toggle = first.getByRole('button', { name: /^See the page:/ });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(first.getByText('Exact words from the paper')).toBeVisible();
    await expect(first.locator('blockquote')).not.toBeEmpty();
  });

  test('a correction is saved only after the person presses Save, and can be restored', async ({ page }) => {
    await createAccount(page, uniqueEmail('case-review-correct'));
    await openCase(page);
    const first = page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').first();
    await first.getByRole('button', { name: 'Correct this' }).click();
    await first.getByLabel('Short description').fill('A hearing was set for a different day');
    await expect(first.getByText('Corrected by you')).toHaveCount(0);
    await first.getByRole('button', { name: 'Save correction' }).click();
    await expect(first.getByText('Corrected by you')).toBeVisible();
    await expect(page.getByText('Your correction was saved and read back from your account.')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Open the practice case' }).click();
    await expect(page.getByText('A hearing was set for a different day')).toBeVisible();
    await page.getByRole('button', { name: 'Restore the original' }).first().click();
    await expect(page.getByText('The original was restored.')).toBeVisible();
  });

  test('answers a question from the case, and declines one it cannot answer', async ({ page }) => {
    await createAccount(page, uniqueEmail('case-review-ask'));
    await openCase(page);
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));
    await page.getByLabel('Your question').fill('hearing');
    await page.getByRole('button', { name: 'Look in the papers' }).click();
    await expect(page.getByRole('status').filter({ hasText: /hearing/i }).first()).toBeVisible();
    await page.getByLabel('Your question').fill('Will I win my appeal?');
    await page.getByRole('button', { name: 'Look in the papers' }).click();
    await expect(page.getByText("I can't answer that from your documents.")).toBeVisible();
    // Answering is local: nothing was fetched for either question.
    expect(requests.filter((url) => url.includes('/api/'))).toEqual([]);
  });

  test('the report: preview, read, approve, then download; the download starts only after approval', async ({ page }) => {
    await createAccount(page, uniqueEmail('case-review-report'));
    await openCase(page);
    const download = page.getByRole('button', { name: 'Download the PDF' });
    await expect(download).toBeDisabled();
    await page.getByRole('button', { name: 'Preview the report' }).click();
    await expect(page.getByRole('heading', { name: 'Report preview' })).toBeVisible();
    await expect(download).toBeDisabled();
    await page.getByRole('button', { name: 'Approve this report' }).click();
    await expect(page.getByText('You approved this exact report.')).toBeVisible();
    await expect(download).toBeEnabled();
    const [saved] = await Promise.all([page.waitForEvent('download'), download.click()]);
    expect(saved.suggestedFilename()).toMatch(/\.pdf$/);
  });

  test('changing the case after approval turns the download off until the report is approved again', async ({ page }) => {
    await createAccount(page, uniqueEmail('case-review-reset'));
    await openCase(page);
    await page.getByRole('button', { name: 'Preview the report' }).click();
    await page.getByRole('button', { name: 'Approve this report' }).click();
    const download = page.getByRole('button', { name: 'Download the PDF' });
    await expect(download).toBeEnabled();
    const first = page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').first();
    await first.getByRole('button', { name: 'Correct this' }).click();
    await first.getByLabel('Short description').fill('A changed description');
    await first.getByRole('button', { name: 'Save correction' }).click();
    await expect(download).toBeDisabled();
  });

  test('is reachable and usable by keyboard alone, and fits a phone screen', async ({ page }) => {
    await createAccount(page, uniqueEmail('case-review-keys'));
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/dashboard/case-review');
    const open = page.getByRole('button', { name: 'Open the practice case' });
    await open.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 3, name: 'Timeline' })).toBeVisible();
    const noSideways = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(noSideways).toBe(true);
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.tagName ?? '');
    expect(focused).not.toBe('BODY');
  });

  test('Document Assistance offers a way to review the whole case', async ({ page }) => {
    await createAccount(page, uniqueEmail('case-review-link'));
    await page.goto('/dashboard/employment-notice');
    // The link appears with the sample documents; it leads to the Case Review page.
    const link = page.getByRole('link', { name: 'Review the whole case' });
    await link.click();
    await expect(page).toHaveURL(/\/dashboard\/case-review$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Case Review' })).toBeVisible();
  });
});
