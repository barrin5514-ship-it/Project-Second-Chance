import { test, expect, type Locator, type Page } from '@playwright/test';

/**
 * The desktop navigation column on the dashboard: navy to the bottom of the
 * screen wherever the page is scrolled, never under the urgent help bar, and
 * every entry reachable on a short screen. The phone layout keeps its own
 * collapsible navigation.
 */

const NAVY_AT_LEFT_EDGE = async (page: Page, y: number): Promise<boolean> =>
  page.evaluate((height) => {
    // What is painted under the point: the first ancestor with a background of its own.
    let element = document.elementFromPoint(3, height);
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
    await page.getByRole('button', { name: 'Minimise Myra' }).click();
    await expectColumnToTheBottom(page, 700);
    await expectContentClearOfMyra(page);
  });
});

/* Narrowing the column to icons (owner approval, 2026-12-08). */
const ALL_PAGES = ['/dashboard', ...OTHER_PAGES];
const VISITOR_KEY = 'psc.sidebar.collapsed.visitor';

const column = (page: Page) => page.locator('.dash-sidebar');
const widthOf = async (page: Page, selector: string): Promise<number> =>
  Math.round((await page.locator(selector).first().boundingBox())!.width);

async function collapse(page: Page): Promise<void> {
  await column(page).getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect.poll(() => widthOf(page, '.dash-sidebar')).toBe(76);
}

async function hitsItself(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit !== null && (hit === element || element.contains(hit));
  });
}

async function expectUrgentControlsFree(page: Page): Promise<void> {
  for (const name of ['Urgent help', 'Leave quickly']) {
    expect(await hitsItself(page.getByRole('button', { name, exact: true })), name).toBe(true);
  }
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra, 'sideways overflow').toBeLessThanOrEqual(0);
}

for (const [width, height] of [
  [1440, 900],
  [1280, 600],
  [900, 700],
] as const) {
  test.describe(`narrowed to icons, ${width} by ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('every page keeps it narrow, navy to the bottom, with more room for content', async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
      await page.goto('/dashboard');
      const wideContent = await widthOf(page, '#dash-main');
      await collapse(page);

      for (const path of ALL_PAGES) {
        // A full load each time: the choice has to be remembered, not merely still on screen.
        await page.goto(path);
        await expect(page.locator('#dash-main h1'), path).toBeVisible();
        expect(await widthOf(page, '.dash-sidebar'), path).toBe(76);
        if (path === '/dashboard') expect(await widthOf(page, '#dash-main')).toBeGreaterThan(wideContent);
        await expectColumnToTheBottom(page, height);
        await expectNoSidewaysScroll(page);
        await expectUrgentControlsFree(page);
        if (path !== '/dashboard') await expectContentClearOfMyra(page);
      }

      await column(page).getByRole('button', { name: 'Expand sidebar' }).click();
      await expect.poll(() => widthOf(page, '.dash-sidebar')).toBe(240);
      await page.reload();
      await expect(column(page)).toBeVisible();
      expect(await widthOf(page, '.dash-sidebar')).toBe(240);
    });

    test('each icon shows its name on hover and on keyboard focus, unclipped', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
      await page.goto('/dashboard/privacy');
      await collapse(page);
      const entries = column(page).locator('a[href], button');
      const count = await entries.count();
      expect(count).toBe(9);

      for (const how of ['hover', 'focus'] as const) {
        await page.mouse.move(width - 5, height - 5);
        for (let index = 0; index < count; index += 1) {
          const entry = entries.nth(index);
          const label = entry.locator('.dash-nav-label');
          if (how === 'hover') await entry.hover();
          else {
            await entry.focus();
            // Focus from a script counts as keyboard focus once a key has been used.
            await page.keyboard.press('Shift');
          }
          const box = (await label.boundingBox())!;
          expect(box.width, `${how} ${index}: shown`).toBeGreaterThan(20);
          expect(box.x, `${how} ${index}: beside the column`).toBeGreaterThanOrEqual(70);
          expect(box.x + box.width, `${how} ${index}: on screen`).toBeLessThanOrEqual(width);
          expect(await hitsItself(label), `${how} ${index}: nothing over it`).toBe(true);
        }
      }
    });
  });
}

test.describe('narrowed to icons, tooltips and motion', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('a tooltip stays under the pointer and goes away on Escape', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
    await page.goto('/dashboard/privacy');
    await collapse(page);
    const entry = column(page).getByRole('link', { name: 'Court records' });
    const label = entry.locator('.dash-nav-label');
    await entry.hover();
    const box = (await label.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
    expect((await label.boundingBox())!.width).toBeGreaterThan(20);

    await page.keyboard.press('Escape');
    await expect.poll(async () => (await label.boundingBox())!.width).toBeLessThanOrEqual(1);
  });

  test('moves gently, and not at all when reduced motion is asked for', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
    const duration = () => page.locator('.dash').first().evaluate((el) => getComputedStyle(el).transitionDuration);
    await page.goto('/dashboard/privacy');
    await collapse(page);
    expect(await duration()).toBe('0.2s');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await duration()).toBe('0s');
  });

  test('Myra on the Dashboard follows the content as the column narrows', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
    await page.goto('/dashboard');
    await expect(page.locator('[data-myra-companion]')).toHaveAttribute('data-layout', 'docked');
    const apart = () =>
      page.evaluate(() => {
        const slot = document.querySelector('[data-myra-dock-slot]')!.getBoundingClientRect();
        const myra = document.querySelector('[data-myra-companion]')!.getBoundingClientRect();
        return Math.round(Math.max(Math.abs(slot.left - myra.left), Math.abs(slot.width - myra.width)));
      });
    // Slowed, because the end of the movement only slides the content sideways and a
    // quick one misses that by luck of timing.
    await page.addStyleTag({
      content: '.dash.sidebar-animate { transition-duration: 1s !important; transition-timing-function: linear !important; }',
    });
    await collapse(page);
    await expect.poll(apart).toBeLessThanOrEqual(1);
    await column(page).getByRole('button', { name: 'Expand sidebar' }).click();
    await expect.poll(apart).toBeLessThanOrEqual(1);
  });

  test('is worked entirely from the keyboard', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
    await page.goto('/dashboard');
    const button = column(page).getByRole('button', { name: 'Collapse sidebar' });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(column(page).getByRole('button', { name: 'Expand sidebar' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(column(page).getByRole('link', { name: 'Dashboard' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/employment-notice$/);
    await expect.poll(() => widthOf(page, '.dash-sidebar')).toBe(76);
  });
});

test.describe('a window too short for the icon column', () => {
  test.use({ viewport: { width: 1280, height: 440 } });

  test('still reaches every icon', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
    await page.goto('/dashboard/privacy');
    await collapse(page);
    const entries = column(page).locator('a[href], button');
    for (let index = 0; index < (await entries.count()); index += 1) {
      await entries.nth(index).focus();
      await entries.nth(index).scrollIntoViewIfNeeded();
      expect(await hitsItself(entries.nth(index)), `entry ${index}`).toBe(true);
    }
  });
});

test.describe('each account keeps its own choice', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  const PASSWORD = 'correct horse battery staple';
  const email = (label: string) => `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;

  async function createAccount(page: Page, address: string): Promise<void> {
    await page.goto('/account');
    await page.locator('#create-email').fill(address);
    await page.locator('#create-password').fill(PASSWORD);
    await page.getByRole('button', { name: /create account/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  }

  test('a second account on the same browser starts wide', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop column only');
    await createAccount(page, email('narrow'));
    await collapse(page);
    await expect
      .poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('psc.sidebar'))))
      .toHaveLength(1);

    await page.context().clearCookies();
    await createAccount(page, email('wide'));
    await expect(column(page)).toBeVisible();
    expect(await widthOf(page, '.dash-sidebar')).toBe(240);
    const keys = await page.evaluate(() => Object.keys(localStorage).join());
    expect(keys).not.toContain('example.test');
  });
});

// 768 wide is a tablet held upright: below the column, so the folding menu applies.
for (const [label, size] of [
  ['tablet', { width: 768, height: 1024 }],
  ['phone', { width: 390, height: 844 }],
] as const) {
  test.describe(`${label}: the folding menu is unchanged`, () => {
    test.use({ viewport: size });

    test('shows names and no collapse button, whatever was chosen on a computer', async ({ page }) => {
      await page.addInitScript((key) => localStorage.setItem(key, '1'), VISITOR_KEY);
      await page.goto('/dashboard/privacy');
      await expect(column(page)).toBeHidden();
      await page.locator('.dash-menu-toggle').click();
      await expect(column(page)).toBeVisible();
      await expect(page.locator('.dash-sidebar-collapse')).toBeHidden();
      const name = column(page).getByRole('link', { name: 'Court records' }).locator('.dash-nav-label');
      expect((await name.boundingBox())!.width).toBeGreaterThan(20);
      await expectNoSidewaysScroll(page);
      await expectUrgentControlsFree(page);
    });
  });
}

test('the Dashboard finishes loading for a signed-out visitor', async ({ page }) => {
  await page.goto('/dashboard/privacy', { waitUntil: 'networkidle', timeout: 20_000 });
});

