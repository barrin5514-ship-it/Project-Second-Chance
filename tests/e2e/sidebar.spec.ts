import { test, expect, type Page } from '@playwright/test';

/**
 * The desktop navigation column on the dashboard: navy to the bottom of the
 * screen wherever the page is scrolled, never under the urgent help bar, and
 * every entry reachable on a short screen. The phone layout keeps its own
 * collapsible navigation.
 */

const NAVY_AT_LEFT_EDGE = async (page: Page, y: number): Promise<boolean> =>
  page.evaluate((height) => {
    // What is painted under the point: the first ancestor with a background of its own.
    let element = document.elementFromPoint(8, height);
    while (element !== null) {
      const style = getComputedStyle(element);
      const paint = `${style.backgroundImage} ${style.backgroundColor}`;
      const colours = [...paint.matchAll(/rgba?\(([^)]+)\)/g)]
        .map((match) => match[1]!.split(',').map(Number))
        .filter(([, , , alpha]) => alpha === undefined || alpha > 0.5);
      if (colours.length > 0) return colours.every(([red, green, blue]) => red! < 60 && green! < 80 && blue! < 110);
      element = element.parentElement;
    }
    return false;
  }, y);

const SCROLLS = [0, 0.5, 1] as const;

async function scrollTo(page: Page, share: number): Promise<void> {
  await page.evaluate((part) => {
    const room = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: Math.round(room * part), behavior: 'instant' });
  }, share);
}

for (const height of [900, 600]) {
  test.describe(`desktop, ${height}px tall`, () => {
    test.use({ viewport: { width: 1280, height } });

    test('the navigation column is navy to the bottom of the screen at every scroll position', async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
      await page.goto('/dashboard');
      await expect(page.locator('.dash-sidebar')).toBeVisible();
      for (const share of SCROLLS) {
        await scrollTo(page, share);
        for (const y of [Math.round(height / 2), height - 40, height - 2]) {
          expect(await NAVY_AT_LEFT_EDGE(page, y), `scrolled ${share}, ${y}px down`).toBe(true);
        }
      }
    });

    test('every entry can be brought into view and pressed, below the urgent help bar', async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
      await page.goto('/dashboard');
      const entries = page.locator('.dash-sidebar').locator('a[href], button:visible');
      await expect(entries.first()).toBeVisible();
      const count = await entries.count();
      for (const share of SCROLLS) {
        await scrollTo(page, share);
        for (let index = 0; index < count; index += 1) {
          const entry = entries.nth(index);
          // Keyboard focus is how a person without a mouse gets there.
          await entry.focus();
          const reached = await entry.evaluate((element) => {
            const box = element.getBoundingClientRect();
            const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
            return hit !== null && (hit === element || element.contains(hit));
          });
          expect(reached, `scrolled ${share}, entry ${index}`).toBe(true);
        }
      }
    });
  });
}

test('phone: the navigation stays folded away until asked for, and folds again', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-narrow', 'phone layout only');
  await page.goto('/dashboard');
  const column = page.locator('.dash-sidebar');
  const toggle = page.locator('.dash-menu-toggle');
  await expect(toggle).toBeVisible();
  await expect(column).toBeHidden();
  await toggle.click();
  await expect(column).toBeVisible();
  await expect(column.getByRole('link', { name: 'Privacy and security' })).toBeVisible();
  await toggle.click();
  await expect(column).toBeHidden();
});

/** Owner walkthrough, 2026-12-08: the fix above was only ever checked on the Dashboard. */
const OTHER_PAGES = [
  '/dashboard/employment-notice',
  '/dashboard/review',
  '/dashboard/action-plan',
  '/dashboard/court-records',
  '/dashboard/legal-support',
  '/dashboard/privacy',
  '/dashboard/settings',
  '/dashboard/assistant',
];

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator('.dash-sidebar')).toBeVisible();
  await expect(page.locator('#dash-main h1')).toBeVisible();
  // The floating tile is what asks for room at the end of these pages.
  await expect(page.locator('[data-myra-companion]')).toHaveAttribute('data-layout', 'pip');
}

async function expectColumnToTheBottom(page: Page, height: number): Promise<void> {
  for (const share of SCROLLS) {
    await scrollTo(page, share);
    for (const y of [Math.round(height / 2), height - 40, height - 2]) {
      expect(await NAVY_AT_LEFT_EDGE(page, y), `scrolled ${share}, ${y}px down`).toBe(true);
    }
  }
}

/** At the end of the page, the floating tile must not sit on the last of the content. */
async function expectContentClearOfMyra(page: Page): Promise<void> {
  await scrollTo(page, 1);
  const covered = await page.evaluate(() => {
    const content = document.querySelector('#dash-main .dash-main-layout')!.getBoundingClientRect();
    const tile = document.querySelector('[data-myra-companion]')!.getBoundingClientRect();
    const sideBySide = content.right <= tile.left || content.left >= tile.right;
    return sideBySide ? 0 : Math.max(0, content.bottom - tile.top);
  });
  expect(covered, 'pixels of content under the Myra tile').toBeLessThanOrEqual(1);
}

// 900px wide is the narrowest kind of window that still has the column.
for (const [width, height] of [
  [1280, 900],
  [1280, 600],
  [900, 700],
] as const) {
  test.describe(`every page with the column, ${width} by ${height}`, () => {
    test.use({ viewport: { width, height } });

    for (const path of OTHER_PAGES) {
      test(`${path}: navy to the bottom, content clear of Myra`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
        await open(page, path);
        await expectColumnToTheBottom(page, height);
        await expectContentClearOfMyra(page);
      });
    }
  });
}

test.describe('with Myra opened or put away', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the column stays navy to the bottom', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
    await open(page, '/dashboard/privacy');
    await page.getByRole('button', { name: 'Ask Myra' }).click();
    await expect(page.locator('[data-myra-companion]')).toHaveAttribute('data-state', 'expanded');
    await expectColumnToTheBottom(page, 800);
    await page.getByRole('button', { name: 'Minimise Myra' }).click();
    await page.getByRole('button', { name: 'Close Myra' }).click();
    await expectColumnToTheBottom(page, 800);
  });
});

test.describe('moving between pages without reloading', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the column holds from the Dashboard to Settings and back', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
    await page.goto('/dashboard');
    const column = page.locator('.dash-sidebar');
    for (const name of ['Settings', 'Privacy and security', 'Dashboard']) {
      await column.getByRole('link', { name }).click();
      await expectColumnToTheBottom(page, 800);
    }
  });
});

test.describe('when the Myra tile grows to show a failed call', () => {
  test.use({ viewport: { width: 900, height: 700 } });

  test('the column and the content both still have their room', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
    // The suite runs with no provider key, so starting a call fails locally.
    await open(page, '/dashboard/privacy');
    await page.getByRole('button', { name: 'Ask Myra' }).click();
    await page.getByRole('checkbox', { name: /I agree to a live Anam avatar session/i }).check();
    await page.getByRole('button', { name: 'Start live conversation' }).click();
    await expect(page.locator('.anam-live-error')).toBeVisible({ timeout: 20_000 });
    // By keyboard: at this width the open panel's heading sits under the urgent help bar,
    // an older fault recorded in docs/evidence/SIDEBAR-CONSISTENCY-2026-12-08.md.
    await page.getByRole('button', { name: 'Minimise Myra' }).press('Enter');
    await expectColumnToTheBottom(page, 700);
    await expectContentClearOfMyra(page);
  });
});

