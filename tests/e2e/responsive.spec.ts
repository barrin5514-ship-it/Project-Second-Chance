import { test, expect } from '@playwright/test';

/**
 * Narrow-layout regression guard. The Myra page cards must fit the viewport
 * without horizontal scrolling; a content-box card once overflowed by ~5px.
 */
test.describe('narrow layout', () => {
  test('the Myra page does not scroll horizontally at 375px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/myra');
    await page.waitForLoadState('networkidle');
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  });
});
