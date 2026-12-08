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
