import { defineConfig, devices } from '@playwright/test';

// UI-only dashboard browser checks. The dashboard preview uses an in-memory
// synthetic client, so this config starts the web dev server alone: no API
// process, no runtime directory, no provider key and no owner data. A
// dedicated port keeps it from colliding with the main E2E suite (5173).
const PORT = 5183;

export default defineConfig({
  testDir: './tests/e2e-ui',
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  timeout: 60_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    // Spawn Vite directly rather than through npx/shell on Windows; the shell
    // wrapper can outlive Playwright and keep the browser test process open.
    command: `node node_modules/vite/bin/vite.js --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/dashboard`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
