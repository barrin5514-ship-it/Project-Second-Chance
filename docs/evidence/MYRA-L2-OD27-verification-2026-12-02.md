# Myra OD-27 verification record — Codex full regression, fixes, Claude review (2026-12-02)

Owner priority reset: Myra is the highest Dec-14 development priority. E1-S3 implementation/contract work is paused; E1-S3 remains required, not abandoned. No provider activation/spend/real data.

## Exact commits under review

- UI final: **`c03f1907907cc98c7169e4fc53fb4f6f6b7c2972`** (parent `b1309ca`), branch `feature/myra-l2-dashboard-ui`, clean.
- Server Myra: **`133b41e0449bc3968735e10bf6f2dcb812d56a99`**, branch `feature/myra-l2-persistence`.
- Prior independent Codex full-regression target: UI `0a47f33`, server `133b41e`.

## Codex full-regression result on `0a47f33` (actual)

Verdict **CHANGES_REQUIRED; OD27 not satisfied**. Environment limits were real and recorded: UI full suite and server full/API suite stalled after the Vitest RUN banner and were interrupted once without retry; Playwright/Chromium/Firefox could not launch because its verifier cache lacked the executables; `npm audit` was blocked by registry certificate validation. The verifier still independently reproduced five defects with disposable diagnostics:

- **F1** failed consent read preserves private state / pending private reply can render;
- **F2** consent revalidations can commit out of order (older true restores after newer false);
- **F3** stale session-check rejection overrides a newer successful validation (catch lacked validation-sequence check);
- **F4** pending consent revalidation crosses a session generation and restores stale ON;
- **F5** pending replies remain eligible while revocation revalidation is in progress.

## Fixes in `c03f190` (prospective RED→GREEN)

Five page tests were added first and observed failing, then the page was corrected:

- F1: null/throwing consent revalidation clears messages/draft, increments consent generation and turns permission OFF.
- F2: monotonic `consentValidationSeq`; stale consent results discarded.
- F3: validation-sequence guard added to the session-check catch path.
- F4: consent revalidation captures session generation/reference and fails closed if either changed.
- F5: external consent signal immediately increments consent generation and clears busy, invalidating in-flight replies before the async server read.

Builder verification after fixes: Myra page **22/22**, client **3/3** (25 total); full maintained UI **1312/1312**, 80 files; Playwright **28/28**; typecheck/build/publication 12/12/secrets PASS; integrated Chromium and Firefox 159.0 probes PASS with Myra consent/revoke flags and no page errors.

## Independent Claude review (actual, completed)

- Reviewer: Claude Code, model `claude-opus-5.5`, non-interactive print mode, plan/read-only permissions, no edits.
- Exact UI `c03f190`; server `133b41e` read-only via git.
- Independently ran `npx.cmd vitest run apps/web/src/myra --no-cache`: **2 files, 25/25 passed**, no stall.
- **Verdict: APPROVED** for the OD-27 Claude-review requirement on exact `c03f190`, with the low/informational follow-ups below. It did not run full suite/Playwright/build/probes/server tests and does not claim them.
- Findings:
  - **C1 (LOW)**: while a consent revalidation is pending, the page sets busy false with the old consent value; a user can submit during that window and the send includes `caseId`. Server re-checks consent per request and returns no document context after revoke, so this is not a disclosure, only UI consistency. Recommended follow-up: disable send/omit caseId while revalidation pending and/or bump consent generation again when revocation/failure completes.
  - **C2 (INFO)**: window consent event has no production dispatcher (test/fallback only); initial load makes one redundant consent request.
  - **C3 (INFO)**: a server session switch before any session check can let a consent revalidation read the new account's consent while `userRef` names the old user; server per-owner authorization prevents cross-account data; focus/interval checks correct it later.
- Missing coverage noted: send-during-consent-revalidation (C1), real multi-tab BroadcastChannel delivery, browsers without BroadcastChannel.
- No claim of full Codex regression, owner approval, merge or production security.

## Fresh full independent Codex regression

A fresh full Codex regression on exact `c03f190` + server `133b41e` was attempted using the installed Playwright browser cache (`ms-playwright`; no installation) to address the prior environment blocker.

### Actual final attempt (BLOCKED; OD-27 still unsatisfied)

- UI full maintained suite (exact snapshot): **1312/1312 passed, 80 files**, one run, 439.8 s.
- Myra targeted: **25/25 passed**, 15.8 s.
- Myra diagnostic scenarios for F1–F5: **5/5 expected safe observations**.
- Typecheck, build, publication safety 12/12, secrets 7/7 PASS.
- **Chromium 159.0 integrated probe PASS**: Myra consent/revoke flags true, no page errors.
- Dashboard Playwright: all **28 cases reported passing**, but the runner **stalled during teardown** and was interrupted; aggregate exit was non-zero, so no dashboard PASS is claimed.
- **Firefox 159.0 integrated probe BLOCKED**: `browserContext.newPage` target crashed with tab-subprocess/framebuffer errors; application flow never started. This is a verifier/browser-environment failure, not an application failure claim.
- Server full maintained and API suites: both **stalled after the Vitest banner** in the exact-archive environment and were interrupted; no completed totals. An earlier attempt executed API **898/899** with the single failure caused by the disposable directory name not ending in `ProjectSecondChance`; configuration diagnostic **8/8** passed once renamed. Server Myra targeted **15/15** and typecheck PASS.
- Ports 3001/5173/5183 free after cleanup; no application edits/installs/provider/spend/push.

**Conclusion:** the F1–F5 fixes are supported by independent source inspection, exact-snapshot UI full-suite pass and Myra tests; Claude approved exact `c03f190`. **OD-27's required full independent Codex regression remains UNSATISFIED** due to verifier environment blockers (Firefox crash, Playwright/API teardown or Vitest stalls), not due to a new reproduced Myra finding. Remaining verification work is environment stabilization and a fresh full pass, not a new Myra architecture change. C1 remains LOW and unclosed.

No push/merge/deploy/provider/spend/real records occurred. R13/R18/R19/publication/accessibility/security/owner gates remain OPEN. Frozen `e6a4316` and rehearsal backend `4c60089`/UI `4843b34` preserved.


## Additional Codex browser gate after environment flags (2026-12-02)

Using the verifier clone-local browser cache plus `MOZ_DISABLE_CONTENT_SANDBOX=1`, `MOZ_DISABLE_GMP_SANDBOX=1`, `MOZ_DISABLE_GPU_SANDBOX=1`, `MOZ_CRASHREPORTER_DISABLE=1`, `MOZ_HEADLESS=1`, `LIBGL_ALWAYS_SOFTWARE=1`:

- **Chromium 159.0 integrated probe PASS**: Myra consent/revoke/guidance flags true, no page errors.
- **Firefox 159.0 integrated probe PASS**: same flags true, no page errors. This resolves the prior Firefox target-crash as a verifier environment issue, not an application defect.
- Myra targeted **25/25**; server Myra **15/15**; typecheck PASS; exact server files matched.
- Dashboard Playwright: **all 28 cases reported passing**, but the runner again stalled during teardown and was interrupted; aggregate exit was non-zero. No dashboard PASS is claimed.
- Ports 3001/5173/5183 free after cleanup.

**OD-27 status:** the browser probes and targeted suites now have fresh independent PASS evidence, but the required full independent regression still lacks a clean dashboard runner exit 0 and full server/API execution. **OD-27 remains unsatisfied**; C1 remains LOW/unclosed. No application source changed in this verification. The environment workaround is documented so a future verifier can reproduce the browser passes without installing anything.

## Independent Codex dashboard-harness PASS (2026-12-02)

A final independent Codex run resolved the dashboard teardown blocker with a verification-only harness: the committed Playwright UI config's managed webServer teardown was what stalled. Using an externally started Vite (`npx vite --port 5183 --strictPort`) plus a scratch config with the same testDir/baseURL/projects but no `webServer`:

- **Dashboard Playwright 28/28 passed, exit 0**, wrapper exit 0; ports free afterward.
- **Chromium 159.0 integrated probe PASS** and **Firefox 159.0 integrated probe PASS**, both with Myra consent/guidance/revoke flags true and no page errors, using the documented clone-local cache + MOZ/software-render flags.
- Independent Myra targeted **25/25**; server Myra **15/15**; UI and server typecheck PASS.
- Prior independent UI full maintained **1312/1312** on exact `c03f190` is carried; it was not rerun in this final dashboard gate.
- Exact server archive files compared byte-for-byte with zero mismatches; no application/test edits, installs, provider/spend, push or real data.

**OD-27 UI/browser scope: SATISFIED** by fresh independent Codex evidence on exact UI `c03f190` + server `133b41e`. Server full maintained/API execution remains outstanding: a sharded attempt stalled after the Vitest banner before any test count, and earlier full attempts also stalled under the verifier environment. The server Myra subset is independently 15/15 and typecheck passes, but a full server/API regression PASS is not claimed. **OD-27 overall remains UNSATISFIED** until the owner decides whether the UI/browser full regression plus server targeted evidence is sufficient or a clean server full/API run is mandatory. C1 remains LOW/unclosed.

No application source changed in this verification. All security/owner/publication gates remain OPEN.

## Final independent Codex server regression PASS — OD-27 conditions satisfied (2026-12-02)

Codex independently verified exact server **`133b41e0449bc3968735e10bf6f2dcb812d56a99`** in a clean isolated clone named `ProjectSecondChance` (no archive/junction, preinstalled dependencies, no installs/edits):

- Full maintained suite: **1133/1133 passed**, 76 files, exit 0, 363.5 s.
- API suite: **899/899 passed**, 56 files, exit 0, 279.8 s (API tests overlap the full suite; counts are not additive).
- Typecheck, build, publication safety, publication tests **12/12**, and secret verification PASS.
- Nonfatal warnings only: Node localStorage unavailable without `--localstorage-file`; build chunk >500 kB.

Combined with the earlier exact-commit independent evidence:
- Claude review of exact UI `c03f190` + server `133b41e`: **APPROVED** (targeted Myra 25/25; low C1; C2/C3 informational).
- Independent Codex UI full maintained: **1312/1312**, exact UI `c03f190`.
- Independent Codex dashboard harness: **28/28, exit 0**, exact UI.
- Independent Codex Chromium and Firefox integrated Myra probes: **both PASS** (consent/guidance/revoke flags true, no page errors).
- Independent Myra targeted **25/25**; server Myra **15/15**.

**OD-27 verification conditions are SATISFIED:** the initial TDD deviation is permanently documented and not retroactively claimed; independent Claude review and full independent Codex regression are complete; the required cross-tab/in-flight/initial-load/out-of-order gaps were closed with prospective RED tests. **C1 remains LOW/unclosed** as a UI consistency follow-up (server re-checks consent; no disclosure). This is not owner acceptance, merge, security certification or publication approval. R13/R18/R19/publication-history/accessibility/WebKit/security/owner gates remain OPEN. No provider activation/spend/real records/push/merge/deployment occurred.
