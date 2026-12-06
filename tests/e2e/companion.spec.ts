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

  test('size, minimise and expand controls stay clickable above the expanded panel', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop picture-in-picture layout only');
    await page.goto('/legal');
    await page.getByRole('button', { name: 'Expand Myra' }).click();
    await expect(companion(page)).toHaveAttribute('data-state', 'expanded');
    await expect(companion(page)).toHaveAttribute('data-layout', 'pip');

    for (const size of ['Small', 'Large', 'Medium'] as const) {
      const button = companion(page).getByRole('button', { name: size, exact: true });
      expect(await receivesPointerAtCentre(button), `${size} is not covered`).toBe(true);
      await button.click();
      await expect(companion(page)).toHaveAttribute('data-size', size.toLowerCase());
      await expect(button).toHaveAttribute('aria-pressed', 'true');

      // The header row never overlaps the scrolling body at this size. Both
      // boxes are read in one frame because the width change is animated.
      const gap = await companion(page).evaluate((host) => {
        const bar = host.querySelector('.myra-companion-bar')!.getBoundingClientRect();
        const body = host.querySelector('.myra-companion-body')!.getBoundingClientRect();
        return body.top - bar.bottom;
      });
      expect(gap).toBeGreaterThanOrEqual(-1);
    }

    const minimise = page.getByRole('button', { name: 'Minimise Myra' });
    expect(await receivesPointerAtCentre(minimise)).toBe(true);
    await minimise.click();
    await expect(companion(page)).toHaveAttribute('data-state', 'minimised');

    const expand = page.getByRole('button', { name: 'Expand Myra' });
    expect(await receivesPointerAtCentre(expand)).toBe(true);
    await expand.click();
    await expect(companion(page)).toHaveAttribute('data-state', 'expanded');
  });
});

test.describe('Myra companion on a phone viewport', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('primary page actions can be brought clear of the expanded sheet', async ({ page }) => {
    await page.goto('/legal');
    await page.getByRole('button', { name: 'Expand Myra' }).click();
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
    await page.getByRole('button', { name: 'Expand Myra' }).click();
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
