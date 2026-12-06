/**
 * CP-P10 real-browser live dashboard probe (diagnostic, not CI).
 *
 * Starts the real persistence server from PSC_BACKEND_ROOT and the Vite UI,
 * creates a synthetic account/case/PDF through the UI, stages an outdated
 * extraction generation, restarts the backend, then verifies the persistent
 * Option B warning and destructive acknowledgement in the browser. Afterwards
 * it verifies manual-assertion create/edit/confirm confirmation against the real
 * backend. Synthetic-only; no provider, real records or external transmission.
 *
 * PSC_BROWSER=chromium|firefox|webkit selects the engine (default chromium).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import Database from 'better-sqlite3';
import { PDFDocument } from 'pdf-lib';
import { chromium, firefox, webkit } from '@playwright/test';

const UI = process.cwd();
const BACKEND = process.env['PSC_BACKEND_ROOT'];
if (BACKEND === undefined || BACKEND.length === 0) throw new Error('PSC_BACKEND_ROOT is required');
const ENGINE = process.env['PSC_BROWSER'] ?? 'chromium';
if (!['chromium', 'firefox', 'webkit'].includes(ENGINE)) throw new Error('PSC_BROWSER must be chromium|firefox|webkit');
const API_PORT = 3001;
const WEB_PORT = 5173;
const OLD_VERSION = 'myra-l2-engine/r3+pdfjs-dist@6.5.438';
const runtimeRoot = mkdtempSync(join(tmpdir(), 'psc-live-browser-'));
const runtime = join(runtimeRoot, 'runtime');
let child: ChildProcess | undefined;
let serverLog = '';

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
function spawnServer(): ChildProcess {
  const spawned = spawn(process.execPath, ['--import', 'tsx', 'apps/server/src/main.ts'], {
    cwd: BACKEND,
    env: {
      ...process.env,
      PORT: String(API_PORT),
      PSC_RUNTIME_DIR: runtime,
      PSC_E2E_NO_KEY: '1',
      PSC_EXTRACTION_ENABLED: '1',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });
  spawned.stderr?.on('data', (chunk) => {
    serverLog += String(chunk);
  });
  return spawned;
}
async function stopServer(instance: ChildProcess | undefined): Promise<void> {
  if (instance === undefined || instance.exitCode !== null || instance.signalCode !== null) return;
  const exited = new Promise<void>((resolve) => instance.once('exit', () => resolve()));
  instance.kill();
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5_000))]);
}

const result: Record<string, unknown> = { ok: false, engine: ENGINE };
const latestResponses: unknown[] = [];
const extractionResponses: unknown[] = [];
const consoleMessages: string[] = [];
const pageErrors: string[] = [];
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let page: Awaited<ReturnType<Awaited<ReturnType<typeof chromium.launch>>['newPage']>> | undefined;

try {
  // Preflight ports before spawning either child (avoid self-race).
  if (!(await portFree(API_PORT)) || !(await portFree(WEB_PORT))) throw new Error('required port is busy');
  child = spawnServer();
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(WEB_PORT), '--strictPort'], {
    cwd: UI,
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });
  try {
    await waitHttp(`http://127.0.0.1:${API_PORT}/api/health`);
    await waitHttp(`http://127.0.0.1:${WEB_PORT}/`);
    const launcher = ENGINE === 'firefox' ? firefox : ENGINE === 'webkit' ? webkit : chromium;
    browser = await launcher.launch({ headless: true });
    page = await (await browser.newContext()).newPage();
    page.on('console', (message) => consoleMessages.push(`${message.type()}: ${message.text()}`));
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('requestfailed', (request) =>
      consoleMessages.push(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`),
    );
    page.on('response', async (response) => {
      if (response.url().includes('/extractions')) {
        let body = '';
        try {
          body = await response.text();
        } catch {
          // ignore unreadable body
        }
        if (response.url().includes('/latest')) {
          latestResponses.push({ status: response.status(), body: body.slice(0, 1_500) });
        } else {
          extractionResponses.push({
            method: response.request().method(),
            status: response.status(),
            body: body.slice(0, 1_500),
          });
        }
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
    const page1 = pdf.addPage();
    const font = await pdf.embedFont('Helvetica');
    page1.drawText('TO: Example Widgets Co. (fictional)', { x: 60, y: 700, size: 12, font });
    page1.drawText('Case number: FICT-0001', { x: 60, y: 680, size: 12, font });
    page1.drawText('This is a fictional adverse action notice for local testing.', { x: 60, y: 660, size: 12, font });
    await page.locator('#document-file').setInputFiles({
      name: 'synthetic-live.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    });
    await page.getByRole('button', { name: /upload encrypted document/i }).click();
    await page.getByRole('status').filter({ hasText: /document uploaded and encrypted/i }).waitFor();

    // Stage an outdated extraction generation through the real store while the
    // server is stopped, then restart so startup reconciliation records Â§19.
    await stopServer(child);
    child = undefined;
    const { loadPrivatePaths, initializePrivateStore } = await import(
      pathToFileURL(join(BACKEND, 'apps/server/src/private/privateConfig.ts')).href
    );
    const { createExtractionStore } = await import(
      pathToFileURL(join(BACKEND, 'apps/server/src/private/extractionStore.ts')).href
    );
    const { migrateExtractionSchema } = await import(
      pathToFileURL(join(BACKEND, 'apps/server/src/private/extractionMigration.ts')).href
    );
    const environment = { ...process.env, PSC_RUNTIME_DIR: runtime };
    const paths = loadPrivatePaths(BACKEND, environment);
    const db = new Database(join(runtime, 'psc-auth.sqlite'));
    const privateStore = initializePrivateStore({ db, paths });
    migrateExtractionSchema(db);
    const owner = db.prepare('SELECT id FROM users ORDER BY created_at DESC LIMIT 1').get() as
      | { id: string }
      | undefined;
    const caseRow = db.prepare('SELECT id, owner_id FROM private_cases ORDER BY created_at DESC LIMIT 1').get() as
      | { id: string; owner_id: string }
      | undefined;
    const documentRow = db
      .prepare('SELECT id, case_id, owner_id FROM private_documents ORDER BY created_at DESC LIMIT 1')
      .get() as { id: string; case_id: string; owner_id: string } | undefined;
    if (owner === undefined || caseRow === undefined || documentRow === undefined) {
      throw new Error('could not find the created synthetic case/document');
    }
    const document = privateStore.store.getDocument(owner.id, caseRow.id, documentRow.id);
    if (document === null) throw new Error('staged document not found');
    const oldStore = createExtractionStore({
      db,
      keys: privateStore.keys,
      privateStore: privateStore.store,
      extractorVersion: OLD_VERSION,
    });
    const claim = oldStore.claim({
      ownerId: owner.id,
      caseId: caseRow.id,
      documentId: documentRow.id,
      documentSha256: document.sha256,
      extractorVersion: OLD_VERSION,
    });
    if (claim.kind !== 'claimed') throw new Error(`claim ${claim.kind}`);
    oldStore.markStarted({ attemptId: claim.attemptId, ownerId: owner.id });
    const finalized = oldStore.finalize({
      attemptId: claim.attemptId,
      ownerId: owner.id,
      caseId: caseRow.id,
      documentId: documentRow.id,
      documentSha256: document.sha256,
      extractorVersion: OLD_VERSION,
      outcome: {
        status: 'failed',
        outcome: { status: 'failed', kind: 'timeout', reason: 'wall' },
        retryable: true,
        documentSha256: document.sha256,
        extractorVersion: OLD_VERSION,
      } as never,
    });
    db.close();
    if (finalized.status !== 'stored') throw new Error(`finalize ${finalized.status}`);
    child = spawnServer();
    await waitHttp(`http://127.0.0.1:${API_PORT}/api/health`);

    // The browser context's session persists across the restart.
    await page.goto(`http://127.0.0.1:${WEB_PORT}/dashboard/live`);
    const warning = page.getByRole('region', { name: /document reader was updated/i });
    await warning.waitFor();
    const warningText = await warning.innerText();
    const deletionDate = await warning.locator('time').getAttribute('datetime');
    if (deletionDate === null) throw new Error('missing deletion datetime');
    await warning.getByRole('button', { name: /delete the earlier review now/i }).click();
    await page.getByText(/this document has not been reviewed yet|earlier review was deleted/i).waitFor();
    if (await page.getByRole('region', { name: /document reader was updated/i }).count()) {
      throw new Error('warning remained after acknowledgement');
    }
    // Run the repaired review against the local engine on the synthetic PDF.
    await page.getByRole('button', { name: /run the review/i }).click();
    await page.getByRole('heading', { name: /review what myra found/i }).waitFor({ timeout: 90_000 });
    const caseNumberGroup = page.getByRole('group', { name: /case or reference number/i });
    await caseNumberGroup.waitFor();
    const reviewText = await caseNumberGroup.innerText();
    if (!/FICT-0001/.test(reviewText)) {
      throw new Error(`extracted synthetic case number was not shown in the review: ${reviewText.slice(0, 500)}`);
    }

    // Manual assertion create â†’ edit â†’ confirm against the real backend.
    await page.getByText(/type the details yourself/i).waitFor();
    await page.getByLabel('Detail', { exact: true }).selectOption('document-type');
    await page.getByLabel(/page it is on/i).fill('1');
    await page.getByLabel(/what the document says/i).fill('Synthetic live manual assertion');
    await page.getByRole('button', { name: /save as unconfirmed/i }).click();
    await page.getByText(/not confirmed/i).waitFor();
    await page.getByRole('button', { name: /edit type of document/i }).click();
    const editForm = page.getByRole('form', { name: /edit type of document/i });
    await editForm.getByLabel(/what the document says/i).fill('Synthetic live manual assertion edited');
    await editForm.getByRole('button', { name: /save changes/i }).click();
    await page.getByText(/Synthetic live manual assertion edited/).waitFor();
    await page.getByRole('button', { name: /confirm type of document/i }).click();
    await page.getByText(/provided by you/i).waitFor();
    const hadManualEntry = (await page.getByRole('region', { name: /type the details yourself/i }).count()) === 1;
    const confirmedManualAssertion = (await page.getByText(/Synthetic live manual assertion edited/).count()) > 0;

    // Integrated demonstration candidate: employment draft and court fallback
    // within the live dashboard, then the separate synthetic legal RAG page.
    const nav = page.getByRole('navigation', { name: 'Main' });
    await nav.getByRole('link', { name: /employment notice/i }).click();
    await page.getByRole('heading', { name: /step 1 of 5/i }).waitFor();
    await page.getByRole('button', { name: /use the fictional sample notice/i }).click();
    await page.getByRole('heading', { name: /step 3 of 5/i }).waitFor();
    await page.getByRole('button', { name: /continue to check and correct/i }).click();
    const employmentCaseNumberGroup = page.getByRole('group', { name: /case or reference number/i });
    await employmentCaseNumberGroup.getByRole('button', { name: /this is correct/i }).click();
    await employmentCaseNumberGroup.getByText(/you confirmed this/i).waitFor();
    await page.getByRole('button', { name: /continue to summary/i }).click();
    const draft = page.getByLabel('Draft response');
    await draft.waitFor();
    const draftText = await draft.inputValue();
    if (!/FICT-0001/.test(draftText)) throw new Error('employment draft did not use the confirmed fictional case number');
    const copyButton = page.getByRole('button', { name: /copy draft/i });
    if ((await copyButton.count()) !== 1) throw new Error('copy draft control missing');
    if (!(await copyButton.isDisabled())) throw new Error('draft copy was not approval-gated');
    await page.getByRole('checkbox', { name: /i have reviewed this draft/i }).check();
    if (await copyButton.isDisabled()) throw new Error('draft copy did not enable after approval');
    const draftCopyApprovalGated = true;

    await nav.getByRole('link', { name: /court records help/i }).click();
    await page.getByLabel('Name or details').fill('Rivera');
    await page.getByRole('button', { name: /search fictional records/i }).click();
    await page.getByText(/possible matches in this fictional data/i).waitFor();
    await page.getByLabel(/Jordan A\. Rivera.*Fictional County Court/i).check();
    await page.getByRole('button', { name: /select this candidate/i }).click();
    await page.getByRole('region', { name: /selected fictional candidate/i }).waitFor();

    await nav.getByRole('link', { name: /privacy/i }).click();
    await page.getByText(/encrypted local storage/i).waitFor();
    await page.getByRole('link', { name: /go to cases/i }).waitFor();
    if ((await page.getByText(/everything you see here stays in this browser tab/i).count()) > 0) {
      throw new Error('live privacy still claimed browser-tab-only storage');
    }

    await page.goto(`http://127.0.0.1:${WEB_PORT}/legal`);
    await page.locator('#legal-query').fill('notice copy');
    await page.locator('#legal-jurisdiction').selectOption('GA');
    await page.getByRole('button', { name: /search synthetic sources/i }).click();
    await page.locator('.legal-match').first().waitFor({ timeout: 15_000 });
    await page.locator('.legal-synthetic-badge').first().waitFor();
    const legalText = await page.locator('body').innerText();
    if (!/SYNTHETIC DEMONSTRATION SOURCE/.test(legalText)) throw new Error('legal demo lost its synthetic-source label');

    await page.goto(`http://127.0.0.1:${WEB_PORT}/myra`);
    await page.getByRole('heading', { name: /myra guidance/i }).waitFor();
    await page.getByText(/permission is off/i).waitFor();
    await page.getByRole('button', { name: /allow myra to use confirmed details/i }).click();
    await page.getByText(/permission is on/i).waitFor();
    await page.getByLabel(/your question/i).fill('notice copy');
    await page.getByRole('button', { name: /^send$/i }).click();
    const myraLog = page.getByRole('log', { name: /conversation with myra/i });
    await myraLog.getByText(/supported synthetic legal information/i).waitFor({ timeout: 15_000 });
    const myraText = await myraLog.innerText();
    if (!/SYNTHETIC DEMONSTRATION SOURCE/.test(myraText)) throw new Error('Myra guidance lost synthetic citation labels');
    await page.getByRole('button', { name: /revoke permission/i }).click();
    await page.getByText(/permission is off/i).waitFor();
    await page.getByText(/conversation was cleared from the page/i).waitFor();
    await page.getByRole('link', { name: /open the separate bounded mira prototype/i }).waitFor();
    const myraTextAfterRevoke = await page.locator('body').innerText();
    if (/supported synthetic legal information/i.test(myraTextAfterRevoke)) {
      throw new Error('Myra conversation was not cleared after revoke');
    }

    const body = await page.locator('body').innerText();
    Object.assign(result, {
      ok: true,
      warningSeen: warningText.length > 0,
      deletionDate,
      reviewRan: /FICT-0001/.test(reviewText),
      hadManualEntry,
      confirmedManualAssertion,
      employmentDraftReady: /FICT-0001/.test(draftText),
      employmentCopyApprovalGated: draftCopyApprovalGated,
      courtFictionalSearchReady: true,
      livePrivacyAccurate: true,
      legalSyntheticRagReady: true,
      myraConsentGuidanceReady: true,
      myraRevokeReady: true,
      latestResponses,
      extractionResponses,
      consoleMessages,
      pageErrors,
      serverLog,
    });
  } finally {
    if (browser !== undefined) await browser.close();
    await stopServer(child);
    vite.kill();
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
} catch (error) {
  Object.assign(result, { error: String(error), latestResponses, extractionResponses, consoleMessages, pageErrors, serverLog });
  if (page !== undefined) {
    try {
      result['body'] = (await page.locator('body').innerText()).slice(0, 2_000);
    } catch {
      // page closed
    }
  }
} finally {
  try {
    rmSync(runtimeRoot, { recursive: true, force: true });
  } catch {
    // best-effort temp cleanup
  }
  console.log(JSON.stringify(result));
  process.exitCode = result['ok'] === true ? 0 : 1;
}
