# Playwright external-server mode — verification note (2026-12-05)

## Problem

Three independent Codex browser runs printed complete results but never produced a natural exit code: the runner
stalled in its `webServer` teardown. The owner requires fresh verification with natural test-suite exits.

## Change

`playwright.config.ts` now honours `PSC_E2E_EXTERNAL_SERVER=1`, following the pattern already used by
`playwright.ui.config.ts`. In that mode `webServer` is `undefined`; the caller starts the API and web dev servers
under its own process control. Default behaviour (no environment variable) is unchanged: Playwright still starts both
servers itself. Projects, assertions, timeouts and retries are untouched.

## Evidence

- Default mode (builder): 73 passed, 0 failed, 3 skipped, natural exit 0, 2.3 minutes.
- External mode (builder, servers started separately with the isolated no-key runtime): **73 passed, 0 failed,
  3 skipped, natural summary, exit 0, 2.9 minutes — no teardown stall.**
- The three skips are project targeting only: two legal back/forward-cache tests run in the full Chromium channel
  (they passed there) and one desktop picture-in-picture companion test is skipped on the narrow project.

## Verification use

An independent verifier can start the servers itself, set `PSC_E2E_EXTERNAL_SERVER=1` and `PLAYWRIGHT_BROWSERS_PATH`,
then run `npx playwright test --config playwright.config.ts` and obtain a natural exit code. The servers must be
started with the same isolated runtime and no-key environment the config normally supplies:
`PSC_E2E_NO_KEY=1`, `PSC_E2E_AUTH_RELAXED=1`, `PSC_E2E_LEGAL_FIXTURES=1`, a disposable `PSC_RUNTIME_DIR` with matching
private data and key directories, and `PORT=3001`.
