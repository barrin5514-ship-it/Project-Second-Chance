#!/usr/bin/env node
/**
 * Capture the owner-approved design comparison screenshots.
 *
 * Usage (web dev server must be running):
 *   PLAYWRIGHT_BROWSERS_PATH=<chromium cache> node scripts/capture-design-screenshots.mjs
 *
 * Environment:
 *   PSC_CAPTURE_BASE_URL  default http://127.0.0.1:5173
 *   PSC_CAPTURE_OUT_DIR   default docs/presentation/design/2026-12-06-after
 *
 * Produces desktop (1440x900), mobile (375x667) and PiP-after-navigation shots.
 * No provider contact, no writes outside the output directory.
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = (process.env.PSC_CAPTURE_BASE_URL ?? 'http://127.0.0.1:5173').replace(/\/$/, '');
const out = join(process.cwd(), process.env.PSC_CAPTURE_OUT_DIR ?? 'docs/presentation/design/2026-12-06-after');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await desktop.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
  await desktop.waitForTimeout(800);
  await desktop.screenshot({ path: join(out, 'dashboard-desktop.png') });

  await desktop.goto(`${base}/legal`, { waitUntil: 'networkidle' });
  await desktop.waitForTimeout(800);
  await desktop.screenshot({ path: join(out, 'pip-after-navigation.png') });

  const mobile = await browser.newPage({ viewport: { width: 375, height: 667 } });
  await mobile.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
  await mobile.waitForTimeout(800);
  await mobile.screenshot({ path: join(out, 'dashboard-mobile.png') });

  console.log(JSON.stringify({ ok: true, out, base }));
} catch (error) {
  console.log(JSON.stringify({ ok: false, error: String(error), base }));
  process.exitCode = 1;
} finally {
  await browser.close();
}
