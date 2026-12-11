import { test, expect, type Page } from './fixtures';

/**
 * Every main page, in English and Spanish: nothing pushes the page sideways at
 * 320 px, and nothing keeps moving when the system asks for reduced motion.
 * Fictional data only; no provider, no microphone.
 */
const PASSWORD = 'correct horse battery staple';
const SIGNED_OUT = ['/', '/account', '/legal', '/myra'];
const SIGNED_IN = [
  '/dashboard',
  '/dashboard/review',
  '/dashboard/employment-notice',
  '/dashboard/action-plan',
  '/dashboard/court-records',
  '/dashboard/legal-support',
  '/dashboard/privacy',
  '/dashboard/assistant',
  '/dashboard/case-review',
  '/dashboard/settings',
];

/** What is wrong with the page as it stands, in words; empty when nothing is. */
async function faults(page: Page, path: string): Promise<string[]> {
  await page.goto(path);
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(page.locator('[data-page-loading]')).toHaveCount(0);
  await page.waitForTimeout(600);
  return page.evaluate((where) => {
    const found: string[] = [];
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > width + 1) {
      const widest = [...document.querySelectorAll<HTMLElement>('body *')]
        .filter((element) => element.getBoundingClientRect().right > width + 1)
        .slice(0, 3)
        .map((element) => `${element.tagName.toLowerCase()}.${[...element.classList].join('.')}`);
      found.push(`${where}: scrolls sideways (${document.documentElement.scrollWidth} > ${width}) ${widest.join(' ')}`);
    }
    for (const animation of document.getAnimations()) {
      const timing = animation.effect?.getComputedTiming();
      if (animation.playState !== 'running' || timing === undefined || Number(timing.activeDuration) <= 200) continue;
      const target = (animation.effect as KeyframeEffect).target as HTMLElement | null;
      found.push(`${where}: still moving ${target?.tagName.toLowerCase()}.${target ? [...target.classList].join('.') : ''}`);
    }
    return found;
  }, path);
}

test.describe('320 px with reduced motion', () => {
  test.use({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' });

  test('every page holds its width and keeps still, in both languages', async ({ page }) => {
    test.setTimeout(180_000);
    const found: string[] = [];
    for (const path of SIGNED_OUT) found.push(...(await faults(page, path)));
    await page.goto('/account');
    await page.locator('#create-email').fill(`narrow-${Date.now()}-${test.info().project.name}@example.test`);
    await page.locator('#create-password').fill(PASSWORD);
    await page.getByRole('button', { name: /create account/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    for (const path of SIGNED_IN) found.push(...(await faults(page, path)));
    await page.goto('/dashboard/privacy');
    await page.getByRole('button', { name: 'Español' }).first().click();
    for (const path of SIGNED_IN) found.push(...(await faults(page, path)).map((line) => `es ${line}`));
    expect(found).toEqual([]);
  });
});
