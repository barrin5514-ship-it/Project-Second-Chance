import { test, expect, type Page } from '@playwright/test';

/**
 * The response draft box must hold still (owner report, 2026-12-10): it sat as
 * a narrow box beside its label, and dragging its corner wider made it jump
 * below the label and run past its column.
 */

const SIZES = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 375, height: 667 },
] as const;

async function openDraft(page: Page): Promise<void> {
  await page.goto('/dashboard/employment-notice');
  await page.getByRole('button', { name: /use the sample notice/i }).click();
  await page.getByRole('button', { name: /continue to check and correct/i }).click();
  await page.getByRole('group', { name: /organization name/i }).getByRole('button', { name: /this is correct/i }).click();
  await page.getByRole('button', { name: /continue to summary/i }).click();
  await expect(page.getByRole('heading', { name: /step 5 of 5/i })).toBeFocused();
  await page.getByRole('radio', { name: 'Just let them know' }).check();
  await page.getByRole('button', { name: 'Write my draft' }).click();
  await page.getByLabel('Draft response').evaluate((box) => box.scrollIntoView({ block: 'center' }));
}

const measure = (page: Page) =>
  page.getByLabel('Draft response').evaluate((box) => {
    const rect = box.getBoundingClientRect();
    const label = box.closest('label')!.getBoundingClientRect();
    const column = box.closest('.journey-draft')!.getBoundingClientRect();
    return {
      left: Math.round(rect.left),
      top: Math.round(rect.top + window.scrollY),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      labelLeft: Math.round(label.left),
      labelTop: Math.round(label.top + window.scrollY),
      columnWidth: Math.round(column.width),
      resize: getComputedStyle(box).resize,
      scrollY: Math.round(window.scrollY),
    };
  });

for (const size of SIZES) {
  test.describe(`response draft box on ${size.name}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await openDraft(page);
    });

    test('sits under its label, fills the column and can only be made taller', async ({ page }) => {
      const box = await measure(page);
      expect(box.left).toBe(box.labelLeft);
      expect(box.top).toBeGreaterThan(box.labelTop + 10);
      expect(Math.abs(box.width - Math.min(box.columnWidth, 544))).toBeLessThanOrEqual(1);
      expect(box.resize).toBe('vertical');
    });

    test('keeps its place, size and cursor while typing', async ({ page }) => {
      const draft = page.getByLabel('Draft response');
      await draft.evaluate((box: HTMLTextAreaElement) => {
        box.focus({ preventScroll: true });
        box.setSelectionRange(8, 8);
      });
      const before = await measure(page);
      await page.keyboard.type(' there');
      expect(await measure(page)).toEqual(before);
      expect(await draft.evaluate((box: HTMLTextAreaElement) => box.selectionStart)).toBe(14);
      await expect(draft).toHaveValue(/^Subject: there/);
    });

    test('is not covered by Myra’s floating window', async ({ page }) => {
      await page.getByLabel('Draft response').focus();
      const overlap = await page.evaluate(() => {
        const box = document.querySelector('.journey-draft textarea')!.getBoundingClientRect();
        const myra = document.querySelector('[data-myra-companion]');
        const parts = myra === null ? [] : [myra, ...myra.querySelectorAll('*')];
        return parts.some((part) => {
          const r = part.getBoundingClientRect();
          const style = getComputedStyle(part);
          if (r.width === 0 || r.height === 0 || style.visibility === 'hidden') return false;
          return r.left < box.right - 1 && r.right > box.left + 1 && r.top < box.bottom - 1 && r.bottom > box.top + 1;
        });
      });
      expect(overlap).toBe(false);
    });
  });
}

test('opening Myra beside the draft does not move or resize the box on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDraft(page);
  const before = await measure(page);
  await page.locator('[data-myra-companion]').getByRole('button', { name: 'Ask Myra' }).click();
  await expect(page.locator('[data-myra-companion]')).toHaveAttribute('data-state', 'expanded');
  const after = await measure(page);
  expect({ left: after.left, width: after.width, height: after.height }).toEqual({
    left: before.left,
    width: before.width,
    height: before.height,
  });
});

test('on a phone, Myra’s window steps aside while the draft low on screen is being typed in', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openDraft(page);
  const draft = page.getByLabel('Draft response');
  const companion = page.locator('[data-myra-companion]');
  await draft.evaluate((box) => box.scrollIntoView({ block: 'end' }));
  await draft.evaluate((box: HTMLTextAreaElement) => box.focus({ preventScroll: true }));
  await expect(companion).toBeHidden();
  await draft.evaluate((box: HTMLTextAreaElement) => box.blur());
  await expect(companion).toBeVisible();
});
