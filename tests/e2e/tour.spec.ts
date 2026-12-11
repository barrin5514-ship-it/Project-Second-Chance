import { test, expect, type Page } from './fixtures';

/**
 * Both written tours must reach their last stop at phone width as well as on a
 * desktop. Fictional data only; no provider, no microphone.
 */
const PASSWORD = 'correct horse battery staple';

async function openDashboard(page: Page, label: string): Promise<void> {
  await page.goto('/account');
  await page.locator('#create-email').fill(`${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`);
  await page.locator('#create-password').fill(PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const skip = page.getByRole('button', { name: /skip for now/i });
  if (await skip.isVisible().catch(() => false)) await skip.click();
  // The written tours live in Myra's panel.
  await page.getByRole('button', { name: 'Type a message' }).click();
  await page.getByRole('switch', { name: /let the guide show me around/i }).filter({ visible: true }).first().check();
}

for (const size of [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 375, height: 700 },
  { name: 'narrowest phone', width: 320, height: 640 },
]) {
  test.describe(`written tours, ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    for (const tour of [
      { name: 'website tour', start: /show me around|start tour/i, stops: 8 },
      { name: 'guided demo', start: /^guided demo$/i, stops: 7 },
    ]) {
      test(`${tour.name} reaches its last stop`, async ({ page }) => {
        await openDashboard(page, 'tour');
        await page.getByRole('button', { name: tour.start }).filter({ visible: true }).first().click();
        for (let stop = 1; stop <= tour.stops; stop += 1) {
          await expect(page.getByText(`Tour stop ${stop} of ${tour.stops}`).first()).toBeVisible();
          if (stop < tour.stops) await page.getByRole('button', { name: 'Next', exact: true }).filter({ visible: true }).first().click();
        }
        await page.getByRole('button', { name: 'Finish tour' }).filter({ visible: true }).first().click();
        await expect(page.getByText(/the tour has stopped|could not/i)).toHaveCount(0);
      });
    }
  });
}
