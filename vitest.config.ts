import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

// These files start the real PowerShell Job Object launcher and extraction
// child, which must finish inside the approved 8,000 ms wall budget. Run
// alongside ~70 other files, CPU contention alone pushed them past it
// ("wall" timeouts that pass when run alone). They run in their own group,
// after the rest of the suite and one file at a time. The budget and the
// assertions are unchanged.
const NATIVE_EXTRACTION_TESTS = [
  'apps/server/src/private/extractionContainment.test.ts',
  'apps/server/src/private/extractionEngine.test.ts',
  'apps/server/src/private/extractionNativeIndependent.test.ts',
];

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
          exclude: [...configDefaults.exclude, ...NATIVE_EXTRACTION_TESTS],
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
          name: 'server-native',
          include: NATIVE_EXTRACTION_TESTS,
          environment: 'node',
          setupFiles: [resolve(here, 'tests/setup.ts')],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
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
