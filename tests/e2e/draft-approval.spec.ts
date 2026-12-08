import { test, expect, type Page } from '@playwright/test';

/**
 * Draft approval in a real browser. Approval only enables Copy; nothing is sent.
 * Taking approval back must stick, even when the page is reloaded while the
 * approval request has not been answered yet (Codex finding F06).
 */
const PASSWORD = 'correct horse battery staple';
const DRAFT = '/api/drafts/employment-notice';

async function newAccount(page: Page): Promise<void> {
  await page.goto('/account');
  await page.locator('#create-email').fill(`draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function toDraft(page: Page, { confirmOne }: { confirmOne: boolean }): Promise<void> {
  await page.goto('/dashboard/employment-notice');
  await page.getByRole('button', { name: /^Open: Employment/ }).click();
  await page.getByRole('button', { name: 'Continue to check and correct' }).click();
  // A confirmation from an earlier visit is kept with the stored document.
  if (confirmOne) {
    await page.getByRole('button', { name: 'This is correct' }).first().click();
  }
  await page.getByRole('button', { name: 'Continue to summary' }).click();
}

const textbox = (page: Page) => page.getByRole('textbox', { name: /draft response/i });
const approval = (page: Page) => page.getByRole('checkbox', { name: /i have reviewed this draft/i });
const copyButton = (page: Page) => page.getByRole('button', { name: /copy draft/i });

async function serverApproved(page: Page): Promise<boolean> {
  const body = await (await page.request.get(DRAFT)).json();
  return body.draft.approval.approved as boolean;
}

/** A saved, unapproved draft, with approval ticked and the server's answer held back. */
async function approveWithoutAnswer(page: Page): Promise<void> {
  await newAccount(page);
  await toDraft(page, { confirmOne: true });
  await textbox(page).fill('A fictional response that the account has saved.');
  await expect(page.getByText(/saved to your account/i)).toBeVisible();

  let processed: () => void = () => {};
  const serverProcessed = new Promise<void>((resolve) => (processed = resolve));
  await page.route(`**${DRAFT}/approval`, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fetch(); // The server records the approval...
    processed(); // ...and the page never hears back.
  });
  await approval(page).click();
  await serverProcessed;
  expect(await serverApproved(page)).toBe(true);
}

async function expectNotApprovedAfterReload(page: Page): Promise<void> {
  await toDraft(page, { confirmOne: false });
  await expect(textbox(page)).toHaveValue(/\S/);
  await expect(approval(page)).not.toBeChecked();
  await expect(copyButton(page)).toBeDisabled();
  expect(await serverApproved(page)).toBe(false);
}

test.describe('draft approval', () => {
  test('unticking while the approval is unanswered still holds after a reload', async ({ page }) => {
    await approveWithoutAnswer(page);

    await approval(page).click();
    await expect(approval(page)).not.toBeChecked();
    await page.reload();

    await expectNotApprovedAfterReload(page);
  });

  test('changing the words while the approval is unanswered still holds after a reload', async ({ page }) => {
    await approveWithoutAnswer(page);

    await textbox(page).fill('Different fictional words that were never approved.');
    await page.reload();

    await expectNotApprovedAfterReload(page);
  });

  test('a withdrawal that reaches the server before the approval still holds', async ({ page }) => {
    await newAccount(page);
    await toDraft(page, { confirmOne: true });
    await textbox(page).fill('A fictional response that the account has saved.');
    await expect(page.getByText(/saved to your account/i)).toBeVisible();

    let left: () => void = () => {};
    const approvalLeftPage = new Promise<void>((resolve) => (left = resolve));
    let withdrew: () => void = () => {};
    const serverWithdrew = new Promise<void>((resolve) => (withdrew = resolve));
    let answered: (status: number) => void = () => {};
    const serverAnsweredApproval = new Promise<number>((resolve) => (answered = resolve));
    await page.route(`**${DRAFT}/approval`, async (route) => {
      if (route.request().method() === 'DELETE') {
        const response = await route.fetch();
        withdrew();
        return route.fulfill({ response });
      }
      left();
      await serverWithdrew; // The approval reaches the server only after the withdrawal,
      answered((await route.fetch()).status()); // and the page never hears the answer.
    });

    await approval(page).click();
    await approvalLeftPage;
    await approval(page).click();
    expect(await serverAnsweredApproval).toBe(409);
    await page.reload();

    await expectNotApprovedAfterReload(page);
  });

  test('a draft deleted and rewritten elsewhere is not approved by a page that never showed it', async ({ page }) => {
    await newAccount(page);
    await toDraft(page, { confirmOne: true });
    await textbox(page).fill('The fictional words this page shows.');
    await expect(page.getByText(/saved to your account/i)).toBeVisible();

    // The same account, from somewhere else: delete, then write something new.
    const read = await page.request.get(DRAFT);
    const sessionRef = read.headers()['x-psc-session-ref']!;
    const { csrfToken } = await (await page.request.get('/api/auth/csrf')).json();
    const headers = {
      'x-csrf-token': csrfToken,
      'x-psc-session-ref': sessionRef,
      origin: new URL(page.url()).origin,
    };
    expect((await page.request.delete(DRAFT, { headers })).status()).toBe(204);
    const written = await page.request.put(DRAFT, {
      headers,
      data: { text: 'Different fictional words never shown here.', expectedVersion: null },
    });
    expect(written.status()).toBe(200);

    await approval(page).click();

    await expect(page.getByRole('alert')).toContainText(/changed somewhere else/i);
    await expect(copyButton(page)).toBeDisabled();
    expect(await serverApproved(page)).toBe(false);
  });

  test('an approval survives a reload, enables Copy, and sends nothing anywhere', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const outside: string[] = [];
    page.on('request', (request) => {
      const { hostname } = new URL(request.url());
      if (hostname !== '127.0.0.1' && hostname !== 'localhost') outside.push(request.url());
    });
    await newAccount(page);
    await toDraft(page, { confirmOne: true });
    await textbox(page).fill('A fictional response that was reviewed.');
    await expect(page.getByText(/saved to your account/i)).toBeVisible();
    await approval(page).check();
    await expect.poll(() => serverApproved(page)).toBe(true);

    const writes: string[] = [];
    page.on('request', (request) => {
      if (request.method() !== 'GET') writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    });
    await toDraft(page, { confirmOne: false });
    await expect(approval(page)).toBeChecked();
    // The walkthrough saves its place as steps are reached, one write after another.
    // Let those finish, so that only what Copy itself sends is counted.
    await expect
      .poll(async () => {
        const seen = writes.length;
        await page.waitForTimeout(1_000);
        return writes.length - seen;
      })
      .toBe(0);
    writes.length = 0;
    await copyButton(page).click();

    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(
      'A fictional response that was reviewed.',
    );
    expect(writes).toEqual([]);
    expect(outside).toEqual([]);
  });
});
