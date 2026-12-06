#!/usr/bin/env node
/**
 * Accessibility audit with axe-core (development-only tooling).
 *
 * Usage (web dev server must be running):
 *   PLAYWRIGHT_BROWSERS_PATH=<chromium> node scripts/axe-audit.mjs [--fail-on-violations] [--out file.json]
 *
 * Audits the public/demo pages at desktop and phone widths. Reports violations
 * grouped by rule. Exits 0 unless the audit itself fails, or --fail-on-violations
 * is passed and any violation is found. This supplements, never replaces, manual
 * accessibility review.
 */
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { writeFileSync } from 'node:fs';

const base = (process.env.PSC_AUDIT_BASE_URL ?? 'http://127.0.0.1:5173').replace(/\/$/, '');
const failOnViolations = process.argv.includes('--fail-on-violations');
const outIndex = process.argv.indexOf('--out');
const outFile = outIndex === -1 ? null : process.argv[outIndex + 1];

const pages = ['/', '/dashboard', '/legal', '/account', '/myra', '/dashboard/privacy'];
const widths = [1440, 375];
const results = [];

const browser = await chromium.launch();
try {
  for (const width of widths) {
    // @axe-core/playwright requires pages created from a context (not browser.newPage).
    const context = await browser.newContext({ viewport: { width, height: width === 1440 ? 900 : 667 } });
    for (const path of pages) {
      const page = await context.newPage();
      await page.goto(base + path, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      results.push({
        width,
        path,
        violations: scan.violations.map((v) => ({
          id: v.id,
          impact: v.impact ?? 'unknown',
          help: v.help,
          nodes: v.nodes.length,
        })),
      });
      await page.close();
    }
    await context.close();
  }
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: String(error) }));
  process.exitCode = 1;
} finally {
  await browser.close();
}

if (results.length === 0) {
  console.error('axe: no pages were audited; see the error above');
  process.exitCode = 1;
} else {
  const summary = results.map((r) => ({
    ...r,
    violationCount: r.violations.reduce((total, v) => total + v.nodes, 0),
  }));
  const report = { ok: true, base, generatedAt: new Date().toISOString(), results: summary };
  const text = JSON.stringify(report, null, 2);
  console.log(text);
  if (outFile) writeFileSync(outFile, text);

  const total = summary.reduce((sum, r) => sum + r.violationCount, 0);
  console.error(`axe: ${total} violating node(s) across ${results.length} page/viewport combinations`);
  if (failOnViolations && total > 0) process.exitCode = 1;
}
