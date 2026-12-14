/**
 * MYRA-L1 A7 Task 3: genuine server-side absolute session expiry in a real
 * browser.
 *
 * The API runs with a short absolute lifetime and the default 30-minute idle
 * lifetime (playwright.absolute-expiry.config.ts), so only the absolute limit
 * can end these sessions. No page clock is installed: expiry, the page's own
 * session checks and its timeouts all run on real time. Each held response is
 * released well inside the page's 10 s session-check / 20 s retrieval bounds.
 */
import {
  test,
  expect,
  type APIRequestContext,
  type BrowserContext,
  type Page,
  type Route,
} from '@playwright/test';
import { ABSOLUTE_TTL_MS } from '../../playwright.absolute-expiry.config';

const BASE = 'http://127.0.0.1:5173';
const PASSWORD = 'correct horse battery staple';
const NOTICE_QUERY = 'notice copy';
const NOTICE_CLAIM = 'A fictional notice example may describe a request for a copy.';
const WAIT = { timeout: 3_000 };
const PAST_ABSOLUTE_MS = ABSOLUTE_TTL_MS + 1_500;
const BEFORE_ABSOLUTE_MS = ABSOLUTE_TTL_MS - 4_000;

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

/** Signs in and returns a time no earlier than the server's session start. */
async function signIn(page: Page, email: string): Promise<number> {
  if (!page.url().endsWith('/account')) await page.goto('/account');
  await page.locator('#signin-email').fill(email);
  await page.locator('#signin-password').fill(PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page.getByRole('heading', { name: /you are signed in/i })).toBeVisible();
  return Date.now();
}

async function newAccount(page: Page, label: string): Promise<{ email: string; signedInAt: number }> {
  const email = uniqueEmail(label);
  await page.goto('/account');
  await page.locator('#create-email').fill(email);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page.getByRole('status')).toContainText(/account request accepted/i);
  return { email, signedInAt: await signIn(page, email) };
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

/** Real-time wait until `ms` after `since`. */
async function waitUntil(page: Page, since: number, ms: number): Promise<void> {
  const remaining = since + ms - Date.now();
  if (remaining > 0) await page.waitForTimeout(remaining);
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

async function browserStillHoldsCookie(context: BrowserContext): Promise<boolean> {
  const cookie = (await context.cookies(BASE)).find((entry) => entry.name === 'psc_auth_sid_3001');
  return cookie !== undefined && (cookie.expires === -1 || cookie.expires * 1000 > Date.now());
}

test.describe('genuine server-side absolute session expiry in a real browser (A7 Task 3)', () => {
  test('ends a continuously active session at its absolute lifetime, withholds the shown result, and signing in again works', async ({ page, context, playwright }) => {
    const { email, signedInAt } = await newAccount(page, 'absolute-shown');
    // Real activity throughout: idle expiry cannot be what ends this session.
    while (Date.now() - signedInAt < BEFORE_ABSOLUTE_MS) {
      await showNoticeResult(page);
      await page.waitForTimeout(1_500);
    }
    await showNoticeResult(page);
    const probe = await serverProbe(context, playwright.request);
    try {
      expect(await probe.status()).toBe(200);
      await waitUntil(page, signedInAt, PAST_ABSOLUTE_MS);
      // The server has ended the session although the browser still holds an
      // unexpired cookie, and nothing has told the page yet.
      expect(await browserStillHoldsCookie(context)).toBe(true);
      expect(await probe.status()).toBe(401);
    } finally {
      await probe.dispose();
    }
    await expect(page.locator('.legal-match')).toHaveCount(1);

    // The page's own check (its focus handler) learns the session ended.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expectCleared(page);

    await search(page, NOTICE_QUERY);
    await expect(page.getByRole('alert')).toContainText(/sign in is required/i);
    await expect(page.locator('.legal-match')).toHaveCount(0);

    await signIn(page, email);
    await showNoticeResult(page);
  });

  test('never shows a pending result whose answer arrives after the absolute lifetime ended', async ({ page }) => {
    const { signedInAt } = await newAccount(page, 'absolute-pending');
    await page.goto('/legal');
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    let reached!: () => void;
    const reachedServer = new Promise<void>((resolve) => (reached = resolve));
    let retrievalStatus = 0;
    await page.route('**/api/legal/retrieve', async (route: Route) => {
      // The server really answers 200 while the session is live; the browser
      // receives that answer only after the server has ended the session.
      const real = await route.fetch();
      retrievalStatus = real.status();
      reached();
      await released;
      await route.fulfill({ response: real }).catch(() => undefined);
    });
    await waitUntil(page, signedInAt, BEFORE_ABSOLUTE_MS);
    await search(page, NOTICE_QUERY);
    await reachedServer;
    expect(retrievalStatus).toBe(200);
    await waitUntil(page, signedInAt, PAST_ABSOLUTE_MS);
    release();
    await expect(page.getByRole('alert')).toContainText(/sign-in session changed/i);
    await expectCleared(page);
    await page.waitForTimeout(500);
    await expect(page.locator('.legal-match')).toHaveCount(0);
  });

  test('a stale session answer from before the absolute lifetime ended cannot restore a cleared result', async ({ page }) => {
    const { signedInAt } = await newAccount(page, 'absolute-stale');
    await showNoticeResult(page);
    let held: { route: Route; status: number; response: Awaited<ReturnType<Route['fetch']>> } | null = null;
    let heldReached!: () => void;
    const holding = new Promise<void>((resolve) => (heldReached = resolve));
    const laterStatuses: number[] = [];
    await page.route('**/api/auth/me', async (route) => {
      if (held === null && route.request().headers()['x-psc-session-activity'] === 'passive') {
        const response = await route.fetch();
        held = { route, status: response.status(), response };
        heldReached();
        return;
      }
      const response = await route.fetch();
      laterStatuses.push(response.status());
      await route.fulfill({ response });
    });
    // A page check shortly before the limit gets a genuine 200 that is held back.
    await waitUntil(page, signedInAt, BEFORE_ABSOLUTE_MS);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await holding;
    expect(held!.status).toBe(200);

    await waitUntil(page, signedInAt, PAST_ABSOLUTE_MS);
    // A fresh check learns the session ended.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expectCleared(page);
    expect(laterStatuses).toContain(401);

    // The stale 200 now arrives. It must not bring anything back.
    await held!.route.fulfill({ response: held!.response });
    await page.waitForTimeout(1_000);
    await expectCleared(page);
    await search(page, NOTICE_QUERY);
    await expect(page.getByRole('alert')).toContainText(/sign in is required/i);
    await expect(page.locator('.legal-match')).toHaveCount(0);
  });
});
