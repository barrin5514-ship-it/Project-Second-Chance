import { configDefaults, defineConfig } from 'vitest/config';
import ts from 'typescript';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * TypeScript transform for confined environments where the sandbox blocks the
 * esbuild helper process from opening pipes. `typescript.transpileModule` runs
 * in-process and performs the same per-file type erasure the test suite needs;
 * type checking remains the separate `npm run typecheck` gate.
 */
const sandboxTypeScript = {
  name: 'psc-sandbox-typescript',
  enforce: 'pre',
  transform(code, id) {
    if (!/\.(ts|tsx)$/.test(id) || id.includes('?')) return null;
    const result = ts.transpileModule(code, {
      fileName: id,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        isolatedModules: true,
        verbatimModuleSyntax: false,
        sourceMap: true,
      },
    });
    return { code: result.outputText, map: result.sourceMapText ?? null };
  },
};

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
  // The in-process TypeScript transform above replaces Vite's esbuild helper.
  esbuild: false,
  plugins: [sandboxTypeScript],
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
    // The default forks pool starts a child process with piped IPC, which a
    // confined Windows sandbox can refuse. Threads keep the same per-file
    // isolation with in-process workers. Files still run one at a time.
    pool: 'threads',
    maxWorkers: 1,
    fileParallelism: false,
    projects: [
      {
        extends: true,
        esbuild: false,
        plugins: [sandboxTypeScript],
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
        esbuild: false,
        plugins: [sandboxTypeScript],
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
        esbuild: false,
        plugins: [sandboxTypeScript],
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
