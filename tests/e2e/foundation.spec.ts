import { test, expect } from '@playwright/test';

/**
 * E0-S1 foundation acceptance. The API is started with no provider key and the
 * page may request only the same-origin health contract. Failure is injected
 * deterministically with Playwright routing; no external outage is required.
 */

const BASE = 'http://127.0.0.1:5173';

test.describe('foundation landing', () => {
  test('states the fictional boundary and links demo accounts without a landing form', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toContainText(/navigate life/i);
    await expect(page.getByText(/fictional classroom demonstration/i).first()).toBeVisible();
    await expect(page.getByRole('main')).toContainText(/legal information, not legal advice/i);
    await expect(page.getByRole('main')).toContainText(/does not decide eligibility/i);
    await expect(page.locator('form, input:not([type="range"]), textarea, select')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /sign in/i })).toHaveAttribute(
      'href',
      '/account?next=dashboard',
    );
    await expect(page.getByRole('link', { name: /open live myra/i })).toHaveAttribute(
      'href',
      '/myra',
    );
  });

  test('reports the health contract and makes only foundation API requests', async ({ page }) => {
    const external: string[] = [];
    const apiPaths: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (url.startsWith('http') && !url.startsWith(BASE)) external.push(url);
      const path = new URL(url).pathname;
      if (path.startsWith('/api/')) apiPaths.push(path);
    });

    await page.goto('/');

    await expect(page.getByRole('main').getByRole('status')).toContainText(/local demo service available/i);
    await expect(page.getByRole('main').getByRole('status')).toContainText(/fictional-data mode/i);
    // The foundation flow must never contact an AI provider, court source or
    // the optional Mira avatar API; only the health contract is allowed.
    expect(external).toEqual([]);
    expect(apiPaths.length).toBeGreaterThan(0);
    expect(apiPaths.every((path) => path === '/api/health')).toBe(true);
    expect(apiPaths.some((path) => /avatar|nuance/i.test(path))).toBe(false);
  });

  test('shows an actionable keyboard retry after API failure and recovers', async ({ page }) => {
    let failing = true;
    await page.route('**/api/health', async (route) => {
      if (failing) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'unavailable' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/');

    await expect(page.getByRole('main').getByRole('status')).toContainText(/local demo service is unavailable/i);
    // Failure must not imply the app is ready.
    await expect(page.getByRole('main').getByRole('status')).not.toContainText(/available in fictional-data mode/i);

    const retry = page.getByRole('button', { name: /retry/i });
    await expect(retry).toBeEnabled();
    retry.focus();
    await expect(retry).toBeFocused();

    failing = false;
    await page.keyboard.press('Enter');

    await expect(page.getByRole('main').getByRole('status')).toContainText(/local demo service available/i);
    await expect(page.getByRole('button', { name: /retry/i })).toHaveCount(0);
  });

  test('treats a malformed health body as unavailable', async ({ page }) => {
    await page.route('**/api/health', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'ok', mode: 'production' }),
      }),
    );

    await page.goto('/');
    await expect(page.getByRole('main').getByRole('status')).toContainText(/local demo service is unavailable/i);
  });

  test('is readable and operable on a phone viewport without horizontal scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Owner decision 2026-12-05 (Option 1): the approved landing reference places
    // the fictional-demonstration disclosure in the footer, so it is not required
    // to sit inside the initial phone viewport. It must still be present,
    // readable, locatable by scrolling, and the legal page must be reachable.
    const disclosure = page.getByText(/fictional classroom demonstration/i).first();
    await expect(disclosure).toBeVisible();
    await expect(disclosure).toHaveText(/no real records/i);
    await disclosure.scrollIntoViewIfNeeded();
    await expect(disclosure).toBeInViewport();
    const legalLink = page.getByRole('link', { name: /legal information, not legal advice/i }).first();
    await expect(legalLink).toHaveAttribute('href', '/legal');
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflows).toBe(false);
  });

  test('keeps the current Myra live avatar on an explicit page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /open live myra/i }).click();

    await expect(page).toHaveURL(/\/myra$/);
    await expect(page.getByRole('main')).not.toContainText(/Nuance Labs/i);
    await expect(page.locator('a[href*="nuancelabs"]')).toHaveCount(0);
  });
});
