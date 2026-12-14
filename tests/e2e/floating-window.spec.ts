import { test, expect, type Page } from './fixtures';

/**
 * FW-1 browser checks (owner directive 2026-12-13). The local Vite harness
 * substitutes a stand-in Anam SDK (.fw1-anam-standin.ts) that renders a 640x360
 * canvas stream. No provider, token or external request is used: the token
 * endpoint is answered by Playwright's route mock.
 */

const CONSENT = /I agree to a live video call/i;
const COMPACT_WIDTH = 320;
const EXPANDED_WIDTH = 480;
const GAP = 16;
/**
 * The live checks need the local stand-in SDK harness. The normal Playwright
 * configuration has no Anam key and must never contact the provider, so those
 * checks skip rather than pretend. The W11 idle-card checks run everywhere.
 */
const STANDIN = process.env.PSC_FW1_STANDIN === '1';
const NEEDS_STANDIN = 'requires the local stand-in SDK harness; no provider call without it';

async function mockApi(page: Page): Promise<void> {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/api/anam/session-token')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_e2e', csrf: 'csrf_e2e' }),
      });
    }
    if (url.includes('/api/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ user: { id: 'acct_e2e', email: 'e2e@example.test' }, csrfToken: 'csrf_e2e' }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, user: null }),
    });
  });
}

async function installMicrophone(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const destination = context.createMediaStreamDestination();
    const gain = context.createGain();
    gain.gain.value = 0.2;
    oscillator.connect(gain).connect(destination);
    oscillator.start();
    document.addEventListener('pointerdown', () => void context.resume(), { once: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => destination.stream,
        enumerateDevices: async () => [
          { kind: 'audioinput', deviceId: 'e2e-mic', label: 'E2E microphone', groupId: 'e2e' },
        ],
      },
    });
  });
}

function companion(page: Page) {
  return page.locator('[data-myra-companion]');
}

async function startLive(page: Page, path = '/dashboard'): Promise<void> {
  await page.goto(path);
  await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 15_000 });

  const ask = page.getByRole('button', { name: 'Ask Myra' });
  if ((await ask.count()) > 0) await ask.first().click();

  const turnOn = page.getByRole('button', { name: /Turn on microphone|Microphone: not on/i });
  if ((await turnOn.count()) > 0) await turnOn.first().click();
  await expect(page.getByText(/We can hear you|Microphone: ready/)).toBeVisible({ timeout: 15_000 });

  const start = page.getByRole('button', { name: 'Start conversation' });
  if ((await page.getByRole('checkbox', { name: CONSENT }).count()) === 0) await start.click();
  await page.getByRole('checkbox', { name: CONSENT }).check();
  await start.click();

  await expect(companion(page)).toHaveAttribute('data-live', 'true', { timeout: 15_000 });
  await expect(companion(page).locator('[data-anam-phase="live"]')).toBeVisible({ timeout: 15_000 });
}

async function box(page: Page) {
  const rect = await companion(page).boundingBox();
  if (rect === null) throw new Error('companion has no box');
  return rect;
}

/**
 * FW-1b: the live call is one frame on every page: a full-width header inside
 * the window, the video filling the width at its own ratio, then the control
 * bar. The stream ratio decides the video height (3:2 for a 576x384 stream).
 */
async function callGeometry(page: Page) {
  return page.evaluate(() => {
    const pick = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (element === null) throw new Error(`missing ${selector}`);
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    };
    const video = document.querySelector<HTMLVideoElement>('[data-myra-companion] video');
    if (video === null) throw new Error('video missing');
    const frame = video.getBoundingClientRect();
    const host = document.querySelector<HTMLElement>('[data-myra-companion]');
    if (host === null) throw new Error('companion host missing');
    return {
      window: pick('[data-myra-companion]'),
      header: pick('[data-myra-companion] .myra-call-header'),
      stage: pick('[data-myra-companion] .myra-call-stage'),
      controls: pick('[data-myra-companion] .myra-call-controls'),
      video: { x: frame.x, y: frame.y, width: frame.width, height: frame.height },
      streamRatio: video.videoWidth / video.videoHeight,
      headerText: document.querySelector('[data-myra-companion] .myra-call-title')?.textContent ?? '',
      className: host.className,
      hasDot: document.querySelector('[data-myra-companion] .myra-call-dot') !== null,
    };
  });
}

function expectCallFrame(
  frame: Awaited<ReturnType<typeof callGeometry>>,
  viewport: { width: number; height: number } = { width: 1400, height: 860 },
): void {
  expect(Math.abs(frame.window.width - COMPACT_WIDTH)).toBeLessThanOrEqual(2);
  expect(Math.abs(frame.window.x + frame.window.width - (viewport.width - GAP))).toBeLessThanOrEqual(2);
  expect(Math.abs(frame.window.y + frame.window.height - (viewport.height - GAP))).toBeLessThanOrEqual(2);

  // Header: inside the window, its top bar, full window width.
  expect(frame.headerText).toContain('Myra · Live');
  expect(frame.hasDot).toBe(true);
  expect(Math.abs(frame.header.x - frame.window.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(frame.header.y - frame.window.y)).toBeLessThanOrEqual(2);
  expect(Math.abs(frame.header.width - frame.window.width)).toBeLessThanOrEqual(2);

  // Video: full window width at the stream's own ratio, directly under the header.
  expect(Math.abs(frame.video.width - frame.window.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(frame.video.width / frame.video.height - frame.streamRatio)).toBeLessThanOrEqual(0.03);
  expect(Math.abs(frame.stage.y - (frame.header.y + frame.header.height))).toBeLessThanOrEqual(2);

  // Control bar: directly under the video, ending the window (no empty row).
  expect(Math.abs(frame.controls.y - (frame.stage.y + frame.stage.height))).toBeLessThanOrEqual(2);
  expect(
    Math.abs(frame.controls.y + frame.controls.height - (frame.window.y + frame.window.height)),
  ).toBeLessThanOrEqual(2);
}

async function urgentBottom(page: Page): Promise<number> {
  const urgent = page.locator('.urgent-bar');
  const rect = await urgent.boundingBox();
  return rect === null ? 0 : rect.y + rect.height;
}

test.describe('W11 dashboard pre-call card', () => {
  test.use({ viewport: { width: 1400, height: 860 } });

  test('keeps the approved hero position and size, and leaves no empty space below', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop hero geometry');
    await mockApi(page);
    await installMicrophone(page);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible({ timeout: 15_000 });

    const slot = await page.locator('[data-myra-dock-slot]').boundingBox();
    const hero = await box(page);
    if (slot === null) throw new Error('dock slot missing');

    expect(Math.abs(hero.x - slot.x)).toBeLessThanOrEqual(8);
    expect(Math.abs(hero.y - slot.y)).toBeLessThanOrEqual(8);
    expect(Math.abs(hero.width - slot.width)).toBeLessThanOrEqual(8);
    // Part 1: the approved hero is about 400 px tall, portrait left and panel right.
    expect(hero.height).toBeGreaterThanOrEqual(380);
    expect(hero.height).toBeLessThanOrEqual(430);
    const host = companion(page);
    await expect(host.locator('img.myra-precall-portrait')).toBeVisible();
    await expect(host.locator('.myra-precall-panel')).toBeVisible();
    await expect(host.locator('.myra-precall .anam-live-video')).toBeHidden();
    const portrait = await host.locator('img.myra-precall-portrait').boundingBox();
    const panel = await host.locator('.myra-precall-panel').boundingBox();
    if (portrait === null || panel === null) throw new Error('card parts missing');
    expect(portrait.x).toBeLessThan(panel.x);

    const next = await page.locator('section[aria-label="Your next steps"]').boundingBox();
    if (next === null) throw new Error('next steps missing');
    // The card may not spill into the content below, and the slot reserves its height.
    expect(next.y).toBeGreaterThanOrEqual(slot.y + slot.height - 8);
    expect(hero.y + hero.height).toBeLessThanOrEqual(next.y + 8);
  });

  test('shows one welcome line, Start conversation and Type instead', async ({ page }) => {
    await mockApi(page);
    await installMicrophone(page);
    await page.goto('/dashboard');
    const host = companion(page);
    await expect(host.getByRole('heading', { name: 'Hi, I’m Myra.' })).toBeVisible();
    await expect(host.getByText('I’m here to help you understand your options and plan your next steps.')).toBeVisible();
    await expect(host.getByRole('button', { name: 'Start conversation' })).toBeVisible();
    await expect(host.getByRole('button', { name: 'Type instead' })).toBeVisible();
    await expect(host.getByRole('button', { name: /Voice help/i })).toBeVisible();
  });

  test('keeps the W12 expanded card at most 560 px and the page within 400 px of the hero baseline', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop hero geometry');
    await mockApi(page);
    await installMicrophone(page);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible({ timeout: 15_000 });
    const host = companion(page);
    const collapsedPage = await page.evaluate(() => document.documentElement.scrollHeight);
    const collapsedHero = await box(page);

    await host.getByRole('button', { name: 'Type instead' }).click();
    await expect(host.locator('.assistant-chat input')).toBeVisible();
    const expanded = await box(page);
    expect(expanded.height).toBeLessThanOrEqual(560);
    const expandedPage = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(expandedPage - collapsedPage).toBeLessThanOrEqual(400);

    await host.getByRole('button', { name: 'Back to Myra' }).click();
    await host.getByRole('button', { name: 'Start conversation' }).click();
    await expect(host.getByRole('checkbox', { name: /I agree to a live video call/i })).toBeVisible();
    const withConsent = await box(page);
    expect(withConsent.height - collapsedHero.height).toBeLessThanOrEqual(120);
  });

  test('opens Voice help as a keyboard popover and closes it with Escape', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'desktop hero geometry');
    await mockApi(page);
    await installMicrophone(page);
    await page.goto('/dashboard');
    const host = companion(page);
    const opener = host.getByRole('button', { name: /Voice help/i });
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(host.getByRole('dialog', { name: /Voice help/i })).toBeVisible();
    await expect(host.getByRole('button', { name: /Start listening/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(host.getByRole('dialog', { name: /Voice help/i })).toBeHidden();
    await expect(opener).toBeFocused();
  });
});

test.describe('FW-1 live call window', () => {
  test.use({ viewport: { width: 1400, height: 860 } });

  test('is 320 px wide in the bottom-right corner, with the header, video and controls in one frame', async ({ page }, testInfo) => {
    test.skip(!STANDIN, NEEDS_STANDIN);
    test.skip(testInfo.project.name !== 'chromium', 'desktop call geometry');
    await mockApi(page);
    await installMicrophone(page);
    await startLive(page);

    const live = await box(page);
    expect(Math.abs(live.width - COMPACT_WIDTH)).toBeLessThanOrEqual(2);
    expect(Math.abs(live.x + live.width - (1400 - GAP))).toBeLessThanOrEqual(2);
    expect(Math.abs(live.y + live.height - (860 - GAP))).toBeLessThanOrEqual(2);
    expect(live.y).toBeGreaterThan(await urgentBottom(page));

    expectCallFrame(await callGeometry(page));
  });

  test('uses the same call frame on every page and keeps the same video element', async ({ page }, testInfo) => {
    test.skip(!STANDIN, NEEDS_STANDIN);
    test.skip(testInfo.project.name !== 'chromium', 'desktop navigation');
    await mockApi(page);
    await installMicrophone(page);
    await startLive(page);
    const first = await callGeometry(page);
    expectCallFrame(first);
    await page.evaluate(() => {
      const video = document.querySelector<HTMLVideoElement>('[data-myra-companion] video');
      if (video !== null) video.dataset.fw1Video = 'same';
    });

    for (const link of ['Legal support', 'Privacy', 'Document review']) {
      await page.getByRole('link', { name: link, exact: true }).first().click();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const live = await callGeometry(page);
      expectCallFrame(live);
      expect(live.className).toBe(first.className);
      expect(Math.abs(live.window.width - first.window.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(live.window.height - first.window.height)).toBeLessThanOrEqual(2);
      expect(Math.abs(live.header.height - first.header.height)).toBeLessThanOrEqual(2);
      expect(Math.abs(live.controls.height - first.controls.height)).toBeLessThanOrEqual(2);
      expect(await companion(page).locator('video[data-fw1-video="same"]').count()).toBe(1);
    }
  });

  test('ten captions, the conversation and the Tour do not change the window box', async ({ page }, testInfo) => {
    test.skip(!STANDIN, NEEDS_STANDIN);
    test.skip(testInfo.project.name !== 'chromium', 'desktop popovers');
    await mockApi(page);
    await installMicrophone(page);
    await startLive(page);
    const before = await box(page);

    await page.evaluate(() => {
      for (let index = 1; index <= 10; index += 1) {
        (
          window as unknown as { __FW1_ANAM_STANDIN__: { caption: (text: string) => void } }
        ).__FW1_ANAM_STANDIN__.caption(`Stand-in caption ${index}`);
      }
    });
    await expect(page.getByText('Stand-in caption 10')).toBeVisible();
    expect((await box(page)).height).toBeCloseTo(before.height, 0);

    await page.getByRole('button', { name: 'Conversation' }).click();
    expect((await box(page)).height).toBeCloseTo(before.height, 0);
    await page.getByRole('button', { name: /^Tour/ }).click();
    expect((await box(page)).height).toBeCloseTo(before.height, 0);
  });

  test('minimises to a pill, expands to 480 px and restores without stopping the call', async ({ page }, testInfo) => {
    test.skip(!STANDIN, NEEDS_STANDIN);
    test.skip(testInfo.project.name !== 'chromium', 'desktop window controls');
    await mockApi(page);
    await installMicrophone(page);
    await startLive(page);
    await page.evaluate(() => {
      const video = document.querySelector<HTMLVideoElement>('[data-myra-companion] video');
      if (video !== null) video.dataset.fw1Video = 'same';
    });

    await page.getByRole('button', { name: 'Minimise Myra' }).click();
    await expect(companion(page)).toHaveAttribute('data-call-state', 'pill');
    expect(await companion(page).locator('video[data-fw1-video="same"]').count()).toBe(1);
    await page.getByRole('button', { name: 'Restore' }).click();
    await expect(companion(page)).toHaveAttribute('data-call-state', 'compact');

    await page.getByRole('button', { name: 'Expand' }).click();
    await expect(companion(page)).toHaveAttribute('data-call-state', 'expanded');
    const expanded = await box(page);
    expect(Math.abs(expanded.width - EXPANDED_WIDTH)).toBeLessThanOrEqual(2);
    expect(await companion(page).locator('[data-myra-popover="conversation"]').count()).toBe(1);
    await page.getByRole('button', { name: 'Collapse' }).click();
    await expect(companion(page)).toHaveAttribute('data-call-state', 'compact');
  });

  test('moves between corners below the header with the Tour menu', async ({ page }, testInfo) => {
    test.skip(!STANDIN, NEEDS_STANDIN);
    test.skip(testInfo.project.name !== 'chromium', 'desktop corner movement');
    await mockApi(page);
    await installMicrophone(page);
    await startLive(page);
    await page.getByRole('button', { name: /^Tour/ }).click();
    const move = page.getByRole('button', { name: /^Move/ });

    await move.click();
    await expect(companion(page)).toHaveAttribute('data-corner', 'bottom-left');
    await move.click();
    await expect(companion(page)).toHaveAttribute('data-corner', 'top-left');
    const topLeft = await box(page);
    expect(topLeft.y).toBeGreaterThan(await urgentBottom(page));

    await move.click();
    await expect(companion(page)).toHaveAttribute('data-corner', 'top-right');
    const topRight = await box(page);
    expect(Math.abs(topRight.x + topRight.width - (1400 - GAP))).toBeLessThanOrEqual(2);
    expect(topRight.y).toBeGreaterThan(await urgentBottom(page));
  });
});

test.describe('FW-1 live call window on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('fits inside the narrow viewport without horizontal overflow', async ({ page }, testInfo) => {
    test.skip(!STANDIN, NEEDS_STANDIN);
    test.skip(testInfo.project.name !== 'chromium-narrow', 'phone project');
    await mockApi(page);
    await installMicrophone(page);
    await startLive(page);

    const live = await box(page);
    expect(live.width).toBeLessThanOrEqual(390 - 2 * GAP + 2);
    expect(live.x).toBeGreaterThanOrEqual(GAP - 2);
    expect(live.x + live.width).toBeLessThanOrEqual(390 - GAP + 2);
    expect(live.y + live.height).toBeLessThanOrEqual(844 - GAP + 2);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
