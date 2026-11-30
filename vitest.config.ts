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
    projects: [
      {
        extends: true,
        test: {
          name: 'server',
          include: ['apps/server/**/*.test.ts'],
          exclude: [...configDefaults.exclude, ...NATIVE_EXTRACTION_TESTS],
          environment: 'node',
          setupFiles: [resolve(here, 'tests/setup.ts')],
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
