# Corrective final UI verification — 2026-12-06

Verdict: **PASS for the requested corrective UI checks**, subject to the certification limits below. The previous typecheck environment issue and reduced-motion navigation defect are resolved in this run. This report supplements, and does not replace, the earlier `699dcce` CHANGES_REQUIRED evidence.

Codex independently verified HEAD `3fabc60706e72a6753a654d5b38ce9b6b55ec73f`. The first command was `git rev-parse HEAD`; its result matched the requested `3fabc60` checkpoint. Execution was on December 6 local America/New_York (December 7 UTC). HEAD was detached. This is Codex testing, not Claude review or owner acceptance.

## Commands and actual results

Each of the six required commands ran once, sequentially, with no concurrent heavyweight check. All exit codes below are actual process results.

| Check | Exit | Result |
| --- | --- | --- |
| `npm.cmd run typecheck` | 0 | No TypeScript diagnostics. |
| `npx.cmd vitest run --no-cache --reporter=verbose` | 0 | **1,940 passed, 0 failed; 142 files passed**; 554.43 seconds. No timeout and no file rerun. |
| `npm.cmd run build` | 0 | Vite 6.4.6; 150 modules transformed. Mixed static/dynamic import and greater-than-500-kB chunk warnings remain. |
| `node scripts/check-publication-safety.mjs` | 0 | No prohibited content in current tracked/untracked working files at execution. |
| `npx.cmd playwright test --config playwright.config.ts` | 0 | **80 passed, 4 skipped, 0 failed**; 2.5 minutes; natural exit. |
| `node scripts/axe-audit.mjs` | 0 | **0 violating nodes across all 12 combinations**. Each result has an empty violations array. |

Browser commands used `PLAYWRIGHT_BROWSERS_PATH=<worktree>/.pw-browsers`; the Playwright suite also used `PSC_E2E_EXTERNAL_SERVER=1`. The supplied web/API servers were neither started nor stopped. Axe covered `/`, `/dashboard`, `/legal`, `/account`, `/myra`, `/dashboard/privacy`, each at widths 1440 and 375. Its default exit status alone does not enforce zero violations; the actual results were inspected.

**Skip-count reconciliation:** the requested estimate was 80 passed/3 skipped. The actual checkpoint contains 84 project cases and yields 80 passed/4 skipped. On chromium-narrow, the two desktop-only companion tests skip (including the newly added immediate-motion regression), as do the two back/forward-cache restoration tests that launch their own desktop Chromium. Their desktop counterparts passed. No skip or assertion was changed by Codex.

Additional publication scanner regression check: `npm.cmd run test:publication`, exit **0**, **12 passed, 0 failed**. The full current-file scan preceded creation of these reports. A separate direct call to the scanner's exported `scanText` and `prohibitedPath` functions checked these two new evidence files afterward; see the command ledger. No history scan or publication authorization is claimed.

## Reduced-motion reproduction and mutation sensitivity

The independent browser probe used desktop Chromium at 1440 × 900, a fresh context, and a wrapper around native `Element.animate` that records companion calls and delegates to the original method. It retained the original host and panel DOM references. Same-origin temporary anchors used the existing shell navigation handler; no application files were edited.

1. With normal motion, dashboard → legal produced one **300 ms** companion animation, and legal → dashboard produced a second. The same host/panel remained, with docked/expanded → PiP/minimised → docked/expanded states. This positive control establishes that the instrumentation detects the transition.
2. On the settled dashboard, `page.emulateMedia({ reducedMotion: 'reduce' })` was followed immediately by the navigation evaluation, with no settling delay. Synchronous `matchMedia` was **true**. Throughout the next **400 ms**, there were **0 native companion animation calls and 0 active animations**. The path became `/legal` and the host identity stayed unchanged. Returning to the dashboard under reduced motion also produced no calls.
3. The committed deterministic test `reads the current reduced-motion preference even before the change re-renders` passed in the full suite. It flips the mutable media preference without delivering a change event.
4. A separate in-memory Vite transform replaced only `reducedMotion || (mediaQuery(REDUCED_MOTION_QUERY)?.matches ?? false)` with `reducedMotion`. The existing test and source files on disk were untouched. With exactly **one confirmed transform**, that test **failed**, exit **1** (1 failed, 10 filtered/skipped), at its unchanged no-animation assertion: the spy received exactly **one call with duration 300**. The mutation therefore restores the specific defect and is detected by the new unit test. This is independent mutation evidence, not a claim to have witnessed the builder's original TDD sequence.

The first mutation harness attempt inherited project settings without applying its transform. Its explicit transform-count guard returned **2**; its passing test was not counted as mutation evidence. The corrected harness used programmatic jsdom settings, the same setup file and React plugin, and applied the transform successfully. The first browser probe stopped with exit **1** because its Spanish selector matched two language buttons; selecting the first existing button corrected the probe, which then completed with exit **0**. Neither preliminary probe failure is an application finding; both logs are preserved.

## Other requested rechecks

- Exactly **one Myra companion host** on every sampled page/state; same host and panel throughout navigation and restore. No Small/Medium/Large controls or “Your choice” banner. The maintained final UI tests also cover removed prompts, size persistence and single companion presence.
- English dashboard heading “Welcome back”; Spanish heading “Le damos la bienvenida de nuevo”; switching back restored `html.lang=en`. Consent remained **unchecked** and Start **disabled** in both languages and every sampled state. No live session was started.
- The independent probe recorded **0 bootstrap/token requests and 0 attempted external HTTP origins**. Its routing would abort either category. This count applies to that probe, not all mocked/local API traffic in the maintained suites. No live-provider behavior is certified.
- `git diff --exit-code HEAD` returned **0** before report creation: no tracked source, test, configuration, lockfile or server changes. The corrective commit itself changes only `MyraCompanionHost.tsx`, `finalUiDirective.test.tsx` and `tests/e2e/companion.spec.ts`; existing assertions are not weakened. Existing unrelated untracked evidence/design work was preserved.

## Dependency inventory and evidence

Implementation: committed `apps/web/src/myra/MyraCompanionHost.tsx` and its existing shell, companion, dashboard, i18n and panel imports. Regression tests: committed `apps/web/src/shell/finalUiDirective.test.tsx`, `tests/e2e/companion.spec.ts`, plus the maintained full-suite tests. Harness/dependencies: committed `package.json`, `package-lock.json`, `vitest.config.ts`, `playwright.config.ts`, `tests/setup.ts`, `scripts/axe-audit.mjs` and publication scanner/tests. Tracked files had no overlay contributing to these results.

Both axe packages were already present; **no installation was needed or attempted**. Observed versions: Node **26.13.0**, npm **11.20.0**, TypeScript **5.7.2**, Vitest **4.1.12**, Vite **6.4.6**, Playwright **1.65.1**, axe-core **4.14.1**, @axe-core/playwright **4.14.1**. A version diagnostic initially hit a package export restriction; reading the non-secret installed package manifest resolved it. No dependency file was edited.

Raw local logs and probe tooling are ignored artifacts under `node_modules/.cache/codex-verify-3fabc60/`: `typecheck.log`, `vitest.log`, `build.log`, `publication.log`, `playwright.log`, `axe.log`, `mutation.log`, `mutation-applied.log`, `probe.log`, `probe-completed.log`, `publication-tests.log`. Previous completed browser artifacts and browser/axe logs were copied into its `prior-artifacts/` before Playwright output cleanup. The companion checks text is a command/result ledger, not a fabricated full raw transcript.

## Remaining uncertified items

- No new clean isolated checkout was created: the owner required this directory only and no Git writes. Tracked files matched the commit, but strict isolated-checkout certification and provenance of the already running servers remain unestablished.
- Four declared narrow-project skips, other browser engines, manual screen-reader/accessibility review, comprehensive visual/all-route overlap review and live-provider behavior remain uncertified. Axe is an automated sampled audit, not full accessibility certification.
- Publication-history remediation/scans, EXP-05, key custody, recovery/backups/no-resurrection, production security/readiness, provider permission, Claude follow-up and owner acceptance/merge remain separate open gates. This UI result closes no unrelated risk in `docs/planning/RISK_REGISTER.md` or the production-readiness tracker.
- No Git writes, staging, commit, push, merge, deployment, provider request, real-record processing or server lifecycle action was performed. No secrets were read. Temporary mutation/probe code existed only in the ignored tooling area; application/test/config files were unchanged.
