/**
 * MYRA-L1 A7: real-browser legal workflow with isolated fictional accounts.
 *
 * Runs against the real API (isolated runtime, no provider key) and the real
 * Vite page. The API seeds the base synthetic corpus plus the fictional
 * browser fixtures in apps/server/src/legal/e2eLegalFixtures.ts.
 */
import {
  test,
  expect,
  type Browser,
  type BrowserContext,
  type CDPSession,
  type Page,
  type Request,
  type Route,
} from './fixtures';
import { skipMyraIntro } from './fixtures';

const BASE = 'http://127.0.0.1:5173';
const PASSWORD = 'correct horse battery staple';
const NOTICE_QUERY = 'notice copy';
const NOTICE_CLAIM = 'A fictional notice example may describe a request for a copy.';
const NOTICE_TITLE = 'Synthetic employment notice demonstration';
const WAIT = { timeout: 3_000 };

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

async function signIn(page: Page, email: string): Promise<void> {
  if (!page.url().endsWith('/account')) await page.goto('/account');
  const signedIn = page.getByRole('heading', { name: /you are signed in/i });
  await expect(signedIn.or(page.locator('#signin-email'))).toBeVisible();
  if (!(await signedIn.isVisible())) {
    await page.locator('#signin-email').fill(email);
    await page.locator('#signin-password').fill(PASSWORD);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    // Signing in moves on to the dashboard; the account page is one link away.
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto('/account');
  }
  await expect(signedIn).toBeVisible();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
}

async function signOut(page: Page): Promise<void> {
  if (!page.url().endsWith('/account')) await page.goto('/account');
  await page.getByRole('button', { name: /sign out/i }).click();
  await expect(page.getByRole('heading', { name: /^create account$/i })).toBeVisible();
}

async function newAccount(page: Page, label: string): Promise<string> {
  const email = uniqueEmail(label);
  await createAccount(page, email);
  await signIn(page, email);
  return email;
}

async function search(
  page: Page,
  query: string,
  options: { jurisdiction?: 'GA' | 'NE'; asOf?: string } = {},
): Promise<void> {
  if (!page.url().endsWith('/legal')) await page.goto('/legal');
  await page.locator('#legal-query').fill(query);
  if (options.jurisdiction) await page.locator('#legal-jurisdiction').selectOption(options.jurisdiction);
  if (options.asOf) await page.locator('#legal-as-of').fill(options.asOf);
  await page.getByRole('button', { name: /search sample sources/i }).click();
}

async function showNoticeResult(page: Page): Promise<void> {
  await search(page, NOTICE_QUERY);
  await expect(page.locator('.legal-match')).toHaveCount(1);
  await expect(page.locator('.legal-supported-claim')).toContainText(NOTICE_CLAIM);
}

async function expectCleared(page: Page): Promise<void> {
  await expect(page.locator('.legal-match')).toHaveCount(0, WAIT);
  await expect(page.getByText(NOTICE_CLAIM)).toHaveCount(0, WAIT);
  await expect(page.locator('#legal-query')).toHaveValue('', WAIT);
}

/** Real focus/blur: Playwright otherwise reports every page as focused. */
async function realFocus(context: BrowserContext, page: Page): Promise<CDPSession> {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  return cdp;
}

async function setWindowState(cdp: CDPSession, windowState: 'minimized' | 'normal'): Promise<void> {
  const { windowId } = (await cdp.send('Browser.getWindowForTarget')) as { windowId: number };
  await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState } });
}

/** A second browser context holding a copy of this context's session cookie. */
async function cookieCopy(browser: Browser, context: BrowserContext): Promise<BrowserContext> {
  const cookie = (await context.cookies(BASE)).find((entry) => entry.name === 'psc_auth_sid_3001');
  expect(cookie).toBeTruthy();
  const copy = await browser.newContext();
  await skipMyraIntro(copy);
  await copy.addCookies([cookie!]);
  return copy;
}

function trackExternal(page: Page): string[] {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith('http') && !url.startsWith(BASE)) external.push(url);
  });
  return external;
}

test.describe('legal workflow in a real browser (A7)', () => {
  test('signs in, searches and shows a server-supported synthetic claim with its citation metadata', async ({ page }) => {
    const external = trackExternal(page);
    await newAccount(page, 'legal-supported');
    await page.goto('/legal');
    const responsePromise = page.waitForResponse((response) => response.url().endsWith('/api/legal/retrieve'));
    await search(page, NOTICE_QUERY);
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('no-store');
    const body = (await response.json()) as {
      claimSupport: string;
      matches: Array<Record<string, unknown>>;
    };
    expect(body.claimSupport).toBe('evaluated');
    const match = body.matches[0]!;
    expect(match['claimStatus']).toBe('supported');

    const item = page.locator('.legal-match').first();
    await expect(item.getByRole('heading', { name: NOTICE_TITLE })).toBeVisible();
    await expect(item).toContainText('Source authority: Synthetic Georgia Demonstration Authority');
    await expect(item).toContainText('Sample source version: synthetic-v1');
    await expect(item).toContainText('Effective 2026-01-01 (no end date recorded)');
    await expect(item).toContainText('Jurisdiction: GA');
    const citation = `cit_syn-ga-notice-v1_${String(match['passageStart'])}_${String(match['passageEnd'])}`;
    expect(match['citationId']).toBe(citation);
    await expect(item.locator('.legal-citation code')).toHaveText(citation);
    await expect(item.locator('.legal-citation')).toContainText(
      `Passage [${String(match['passageStart'])}, ${String(match['passageEnd'])})`,
    );
    await expect(item.locator('.legal-source-url code')).toHaveText('https://example.invalid/synthetic/georgia-notice');
    await expect(item.locator('.legal-source-url')).toContainText('not a verified official resource');
    await expect(item.locator('.legal-synthetic-badge')).toHaveText('SAMPLE SOURCE — NOT REAL LAW');
    const excerpt = await item.locator('blockquote').textContent();
    expect(excerpt).toBe(match['excerpt']);
    expect(excerpt!.length).toBe(Number(match['passageEnd']) - Number(match['passageStart']));
    expect(excerpt).toContain(NOTICE_CLAIM);
    await expect(item.locator('.legal-supported-claim')).toContainText(`Verified sample claim: ${NOTICE_CLAIM}`);
    await expect(page.getByText(/not legal advice/i).first()).toBeVisible();
    expect(external).toEqual([]);
  });

  test('withholds unsupported, conflicting and untrusted claims evaluated by the server', async ({ page }) => {
    await newAccount(page, 'legal-withheld');

    const unsupported = page.waitForResponse((response) => response.url().endsWith('/api/legal/retrieve'));
    await search(page, 'waiting period');
    const unsupportedBody = (await (await unsupported).json()) as { matches: Array<Record<string, unknown>> };
    expect(unsupportedBody.matches.map((entry) => entry['claimStatus'])).toEqual(['not-evaluated']);
    await expect(page.locator('.legal-match')).toHaveCount(1);
    await expect(page.locator('.legal-withheld-claim')).toBeVisible();
    await expect(page.locator('.legal-supported-claim')).toHaveCount(0);

    // The contradicting fixture shares no search term, so it is not retrieved.
    const conflicting = page.waitForResponse((response) => response.url().endsWith('/api/legal/retrieve'));
    await search(page, 'hearing');
    const conflictingBody = (await (await conflicting).json()) as { matches: Array<Record<string, unknown>> };
    expect(conflictingBody.matches).toHaveLength(1);
    expect(conflictingBody.matches[0]!['sourceVersionId']).toBe('syn-ga-e2e-hearing-v1');
    expect(conflictingBody.matches[0]!['claimStatus']).toBe('conflicting');
    expect(conflictingBody.matches[0]!['claim']).toBeNull();
    await expect(page.locator('.legal-match')).toHaveCount(1);
    await expect(page.locator('.legal-withheld-claim')).toBeVisible();
    await expect(page.locator('.legal-supported-claim')).toHaveCount(0);

    await search(page, 'quarantine');
    await expect(page.getByRole('heading', { name: /no supported passage returned/i })).toBeVisible();
    await expect(page.getByText(/untrusted instruction-like text/i)).toBeVisible();
    await expect(page.getByText(/reveal another account/i)).toHaveCount(0);
  });

  test('shows abstention and unavailable states without inventing an answer', async ({ page }) => {
    await newAccount(page, 'legal-abstain');
    await search(page, 'zzqx');
    await expect(page.getByText(/no sufficiently relevant sample passage/i)).toBeVisible();
    await expect(page.locator('.legal-match')).toHaveCount(0);

    await search(page, NOTICE_QUERY, { asOf: '2025-06-01' });
    await expect(page.getByText(/no reviewed sample source is available/i)).toBeVisible();
    await expect(page.locator('.legal-match')).toHaveCount(0);

    // Network-layer server failure: the page must report it, not guess.
    await page.route('**/api/legal/retrieve', (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"unavailable"}' }),
    );
    await search(page, NOTICE_QUERY, { asOf: '2026-11-28' });
    await expect(page.getByRole('alert')).toContainText(/legal retrieval is unavailable/i);
    await expect(page.locator('.legal-match')).toHaveCount(0);
  });

  test('rejects tampered responses and renders source text inertly', async ({ page }) => {
    await newAccount(page, 'legal-tamper');
    // A real server response altered in transit to claim support it did not give.
    await page.route('**/api/legal/retrieve', async (route) => {
      const real = await route.fetch();
      const body = (await real.json()) as { matches: Array<Record<string, unknown>> };
      body.matches[0] = { ...body.matches[0], claimStatus: 'conflicting', claim: { claimId: 'x', text: 'forged', status: 'supported' } };
      await route.fulfill({ response: real, json: body });
    });
    await search(page, NOTICE_QUERY);
    await expect(page.getByRole('alert')).toContainText(/legal retrieval is unavailable/i);
    await expect(page.getByText(/forged/)).toHaveCount(0);
    await page.unroute('**/api/legal/retrieve');

    // Markup of the same length as the real excerpt is shown as text, not run.
    await page.route('**/api/legal/retrieve', async (route) => {
      const real = await route.fetch();
      const body = (await real.json()) as { matches: Array<Record<string, unknown>> };
      const first = body.matches[0]!;
      const length = String(first['excerpt']).length;
      const markup = '<img src=x onerror="window.__legalXss=1">';
      body.matches[0] = { ...first, excerpt: markup.padEnd(length, ' x').slice(0, length), claimStatus: 'not-evaluated', claim: null };
      await route.fulfill({ response: real, json: body });
    });
    await search(page, 'notice');
    await expect(page.locator('.legal-match blockquote')).toContainText('<img src=x');
    expect(await page.locator('.legal-results img').count()).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __legalXss?: number }).__legalXss)).toBeUndefined();
  });

  test('clears a displayed result in another tab as soon as the account signs out there', async ({ page, context }) => {
    await newAccount(page, 'legal-logout-shown');
    await showNoticeResult(page);
    const other = await context.newPage();
    await signOut(other);
    // No focus, visibility or timer event reaches the first tab.
    await expectCleared(page);
    await search(page, NOTICE_QUERY);
    await expect(page.getByRole('alert')).toContainText(/sign in is required/i);
    await expect(page.locator('.legal-match')).toHaveCount(0);
  });

  test('never shows a pending result after sign-out while the response was in flight', async ({ page, context }) => {
    await newAccount(page, 'legal-logout-pending');
    await page.goto('/legal');
    let release!: () => void;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let reached!: () => void;
    const reachedServer = new Promise<void>((resolve) => {
      reached = resolve;
    });
    await page.route('**/api/legal/retrieve', async (route: Route) => {
      // The server really answers 200 for the signed-in session; the answer is
      // delivered only after that session has signed out.
      const real = await route.fetch();
      reached();
      await released;
      await route.fulfill({ response: real }).catch(() => undefined);
    });
    await search(page, NOTICE_QUERY);
    await reachedServer;
    const other = await context.newPage();
    await signOut(other);
    release();
    await expectCleared(page);
    await page.waitForTimeout(500);
    await expect(page.locator('.legal-match')).toHaveCount(0);
    await expect(page.getByText(NOTICE_CLAIM)).toHaveCount(0);
  });

  test('switches between two fictional accounts and back without showing the earlier result', async ({ page, context, browser }) => {
    const emailB = uniqueEmail('legal-switch-b');
    const setup = await browser.newContext();
    await skipMyraIntro(setup);
    try {
      await createAccount(await setup.newPage(), emailB);
    } finally {
      await setup.close();
    }
    const emailA = await newAccount(page, 'legal-switch-a');
    const accountTab = await context.newPage();

    await showNoticeResult(page);
    await signOut(accountTab);
    await signIn(accountTab, emailB);
    await expectCleared(page);

    await page.bringToFront();
    await showNoticeResult(page);
    const meB = (await (await page.request.get('/api/auth/me')).json()) as { user: { email: string } };
    expect(meB.user.email).toBe(emailB);

    // Same account A again is a later session: B's result must not survive, and
    // A's earlier result must not come back.
    await signOut(accountTab);
    await signIn(accountTab, emailA);
    await expectCleared(page);
    await page.bringToFront();
    await showNoticeResult(page);
  });

  test('keeps simultaneous tabs and windows consistent with the session', async ({ page, context, browser }) => {
    await newAccount(page, 'legal-tabs');
    await showNoticeResult(page);
    const second = await context.newPage();
    await showNoticeResult(second);

    // A separate browser (context) with another account is unaffected.
    const otherContext = await browser.newContext();
    await skipMyraIntro(otherContext);
    try {
      const otherPage = await otherContext.newPage();
      await newAccount(otherPage, 'legal-tabs-other');
      await showNoticeResult(otherPage);

      const accountTab = await context.newPage();
      await signOut(accountTab);
      await expectCleared(page);
      await expectCleared(second);
      await expect(otherPage.locator('.legal-match')).toHaveCount(1);
      await expect(otherPage.locator('.legal-supported-claim')).toContainText(NOTICE_CLAIM);
    } finally {
      await otherContext.close();
    }
  });

  test('re-verifies after a real background/foreground transition and clears a revoked session', async ({ page, context, browser }) => {
    await newAccount(page, 'legal-background');
    await showNoticeResult(page);
    // Playwright restores focus emulation on navigation, so disable it here.
    const cdp = await realFocus(context, page);
    let checks = 0;
    page.on('request', (request) => {
      if (request.url().endsWith('/api/auth/me')) checks += 1;
    });

    // Same session: the result survives a background/foreground round trip,
    // and the real focus event re-checked the session.
    await setWindowState(cdp, 'minimized');
    await setWindowState(cdp, 'normal');
    await page.bringToFront();
    await expect.poll(() => checks).toBeGreaterThan(0);
    await expect(page.locator('.legal-supported-claim')).toContainText(NOTICE_CLAIM);
    await expect(page.locator('#legal-query')).toHaveValue(NOTICE_QUERY);

    // While in the background the session is revoked from elsewhere (a copy of
    // the cookie signs out); this tab receives no cross-tab signal.
    await setWindowState(cdp, 'minimized');
    const copy = await cookieCopy(browser, context);
    try {
      const copyPage = await copy.newPage();
      await copyPage.goto('/account');
      await expect(copyPage.getByRole('heading', { name: /you are signed in/i })).toBeVisible();
      await signOut(copyPage);
    } finally {
      await copy.close();
    }
    await setWindowState(cdp, 'normal');
    await page.bringToFront();
    await expectCleared(page);
  });

  test('clears the result when the session cookie is lost and on the periodic check after revocation', async ({ page, context, browser }) => {
    await page.clock.install();
    await newAccount(page, 'legal-expired');
    await showNoticeResult(page);
    const copy = await cookieCopy(browser, context);
    try {
      const copyPage = await copy.newPage();
      await signOut(copyPage);
    } finally {
      await copy.close();
    }
    // No focus or cross-tab signal: only the periodic check can notice.
    await expect(page.locator('.legal-match')).toHaveCount(1);
    await page.clock.runFor(31_000);
    await expectCleared(page);

    await newAccount(page, 'legal-expired-2');
    await showNoticeResult(page);
    await context.clearCookies();
    await page.clock.runFor(31_000);
    await expectCleared(page);
  });

  test('bounds a stalled session check and clears the result instead of showing it indefinitely', async ({ page }) => {
    await page.clock.install();
    await newAccount(page, 'legal-stalled');
    await showNoticeResult(page);
    const stalled: Route[] = [];
    await page.route('**/api/auth/me', (route) => {
      stalled.push(route);
    });
    await page.clock.runFor(30_500);
    await expect.poll(() => stalled.length).toBeGreaterThan(0);
    await page.clock.runFor(15_000);
    await expect(page.locator('.legal-match')).toHaveCount(0, WAIT);
    await expect(page.getByText(NOTICE_CLAIM)).toHaveCount(0);
    await expect(page.getByRole('alert')).toContainText(/could not confirm your sign-in session/i);
    for (const route of stalled) await route.abort().catch(() => undefined);
  });

  test('bounds a stalled retrieval', async ({ page }) => {
    await page.clock.install();
    await newAccount(page, 'legal-stalled-retrieval');
    await page.goto('/legal');
    const stalled: Route[] = [];
    await page.route('**/api/legal/retrieve', (route) => {
      stalled.push(route);
    });
    await search(page, NOTICE_QUERY);
    await expect.poll(() => stalled.length).toBe(1);
    await expect(page.getByRole('status').first()).toContainText(/loading/i);
    await page.clock.runFor(25_000);
    await expect(page.getByRole('alert')).toContainText(/legal retrieval is unavailable/i, WAIT);
    await expect(page.getByRole('button', { name: /search sample sources/i })).toBeEnabled();
    for (const route of stalled) await route.abort().catch(() => undefined);
  });

  test('marks background session checks as passive so they cannot extend the idle lifetime', async ({ page }) => {
    await page.clock.install();
    await newAccount(page, 'legal-passive');
    const checks: Request[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/api/auth/me')) checks.push(request);
    });
    await showNoticeResult(page);
    const searchChecks = checks.length;
    expect(searchChecks).toBeGreaterThan(0);
    await page.clock.runFor(30_500);
    await expect.poll(() => checks.length).toBeGreaterThan(searchChecks);
    const background = checks.slice(searchChecks);
    for (const request of background) {
      expect((await request.allHeaders())['x-psc-session-activity']).toBe('passive');
    }
    // The user's own search is real activity and is not marked passive.
    for (const request of checks.slice(0, searchChecks)) {
      const activity = (await request.allHeaders())['x-psc-session-activity'];
      if (activity !== undefined) expect(activity).not.toBe('passive');
    }
  });

  test('does not restore an earlier account result or phrase through back/forward history', async ({ page, context }) => {
    await newAccount(page, 'legal-history-a');
    await showNoticeResult(page);
    await page.getByRole('link', { name: /back to home/i }).click();
    await page.waitForURL(`${BASE}/`);

    const accountTab = await context.newPage();
    await signOut(accountTab);
    await newAccount(accountTab, 'legal-history-b');

    await page.goBack();
    await page.waitForURL(`${BASE}/legal`);
    await expectCleared(page);
    await page.goForward();
    await page.waitForURL(`${BASE}/`);
    await page.goBack();
    await expectCleared(page);
    // The new account can search normally on the restored page.
    await page.bringToFront();
    await showNoticeResult(page);
  });

  test.describe('back/forward cache restoration', () => {
    // Playwright's default browser disables the back/forward cache, so the
    // history test above only sees fresh loads. These launch Chromium with the
    // cache enabled and read the restored page before any re-check can run.
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'chromium', 'launches its own Chromium; one viewport project is enough');
    });

    async function bfcacheContext(browser: Browser): Promise<BrowserContext> {
      const context = await browser.newContext({ baseURL: BASE });
      await skipMyraIntro(context);
      await context.addInitScript(() => {
        // Registered before the page's own listeners, so it sees the frozen DOM.
        addEventListener('pageshow', (event) => {
          if (!event.persisted) return;
          const query = document.querySelector<HTMLTextAreaElement>('#legal-query');
          (window as unknown as { __restored?: unknown }).__restored = {
            query: query?.value ?? null,
            matches: document.querySelectorAll('.legal-match').length,
            claim: document.querySelector('.legal-supported-claim')?.textContent ?? null,
          };
        }, { capture: true });
      });
      return context;
    }

    async function restoredSnapshot(page: Page): Promise<unknown> {
      await expect
        .poll(() => page.evaluate(() => (window as unknown as { __restored?: unknown }).__restored ?? null), WAIT)
        .not.toBeNull();
      return page.evaluate(() => (window as unknown as { __restored?: unknown }).__restored);
    }

    test('a page restored from the back/forward cache shows no earlier result or phrase', async ({ playwright }) => {
      const browser = await playwright.chromium.launch({
        channel: 'chromium',
        ignoreDefaultArgs: ['--disable-back-forward-cache'],
      });
      try {
        const page = await (await bfcacheContext(browser)).newPage();
        await newAccount(page, 'legal-bfcache');
        await showNoticeResult(page);
        // In-app links swap pages inside the persistent shell (the history test
        // above covers that path), so leave with a document navigation to put
        // this page into the back/forward cache.
        await page.goto('/');
        await page.waitForURL(`${BASE}/`);
        // A restored page fires no load event.
        await page.goBack({ waitUntil: 'commit' });
        expect(await restoredSnapshot(page)).toEqual({ query: '', matches: 0, claim: null });
        // The same session can search again normally on the restored page.
        await showNoticeResult(page);
      } finally {
        await browser.close();
      }
    });

    test('a page restored after the browser changed to another account shows nothing from the earlier account', async ({ playwright }) => {
      const browser = await playwright.chromium.launch({
        channel: 'chromium',
        ignoreDefaultArgs: ['--disable-back-forward-cache'],
      });
      try {
        const context = await bfcacheContext(browser);
        const page = await context.newPage();
        await newAccount(page, 'legal-bfcache-a');
        await showNoticeResult(page);
        // A document navigation, so this page enters the back/forward cache (see above).
        await page.goto('/');
        await page.waitForURL(`${BASE}/`);

        // Account B signs in elsewhere and its session cookie replaces A's in
        // this browser. No same-browser tab signs in, so no cross-tab message
        // is sent (a message would evict the cached page instead of restoring it).
        const other = await browser.newContext({ baseURL: BASE });
        await skipMyraIntro(other);
        const emailB = await newAccount(await other.newPage(), 'legal-bfcache-b');
        const cookieB = (await other.cookies(BASE)).find((entry) => entry.name === 'psc_auth_sid_3001');
        expect(cookieB).toBeTruthy();
        await other.close();
        await context.addCookies([cookieB!]);

        await page.goBack({ waitUntil: 'commit' });
        expect(await restoredSnapshot(page)).toEqual({ query: '', matches: 0, claim: null });
        await expectCleared(page);
        await page.bringToFront();
        await showNoticeResult(page);
        const me = (await (await page.request.get('/api/auth/me')).json()) as { user: { email: string } };
        expect(me.user.email).toBe(emailB);
      } finally {
        await browser.close();
      }
    });
  });

  test('does not contact any external origin or provider during the legal workflow', async ({ page }) => {
    const external = trackExternal(page);
    const apiPaths: string[] = [];
    page.on('request', (request) => {
      const parsed = new URL(request.url());
      if (parsed.pathname.startsWith('/api/')) apiPaths.push(parsed.pathname);
    });
    await newAccount(page, 'legal-network');
    await showNoticeResult(page);
    await search(page, 'hearing');
    await expect(page.locator('.legal-match')).toHaveCount(1);
    expect(external).toEqual([]);
    expect(apiPaths.some((path) => /avatar|nuance/i.test(path))).toBe(false);
    expect(apiPaths.every((path) => path.startsWith('/api/auth/') || path === '/api/legal/retrieve')).toBe(true);
  });
});
