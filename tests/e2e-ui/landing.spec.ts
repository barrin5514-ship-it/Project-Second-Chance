import { expect, test } from '@playwright/test';

test.describe('public landing page', () => {
  test('presents the approved landing, four capabilities and the Myra transcript without live/provider requests', async ({
    page,
  }) => {
    const providerRequests: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (/anam\.ai|nuance|openai|anthropic/i.test(url)) providerRequests.push(url);
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/navigate life/i);
    // The name is the visible brand text (label-in-name), not a separate label.
    await expect(page.getByRole('link', { name: /^project second chance/i })).toHaveAttribute('href', '/');
    await expect(page.getByRole('link', { name: /understand documents/i })).toHaveAttribute(
      'href',
      '/dashboard/review',
    );
    await expect(page.getByRole('link', { name: /find employment/i })).toHaveAttribute(
      'href',
      '/dashboard/employment-notice',
    );
    await expect(page.getByRole('link', { name: /access legal support/i })).toHaveAttribute(
      'href',
      '/dashboard/legal-support',
    );
    await expect(page.getByRole('link', { name: /create an action plan/i })).toHaveAttribute(
      'href',
      '/dashboard/action-plan',
    );
    await expect(page.getByRole('heading', { name: /meet myra/i })).toBeVisible();
    const video = page.locator('video');
    await expect(video).toHaveAttribute('poster', '/myra-intro-poster.jpg');
    await expect(video.locator('source')).toHaveAttribute('src', '/myra-intro.mp4');
    await expect(page.getByRole('button', { name: /play myra introduction/i })).toBeVisible();
    expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
    await expect(page.getByRole('link', { name: /^get started/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /sign in/i })).toBeVisible();
    await page.getByText(/read introduction transcript/i).click();
    await expect(page.getByLabel(/myra introduction transcript/i)).toContainText(/hello, i'm myra/i);
    await expect(page.getByRole('link', { name: /open live myra/i })).toHaveAttribute('href', '/myra');
    await expect(page.getByText(/avatar technology powered by anam ai/i).first()).toBeVisible();
    expect(providerRequests).toEqual([]);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
  });

  test('provides a keyboard skip link to the landing main content', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    // Urgent help and quick exit come first on every page, then the skip link.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Urgent help', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Leave quickly', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: /skip to main content/i });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#landing-content')).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('header') !== null)).toBe(false);
  });

  test('keeps standalone landing navigation targets at least 24 CSS pixels tall', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    for (const locator of [
      page.locator('.landing-header-nav a'),
      page.locator('.landing-footer nav a'),
      page.locator('.landing-live-link'),
      page.locator('.landing-transcript-details summary'),
      page.locator('.landing-volume input'),
    ]) {
      const boxes = await locator.evaluateAll((elements) =>
        elements.map((element) => {
          const box = element.getBoundingClientRect();
          return { width: box.width, height: box.height, text: element.textContent?.trim().slice(0, 30) };
        }),
      );
      for (const box of boxes) {
        expect(box.width).toBeGreaterThanOrEqual(24);
        expect(box.height).toBeGreaterThanOrEqual(24);
      }
    }
  });

  test('does not start Myra hover playback when reduced motion is requested', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.mouse.click(10, 10);
    await page.locator('.landing-video-frame').hover();
    await page.waitForTimeout(900);
    const state = await page.locator('video').evaluate((video: HTMLVideoElement) => ({
      paused: video.paused,
      time: video.currentTime,
    }));
    expect(state.paused).toBe(true);
    expect(state.time).toBe(0);
  });

  test('keeps the large Myra video and controls usable at tablet width', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    const video = page.locator('video');
    await expect(video).toBeVisible();
    const box = await video.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(320);
    expect(box!.height).toBeGreaterThan(450);
    expect(box!.height).toBeGreaterThan(box!.width);
    await expect(page.getByRole('button', { name: /play myra introduction/i })).toBeVisible();
    await expect(page.getByRole('group', { name: /introduction playback controls/i })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
  });

  test('remains usable at a 320px viewport and keeps the landing form-free', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('form')).toHaveCount(0);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await expect(page.getByRole('button', { name: /play myra introduction/i })).toBeVisible();
  });
});
