/**
 * MYRA-L1 A7 F2: legal results and genuine server-side idle expiry in a real
 * browser.
 *
 * The API runs with a short idle lifetime (playwright.expiry.config.ts), so the
 * server really ends the session. The page clock is paused only to decide when
 * the page's own 30-second background check runs; expiry itself is real time
 * on the server, confirmed with a cookie probe that bypasses the browser jar.
 */
import {
  test,
  expect,
  type APIRequestContext,
  type BrowserContext,
  type Page,
  type Response,
  type Route,
} from '@playwright/test';
import { EXPIRY_IDLE_TTL_MS } from '../../playwright.expiry.config';

const BASE = 'http://127.0.0.1:5173';
const PASSWORD = 'correct horse battery staple';
const NOTICE_QUERY = 'notice copy';
const NOTICE_CLAIM = 'A fictional notice example may describe a request for a copy.';
const WAIT = { timeout: 3_000 };
// Cookie Expires has one-second granularity; stay clear of the boundary.
const PAST_EXPIRY_MS = EXPIRY_IDLE_TTL_MS + 1_500;
const BACKGROUND_CHECK_MS = 30_500;

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

async function signIn(page: Page, email: string): Promise<void> {
  if (!page.url().endsWith('/account')) await page.goto('/account');
  await page.locator('#signin-email').fill(email);
  await page.locator('#signin-password').fill(PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page.getByRole('heading', { name: /you are signed in/i })).toBeVisible();
}

async function newAccount(page: Page, label: string): Promise<string> {
  const email = uniqueEmail(label);
  await page.goto('/account');
  await page.locator('#create-email').fill(email);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page.getByRole('status')).toContainText(/account request accepted/i);
  await signIn(page, email);
  return email;
}

async function search(page: Page, query: string): Promise<void> {
  if (!page.url().endsWith('/legal')) await page.goto('/legal');
  await page.locator('#legal-query').fill(query);
  await page.getByRole('button', { name: /search synthetic sources/i }).click();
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

/** Freezes the page's timers; server time keeps running. */
async function pausePageClock(page: Page): Promise<void> {
  const pageNow = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(pageNow + 100);
}

/**
 * Asks the server about a copy of the session cookie, outside the browser's
 * cookie jar, so a browser-side cookie expiry cannot pass for a server one.
 * Marked passive, so the probe itself does not extend the session.
 */
async function serverProbe(context: BrowserContext, request: { newContext: (options: object) => Promise<APIRequestContext> }) {
  const cookie = (await context.cookies(BASE)).find((entry) => entry.name === 'psc_auth_sid_3001');
  expect(cookie).toBeTruthy();
  const probe = await request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Cookie: `${cookie!.name}=${cookie!.value}`, 'X-PSC-Session-Activity': 'passive' },
  });
  return {
    status: async () => (await probe.get('/api/auth/me')).status(),
    dispose: () => probe.dispose(),
  };
}

function recordSessionChecks(page: Page): Array<{ at: number; passive: boolean; response: Response }> {
  const checks: Array<{ at: number; passive: boolean; response: Response }> = [];
  page.on('response', (response) => {
    if (!response.url().endsWith('/api/auth/me')) return;
    const passive = response.request().headers()['x-psc-session-activity'] === 'passive';
    checks.push({ at: Date.now(), passive, response });
  });
  return checks;
}

test.describe('genuine server-side session expiry in a real browser (A7 F2)', () => {
  test('withholds a displayed result once the server idle lifetime ends, and signing in again works', async ({ page, context, playwright }) => {
    await page.clock.install();
    const email = await newAccount(page, 'expiry-shown');
    await showNoticeResult(page);
    await pausePageClock(page);
    const probe = await serverProbe(context, playwright.request);
    try {
      expect(await probe.status()).toBe(200);
      await page.waitForTimeout(PAST_EXPIRY_MS);
      // The server has ended the session; nothing has told the page yet.
      expect(await probe.status()).toBe(401);
    } finally {
      await probe.dispose();
    }
    await expect(page.locator('.legal-match')).toHaveCount(1);

    const checks = recordSessionChecks(page);
    await page.clock.runFor(BACKGROUND_CHECK_MS);
    await expectCleared(page);
    await expect.poll(() => checks.length).toBeGreaterThan(0);
    expect(checks[0]!.passive).toBe(true);
    expect(checks[0]!.response.status()).toBe(401);

    await search(page, NOTICE_QUERY);
    await expect(page.getByRole('alert')).toContainText(/sign in is required/i);
    await expect(page.locator('.legal-match')).toHaveCount(0);

    await signIn(page, email);
    await showNoticeResult(page);
  });

  test('clears a visible but unfocused window when its session expires, without any focus event', async ({ page, context, playwright }) => {
    await page.clock.install();
    await newAccount(page, 'expiry-unfocused');
    await showNoticeResult(page);
    // Real focus for this page; Playwright otherwise reports every page as focused.
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    const other = await context.newPage();
    await other.goto('/');
    await other.bringToFront();
    await page.evaluate(() => {
      const counter = window as unknown as { __focusEvents: number };
      counter.__focusEvents = 0;
      addEventListener('focus', () => (counter.__focusEvents += 1), { capture: true });
    });
    const windowState = () =>
      page.evaluate(() => ({ visibility: document.visibilityState, focused: document.hasFocus() }));
    expect(await windowState()).toEqual({ visibility: 'visible', focused: false });

    await pausePageClock(page);
    const probe = await serverProbe(context, playwright.request);
    try {
      await page.waitForTimeout(PAST_EXPIRY_MS);
      expect(await probe.status()).toBe(401);
    } finally {
      await probe.dispose();
    }
    await expect(page.locator('.legal-match')).toHaveCount(1);
    await page.clock.runFor(BACKGROUND_CHECK_MS);
    await expectCleared(page);
    expect(await windowState()).toEqual({ visibility: 'visible', focused: false });
    expect(await page.evaluate(() => (window as unknown as { __focusEvents: number }).__focusEvents)).toBe(0);
  });

  test('never shows a pending result whose answer arrives after the session expired', async ({ page }) => {
    await page.clock.install();
    await newAccount(page, 'expiry-pending');
    await page.goto('/legal');
    await pausePageClock(page);
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    let reached!: () => void;
    const reachedServer = new Promise<void>((resolve) => (reached = resolve));
    let retrievalStatus = 0;
    await page.route('**/api/legal/retrieve', async (route: Route) => {
      // The server really answers 200 while the session is live; the browser
      // receives that answer only after the server has expired the session.
      const real = await route.fetch();
      retrievalStatus = real.status();
      reached();
      await released;
      await route.fulfill({ response: real }).catch(() => undefined);
    });
    await search(page, NOTICE_QUERY);
    await reachedServer;
    expect(retrievalStatus).toBe(200);
    await page.waitForTimeout(PAST_EXPIRY_MS);
    release();
    await expect(page.getByRole('alert')).toContainText(/sign-in session changed/i);
    await expectCleared(page);
    await page.waitForTimeout(500);
    await expect(page.locator('.legal-match')).toHaveCount(0);
  });

  test('a stale session answer from before expiry cannot restore a cleared result', async ({ page }) => {
    await page.clock.install();
    await newAccount(page, 'expiry-stale');
    await showNoticeResult(page);
    await pausePageClock(page);
    let held: { route: Route; status: number; response: Awaited<ReturnType<Route['fetch']>> } | null = null;
    let heldReached!: () => void;
    const holding = new Promise<void>((resolve) => (heldReached = resolve));
    await page.route('**/api/auth/me', async (route) => {
      if (held === null && route.request().headers()['x-psc-session-activity'] === 'passive') {
        const response = await route.fetch();
        held = { route, status: response.status(), response };
        heldReached();
        return;
      }
      await route.continue();
    });
    // The page's background check gets a genuine 200 that is held back.
    await page.clock.runFor(BACKGROUND_CHECK_MS);
    await holding;
    expect(held!.status).toBe(200);

    await page.waitForTimeout(PAST_EXPIRY_MS);
    // A fresh check (the page's own focus handler) learns the session ended.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expectCleared(page);

    // The stale 200 now arrives. It must not bring anything back.
    await held!.route.fulfill({ response: held!.response });
    await page.waitForTimeout(500);
    await page.clock.runFor(1_000);
    await expectCleared(page);
    await search(page, NOTICE_QUERY);
    await expect(page.getByRole('alert')).toContainText(/sign in is required/i);
    await expect(page.locator('.legal-match')).toHaveCount(0);
  });

  test('real activity keeps the session alive alongside passive checks, and passive checks alone let it expire', async ({ page }) => {
    await page.clock.install();
    await newAccount(page, 'expiry-mixed');
    await showNoticeResult(page);
    await pausePageClock(page);
    const checks = recordSessionChecks(page);
    const start = Date.now();

    // Mixed: background checks every ~1 s, a real search every few seconds,
    // for longer than one idle lifetime.
    let lastActivity = Date.now();
    while (Date.now() - start < EXPIRY_IDLE_TTL_MS + 2_500) {
      await page.clock.runFor(BACKGROUND_CHECK_MS);
      await page.waitForTimeout(1_000);
      if (Date.now() - lastActivity > 2_500) {
        await showNoticeResult(page);
        lastActivity = Date.now();
      }
    }
    await expect(page.locator('.legal-supported-claim')).toContainText(NOTICE_CLAIM);
    const mixedPassive = checks.filter((check) => check.passive);
    expect(mixedPassive.length).toBeGreaterThanOrEqual(5);
    expect(mixedPassive.map((check) => check.response.status()).every((status) => status === 200)).toBe(true);

    // Passive only: the session must last until the last activity's expiry
    // (passive checks do not shorten it) and then end (they do not extend it).
    const before = checks.length;
    while (Date.now() - lastActivity < EXPIRY_IDLE_TTL_MS + 2_000) {
      await page.clock.runFor(BACKGROUND_CHECK_MS);
      await page.waitForTimeout(700);
    }
    const passiveOnly = checks.slice(before);
    expect(passiveOnly.every((check) => check.passive)).toBe(true);
    const early = passiveOnly.filter((check) => check.at - lastActivity < EXPIRY_IDLE_TTL_MS - 1_200);
    expect(early.length).toBeGreaterThan(0);
    expect(early.map((check) => check.response.status()).every((status) => status === 200)).toBe(true);
    const late = passiveOnly.filter((check) => check.at - lastActivity > EXPIRY_IDLE_TTL_MS + 300);
    expect(late.length).toBeGreaterThan(0);
    expect(late.map((check) => check.response.status()).every((status) => status === 401)).toBe(true);
    for (const check of passiveOnly) {
      expect((await check.response.allHeaders())['set-cookie']).toBeUndefined();
    }
    await expectCleared(page);
  });
});
