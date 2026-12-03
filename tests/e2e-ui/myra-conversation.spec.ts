import { test, expect, type Page } from '@playwright/test';

/**
 * Browser smoke for the /myra simulated conversation preview. The web dev
 * server runs alone; every /api request is answered inside the browser with
 * fictional JSON, so nothing reaches a local API, a provider or an AI
 * service. The conversation itself must make no request at all. These are
 * browser behavior checks of a mocked preview, not acceptance of the real
 * conversation route.
 */

const NARROW = [
  { width: 320, height: 640 },
  { width: 375, height: 667 },
] as const;
const DESKTOP = { width: 1280, height: 800 };

const CASE = {
  id: 'case_AAAAAAAAAAAAAAAAAAAAAA',
  label: 'Synthetic Myra case',
  jurisdiction: 'Georgia',
  status: 'ready',
  createdAt: 1,
  updatedAt: 2,
};

interface Traffic {
  /** Every /api request as "METHOD /path". */
  readonly api: string[];
  /** Requests that left the page origin or hit an /api path with no synthetic answer. */
  readonly offenders: string[];
}

/** Answers the page's account, case and consent reads with fictional data. */
async function mockApi(page: Page, baseURL: string): Promise<Traffic> {
  const traffic: Traffic = { api: [], offenders: [] };
  let consent = false;
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL)) traffic.offenders.push(request.url());
  });
  // Match the path prefix only: a '**/api/**' glob would also catch Vite's
  // source modules under apps/web/src/api and break the page.
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const key = `${request.method()} ${path}`;
    traffic.api.push(key);
    const json = (body: unknown, headers: Record<string, string> = {}) =>
      route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(body) });
    switch (key) {
      case 'GET /api/auth/me':
        return json(
          { user: { id: 'usr_fictional', email: 'synthetic@example.test' } },
          { 'x-psc-session-ref': 'sessref-synthetic' },
        );
      case 'GET /api/auth/csrf':
        return json({ csrfToken: 'synthetic-csrf' });
      case 'GET /api/cases':
        return json({ accountId: 'usr_fictional', cases: [CASE] });
      case 'GET /api/myra/consent':
        return json({ documentGuidance: consent });
      case 'POST /api/myra/consent':
        consent = true;
        return json({ documentGuidance: true });
      default:
        traffic.offenders.push(key);
        return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not-found"}' });
    }
  });
  return traffic;
}

/** The conversation preview may only read the account/case/consent state. */
function expectNoConversationTraffic(traffic: Traffic): void {
  expect(traffic.offenders).toEqual([]);
  expect(traffic.api.filter((key) => /\/api\/myra\/(conversation|guidance)/.test(key))).toEqual([]);
}

async function openConversation(page: Page): Promise<void> {
  await page.goto('/myra');
  await expect(page.getByRole('heading', { level: 1, name: 'Myra guidance' })).toBeVisible();
  await page.getByRole('radio', { name: /conversation preview/i }).check();
  await expect(page.getByRole('note', { name: 'Simulated conversation' })).toBeVisible();
}

function question(page: Page) {
  return page.getByRole('textbox', { name: 'Your question' });
}

function log(page: Page) {
  return page.getByRole('log', { name: 'Conversation with Myra' });
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

test.describe('Myra simulated conversation preview (mocked, browser)', () => {
  test('shows loading, then scripted multi-turn replies, without any conversation request', async ({
    page,
    baseURL,
  }) => {
    const traffic = await mockApi(page, baseURL!);
    await page.setViewportSize(DESKTOP);
    await openConversation(page);
    const note = page.getByRole('note', { name: 'Simulated conversation' });
    await expect(note).toContainText('pre-scripted');
    await expect(note).toContainText('no AI provider is used');
    await expect(page.getByText(/^Document context: off\./)).toBeVisible();

    await question(page).fill('What does this notice mean?');
    await question(page).press('Enter');
    await expect(page.getByRole('status', { name: 'Myra is replying' })).toBeVisible();
    await expect(log(page)).toHaveAttribute('aria-busy', 'true');
    await expect(log(page)).toContainText('A notice usually explains');
    await expect(page.getByRole('status', { name: 'Myra is replying' })).toHaveCount(0);
    await expect(log(page)).toHaveAttribute('aria-busy', 'false');
    await expect(log(page)).toContainText('SYNTHETIC DEMONSTRATION SOURCE');
    await expect(question(page)).toBeFocused();

    await question(page).fill('Where can I find help?');
    await question(page).press('Enter');
    await expect(log(page)).toContainText('Following up on your earlier question, “What does this notice mean?”');
    await expect(log(page).locator('article')).toHaveCount(4);
    await page.screenshot({ path: test.info().outputPath('myra-desktop-multi-turn.png'), fullPage: true });
    expectNoConversationTraffic(traffic);
  });

  test('discloses the safe fallback instead of deciding eligibility', async ({ page, baseURL }) => {
    const traffic = await mockApi(page, baseURL!);
    await page.setViewportSize(DESKTOP);
    await openConversation(page);
    await question(page).fill('Am I eligible for expungement?');
    await question(page).press('Enter');
    const answer = log(page).locator('article').filter({ hasText: 'I cannot decide eligibility' });
    await expect(answer).toBeVisible();
    await expect(answer).toContainText('Safe fallback — not an answer about your situation.');
    // The label uses the approved dashboard badge style, so it reads as a label, not answer text.
    const badge = answer.getByText('Safe fallback — not an answer about your situation.');
    const style = await badge.evaluate((el) => {
      const s = getComputedStyle(el);
      return { background: s.backgroundColor, color: s.color, radius: s.borderTopLeftRadius };
    });
    expect(style).toEqual({ background: 'rgb(255, 244, 214)', color: 'rgb(92, 67, 0)', radius: '999px' });
    await expect(answer.getByRole('list', { name: 'Synthetic legal citations' })).toHaveCount(0);
    await answer.screenshot({ path: test.info().outputPath('myra-safe-fallback.png') });
    expectNoConversationTraffic(traffic);
  });

  test('works by keyboard alone and keeps questions single-line', async ({ page, baseURL }) => {
    const traffic = await mockApi(page, baseURL!);
    await page.setViewportSize(DESKTOP);
    await page.goto('/myra');
    const group = page.getByRole('group', { name: 'How to talk with Myra' });
    await expect(group).toBeVisible();
    await page.getByRole('radio', { name: /single question/i }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /conversation preview/i })).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(question(page)).toBeFocused();
    await expect(question(page)).toHaveAccessibleDescription(/Press Enter to send/);

    await page.keyboard.type('Where can I');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('find help?');
    await expect(question(page)).not.toHaveValue(/\n/);
    await expect(log(page).locator('article')).toHaveCount(0);

    await question(page).fill('');
    await page.keyboard.type('Where can I find help?');
    await page.keyboard.press('Enter');
    await expect(log(page)).toContainText('legal aid organization or a qualified lawyer');
    await expect(question(page)).toBeFocused();

    // Send is disabled while the box is empty, so Tab reaches the reset control.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Start a new conversation' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(log(page).locator('article')).toHaveCount(0);
    await expect(question(page)).toBeFocused();
    expectNoConversationTraffic(traffic);
  });

  test('with permission on, shows the case context without claiming the preview read it', async ({
    page,
    baseURL,
  }) => {
    const traffic = await mockApi(page, baseURL!);
    await page.setViewportSize(DESKTOP);
    await openConversation(page);
    await page.getByRole('button', { name: 'Allow Myra to use confirmed details from my cases' }).click();
    await expect(page.getByText(/^Permission is ON/)).toContainText(
      'The simulated conversation preview does not read your confirmed details.',
    );
    await expect(page.getByText(/^Document context: on for Synthetic Myra case\./)).toBeVisible();
    await question(page).fill('What does my notice say?');
    await question(page).press('Enter');
    await expect(log(page)).toContainText('In this simulated preview I did not read your confirmed case details.');
    await expect(log(page)).not.toContainText(/Used \d+ confirmed detail/);
    expect(traffic.api).toContain('POST /api/myra/consent');
    expectNoConversationTraffic(traffic);
  });

  for (const viewport of NARROW) {
    test(`wraps without horizontal scrolling at ${viewport.width}px`, async ({ page, baseURL }) => {
      const traffic = await mockApi(page, baseURL!);
      await page.setViewportSize(viewport);
      await openConversation(page);
      await expectNoHorizontalOverflow(page);
      await question(page).fill('What does this notice mean?');
      await question(page).press('Enter');
      await expect(log(page)).toContainText('A notice usually explains');
      await question(page).fill('Am I eligible for expungement?');
      await question(page).press('Enter');
      await expect(log(page)).toContainText('Safe fallback');
      await expectNoHorizontalOverflow(page);
      // Each control and its label must fit horizontally (wrapping, not clipping).
      const controls = [
        page.getByRole('group', { name: 'How to talk with Myra' }),
        ...(await page.locator('.myra-mode label').all()),
        question(page),
        log(page),
      ];
      for (const control of controls) {
        const box = (await control.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      }
      await page.screenshot({ path: test.info().outputPath(`myra-mobile-${viewport.width}.png`), fullPage: true });
      expectNoConversationTraffic(traffic);
    });
  }

  for (const [reducedMotion, expected] of [
    ['no-preference', 'myra-typing'],
    ['reduce', 'none'],
  ] as const) {
    test(`typing indicator animation is ${expected} when reduced motion is ${reducedMotion}`, async ({
      page,
      baseURL,
    }) => {
      await mockApi(page, baseURL!);
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize(DESKTOP);
      await openConversation(page);
      await question(page).fill('Where can I find help?');
      await question(page).press('Enter');
      const dot = page.getByRole('status', { name: 'Myra is replying' }).locator('.myra-typing-dots span').first();
      expect(await dot.evaluate((el) => getComputedStyle(el).animationName)).toBe(expected);
      await expect(log(page)).toContainText('legal aid organization');
    });
  }

  test('page ids stay unique with the conversation rendered', async ({ page, baseURL }) => {
    await mockApi(page, baseURL!);
    await page.setViewportSize(DESKTOP);
    await openConversation(page);
    await question(page).fill('Where can I find help?');
    await question(page).press('Enter');
    await expect(log(page)).toContainText('legal aid organization');
    const duplicates = await page.evaluate(() => {
      const seen = new Map<string, number>();
      for (const el of Array.from(document.querySelectorAll('[id]'))) seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
      return [...seen].filter(([, count]) => count > 1).map(([id]) => id);
    });
    expect(duplicates).toEqual([]);
  });
});
