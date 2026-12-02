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

A fresh full Codex regression on exact `c03f190` + server `133b41e` was started using the installed Playwright browser cache (the installed Playwright browser cache (`ms-playwright`; no installation), no installation) to address the prior environment blocker. Its result will be appended as soon as it completes. Until that fresh exact-commit PASS, **OD-27 remains unsatisfied** and no independent full-suite/browser result is claimed. C1 is a non-blocking follow-up for the next Myra change unless the owner wants it closed first.

No push/merge/deploy/provider/spend/real records occurred. R13/R18/R19/publication/accessibility/security/owner gates remain OPEN. Frozen `e6a4316` and rehearsal backend `4c60089`/UI `4843b34` preserved.

