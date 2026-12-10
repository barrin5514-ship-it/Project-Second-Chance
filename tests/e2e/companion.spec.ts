import { test, expect, type Locator, type Page } from './fixtures';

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

  test('still slides between the dashboard and the corner tile, both ways', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop picture-in-picture layout only');
    await page.goto('/dashboard');
    await expect(companion(page)).toHaveAttribute('data-layout', 'docked');
    const animationsAfterClicking = async (link: string) => {
      await page.getByRole('link', { name: link, exact: true }).first().click();
      return page.evaluate(async () => {
        let max = 0;
        const start = performance.now();
        while (performance.now() - start < 600) {
          const host = document.querySelector('[data-myra-companion]');
          max = Math.max(max, host?.getAnimations().length ?? 0);
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        return max;
      });
    };
    expect(await animationsAfterClicking('Legal support'), 'leaving the dashboard').toBeGreaterThan(0);
    expect(await animationsAfterClicking('Dashboard'), 'coming back').toBeGreaterThan(0);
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

test.describe('Myra companion on a very narrow phone', () => {
  test.use({ viewport: { width: 320, height: 700 } });

  test('never makes the page wider than the screen while her panel moves into place', async ({ page }) => {
    // Every frame from the first one is looked at, so a momentary overflow counts.
    await page.addInitScript(() => {
      const seen = { widest: 0 };
      (window as unknown as { seen: typeof seen }).seen = seen;
      const started = performance.now();
      const look = () => {
        const root = document.documentElement;
        if (root) seen.widest = Math.max(seen.widest, root.scrollWidth - root.clientWidth);
        if (performance.now() - started < 3000) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => (window as unknown as { seen: { widest: number } }).seen.widest)).toBeLessThanOrEqual(1);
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

    const search = page.getByRole('button', { name: 'Search sample sources' });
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

  test('the sign-in page offers no live Myra, so nothing can cover its create action', async ({ page }) => {
    // Phase 3 (2026-12-09): with nobody signed in, the account page offers no live
    // session. The earlier risk (an expanded sheet covering the create action) cannot
    // arise there; what remains to hold is that the action is reachable.
    await page.goto('/account');
    await expect(page.getByRole('heading', { name: /^create account$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ask Myra' })).toHaveCount(0);
    await expect(companion(page)).toBeHidden();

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
      await expect(companion(page).getByText('Ready when you are', { exact: true })).toBeVisible();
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

/** True when the whole element is inside the companion's visible box. */
async function insideCompanion(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const host = element.closest('[data-myra-companion]')!.getBoundingClientRect();
    return (
      box.height > 0 &&
      box.top >= host.top - 1 &&
      box.bottom <= host.bottom + 1 &&
      box.left >= host.left - 1 &&
      box.right <= host.right + 1
    );
  });
}

async function overlap(first: Locator, second: Locator): Promise<boolean> {
  const a = (await first.boundingBox())!;
  const b = (await second.boundingBox())!;
  return a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
}

/** A small Myra with something to say keeps all of it readable and clickable. */
test.describe('Myra tile carrying a warning or live controls', () => {
  const cases = [
    { name: 'desktop tile', path: '/legal', width: 1280, height: 800 },
    { name: 'phone tile', path: '/legal', width: 375, height: 667 },
    { name: 'dashboard', path: '/dashboard', width: 1280, height: 800 },
    { name: 'phone dashboard', path: '/dashboard', width: 375, height: 667 },
  ];

  for (const { name, path, width, height } of cases) {
    // The test server has no provider key, so Start fails honestly and locally.
    test(`${name}: a start failure stays fully readable after minimising`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      const host = companion(page);
      const toggle = host.locator('.myra-companion-toggle');
      // She docks once the dashboard has registered its place for her.
      if (path === '/dashboard') await expect(host).toHaveAttribute('data-layout', 'docked');
      await toggle.click();
      await host.getByRole('checkbox').check();
      await host.locator('.anam-live-controls button').click();
      const warning = host.getByRole('alert');
      await expect(warning).toBeVisible();
      await toggle.click();
      await expect(host).toHaveAttribute('data-state', 'minimised');

      await warning.scrollIntoViewIfNeeded();
      expect(await insideCompanion(warning), 'warning inside the companion').toBe(true);
      expect(await receivesPointerAtCentre(warning), 'warning not covered').toBe(true);
      expect(await overlap(warning, toggle), 'warning clear of the Ask Myra button').toBe(false);
      expect(await overlap(warning, host.locator('.anam-live-stage')), 'warning below her face').toBe(false);
      // Docked in the page, her button can start below a short screen; it must be
      // uncovered once brought into view. A floating tile does not move.
      await toggle.scrollIntoViewIfNeeded();
      expect(await receivesPointerAtCentre(toggle)).toBe(true);
      await expectNoHorizontalOverflow(page);
    });

    // Layout check only: live-state markup is placed into the idle panel,
    // because a real conversation would need the provider.
    test(`${name}: live captions never cover the microphone controls`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      const host = companion(page);
      if (path === '/dashboard') await expect(host).toHaveAttribute('data-layout', 'docked');
      await expect(host).toHaveAttribute('data-state', 'minimised');
      await host.evaluate((element) => {
        const controls = element.querySelector('.anam-live-controls')!;
        controls.removeAttribute('hidden');
        controls.innerHTML = '<button type="button">Mute microphone</button><button type="button">End conversation</button>';
        const captions = document.createElement('div');
        captions.className = 'anam-live-captions';
        captions.innerHTML =
          '<p class="anam-live-caption-myra">Here is a longer spoken caption that wraps onto several lines in a small video tile.</p>';
        element.querySelector('.anam-live')!.append(captions);
      });
      const captions = host.locator('.anam-live-captions');
      const toggle = host.locator('.myra-companion-toggle');
      for (const label of ['Mute microphone', 'End conversation']) {
        const button = host.getByRole('button', { name: label });
        await button.scrollIntoViewIfNeeded();
        expect(await receivesPointerAtCentre(button), `${label} clickable`).toBe(true);
        expect(await overlap(button, captions), `${label} clear of captions`).toBe(false);
        expect(await overlap(button, toggle), `${label} clear of the Ask Myra button`).toBe(false);
      }
      await captions.scrollIntoViewIfNeeded();
      expect(await insideCompanion(captions), 'captions inside the companion').toBe(true);
      expect(await overlap(captions, toggle), 'captions clear of the Ask Myra button').toBe(false);
      await expectNoHorizontalOverflow(page);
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
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.evaluate(() => {
      (window as unknown as { __shellMarker?: string }).__shellMarker = 'same-document';
    });
    // On a phone that link is behind the Menu button.
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
    const menu = page.getByRole('button', { name: 'Menu' });
    if (await menu.isVisible()) await menu.click();
    await page.getByRole('link', { name: 'Account and sign out' }).click();

    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole('heading', { name: /you are signed in/i })).toBeVisible();
    await expect(page.getByTestId('shell-route-announcer')).toHaveText('Page changed: Account');
    // The page swapped in-document; it was not a full reload.
    expect(await page.evaluate(() => (window as unknown as { __shellMarker?: string }).__shellMarker)).toBe(
      'same-document',
    );
    await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeFocused();
  });
});

/** Observed 2026-12-07: on a phone the closed video tile sat over page actions. */
test.describe('Myra video tile on a phone', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  for (const route of ['/dashboard/review', '/dashboard/action-plan', '/dashboard/legal-support']) {
    test(`${route}: no control is left under the tile when reached by keyboard`, async ({ page }) => {
      await page.goto(route);
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForTimeout(800);

      const covered = await page.evaluate(async () => {
        const tile = document.querySelector('[data-myra-companion]')!;
        const names: string[] = [];
        const controls = document.querySelectorAll<HTMLElement>('main a[href], main button, main input, main select, main textarea');
        for (const control of controls) {
          if (tile.contains(control) || control.offsetParent === null) continue;
          window.scrollTo(0, 0);
          control.focus();
          await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
          const box = control.getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          if (hit !== null && tile.contains(hit)) names.push((control.textContent || control.tagName).trim().slice(0, 40));
        }
        return names;
      });
      expect(covered).toEqual([]);

      // Scrolled to the very end, nothing in the page is left behind the tile.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const tileTop = await page.locator('[data-myra-companion]').evaluate((element) => element.getBoundingClientRect().top);
      const mainBottom = await page.getByRole('main').evaluate((element) => {
        const last = element.querySelectorAll<HTMLElement>('p, li, a[href], button, input, select, textarea, label');
        return Math.max(...[...last].filter((node) => node.offsetParent !== null).map((node) => node.getBoundingClientRect().bottom));
      });
      expect(mainBottom).toBeLessThanOrEqual(tileTop + 1);
    });
  }
});
