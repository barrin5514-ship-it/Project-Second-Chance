# CP-P10 UI/frontend integration — progress and verification state (2026-12-01)

Status: UI-lane progress record for task-10 item 6. **CP-P10 is not complete.** Codex exact-commit verification of the final UI commit is **BLOCKED by Codex workspace credit exhaustion**; Claude failover review is APPROVED but does not replace Codex verification. No owner acceptance, merge or gate closure.

## UI commits

| Commit | Contents |
|---|---|
| `24c09a0` | CP-P10 integration foundation: verified Option B upgrade shape (`oldExtractorVersions`, `newExtractorVersion`, `reviewLoss`, `deletionAt`, `deletionAtIso`), persistent non-dismissible warning with destructive acknowledgement, ack route/body, manual-assertion API client (create/list/update) and `ManualEntry` UI, plan wording no longer claims manual entry pending. Claude UI-lane build; coordinator full 1209/1209. |
| `84be477` | UI-R1 fix: acknowledgement confirmed but latest refresh failed yields `acknowledged-unrefreshed` truthful copy, not “nothing was changed”; tests + full suite 1241/1241 (one unrelated server flake recorded then clean rerun). |
| `28f78ef` | UI-R2 fix: session validation on exceptional request paths (fetch rejection/abort/body-read/oversized/unparseable) returns stale-session and drops the previous warning; full 1250/1250. |
| `40f465d` | UI-R3 fix: mutations bind the initiating session before awaiting CSRF; CSRF rejection after sign-out/account switch/sessionRef change returns stale-session, sends no mutation, and drops the previous warning/retry; client + dashboard regressions; coordinator full maintained **1252/1252**, typecheck/build/publication/secrets PASS. |

## Verification history

- Codex exact-commit verification of `24c09a0`: full suite failed under the known unrelated server flake (1208/1209) and returned UI P2 findings (ack-failure copy, non-success session bypass, path-like version acceptance, non-action-specific manual response validation); fixed in `9bea249`/`84be477`/`28f78ef`.
- Codex exact-commit verification of `9bea249`: **full 1238/1238 PASS**, but returned UI-R1/UI-R2 P2 findings (ack success + refresh failure false copy; network exceptions bypass session validation); fixed.
- Codex exact-commit verification of `28f78ef`: **full 1250/1250 PASS**, but found UI-R3 (CSRF rejection bypassed session validation and retained the previous warning); fixed in `40f465d`.
- Codex exact-commit verification of `40f465d`: **BLOCKED — workspace out of credits** (`Your workspace is out of credits…`). No Codex count/verdict exists for this final commit; the Codex verification gate remains outstanding.
- **Claude failover review of `40f465d` (owner-authorized failover, not Codex): APPROVED** — UI-R3 closed by code inspection, UI-R1/R2 remain closed; targeted dashboard suites **253/253**, typecheck PASS (read-only, existing worktree). Informational residual observations: narrow ack→latest session-switch gap, manual-entry stale-session copy/clear gap, and a stricter pre-CSRF unauthenticated return not described in the commit message. Codex verification is explicitly not replaced.

## Delivered behavior (UI-only/injected doubles)

- Persistent, non-dismissible retention warning with old generation(s), real `reviewLoss`, exact UTC deletion date/time, irreversible destructive acknowledgement, no consent inference, outdated values never shown.
- Extract `409 upgrade-acknowledgement-required` maps to a validated warning; ack POSTs exactly `{}` with CSRF to `.../extractions/invalidation/ack` and re-reads latest; failure/staleness handling does not retain a prior session's warning.
- Manual-entry UI for eligible ready/unsupported/error documents: closed field/page/value validation, pending detail not used in the action plan, confirm/discard/revoke, “Provided by you — not independently verified”, no PII/plaintext logging.
- Strict API client mapping: closed failure set, account/session/case/document checks, strict reader-version grammar, action-specific manual mutation response validation, synthetic-only labels.

## Remaining CP-P10 limits / blockers

1. **Codex exact-commit verification of `40f465d` blocked by credits**; owner must refill Codex credits or explicitly authorize Claude failover as the independent-verification standard for CP-P10 (Claude review alone is not Codex verification).
2. No real-backend end-to-end UI/API run; dashboard still uses injected doubles/its synthetic preview wiring; contract file absent from this branch.
3. Playwright UI E2E 27/27 is builder-reported only; not independently re-run.
4. No edit UI (client-level only); confirmed-only GET means reload hides unconfirmed server assertions; manual session-change clear/remount gap.
5. Publication-history blocker `19c3e8a:.probe-a7/out.txt` remains; owner acceptance/merge and all security/publication/integration gates remain OPEN.
6. Frozen `e6a4316` and prior dashboard evidence untouched; dashboard stability gate closed for `acd3740` separately by Codex PASS.

No push, merge, deployment, real records, owner-runtime access or provider transmission occurred. Synthetic data only.
