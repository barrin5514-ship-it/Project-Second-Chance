# CP-P10 UI — Codex UI-R4..R8 findings, RED/GREEN fixes, browser-engine evidence (2026-12-01)

Status: append-only builder correction record. Independent Codex verification of the corrected commit is requested separately; this file is not owner acceptance or a new Codex PASS.

## Codex exact-commit verification of `20c82b2` (first run after credits restored)

Codex independently verified UI commit `20c82b297f096a62bebdd87c26ed99dba53ee5bb` in a clean isolated clone:

- Full maintained suite: **1257/1257 passed**, 77 files, 410.88 s runner; typecheck/build/check:publication (12/12 publication tests)/verify:secrets PASS.
- Verdict: **CHANGES_REQUIRED** — five P2 UI findings, no security/secret/path leakage findings:
  - **UI-R4** `DashboardLivePage.tsx`: live session identity never revalidated; sign-out/CSRF 401 retained prior warning/actions/signed-in label.
  - **UI-R5** `DashboardApp.tsx`: in-flight extraction/ack result could overwrite the newly selected document.
  - **UI-R6** `DashboardLivePage.tsx`: an empty first case removed case selection; empty selected case showed permanent loading.
  - **UI-R7** `DashboardLivePage.tsx`: case-switch failures became unhandled rejections; overlapping switch requests could select an earlier case.
  - **UI-R8** `scripts/live-dashboard-browser-probe.mts`: port preflight raced the probe's own spawned servers.

## Prospective RED (written before fixes)

- `DashboardLivePage.test.tsx` new UI-R4/R6/R7 tests: **4 failed | 3 passed**, including one unhandled rejection (`/srv/private/network-detail`) from the missing case-switch catch. The focus-sign-out test failed because prior live content remained; empty-first-case test could not reach the case selector; overlapping-switch test selected the stale case; failed-switch test had no bounded alert.
- `DashboardApp.test.tsx` UI-R5 test: after correcting the fixture to resolve the action with a **loaded** synthetic result (the first fixture attempt resolved `kind:'none'` and was therefore not valid RED), the test failed: `Review what Myra found` appeared after switching to the new document. Disclosed because the invalid first attempt used the same test name before correction.
- UI-R8 is a diagnostic-script ordering defect; no automated RED test exists. It was fixed by moving both port checks before child spawn. This is recorded as a regression/script correction, not TDD behavior evidence.

## GREEN / REFACTOR

- **UI-R4:** live page revalidates the session on window `focus`, document visibility and every 60 s; null/changed identity clears selection/previous review content and enters the signed-out state; unavailable revalidation enters the bounded unavailable state.
- **UI-R5:** `ReviewView` keeps an action generation; extraction and acknowledgement completions are discarded when the active client/case/document changed, and busy state is not overwritten by stale actions.
- **UI-R6:** ready state now permits an empty document list; case selector remains available; an empty selected case renders an explicit “No documents in this case” status plus a cases link, and switching to a case with documents restores the review.
- **UI-R7:** case switching has a request-generation guard, rejection handling with closed copy (“Myra could not open that case. Your previous selection is unchanged.”) and no raw error text; only the latest switch applies.
- **UI-R8:** port preflight occurs before spawning the backend/Vite children.
- Full maintained suite: **1262/1262 passed**, 77 files, 346.28 s; typecheck/build/publication (12/12)/verify:secrets PASS.

## Real-browser DOM warning/acknowledgement + manual flow (Chromium and Firefox)

`scripts/live-dashboard-browser-probe.mts` now starts the real persistence server and Vite, creates a synthetic account/case/PDF through the UI, stages an outdated extraction generation through the real store, restarts the backend, and verifies in-browser:

- persistent upgrade warning present with deletion datetime;
- **Delete the earlier review now** acknowledgement removes the warning and leaves the clean none/review state;
- manual assertion create → edit → confirm shows the confirmed provenance label against the real backend.

Results (one engine per run, real loopback API, synthetic data only, temp runtime removed):

| Engine | Result | Warning | Deletion ISO | Manual create/edit/confirm | Page errors |
|---|---|---|---|---|---|
| Chromium (Playwright Chromium 1255) | **PASS** | yes | `2027-01-01T02:03:12.124Z` | yes | none |
| Firefox 159.0 (Playwright firefox v1572, installed from Playwright CDN during this verification) | **PASS** | yes | `2027-01-01T02:04:26.150Z` | yes | none |

Both runs observed three real `latest` 200 responses (warning, warning reread, post-ack) with `X-PSC-Session-Ref`; no provider/external transmission. Firefox was the second engine. WebKit was not installed/exercised and remains a coverage gap.

## Remaining

Fresh Codex exact-commit verification of the corrected UI commit; WebKit coverage; owner acceptance/merge/security/publication gates; publication-history blocker remains OPEN. No push, merge, deployment, real records or provider transmission.

## Dated amendment — Codex verification of `5698cd6`, UI-R9, and independent-browser setup (2026-12-01)

Codex independently verified committed UI `5698cd67688d2cbd9e874251b00b6589f1ea2639` in a clean isolated clone:

- Full maintained suite **1262/1262**, 77 files, 341.74 s, one attempt; typecheck/build/check:publication (12/12)/verify:secrets PASS; explicit strict typecheck of the excluded `.mts` probe PASS.
- Verdict **CHANGES_REQUIRED** for one P2 regression: **UI-R9** — switching documents while an extraction/acknowledgement was pending left the new selection's button permanently disabled because the selection-load effect reset `load`/flags but not `busy`, while the generation guard intentionally ignored the stale completion. Both independent behavior tests failed at `toBeEnabled()`.
- UI-R4..R8 closure confirmed by Codex; no new disclosure found. Codex could not execute the browser probes because its sandbox denied access to the host Playwright browser cache (Chromium headless-shell and Firefox executables not found); this is an environment/verification limitation, not a probe-flow result.

Prospective RED for UI-R9 (committed tests, written before the fix): extraction-superseded and acknowledgement-superseded switch tests both failed with the new selection's Run button disabled. GREEN: `ReviewView`'s selection-load effect resets `busy` for the new selection while retaining the action-generation guard against stale completions. Full maintained **1264/1264**, typecheck/build/publication (12/12)/secrets PASS. Browser builder evidence remains Chromium + Firefox PASS; fresh Codex verification including independent browser execution is requested with browsers placed inside its workspace-accessible path.