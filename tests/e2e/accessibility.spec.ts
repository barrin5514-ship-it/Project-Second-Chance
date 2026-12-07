import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Automated accessibility guards. These supplement manual review; they do not
 * certify WCAG compliance. Scoped rules keep the guards stable while broader
 * violations are tracked in docs/evidence/A11Y-BASELINE-2026-12-06.md.
 */
test.describe('accessibility', () => {
  test('the landing brand link exposes its visible text in its accessible name', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const mismatches = scan.violations.filter((violation) => violation.id === 'label-content-name-mismatch');
    expect(
      mismatches.flatMap((violation) => violation.nodes.map((node) => node.target.join(' '))),
      'controls whose accessible name omits their visible label',
    ).toEqual([]);
  });

  test('the dashboard has no colour-contrast violations', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const contrast = scan.violations.filter((violation) => violation.id === 'color-contrast');
    expect(
      contrast.flatMap((violation) => violation.nodes.map((node) => node.target.join(' '))),
      'elements below the 4.5:1 contrast threshold',
    ).toEqual([]);
  });

  test('signed-in account and dashboard screens have no contrast or label-in-name violations', async ({ page }) => {
    await page.goto('/account');
    await page.locator('#create-email').fill(`a11y-${Date.now()}-${test.info().project.name}@example.test`);
    await page.locator('#create-password').fill('correct horse battery staple');
    await page.locator('#create-password').press('Enter');
    await page.waitForURL(/\/dashboard$/);

    const found: string[] = [];
    for (const route of ['/account', '/dashboard', '/dashboard/action-plan']) {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForTimeout(500);
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      for (const violation of scan.violations) {
        found.push(...violation.nodes.map((node) => `${route} ${violation.id} ${node.target.join(' ')}`));
      }
    }
    expect(found).toEqual([]);
  });
});
