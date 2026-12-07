import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

// Browser tests must never use the project's owner runtime. Auth DB/session
// secret, private keys and blobs all move together under this disposable path.
const isolatedRuntime = resolve(
  process.cwd(),
  'test-results',
  `e2e-runtime-${process.pid}`,
);

// Independent verifiers can start the API and web dev servers under their own
// process control and disable Playwright's webServer lifecycle, which has
// repeatedly failed to terminate under some Windows sandboxes and left the run
// without a natural exit code. Assertions and projects are unchanged.
const externalServer = process.env.PSC_E2E_EXTERNAL_SERVER === '1';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  // Cold Vite dev-server transforms of the SDK bundle can be slower than a
  // normal page load on a busy machine. This only allows the same assertions
  // more time; it does not retry or weaken them. Codex's independent run saw
  // one page.goto timeout while the isolated case passed.
  timeout: 60_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // The pinned SDK asks for microphone consent before it requests a token, so
    // the no-key failure path must get past media setup to reach the server's
    // honest 503. A fake device and a pre-granted permission keep this
    // deterministic without a physical microphone; no provider is contacted.
    permissions: ['microphone'],
    launchOptions: {
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
    // No real credential is ever provided to the browser.
    extraHTTPHeaders: {},
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium-narrow',
      use: { ...devices['Pixel 5'], browserName: 'chromium' },
    },
  ],
  webServer: externalServer ? undefined : [
    {
      // Starts the API with a deliberately ABSENT key so no live provider call
      // and no credit spend can occur during the automated suite.
      command: 'npm run dev:api',
      url: 'http://127.0.0.1:3001/api/avatar/bootstrap',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PSC_E2E_NO_KEY: '1',
        // The real browser suite creates a handful of accounts per project. The
        // API tests still exercise the production throttles; E2E must not become
        // order-dependent when both viewport projects run.
        PSC_E2E_AUTH_RELAXED: '1',
        // Adds fictional unsupported/conflicting/untrusted legal fixtures for
        // the browser legal workflow; honored only with PSC_E2E_NO_KEY.
        PSC_E2E_LEGAL_FIXTURES: '1',
        // Reads only the server's own fictional demonstration documents.
        PSC_EXTRACTION_ENABLED: '1',
        // Isolate auth DB/session secret, private keys and blobs together.
        PSC_RUNTIME_DIR: isolatedRuntime,
        // Explicitly neutralize inherited narrow overrides too; PSC_RUNTIME_DIR
        // alone cannot outrank an inherited PSC_PRIVATE_DATA_DIR/KEY_DIR.
        PSC_PRIVATE_DATA_DIR: resolve(isolatedRuntime, 'private'),
        PSC_PRIVATE_KEY_DIR: resolve(isolatedRuntime, 'keys'),
        PORT: '3001',
      },
    },
    {
      command: 'npm run dev:web',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
