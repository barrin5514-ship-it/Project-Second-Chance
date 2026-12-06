# Final independent verification — 651192b — 2026-12-05

Verdict: **CHANGES_REQUIRED**. Independent tester: Codex. Owner acceptance remains pending. This is verification of the integrated candidate, not an implementation, Claude review, merge approval or production-security certification.

## Checkpoint and boundaries

The first command was `git rev-parse HEAD`: `651192b35c4ad409a3b0ca38c01fcf298d21fe1e`, matching the requested abbreviated hash. The repository is detached, initially clean, and was used in place without an overlay. Parent: `e6c8ac4a835176dab4f346d29d461a36188abf68`. Final tracked diff remained empty and HEAD unchanged. No checkout, switch, commit, staging, Git write, push, merge, deployment or migration occurred. Application code, tests, configuration, packages and the existing browser cache were not edited. Required commands ran once each, sequentially, without retries. Only this report and its companion checks file were added; commands produced their normal ignored build/test artifacts. Temporary capture/normalization files are in OS temp.

Dependency inventory: committed `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `tests/setup.ts`; application sources/assets in `apps/server` and `apps/web`; unit tests and fixtures colocated there; browser tests in `tests/e2e`; publication scanner; `.gitignore`. Specific disclosure dependencies: `tests/e2e/foundation.spec.ts`, `apps/web/src/foundation/FoundationLanding.tsx` and `foundation.css`. Installed dependencies and the existing ignored browser binaries were reused without installation. Windows; Node 26.13.0; npm 11.20.0; TypeScript 5.7.2; Vitest 4.1.12; Vite 6.4.6; Playwright 1.65.1.

## Required execution results

| Command | Observed result | Natural exit |
| --- | --- | --- |
| `npm.cmd run typecheck` | Passed | 0 |
| `npx.cmd vitest run --no-cache --reporter=verbose` | 1,784 passed, 1 failed, 0 skipped; 125 files passed, 1 failed (126 files / 1,785 tests); 515.13 seconds | 1 |
| `npm.cmd run build` | Passed; 140 modules transformed | 0 |
| `node scripts/check-publication-safety.mjs` | No findings | 0 |
| `npx.cmd playwright test --config playwright.config.ts` | All 76 case results emitted: 73 passed, 0 failed, 3 skipped; runner remains active after cases | **Unavailable; no natural exit observed** |

Exact publication output: `publication-safety: no prohibited content found in tracked/untracked working files.` The browser cache is ignored (`git check-ignore .pw-browsers` returns `.pw-browsers`). The scanner ran before these new evidence artifacts were written; it was not rerun. This is a current-working-files result, not a history-publication clearance.

Unit blocker: `apps/server/src/private/extractionNativeIndependent.test.ts:84`, test **independent native containment > launcher death creation-return leaves no orphan and never inherits the control/job handles**. The observer returned 1 where 0 was required: `launcher handle duplication error 6`, from `native-observer.ps1:117`. The observer failure prevents this run from certifying the creation-return membership/handle/no-orphan assertions. Other native checks passing do not replace it. Root cause is unestablished; this report does not classify it as harmless or flaky. No retry, assertion change or repair was attempted.

Warnings preserved in the checks file include React updates outside `act(...)`, Node localStorage experimental warnings, browser color-environment warnings, and Vite's mixed static/dynamic import warning for `myraConversationClient.ts`. These are distinct from the failing containment test.

## Browser results and teardown

`PLAYWRIGHT_BROWSERS_PATH=<worktree>/.pw-browsers` was set for the single requested command. Configuration used one worker, zero retries, isolated disposable test runtime, no-key mode, and no reuse of owner servers. Before execution, neither 3001 nor 5173 had a listener.

| Project | Passed | Failed | Skipped | Cases |
| --- | ---: | ---: | ---: | ---: |
| chromium | 38 | 0 | 0 | 38 |
| chromium-narrow | 35 | 0 | 3 | 38 |
| Total case results | 73 | 0 | 3 | 76 |

These totals are independently counted from emitted per-case list results, **not** a completed Playwright summary. At 23:36:54 -05:00, the command remained active, with 212 seconds elapsed since the final case output. Ports 3001/5173 had no listeners, but five known launched Node processes remained (4508, 6892, 10484, 21564, 25596). Process ancestry inspection via CIM was denied by the sandbox. No signal, kill, interruption, forced cleanup or intervention was issued. **Teardown did not demonstrably complete; natural exit and complete descendant cleanup remain uncertified.** The test process was left untouched. Tool execution session: 66719.

All three skips occur only on **chromium-narrow**, from unchanged source conditions:

1. `tests/e2e/companion.spec.ts:40`: **size, minimise and expand controls stay clickable above the expanded panel**. Line 41 skips non-`chromium` projects because this is the desktop picture-in-picture layout test. It passed on chromium; separate phone-sheet interaction tests passed on both projects.
2. `tests/e2e/legal.spec.ts:500`: **a page restored from the back/forward cache shows no earlier result or phrase**.
3. `tests/e2e/legal.spec.ts:524`: **a page restored after the browser changed to another account shows nothing from the earlier account**.

The legal tests share the line 473 skip: they launch their own full Chromium with back/forward cache enabled; one viewport project is enough. Both passed on chromium. These are intentional project-targeting skips, not failures or skipped desktop security checks. Narrow-project execution of those three behaviors remains untested; their desktop results do not certify every mobile/browser combination. The skips match the expected 73/0/3 case distribution but do not waive the unit failure, teardown gate or owner acceptance.

## Disclosure and change inspection

Compared candidate to its parent across the test suite. The only test change is the approved Option 1 replacement in `foundation.spec.ts`; no other assertion was weakened or removed in this commit. The phone test still sets **375x667**, checks the heading, locates the fictional-classroom disclosure, asserts `toBeVisible()`, asserts text matching `No real records`, calls `scrollIntoViewIfNeeded()`, asserts `toBeInViewport()`, checks the legal link's `href` is `/legal`, and asserts document horizontal overflow is false. It passed in both projects. Readability here means these visibility/text/viewport checks; contrast, typography and comprehensive accessibility are not independently certified by that assertion.

The approved footer placement is preserved in unchanged `FoundationLanding.tsx:379-398`: the disclosure remains in `footer.landing-footer`, alongside the `/legal` link and legal limits. The sole relaxed requirement is initial-viewport placement before scrolling, exactly as approved. This inspection claim is scoped to candidate-versus-parent, not a certification that no earlier historical commit altered assertions.

`git diff HEAD^ HEAD -- scripts/check-publication-safety.mjs` and `git diff HEAD -- scripts/check-publication-safety.mjs` were both empty. The scanner was not modified by the candidate or verification. `.gitignore` adds only the explanatory generated-browser comment and `.pw-browsers/` entry.

## Provider and remaining gates

Read `docs/evidence/ANAM-VERIFICATION-2026-12-05.md`. It explicitly claims **no live session started**, **0 session minutes** and **$0 spend**, after free-tier allowance could not be confirmed. It also records historical token-mint/read-only probes; no-live-session does not mean no historical provider requests. Those prior facts were not revalidated here.

This verification made **zero Anam requests**: no provider probes or live session, no credential read by the assistant. Browser server configuration sets `PSC_E2E_NO_KEY=1`; server startup disables Anam credential loading and supplies a null key. Unit gateway tests use injected fake fetch, and UI tests mock the SDK. No provider dashboard/account/billing claim is independently certified. Live persona/avatar/voice, provider-triggered tools, conversational continuity, microphone/captions and allowance remain unverified here.

All five requested execution checks were started exactly once; the browser check is incomplete at teardown. History scan, publication regression tests, supplementary browser configurations, manual visual/accessibility review, live-provider verification and fresh Claude review were not run. No new TDD claim is made. Production/privacy/security/acceptance/publication gates remain as recorded elsewhere; this report closes none automatically. No staging or publication was performed.

Capture notes: an inspection append attempt hit the active test log's exclusive lock; inspections were then captured separately. Auxiliary version probes failed on shell quoting and Windows PowerShell JSON parsing; installed package manifests subsequently supplied the listed versions. Required checks were unaffected. Captured console text is normalized from PowerShell's mixed encodings to UTF-8, with absolute workspace/user/temp prefixes redacted; warnings, failure text, counts and exits are preserved. Raw output: `CODEX-VERIFY-FINAL-651192b-2026-12-05-checks.txt`.
