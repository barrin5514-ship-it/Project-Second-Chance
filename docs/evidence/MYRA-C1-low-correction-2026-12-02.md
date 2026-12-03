# Myra C1 LOW correction — owner-authorized prospective TDD (2026-12-02)

Owner authorization OD-39: accept OD-27 verification, correct C1 using the simplest safe implementation and prospective behavioral TDD, then obtain focused independent verification/regression warranted by the change. Claude Code was assigned the UI correction; no commit/push by Claude. This record is builder evidence pending independent Codex verification.

## Finding

While a cross-tab consent revalidation was pending, MyraPage cleared busy using the old consent value. A user could submit during that window and the send could include `caseId`. The server re-checks consent per request, so this was a UI consistency/safety gap rather than a data disclosure.

## TDD evidence

Claude added the focused test first and observed the intended failure:

- New test covers both outcomes: consent revoked (`false`) and consent read failed (`null`; the real client maps network/HTTP/validation failures to null).
- Test holds consent revalidation open, types a question, clicks Send and submits the form directly, and asserts no guidance call occurs before the result.
- It then resolves the check and asserts permission OFF, transcript/draft cleared, permission never returns ON, and guidance was still never called.
- RED: exit 1, 2 failed / 25 passed; failure was the guidance mock called with `caseId` while the check was pending.
- GREEN after the fix: Myra suite **27/27** (25 existing unchanged + 2 new cases), typecheck PASS.

## Minimal fix

- Added `consentPending` state plus a synchronous ref.
- External consent signal marks revalidation pending, invalidates in-flight replies and blocks Send both via the disabled button and a send() guard (covers direct form submission).
- Pending clears only for the newest validation; revocation, null/failed read, thrown read or session/reference change increments consent generation again, clears private state and keeps permission off.
- Effect cleanup clears the pending flag and ignores late completion.
- No server, session, consent API or architecture changes.

## Verification status

- Builder: targeted Myra 27/27, typecheck PASS, publication safety PASS.
- Full UI suite/Playwright/browser probes not rerun in this focused change yet.
- Independent Claude review and Codex focused verification have not yet been performed; no claim they passed.
- C1 is not yet formally closed until independent verification is recorded.

## Independent Codex verification — PASS (2026-12-02)

Exact UI `dddbadcefe7226d988fdac30ce422f6620909a2b` (parent `ac6151b`) was independently verified:

- Source behavior unchanged from `ac6151b`; diff is test-only (24 insertions/5 deletions).
- Myra suite **27/27**, focused C1 cases **2/2**, typecheck PASS.
- Verified: existing transcript is visible before revalidation; a non-empty pending draft is present; button and direct form submit cause no additional guidance call or caseId; both revoked (`false`) and failed (`null`) outcomes set permission OFF, remove the transcript, empty the textarea, never restore permission ON, and a later submit makes no request.
- Full UI **1314/1314**, dashboard **28/28** and both Chromium/Firefox probes are carried from `ac6151b` because application source/dependencies are unchanged; not rerun in the focused test-only verification.

**C1 is verified and closed** for the authorized implementation. This is not owner acceptance, merge, security certification or publication approval. No provider/spend/real data/push. R13/R18/R19/publication/accessibility/security/owner gates remain OPEN.
