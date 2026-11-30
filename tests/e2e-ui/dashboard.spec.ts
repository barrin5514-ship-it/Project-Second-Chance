import { test, expect, type Page } from '@playwright/test';

/**
 * UI-only dashboard preview (MYRA-L2 Option 3). Every screen uses the
 * in-memory synthetic client and fictional data; no API, provider or AI is
 * contacted. These are browser behavior checks of the preview, not
 * integrated or end-to-end acceptance of extraction.
 */

const NARROW = [
  { width: 320, height: 640 },
  { width: 375, height: 667 },
] as const;
const DESKTOP = { width: 1280, height: 800 };

/** Fails the test if the preview requests anything off-origin or under /api. */
function guardNetwork(page: Page, baseURL: string): string[] {
  const offenders: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(baseURL) || new URL(url).pathname.startsWith('/api')) offenders.push(url);
  });
  return offenders;
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

async function expectUniqueIds(page: Page): Promise<void> {
  const duplicates = await page.evaluate(() => {
    const seen = new Map<string, number>();
    for (const el of Array.from(document.querySelectorAll('[id]'))) seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
    return [...seen].filter(([, count]) => count > 1).map(([id]) => id);
  });
  expect(duplicates).toEqual([]);
}

/**
 * Tabs through every focusable control and checks that no focused control
 * (with room for its focus ring) sits under the floating "Ask Myra" button.
 * Returns how many controls were checked.
 */
async function expectFocusNeverObscured(page: Page): Promise<number> {
  // Start the walk at the top: the skip link is the first focusable control.
  await page.getByRole('link', { name: 'Skip to content' }).focus();
  await page.evaluate(() => {
    (window as unknown as { __tabSeen: Set<Element> }).__tabSeen = new Set();
  });
  let checked = 0;
  const obscured: string[] = [];
  for (let i = 0; i < 120; i += 1) {
    await page.keyboard.press('Tab');
    const result = await page.evaluate(() => {
      const seen = (window as unknown as { __tabSeen: Set<Element> }).__tabSeen;
      const el = document.activeElement as HTMLElement | null;
      if (el === null || el === document.body || seen.has(el)) return { done: true } as const;
      seen.add(el);
      const label = `${el.tagName} "${el.textContent?.trim().slice(0, 40) ?? ''}"`;
      const fab = document.querySelector('.floating-button');
      if (fab === null || fab.closest('.floating-assistant')?.contains(el)) return { done: false, label, overlap: false } as const;
      const ring = 5; // 3px outline + 2px offset
      const a = el.getBoundingClientRect();
      const b = fab.getBoundingClientRect();
      const overlap =
        a.left - ring < b.right && a.right + ring > b.left && a.top - ring < b.bottom && a.bottom + ring > b.top;
      return { done: false, label, overlap } as const;
    });
    if (result.done) break;
    checked += 1;
    if (result.overlap) obscured.push(result.label);
  }
  expect(obscured).toEqual([]);
  return checked;
}

async function runReview(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Run the fictional review' }).click();
  await expect(page.getByRole('group', { name: /organization name/i })).toBeVisible();
}

test.describe('dashboard navigation', () => {
  test('sidebar links update the URL, mark the current page and move focus to the heading', async ({
    page,
    baseURL,
  }) => {
    const offenders = guardNetwork(page, baseURL!);
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard');
    await expect(page.getByText('Fictional data only · UI-only preview')).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: /dashboard/i })).toHaveAttribute('aria-current', 'page');

    await nav.getByRole('link', { name: /document review/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/review$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Document review');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(nav.getByRole('link', { name: /document review/i })).toHaveAttribute('aria-current', 'page');

    await nav.getByRole('link', { name: /employment notice/i }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/dashboard\/employment-notice$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Document review');
    expect(offenders).toEqual([]);
  });

  test('the skip link is the first stop and moves keyboard focus into the main content', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    expect((await skip.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    const insideMain = await page.evaluate(() => document.getElementById('dash-main')!.contains(document.activeElement));
    expect(insideMain).toBe(true);
  });

  for (const viewport of NARROW) {
    test(`menu toggle opens and closes the sidebar at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/dashboard');
      const toggle = page.getByRole('button', { name: 'Menu' });
      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(nav).toBeHidden();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(nav).toBeVisible();
      await nav.getByRole('link', { name: /myra assistant/i }).click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Myra, your guide');
      await expectNoHorizontalOverflow(page);
    });
  }
});

test.describe('document review keyboard and focus', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/review');
  });

  test('running the review by keyboard lands focus on the results heading', async ({ page }) => {
    await page.getByRole('button', { name: 'Run the fictional review' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Review what Myra found' })).toBeFocused();
    await expect(page.getByText(/ui-only preview with fictional data/i)).toBeVisible();
  });

  test('correcting, cancelling and confirming by keyboard keep focus in the field', async ({ page }) => {
    await runReview(page);
    const org = page.getByRole('group', { name: /organization name/i });

    await org.getByRole('button', { name: 'Correct this' }).focus();
    await page.keyboard.press('Enter');
    const input = org.getByRole('textbox', { name: /corrected organization name/i });
    await expect(input).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(input).toBeHidden();
    await expect(org.getByRole('button', { name: 'Correct this' })).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('Example Widgets Company (fictional)');
    await page.keyboard.press('Enter');
    await expect(org).toContainText('You corrected this.');
    await expect(org).toContainText('Originally found: Example Widgets Co. (fictional)');
    await expect(org.getByRole('button', { name: 'Correct this' })).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: 'Organization name saved.' })).toHaveCount(1);

    const date = page.getByRole('group', { name: /date stated in the document/i });
    await date.getByRole('button', { name: 'This is correct' }).focus();
    await page.keyboard.press('Enter');
    await expect(date).toContainText('You confirmed this.');
    const focusInDate = await date.evaluate((el) => el.contains(document.activeElement));
    expect(focusInDate).toBe(true);
  });

  test('an empty correction is announced and tied to the input', async ({ page }) => {
    await runReview(page);
    const org = page.getByRole('group', { name: /organization name/i });
    await org.getByRole('button', { name: 'Correct this' }).click();
    const input = org.getByRole('textbox');
    await input.fill('   ');
    await page.keyboard.press('Enter');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAccessibleDescription('Enter a value, or cancel.');
  });

  test('page ids are unique once portraits and fields are rendered', async ({ page }) => {
    await runReview(page);
    await page.getByRole('button', { name: 'Ask Myra' }).click();
    await expectUniqueIds(page);
  });
});

test.describe('extractor-version upgrade warning (OD-3 / F-08, UI-only)', () => {
  test('warns before the earlier review is removed and re-runs only on an explicit choice', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/review');
    await page.getByRole('radio', { name: /after a reader update/i }).check();

    const notice = page.getByRole('region', { name: /document reader was updated/i });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(/2 details you checked or corrected/i);
    await expect(notice).toContainText(/will be removed/i);
    await expect(notice).toContainText(/original document is not changed/i);
    await expect(notice).toContainText(/nothing is removed or re-read until you choose/i);
    // Outdated values are never shown.
    await expect(page.getByRole('group', { name: /organization name/i })).toHaveCount(0);
    await expect(page.getByText('Example Widgets Co. (fictional)')).toHaveCount(0);

    await notice.getByRole('button', { name: /remove the earlier review and run it again/i }).click();
    const org = page.getByRole('group', { name: /organization name/i });
    await expect(org).toBeVisible();
    await expect(org).toContainText(/not yet checked by you/i);
    await expect(notice).toHaveCount(0);
  });
});

test.describe('unsupported document (F-09 pending owner decision)', () => {
  test('marks manual entry as pending and offers no way to enter or save fields', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/review');
    await page.getByRole('radio', { name: /no readable text/i }).check();

    const review = page.getByRole('region', { name: 'Review what Myra found' });
    await expect(review).toContainText(/no readable text was found/i);
    const pending = review.getByRole('region', { name: /typing the details yourself/i });
    await expect(pending).toContainText('Pending owner decision');
    await expect(pending).toContainText(/not available/i);
    await expect(review.getByRole('textbox')).toHaveCount(0);
    await expect(review.getByRole('button', { name: /enter it yourself|save/i })).toHaveCount(0);
    await expect(review).not.toContainText(/manual entry (is|works|is available)/i);
  });
});

test.describe('narrow viewports and the floating assistant', () => {
  for (const viewport of NARROW) {
    test(`no horizontal scrolling at ${viewport.width}px on every view`, async ({ page }) => {
      await page.setViewportSize(viewport);
      for (const path of ['/dashboard', '/dashboard/review', '/dashboard/employment-notice', '/dashboard/assistant']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
      await page.goto('/dashboard/review');
      await runReview(page);
      await expectNoHorizontalOverflow(page);
      await page.getByRole('button', { name: 'Ask Myra' }).click();
      const panel = page.getByRole('dialog', { name: 'Ask Myra' });
      const box = (await panel.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      await expectNoHorizontalOverflow(page);
    });

    test(`the floating Ask Myra button never covers a focused control at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/dashboard/review');
      await runReview(page);
      expect(await expectFocusNeverObscured(page)).toBeGreaterThan(10);

      await page.goto('/dashboard');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back');
      expect(await expectFocusNeverObscured(page)).toBeGreaterThan(3);
    });
  }

  test('the floating Ask Myra button never covers a focused control on desktop', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/review');
    await runReview(page);
    expect(await expectFocusNeverObscured(page)).toBeGreaterThan(10);
  });

  test('the floating panel opens with focus inside, and Escape returns focus to the opener', async ({ page }) => {
    await page.setViewportSize(NARROW[1]);
    await page.goto('/dashboard');
    const opener = page.getByRole('button', { name: 'Ask Myra' });
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(opener).toHaveAttribute('aria-expanded', 'true');
    const panel = page.getByRole('dialog', { name: 'Ask Myra' });
    await expect(panel.getByRole('button', { name: 'Close' })).toBeFocused();
    await expect(panel).toContainText(/not connected to an ai service/i);
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});

test.describe('reduced motion', () => {
  test('animations run by default', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/dashboard');
    const name = await page.locator('.dash-hero-portrait').evaluate((el) => getComputedStyle(el).animationName);
    expect(name).toBe('myra-breathe');
  });

  test('animations are removed when the user prefers reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/dashboard');
    const portrait = await page.locator('.dash-hero-portrait').evaluate((el) => getComputedStyle(el).animationName);
    expect(portrait).toBe('none');
    const scroll = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
    expect(scroll).toBe('auto');

    // The journey's reading spinner is the other animation; check it while visible.
    await page.goto('/dashboard/employment-notice');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Employment notice walkthrough');
    const spinners = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.className = 'journey-spinner';
      document.querySelector('.dash-main')!.appendChild(probe);
      const name = getComputedStyle(probe).animationName;
      probe.remove();
      return name;
    });
    expect(spinners).toBe('none');
  });
});
