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
 * (with room for its focus ring) sits under the "Ask Myra" button.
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
      const fab = document.querySelector('.assistant-dock-button');
      // A missing button would make this check vacuous, so it counts as a failure.
      if (fab === null) return { done: false, label: `${label} (Ask Myra button not found)`, overlap: true } as const;
      if (fab.closest('.assistant-dock')?.contains(el)) return { done: false, label, overlap: false } as const;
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

/**
 * Scrolls the page from top to bottom in steps and, at every step, checks
 * that no line of reading text inside the main content is painted under the
 * Ask Myra button or its open panel. Text is measured per rendered line
 * (Range client rects), so a partly covered line counts. Returns how many
 * scroll positions were checked.
 */
async function expectAssistantNeverCoversText(page: Page): Promise<number> {
  const result = await page.evaluate(async () => {
    const covered: string[] = [];
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    const main = document.getElementById('dash-main')!;
    const step = Math.max(40, Math.floor(window.innerHeight / 3));
    const max = document.documentElement.scrollHeight - window.innerHeight;
    let positions = 0;
    for (let y = 0; ; y = Math.min(y + step, max)) {
      window.scrollTo(0, y);
      await frame();
      positions += 1;
      const opener = Array.from(document.querySelectorAll('button')).filter(
        (b) => b.textContent?.trim() === 'Ask Myra',
      );
      const dock = [...opener, ...Array.from(document.querySelectorAll('[role="dialog"]'))]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0);
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        if ((node.textContent ?? '').trim() === '') continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of Array.from(range.getClientRects())) {
          if (r.width === 0 || r.bottom <= 0 || r.top >= window.innerHeight) continue;
          for (const d of dock) {
            if (r.left < d.right && r.right > d.left && r.top < d.bottom && r.bottom > d.top) {
              covered.push(`y=${y}: "${(node.textContent ?? '').trim().slice(0, 40)}"`);
            }
          }
        }
      }
      if (y >= max) break;
    }
    // The opener must be found, or the check is vacuous.
    const found = Array.from(document.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Ask Myra');
    return { covered: [...new Set(covered)], positions, found };
  });
  expect(result.found).toBe(true);
  expect(result.covered).toEqual([]);
  return result.positions;
}

async function runReview(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Run the fictional review' }).click();
  await expect(page.getByRole('group', { name: /organization name/i })).toBeVisible();
}

test.describe('dashboard navigation', () => {
  test('the live avatar names Anam, links official policies and needs consent', async ({ page }) => {
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Ask Myra' }).click();
    const live = page.getByRole('region', { name: 'Live Myra avatar' });
    await expect(live).toContainText(/Live Anam AI avatar/i);
    await expect(live).toContainText(/camera stays off/i);
    await expect(live.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      'https://anam.ai/privacy-policy',
    );
    await expect(live.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute(
      'href',
      'https://anam.ai/terms-of-service',
    );
    await expect(live.getByRole('link', { name: 'Data Processing Addendum' })).toHaveAttribute(
      'href',
      'https://anam.ai/data-processing',
    );
    await expect(live.getByRole('checkbox', { name: /I agree to a live Anam avatar session/i })).not.toBeChecked();
    await expect(live.getByRole('button', { name: 'Start live conversation' })).toBeDisabled();
    await expect(live).not.toContainText(/Nuance/i);
  });

  test('the retired /mira URL sends visitors to the current Myra page', async ({ page }) => {
    await page.goto('/mira');
    await expect(page).toHaveURL(/\/myra$/);
  });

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
  test('shows a persistent deletion warning, acknowledges explicitly, then re-runs only on a separate choice', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/review');
    await page.getByRole('radio', { name: /after a reader update/i }).check();

    const notice = page.getByRole('region', { name: /document reader was updated/i });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('myra-l2-engine/r3+pdfjs-dist@6.5.438');
    await expect(notice).toContainText(/details you checked or corrected .* will be deleted/i);
    await expect(notice).toContainText(/December 31, 2026/);
    await expect(notice).toContainText(/original document is not changed/i);
    await expect(notice.getByRole('button', { name: /dismiss|close/i })).toHaveCount(0);
    // Outdated values are never shown, and nothing runs past the warning.
    await expect(page.getByRole('group', { name: /organization name/i })).toHaveCount(0);
    await expect(page.getByText('Example Widgets Co. (fictional)')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /run the fictional review/i })).toHaveCount(0);

    await notice.getByRole('button', { name: /delete the earlier review now/i }).click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByRole('group', { name: /organization name/i })).toHaveCount(0);
    await page.getByRole('button', { name: /run the fictional review/i }).click();
    const org = page.getByRole('group', { name: /organization name/i });
    await expect(org).toBeVisible();
    await expect(org).toContainText(/not yet checked by you/i);
  });
});

test.describe('unsupported document (F-09 manual entry, CP-P9)', () => {
  test('offers manual entry labelled as provided by the user and not independently verified', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/review');
    await page.getByRole('radio', { name: /no readable text/i }).check();

    const review = page.getByRole('region', { name: 'Review what Myra found' });
    await expect(review).toContainText(/no readable text was found/i);
    await expect(review).not.toContainText('Pending owner decision');
    const manual = page.getByRole('region', { name: /type the details yourself/i });
    await manual.getByLabel('Detail', { exact: true }).selectOption('case-number');
    await manual.getByLabel(/page it is on/i).fill('1');
    await manual.getByLabel(/what the document says/i).fill('FICT-0001 (fictional)');
    await manual.getByRole('button', { name: /save as unconfirmed/i }).click();
    const pending = manual.getByRole('list', { name: /waiting for you to confirm/i });
    await expect(pending).toContainText(/not used anywhere yet/i);
    await pending.getByRole('button', { name: /confirm case or reference number/i }).click();
    const confirmed = manual.getByRole('list', { name: /details you provided/i });
    await expect(confirmed).toContainText('Provided by you — not independently verified');
  });
});

test.describe('narrow viewports and the floating assistant', () => {
  for (const viewport of NARROW) {
    test(`no horizontal scrolling at ${viewport.width}px on every view`, async ({ page }) => {
      await page.setViewportSize(viewport);
      for (const path of [
        '/dashboard',
        '/dashboard/review',
        '/dashboard/employment-notice',
        '/dashboard/action-plan',
        '/dashboard/court-records',
        '/dashboard/privacy',
        '/dashboard/assistant',
      ]) {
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

  for (const viewport of [...NARROW, DESKTOP]) {
    test(`the Ask Myra assistant never covers reading text, closed or open, at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      for (const path of [
        '/dashboard',
        '/dashboard/employment-notice',
        '/dashboard/action-plan',
        '/dashboard/court-records',
        '/dashboard/privacy',
      ]) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        expect(await expectAssistantNeverCoversText(page)).toBeGreaterThanOrEqual(1);
      }
      await page.goto('/dashboard/review');
      await runReview(page);
      // The review is long at every width, so this walk really scrolls.
      expect(await expectAssistantNeverCoversText(page)).toBeGreaterThan(2);

      await page.getByRole('button', { name: 'Ask Myra' }).click();
      const panel = page.getByRole('dialog', { name: 'Ask Myra' });
      await expect(panel).toBeVisible();
      await panel.getByRole('button', { name: /what does the review screen show/i }).click();
      expect(await expectAssistantNeverCoversText(page)).toBeGreaterThan(2);
      await expectNoHorizontalOverflow(page);
    });
  }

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

test.describe('action plan, court records help and privacy (UI-only)', () => {
  test('the action plan follows the in-page review, ticks by keyboard and keeps nothing after a reload', async ({
    page,
    baseURL,
  }) => {
    const offenders = guardNetwork(page, baseURL!);
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/review');
    await runReview(page);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /action plan/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/action-plan$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

    const plan = page.getByRole('list', { name: 'Your action plan' });
    await expect(plan.getByRole('heading', { name: 'Check the 3 details Myra found' })).toBeVisible();
    await expect(page.getByText(/possible steps, not legal advice/i)).toBeVisible();
    await expect(page.locator('.dash-main')).not.toContainText(/you are eligible|your deadline is|you must file by/i);

    const box = page.getByRole('checkbox', { name: 'Mark done: Check the 3 details Myra found' });
    await box.focus();
    await page.keyboard.press('Space');
    await expect(box).toBeChecked();
    await expect(page.getByRole('status').filter({ hasText: /steps marked done/ })).toHaveText('1 of 7 steps marked done');

    // Ticks and the fictional review live only in this page.
    await page.reload();
    await expect(page.getByRole('heading', { name: /review the fictional sample notice/i })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /steps marked done/ })).toHaveText(/^0 of /);

    await page.getByRole('link', { name: 'Open the official lookup guide' }).click();
    await expect(page).toHaveURL(/\/dashboard\/court-records$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Finding court records');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    expect(offenders).toEqual([]);
  });

  test('the fictional court search runs locally and official lookup remains the manual fallback', async ({
    page,
    baseURL,
  }) => {
    const offenders = guardNetwork(page, baseURL!);
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/court-records');
    await expect(page.getByText(/not live records/i)).toBeVisible();
    await page.getByLabel('State').selectOption('GA');
    await page.getByLabel('Name or details').fill('Rivera');
    await page.getByRole('button', { name: /search fictional records/i }).click();
    await expect(page.getByText(/possible matches in this fictional data/i)).toBeVisible();
    await expect(page.getByText(/a name match is not proof that a record is yours/i).first()).toBeVisible();
    const candidates = page.getByRole('group', { name: /possible fictional candidates/i });
    await expect(candidates.getByRole('radio')).toHaveCount(2);
    await candidates.getByLabel(/Jordan A\. Rivera.*Fictional County Court/i).check();
    await page.getByRole('button', { name: /select this candidate/i }).click();
    const selected = page.getByRole('region', { name: /selected fictional candidate/i });
    await expect(selected).toBeVisible();
    await expect(selected).toContainText(/selected for this session only/i);
    await expect(selected).toContainText(/not attached to your account or saved/i);
    await expect(page.locator('.dash-main').getByRole('searchbox')).toHaveCount(0);

    const pages = page.getByRole('region', { name: 'Official court record pages' });
    const links = pages.getByRole('link');
    await expect(links).toHaveCount(2);
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('href', /^https:\/\//);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(link).toHaveAccessibleName(/opens in a new tab/i);
    }
    await expectUniqueIds(page);
    // The fictional search and guide fetch nothing from the courts or API.
    expect(offenders).toEqual([]);
  });

  test('the employment journey drafts only confirmed facts and gates copying', async ({ page, baseURL }) => {
    const offenders = guardNetwork(page, baseURL!);
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/employment-notice');
    await page.getByRole('button', { name: /use the fictional sample notice/i }).click();
    await expect(page.getByRole('heading', { name: /step 3 of 5/i })).toBeVisible();
    await page.getByRole('button', { name: /continue to check and correct/i }).click();
    const org = page.getByRole('group', { name: /organization name/i });
    await org.getByRole('button', { name: /this is correct/i }).click();
    await expect(org.getByText(/you confirmed this/i)).toBeVisible();
    await page.getByRole('button', { name: /continue to summary/i }).click();
    await expect(page.getByRole('heading', { name: /step 5 of 5/i })).toBeFocused();
    const draft = page.getByLabel('Draft response');
    await expect(draft).toHaveValue(/Example Widgets Co\. \(fictional\)/);
    const copy = page.getByRole('button', { name: /copy draft/i });
    await expect(copy).toBeDisabled();
    await page.getByRole('checkbox', { name: /i have reviewed this draft/i }).check();
    await expect(copy).toBeEnabled();
    await expect(page.getByRole('button', { name: /send|submit|file/i })).toHaveCount(0);
    expect(offenders).toEqual([]);
  });

  test('privacy distinguishes the local text guide from the optional Anam live avatar', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/dashboard/review');
    await runReview(page);
    const nav = page.getByRole('navigation', { name: 'Main' });
    await nav.getByRole('link', { name: /privacy/i }).click();

    const live = page.getByRole('region', { name: 'Live Myra avatar and Anam' });
    await expect(live).toContainText('Off unless you start it');
    await expect(live).toContainText(/Anam AI Ltd/i);
    await expect(live).toContainText(/camera stays off/i);
    await expect(live.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      'https://anam.ai/privacy-policy',
    );
    await expect(live.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute(
      'href',
      'https://anam.ai/terms-of-service',
    );
    const local = page.getByRole('region', { name: 'Local text guide' });
    await expect(local).toContainText('Local only');
    await expect(local).toContainText(/does not use your microphone/i);
    await expect(page.getByRole('region', { name: 'Your documents' })).toContainText('Not connected in this preview');

    const clear = page.getByRole('region', { name: 'Clear this preview' });
    await clear.getByRole('button', { name: 'Clear the fictional review' }).focus();
    await page.keyboard.press('Enter');
    await expect(clear.getByRole('status')).toHaveText(/fictional review was cleared from this page/i);
    await expectUniqueIds(page);

    await nav.getByRole('link', { name: /document review/i }).click();
    await expect(page.getByText(/has not been reviewed yet/i)).toBeVisible();
    await expect(page.getByRole('group', { name: /organization name/i })).toHaveCount(0);
  });

  for (const viewport of [...NARROW, DESKTOP]) {
    test(`the floating Ask Myra button never covers a focused control on the new views at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto('/dashboard/review');
      await runReview(page);
      const nav = page.getByRole('navigation', { name: 'Main' });
      // Minimum tab stops with the sidebar collapsed: the menu toggle, the
      // view's own controls and the Ask Myra button. Privacy has only one
      // control of its own (the clear button), so its floor is 3.
      const views = [
        { name: /action plan/i, minStops: 10 },
        { name: /court records help/i, minStops: 4 },
        { name: /privacy/i, minStops: 3 },
      ];
      for (const { name, minStops } of views) {
        // Below the 52rem breakpoint the sidebar sits behind the menu toggle.
        if (viewport.width < 832) await page.getByRole('button', { name: 'Menu' }).click();
        await nav.getByRole('link', { name }).click();
        await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
        expect(await expectFocusNeverObscured(page)).toBeGreaterThanOrEqual(minStops);
      }
    });
  }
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
