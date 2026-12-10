import { test, expect, showMyraIntro, type Page } from './fixtures';

const PASSWORD = 'correct horse battery staple';

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

async function createAccount(page: Page, email: string): Promise<void> {
  await page.goto('/account');
  await page.locator('#create-email').fill(email);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

/** Records every request that could start a billable live conversation. */
function watchLiveRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (/\/api\/(anam\/session-token|avatar\/bootstrap)/.test(url)) seen.push(request.method() + ' ' + url);
  });
  return seen;
}

test.describe('Myra introduction after sign-up', () => {
  test.beforeEach(async ({ page }) => {
    await showMyraIntro(page);
  });

  test('is shown once, starts nothing, and is not repeated after the person skips', async ({ page }) => {
    const live = watchLiveRequests(page);
    await createAccount(page, uniqueEmail('intro-skip'));
    await expect(page.getByRole('heading', { level: 1, name: 'Meet Myra' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Meet Myra' })).toBeVisible();
    await expect(page.getByText(/not a person/i).first()).toBeVisible();

    await page.getByRole('button', { name: /skip for now/i }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Meet Myra' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Meet Myra' })).toHaveCount(0);
    expect(live).toEqual([]);
  });

  test('Meet Myra opens her panel with consent unticked and Start disabled, and starts nothing', async ({ page }) => {
    const live = watchLiveRequests(page);
    await createAccount(page, uniqueEmail('intro-meet'));
    await page.getByRole('button', { name: 'Meet Myra' }).click();
    const consent = page.getByRole('checkbox', { name: /i agree to a live anam avatar session/i });
    await expect(consent).toBeVisible();
    await expect(consent).not.toBeChecked();
    await expect(page.getByRole('button', { name: 'Start live conversation' })).toBeDisabled();
    expect(live).toEqual([]);
  });

  test('another account on the same browser still sees the introduction', async ({ page }) => {
    await createAccount(page, uniqueEmail('intro-first'));
    await page.getByRole('button', { name: /skip for now/i }).click();
    await page.goto('/account');
    await page.getByRole('button', { name: /sign out/i }).click();
    await createAccount(page, uniqueEmail('intro-second'));
    await expect(page.getByRole('heading', { level: 1, name: 'Meet Myra' })).toBeVisible();
  });
});
