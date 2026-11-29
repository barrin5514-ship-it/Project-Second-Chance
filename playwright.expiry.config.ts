import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

// MYRA-L1 A7 F2: real-browser session expiry against a server whose idle
// lifetime is genuinely short. Kept apart from playwright.config.ts because a
// short lifetime would end the sessions of the main suite's longer tests.
// Same isolation as the main suite: a disposable runtime, never the owner's.
const isolatedRuntime = resolve(
  process.cwd(),
  'test-results',
  `e2e-runtime-expiry-${process.pid}`,
);

/** Server idle lifetime for this suite; the spec reads the same value. */
export const EXPIRY_IDLE_TTL_MS = 6_000;

export default defineConfig({
  testDir: './tests/e2e-expiry',
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  timeout: 90_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    extraHTTPHeaders: {},
  },
  // New headless Chromium: unlike the headless shell, which reports every page
  // as focused, its windows have real focus, so a visible-but-unfocused window
  // can be tested.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } }],
  webServer: [
    {
      command: 'npm run dev:api',
      url: 'http://127.0.0.1:3001/api/avatar/bootstrap',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PSC_E2E_NO_KEY: '1',
        PSC_E2E_AUTH_RELAXED: '1',
        PSC_E2E_LEGAL_FIXTURES: '1',
        // Honored only with PSC_E2E_NO_KEY and an isolated PSC_RUNTIME_DIR.
        PSC_E2E_IDLE_TTL_MS: String(EXPIRY_IDLE_TTL_MS),
        PSC_RUNTIME_DIR: isolatedRuntime,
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
