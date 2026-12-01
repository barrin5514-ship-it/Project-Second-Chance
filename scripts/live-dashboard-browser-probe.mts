/**
 * CP-P10 live dashboard browser probe (diagnostic, not CI).
 *
 * Starts the real persistence server (from PSC_BACKEND_ROOT) on :3001 and the
 * Vite UI on :5173, creates a synthetic account/case/PDF through the UI, then
 * opens /dashboard/live and verifies the live review rendered from the real
 * backend. Synthetic-only; no provider or external transmission.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { chromium } from '@playwright/test';

const UI = process.cwd();
const BACKEND = process.env['PSC_BACKEND_ROOT'];
if (BACKEND === undefined || BACKEND.length === 0) throw new Error('PSC_BACKEND_ROOT is required');
const API_PORT = 3001;
const WEB_PORT = 5173;
const runtime = mkdtempSync(join(tmpdir(), 'psc-live-browser-'));

const portFree = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });
const waitHttp = async (url: string, ms = 30_000): Promise<void> => {
  const started = Date.now();
  while (Date.now() - started < ms) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`did not start: ${url}`);
};

const server = spawn(process.execPath, ['--import', 'tsx', 'apps/server/src/main.ts'], {
  cwd: BACKEND,
  env: {
    ...process.env,
    PORT: String(API_PORT),
    PSC_RUNTIME_DIR: join(runtime, 'runtime'),
    PSC_E2E_NO_KEY: '1',
    PSC_EXTRACTION_ENABLED: '1',
  },
  stdio: ['ignore', 'ignore', 'pipe'],
  windowsHide: true,
});
let serverLog = '';
server.stderr.on('data', (chunk) => {
  serverLog += String(chunk);
});
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(WEB_PORT), '--strictPort'], {
  cwd: UI,
  stdio: ['ignore', 'ignore', 'pipe'],
  windowsHide: true,
});

let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let page: Awaited<ReturnType<Awaited<ReturnType<typeof chromium.launch>>['newPage']>> | undefined;
const result: Record<string, unknown> = { ok: false };
const latestResponses: unknown[] = [];
const consoleMessages: string[] = [];
const pageErrors: string[] = [];

try {
  if (!(await portFree(API_PORT)) || !(await portFree(WEB_PORT))) throw new Error('required port is busy');
  await waitHttp(`http://127.0.0.1:${API_PORT}/api/health`);
  await waitHttp(`http://127.0.0.1:${WEB_PORT}/`);
  browser = await chromium.launch({ headless: true });
  page = await (await browser.newContext()).newPage();
  page.on('console', (message) => consoleMessages.push(`${message.type()}: ${message.text()}`));
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('requestfailed', (request) =>
    consoleMessages.push(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`),
  );
  page.on('response', async (response) => {
    if (response.url().includes('/extractions/latest')) {
      let body = '';
      try {
        body = await response.text();
      } catch {
        // ignore unreadable body
      }
      latestResponses.push({ status: response.status(), headers: response.headers(), body: body.slice(0, 1_500) });
    }
  });

  const email = `synthetic-live-browser-${Date.now()}@example.test`;
  const password = 'correct horse battery staple';
  await page.goto(`http://127.0.0.1:${WEB_PORT}/account`);
  await page.locator('#create-email').fill(email);
  await page.locator('#create-password').fill(password);
  await page.getByRole('button', { name: /create account/i }).click();
  await page.getByRole('status').filter({ hasText: /account request accepted/i }).waitFor();
  await page.locator('#signin-email').fill(email);
  await page.locator('#signin-password').fill(password);
  await page.getByRole('button', { name: /^Sign in$/ }).click();
  await page.getByRole('heading', { name: /you are signed in/i }).waitFor();

  await page.goto(`http://127.0.0.1:${WEB_PORT}/cases`);
  await page.getByRole('heading', { name: /private cases/i }).waitFor();
  await page.getByLabel('Case label').fill('Synthetic live browser case');
  await page.getByLabel(/jurisdiction/i).fill('Georgia');
  await page.getByRole('button', { name: /^Create case$/ }).click();
  await page.getByRole('heading', { name: /Case: Synthetic live browser case/ }).waitFor();
  const pdf = await PDFDocument.create();
  pdf.setTitle('Synthetic live browser document');
  pdf.addPage();
  await page.locator('#document-file').setInputFiles({
    name: 'synthetic-live.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  });
  await page.getByRole('button', { name: /upload encrypted document/i }).click();
  await page.getByRole('status').filter({ hasText: /document uploaded and encrypted/i }).waitFor();

  await page.goto(`http://127.0.0.1:${WEB_PORT}/dashboard/live`);
  await page.getByRole('heading', { name: /live document review/i }).waitFor();
  await page.waitForTimeout(3_000);
  const manualHeading = page.getByText(/type the details yourself/i);
  await manualHeading.waitFor();
  await page.getByLabel('Detail', { exact: true }).selectOption('document-type');
  await page.getByLabel(/page it is on/i).fill('1');
  await page.getByLabel(/what the document says/i).fill('Synthetic live manual assertion');
  await page.getByRole('button', { name: /save as unconfirmed/i }).click();
  await page.getByText(/not confirmed — not used anywhere yet/i).waitFor();
  await page.getByRole('button', { name: /edit type of document/i }).click();
  const editForm = page.getByRole('form', { name: /edit type of document/i });
  await editForm.getByLabel(/what the document says/i).fill('Synthetic live manual assertion edited');
  await editForm.getByRole('button', { name: /save changes/i }).click();
  await page.getByText(/Synthetic live manual assertion edited/).waitFor();
  await page.getByRole('button', { name: /confirm type of document/i }).click();
  await page.getByText(/provided by you — not independently verified/i).waitFor();
  const body = await page.locator('body').innerText();
  const manual = await page.getByRole('region', { name: /type the details yourself/i }).count();
  Object.assign(result, {
    body: body.slice(0, 2_000),
    latestResponses,
    consoleMessages,
    pageErrors,
    hadManualEntry: manual === 1,
    confirmedManualAssertion: body.includes('Synthetic live manual assertion edited'),
    serverLog,
    ok: latestResponses.some((item) => (item as { status?: number }).status === 200) && manual === 1,
  });
} catch (error) {
  Object.assign(result, { error: String(error), latestResponses, consoleMessages, pageErrors, serverLog });
  if (page !== undefined) {
    try {
      result['body'] = (await page.locator('body').innerText()).slice(0, 2_000);
    } catch {
      // page closed
    }
  }
} finally {
  if (browser !== undefined) await browser.close();
  server.kill();
  vite.kill();
  await new Promise((resolve) => setTimeout(resolve, 800));
  try {
    rmSync(runtime, { recursive: true, force: true });
  } catch {
    // best effort temp cleanup
  }
  console.log(JSON.stringify(result));
  process.exitCode = result['ok'] === true ? 0 : 1;
}
