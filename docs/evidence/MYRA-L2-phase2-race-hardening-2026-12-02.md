# Myra phase-2 race hardening (2026-12-02)

Owner authority: OD-27 conditional TDD acceptance and required race closure. **No provider activation/spend.** This record is builder evidence only; independent full Codex regression and Claude review are still required.

## Closed race gaps

Prospective RED tests were added before implementation; all three initially failed.

1. **Cross-tab consent revocation / in-flight guidance.** Added a data-free BroadcastChannel consent signal (`myraConsentSignal.ts`) with a tab source id so the sender does not process its own event. On an external grant/revoke event the receiving page re-reads consent; a revocation clears messages, draft and pending state, increments consent/session generations and prevents delayed replies from rendering. Test: deferred guidance reply + external revoke event + release → no canary, permission OFF.
2. **Initial-load session/account changes.** The initial multi-request load now revalidates the account and `X-PSC-Session-Ref` after cases/consent/session fetch, then re-reads consent before committing UI state. A different account → signed-out with no loaded data; same user but different session reference during initial load → fail-closed error screen with no case/permission state. Test: account changes while `listCases` is pending; no stale case/permission rendered.
3. **Out-of-order session revalidation.** Each focus/session check gets a monotonically increasing validation sequence; results older than the latest check are discarded, so a slow stale null/different-account result cannot clear or overwrite a newer valid result. Test: two focus checks, newest resolves valid, oldest resolves null; page remains verified/ready.
4. Existing in-flight consent/session protections remain: generation guards for revoke/session changes/stale grants; busy/draft cleanup; no `caseId` without verified session and consent.

## Verification (builder)

- Myra page **17/17**, client **3/3**; shared consent signal exercised through page tests.
- Full maintained UI **1307/1307**, 80 files; Playwright **28/28**; typecheck/build/publication 12/12/secrets PASS.
- Integrated Chromium and Firefox 159.0 probes PASS with Myra consent/revoke flags and no page errors.
- No provider/network path; no live Nuance activation; no spend.

## Still required before OD-27 is satisfied

- **Independent Claude review** of this race hardening (not run/claimed).
- **Full independent Codex regression** on the final exact UI + server commits (not yet run; builder counts above are not independent).
- Remaining independent-review-noted interleavings not covered by this increment: overlapping recovery of a pending grant/revalidation in exotic timing; cross-tab consent grant (not just revocation); browser-level BroadcastChannel delivery is exercised through the same signal abstraction but real multi-tab behavior still warrants independent browser verification.
- R18/R19, accessibility/WebKit, publication-history and owner acceptance/merge/security certification remain OPEN. Frozen `e6a4316` and rehearsal candidate backend `4c60089`/UI `4843b34` preserved.
