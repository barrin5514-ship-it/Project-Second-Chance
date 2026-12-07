import { test, expect, type Locator, type Page } from '@playwright/test';

/**
 * Myra video companion layout and focus in a real browser. No provider is
 * contacted: nothing here ticks consent or starts a live session. Pointer
 * checks use real hit testing and unforced clicks, so a control covered by
 * other content fails rather than being clicked through.
 */

const PASSWORD = 'correct horse battery staple';

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

/** True when the element (or a descendant) is the topmost hit at its centre point. */
async function receivesPointerAtCentre(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return hit !== null && (hit === element || element.contains(hit));
  });
}

function companion(page: Page): Locator {
  return page.locator('[data-myra-companion]');
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const widths = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
}

test.describe('Myra companion on a desktop viewport', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('minimise and expand controls stay clickable above the expanded panel', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop picture-in-picture layout only');
    await page.goto('/legal');
    await page.getByRole('button', { name: 'Ask Myra' }).click();
    await expect(companion(page)).toHaveAttribute('data-state', 'expanded');
    await expect(companion(page)).toHaveAttribute('data-layout', 'pip');

    // The approved design removed the Small/Medium/Large controls entirely.
    expect(await companion(page).getByRole('group', { name: /size/i }).count()).toBe(0);
    expect(await companion(page).getByRole('button', { name: /^(small|medium|large)$/i }).count()).toBe(0);

    // The header row never overlaps the scrolling body.
    const gap = await companion(page).evaluate((host) => {
      const bar = host.querySelector('.myra-companion-bar')!.getBoundingClientRect();
      const body = host.querySelector('.myra-companion-body')!.getBoundingClientRect();
      return body.top - bar.bottom;
    });
    expect(gap).toBeGreaterThanOrEqual(-1);

    const minimise = page.getByRole('button', { name: 'Minimise Myra' });
    expect(await receivesPointerAtCentre(minimise)).toBe(true);
    await minimise.click();
    await expect(companion(page)).toHaveAttribute('data-state', 'minimised');

    const ask = page.getByRole('button', { name: 'Ask Myra' });
    expect(await receivesPointerAtCentre(ask)).toBe(true);
    await ask.click();
    await expect(companion(page)).toHaveAttribute('data-state', 'expanded');
  });

  test('honours reduced motion switched immediately before navigating away', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop picture-in-picture layout only');
    await page.goto('/dashboard');
    await page.getByRole('heading', { level: 1 }).waitFor();
    // Simulate the OS/browser setting changing right before the navigation.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('link', { name: 'Legal support', exact: true }).first().click();
    // Sample the companion for the whole animation window: none may run.
    const maxAnimations = await page.evaluate(async () => {
      let max = 0;
      const start = performance.now();
      while (performance.now() - start < 400) {
        const host = document.querySelector('[data-myra-companion]');
        max = Math.max(max, host?.getAnimations().length ?? 0);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      return max;
    });
    expect(maxAnimations).toBe(0);
  });
});

test.describe('Myra companion on a phone viewport', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('primary page actions can be brought clear of the expanded sheet', async ({ page }) => {
    await page.goto('/legal');
    await page.getByRole('button', { name: 'Ask Myra' }).click();
    await expect(companion(page)).toHaveAttribute('data-layout', 'sheet');
    await expect(companion(page)).toHaveAttribute('data-state', 'expanded');

    const minimise = page.getByRole('button', { name: 'Minimise Myra' });
    expect(await receivesPointerAtCentre(minimise)).toBe(true);

    const search = page.getByRole('button', { name: 'Search synthetic sources' });
    await search.scrollIntoViewIfNeeded();
    expect(await receivesPointerAtCentre(search), 'search action after scrolling it into view').toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await search.focus();
    expect(await receivesPointerAtCentre(search), 'search action after keyboard focus').toBe(true);

    // Scrolled to the very end, the last page content sits above the sheet.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const sheetTop = await companion(page).evaluate((element) => element.getBoundingClientRect().top);
    const mainBottom = await page.getByRole('main').evaluate((element) => element.getBoundingClientRect().bottom);
    expect(mainBottom).toBeLessThanOrEqual(sheetTop + 1);
    await expectNoHorizontalOverflow(page);
  });

  test('the account page create action can be brought clear of the expanded sheet', async ({ page }) => {
    await page.goto('/account');
    await expect(page.getByRole('heading', { name: /create a fictional account/i })).toBeVisible();
    await page.getByRole('button', { name: 'Ask Myra' }).click();
    await expect(companion(page)).toHaveAttribute('data-state', 'expanded');

    const create = page.getByRole('button', { name: /create account/i });
    await create.scrollIntoViewIfNeeded();
    expect(await receivesPointerAtCentre(create)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await create.focus();
    expect(await receivesPointerAtCentre(create)).toBe(true);
    await expectNoHorizontalOverflow(page);
  });
});

/** Approved storyboard 2026-12-06: a small video tile, her face first when opened. */
test.describe('Myra video tile and opened conversation', () => {
  for (const viewport of [
    { name: 'desktop', width: 1280, height: 800 },
    { name: 'phone', width: 375, height: 667 },
  ]) {
    test(`${viewport.name}: the tile shows her connection state and a centred close control`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/legal');
      await expect(companion(page)).toHaveAttribute('data-state', 'minimised');
      await expect(companion(page).getByText('Not connected', { exact: true })).toBeVisible();
      const close = companion(page).getByRole('button', { name: 'Close Myra' });
      expect(await close.evaluate((element) => getComputedStyle(element).padding)).toBe('0px');
      expect(await receivesPointerAtCentre(close)).toBe(true);
      await expectNoHorizontalOverflow(page);
    });

    test(`${viewport.name}: opening the conversation keeps her face above the consent text`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/legal');
      await companion(page).getByRole('button', { name: 'Ask Myra' }).click();
      const face = await companion(page).locator('.anam-live-stage').boundingBox();
      const consent = await companion(page).locator('.anam-live-consent').boundingBox();
      expect(face!.y + face!.height).toBeLessThanOrEqual(consent!.y + 1);
    });
  }
});

test.describe('focus after an in-document page change', () => {
  test('settles on the account page h1 after its signed-in content loads', async ({ page }) => {
    const email = uniqueEmail('focus');
    await page.goto('/account');
    await page.locator('#create-email').fill(email);
    await page.locator('#create-password').fill(PASSWORD);
    await page.getByRole('button', { name: /create account/i }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(/account request accepted/i);
    await page.locator('#signin-password').fill(PASSWORD);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await expect(page.getByRole('heading', { name: /you are signed in/i })).toBeVisible();

    await page.goto('/');
    await page.evaluate(() => {
      (window as unknown as { __shellMarker?: string }).__shellMarker = 'same-document';
    });
    await page.getByRole('link', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole('heading', { name: /where would you like to start/i })).toBeVisible();
    await expect(page.getByTestId('shell-route-announcer')).toHaveText('Page changed: Account');
    // The page swapped in-document; it was not a full reload.
    expect(await page.evaluate(() => (window as unknown as { __shellMarker?: string }).__shellMarker)).toBe(
      'same-document',
    );
    await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeFocused();
  });
});
