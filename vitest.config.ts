import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@server': resolve(here, 'apps/server/src'),
      '@web': resolve(here, 'apps/web/src'),
    },
  },
  test: {
    globals: true,
    restoreMocks: true,
    clearMocks: true,
    // Extraction e2e tests enforce real 8s wall budgets and spawn contained
    // child processes. Cross-file CPU contention made those budgets and route
    // timeouts nondeterministic under parallel workers. Run files sequentially
    // without weakening any assertion or timeout.
    maxWorkers: 1,
    fileParallelism: false,
    projects: [
      {
        extends: true,
        test: {
          name: 'server',
          include: ['apps/server/**/*.test.ts'],
          environment: 'node',
          setupFiles: [resolve(here, 'tests/setup.ts')],
          // Route and extraction tests build a full fixture: registration, an
          // encrypted upload, PDF validation and a real extraction run whose
          // engine wall budget is 8 s. That already exceeds Vitest's 5 s
          // default, so a busy machine times out before the code under test can
          // finish. This is a harness budget for the server project only. No
          // assertion, product timeout or security bound changes; the web
          // project keeps the default.
          testTimeout: 20_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'web',
          include: ['apps/web/**/*.test.ts', 'apps/web/**/*.test.tsx'],
          environment: 'jsdom',
          setupFiles: [resolve(here, 'tests/setup.ts')],
        },
      },
    ],
  },
});
