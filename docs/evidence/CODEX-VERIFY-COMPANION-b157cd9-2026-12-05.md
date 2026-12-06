# Independent companion correction verification

**CHANGES_REQUIRED — correction behavior verified within the synthetic scope; required browser teardown remains incomplete and the known footer/publication gates remain open.** Codex independent verification, December 5, 2026. Exact detached checkpoint: `b157cd9a555b633f3e816b1adbb901e9a986c786`.

The first command was `git rev-parse HEAD`, exit 0, matching the requested checkpoint. Initial tracked files were clean; only the pre-existing `.pw-browsers/` directory was untracked. No Git writes or application, test, configuration, package or browser-cache edits were performed. Only this report and its raw-output companion were added intentionally. Requested build/test commands generated their ordinary ignored artifacts. No environment file was read into context, provider contacted, owner runtime used, or push/merge/deployment/migration performed. This is independent Codex verification, not owner acceptance or an additional Claude review.

Raw evidence, inspection diff and temporary probe sources: [checks output](CODEX-VERIFY-COMPANION-b157cd9-2026-12-05-checks.txt). Absolute user/worktree/temp paths are redacted; PowerShell stderr wrappers and warnings are retained. Historical evidence was preserved.

## Required commands

Each of checks 1–5 ran once, sequentially, with no heavyweight overlap or suite retry. Installed environment: Node `v26.13.0`, npm `11.20.0`, Vitest `4.1.12`, Vite `6.4.6`, Playwright `1.65.1`, Anam SDK `4.30.1`. Existing dependencies and browser binaries were used without installation or independent binary hash audit.

| Check | Observed result | Exit |
|---|---|---|
| `npm.cmd run typecheck` | Passed | Natural 0 |
| `npx.cmd vitest run --no-cache --reporter=verbose` | **126 files, 1,785 tests passed**, no failed/skipped tests reported; 522.51 s | Natural 0 |
| `npm.cmd run build` | Passed, 140 modules, 1.69 s; nonfatal mixed static/dynamic import warning for `myraConversationClient.ts` | Natural 0 |
| `node scripts/check-publication-safety.mjs` | Three findings, exclusively pre-existing `.pw-browsers/` artifacts | Natural 1 |
| `npx.cmd playwright test --config playwright.config.ts` | All 76 rows finished; **71 passed, 2 failed, 3 skipped**; stalled afterward | **Natural exit unavailable**; owned-session interruption returned tool exit 1 |

The unit-suite stall is resolved **for this observed run**: verbose progress, full summary and natural exit were obtained. React `act(...)`, Node experimental localStorage and related warnings remain in the output. This run does not establish why the historical run stalled or prove every future run terminates.

Publication findings were one absolute-user-path marker in `.pw-browsers/.links/551b574392581fb17eeed220abbcdee5baaf4d31` and one generic-secret-token marker in each Chromium/headless-shell `locales/nl.pak`. No application finding was returned. These artifacts were not edited or removed. This scanner result predates the final evidence files; it is not publication approval or a Git-history scan.

## Native browser regression

`PLAYWRIGHT_BROWSERS_PATH` pointed to this worktree's existing `.pw-browsers/`. Native config used its isolated synthetic runtime and no-key provider mode.

| Project | Passed | Failed | Skipped | Total |
|---|---:|---:|---:|---:|
| chromium | 37 | 1 | 0 | 38 |
| chromium-narrow | 34 | 1 | 3 | 38 |
| Total | **71** | **2** | **3** | **76** |

All rows were parsed from saved list output; 73 cases executed. Both failures are the expected `tests/e2e/foundation.spec.ts:102` phone-footer `toBeInViewport` assertion, in the test declared at line 97, once per project. Both error contexts were inspected. **Zero status-locator ambiguities and zero hidden-form-count failures remain in this run.** The footer decision remains with the owner; its assertion was not changed or waived.

The narrow project intentionally skips the desktop-only companion case and both bfcache cases. Both bfcache cases passed in Chromium, including the account-replacement case. All four new companion cases passed in Chromium; the three applicable cases passed in narrow. Authenticated legal and private-document scenarios that were previously blocked by status ambiguity now completed successfully.

After the last row, the runner produced no final summary, no `.last-run.json`, and no natural exit despite repeated waits. Normal teardown **did not complete**. Only the owned execution session received Ctrl-C; the tool returned 1. No failure exit was invented. CIM ancestry inspection returned Access denied and was not bypassed. A later inventory showed only the same three pre-existing Node processes (15920, 23416, 23620); suite and probe Node processes were absent. The listener query returned no rows for 3001/5173/5183, but its final combined command returned 1, so that query alone is not certified port-cleanup evidence. Neither runner process cleanup nor completed test rows substitute for successful normal teardown.

## Independent targeted browser probes

Temporary scripts lived only in OS temp. Each starts Vite directly on 5183, uses Chromium, fulfills all API routes synthetically and aborts non-loopback requests. No API process or owner data is used. The ownership continuation additionally replaces the browser-delivered Anam SDK module with an explicit test double. This establishes shell ownership and lifecycle behavior under a simulated connection, not provider transport, video/audio or real billing/session state.

The first probe returned **exit 1: six successful checks, one fixture setup failure**. Its synthetic consent JSON used the wrong field, so `/myra` could not render the open-companion control; the session-ownership behavior never started. Correcting only the temporary fixture (`documentGuidance: false` plus synthetic session-reference header) allowed a continuation containing **only that previously unexecuted scenario**, which returned **exit 0: one successful check**. No CLI suite or already successful targeted check was rerun. Both probes awaited their owned Vite child exit and logged `VITE_TEARDOWN_COMPLETED`. The initial failed setup remains in raw evidence; it is not an application failure or hidden PASS.

| Required fix | Direct observations | Disposition |
|---|---|---|
| a. Desktop pointer/header | At 1280×800, unforced clicks and `elementFromPoint` succeeded for Small/Medium/Large and Minimise/Expand. Widths were **288/384/512 px**; body top minus header bottom was **0 px** at every size. | Verified at tested viewport/sizes |
| b. Mobile sheet | At 375×667, Search synthetic sources received pointer hits after `scrollIntoViewIfNeeded` and after keyboard focus from scroll-top. Widths were **375/375**, no horizontal overflow. Expanded sheet was **333.5 px**, y=333.5. Collapsed height **99.1875 px**, body padding **112 px**: covers the bar with **12.8125 px** spare; it is not pixel-equal to the measured height. | Verified unobstructed tested action; padding sufficient, not exact equality |
| c. Settled H1 | `/legal` → `/account` rendered signed-in onboarding, then settled focus remained H1 **Account** after an additional 600 ms. Window marker survived, proving no document reload. | Verified |
| d. `/myra` session owner | Start from the real shell `/myra` page: one panel, one mocked client, **one bootstrap, one mint, zero stop calls/lifecycle stops** through navigation to legal, minimise/restore and back/forward. Panel stayed `live`; same host/panel nodes. SDK module double intercepted once; external attempts zero. | Verified with mocked SDK; real transport uncertified |
| e. Persistent nodes/no remint | Separate idle probe retained actual host/panel references through legal/account navigation, minimise/restore and browser back/forward; **zero bootstrap/mint/stop requests** during these actions. Active ownership probe also retained node identity and its original one mint. | Verified within synthetic probes |
| f. Consent/fallback | Start disabled before consent; no auto-start or avatar requests from navigation/toggles. Consent alone minted nothing. Explicit Start with synthetic 503 produced **Live avatar unavailable. The text guide below remains available.** Exactly one bootstrap and one mint attempt; no external request. | Verified UI path; unit suite also covers backend no-key refusal |

For the legal→account probe, a temporary same-origin anchor was inserted into browser DOM to exercise the production delegated link handler, because this legal page has no existing account link. No source was edited. This verifies the handler/page integration, not a claim that the link exists in the product.

The maintained mobile regression also passed the account create-action checks in both projects and the scroll-to-end clearance assertion. The custom mobile measurement covers legal at 375×667; additional viewport sizes, visual review, screen readers and all possible actions are not certified.

## Test-edit integrity inspection

The four edited existing **E2E** files preserve every assertion's matcher, text/count, polarity and timeout. There are **ten scoped status queries**: auth 1, foundation 6, legal 1, private-documents 2. Each adds `getByRole('main')` before `getByRole('status')`, selecting page-owned status rather than the shell announcer. No E2E assertion was weakened or removed, including the no-form count and phone-footer assertion.

`legal.spec.ts` has two bfcache departures changed from an in-app foundation link click to `page.goto('/')`. An in-app shell transition does not create a document bfcache entry; document navigation exercises the intended path. Existing URL waits, `goBack({ waitUntil: 'commit' })`, persisted-pageshow capture, exact `{ query: '', matches: 0, claim: null }` assertions, account-B cookie replacement, cleared-state checks and subsequent successful-search assertions remain. The separate in-app history test is unchanged. Both actual Chromium bfcache tests passed; narrow skips remain explicit.

**The literal claim that all test edits are only locator scoping or bfcache navigation is false.** The commit also adds 146 lines of companion E2E coverage and changes/adds unit coverage for the corrected ownership contract. Two obsolete expectations were replaced, not retained:

- `AppShell.test.tsx`: idle shell host on `/myra` changes from `not.toBeVisible()` to `toBeVisible()`, with an added exactly-one-live-panel assertion.
- `companionPages.test.tsx`: an idle in-shell `/myra` page no longer expects its own live region to exist; it expects no page-owned live region and an open-shell callback called exactly once. Separate added coverage retains the panel-present expectation outside the shell.

The active-companion note matcher also changes from “already open” to the corrected “is open” copy while retaining the no-second-region assertion. Fixtures gain context fields. These are substantive expected-behavior corrections, not weakened safety checks. New tests cover real AccountPage focus, `/myra`-origin one-mint/no-stop continuity and direct-landing no-controls behavior. No changed existing E2E protection was dropped. TDD chronology/RED evidence is not certified by this independent verification.

## M1–M10 disposition

| Item | Current scoped disposition and limitation |
|---|---|
| M1 desktop PiP/size | **Verified correction**: pointer controls, three widths and no header/body overlap. Real animated avatar video uncertified. |
| M2 mobile unobstructed | **Verified tested controls**: legal/account regression, custom 375×667 hit tests, no overflow, sufficient collapsed padding. Exact padding/height equality and broader viewport coverage not claimed. |
| M3 Mia/Dana identity | **UNCERTIFIED**: no provider/owner identity or voice audition. Unit configuration/portrait tests passing are not provider identity proof. |
| M4 authenticated continuity | **Verified synthetic ownership** across signed-in page navigation, including `/myra` origin. Real provider continuity uncertified. |
| M5 minimise/restore | **Verified** pointer operation, same nodes/consent and mocked active session continuity. Real transcript/media continuity uncertified. |
| M6 voice-first interactions | **Partial**: full unit suite passes lifecycle, voice parsing, refusals and confirmation guards. Real microphone, spoken conversation and integrated live turns uncertified. |
| M7 accessibility/alternatives | **Verified corrections**: pointer controls, settled H1, mobile focus clearance; unit keyboard/captions checks pass. Complete WCAG/screen-reader/live-caption browser audit uncertified. |
| M8 consent/privacy/security | **Verified scoped regression**: no auto-start, consent-before-start, passing auth/legal/private maintained scenarios and unit suite. Broader security/production/privacy gates remain open. |
| M9 truthful fallback | **Verified** explicit synthetic-503 UI fallback, no substitution/auto-start; backend no-key unit tests pass. Live-provider failure behavior uncertified. |
| M10 no restart/remint | **Verified with mock**: idle zero requests, active one original mint/zero stops, one persistent panel. Provider reconnection and real transport remain uncertified. |

## Checkpoint/dependency inventory and limits

Implementation: committed `apps/web/src/account/AccountPage.tsx`; `myra/{MyraCompanionHost.tsx,MyraPage.tsx,myraCompanion.css}`; `shell/{AppShell.tsx,appRoutes.tsx,companionContext.ts}`. Source dependencies include unchanged Anam panel/client/disclosures, dashboard/local assistant, account/cases/legal/session clients, navigation, voice and shared styles, plus maintained server auth/private/legal/avatar modules exercised by regression. All came from this exact committed tree without overlay.

Changed test inventory: `apps/web/src/shell/{AppShell.test.tsx,companionPages.test.tsx}` and `tests/e2e/{auth,companion,foundation,legal,private-documents}.spec.ts`. Test dependencies: all maintained server/web Vitest tests, `tests/setup.ts`, `vitest.config.ts`, native extraction launcher/fixtures; all main `tests/e2e` files and `playwright.config.ts`. Package/config dependencies: committed manifests/lockfile, TypeScript/Vite configs, existing installed dependencies and browser artifacts. Temporary independent probe sources are reproduced in raw output. No dependency was supplied by uncommitted application/test files.

Final read-only verification before evidence creation: HEAD unchanged; `git diff --exit-code` returned 0; status only `.pw-browsers/`. After evidence creation, only the two requested evidence files should be additional untracked files. No evidence was staged or published.

Unrun checks: separate publication unit/history checks, separate UI/expiry/absolute-expiry suites and fresh installation/binary audits; they were not part of the requested one-pass commands and nothing was staged/published. Final evidence publication and reachable-history safety are not certified. Normal main Playwright teardown/natural exit remains **incomplete**, despite all test rows finishing. Existing production/security/approval gates, persona acceptance, real transport/media, broader accessibility and owner footer decision remain open.

**Overall CHANGES_REQUIRED.** The six bounded correction behaviors now have independent synthetic evidence. This does not waive the required runner-teardown failure, the two known footer assertions, browser-artifact publication findings or any owner/production gate. No application correction was attempted by this verifier.

### Final evidence-only addendum

After both evidence files were written, the scanner's exported `scanText` and `prohibitedPath` functions returned `[]` for each file, exit 0. This was an evidence-only content check, not a repeat of the requested whole-tree scan or history certification. Final HEAD remained the required checkpoint; tracked diff exit was 0, and status contained exactly the original `.pw-browsers/` plus these two requested reports.
