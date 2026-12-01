# Task-10 final checkpoint — CP-P10 progress, failover browser evidence, Codex-credits blocker (2026-12-01)

Status: append-only documentation/register checkpoint. It records verified state and one genuine owner-required decision (Codex credits vs failover-standard authorization). It is **not owner acceptance, merge approval, security certification or publication approval**, and it does not convert failover evidence into Codex verification. No product code changed by this record; no push, merge, deployment, real records, owner-runtime access or provider transmission occurred.

## 1. Dashboard — full-suite stability gate CLOSED for `acd3740` (Codex clean-host PASS)

- Target `acd3740c1631c8f3768361726d9c2ccb3ebf5bb4` (child of frozen `e6a4316`; test-only fixture port; blob matches engine-verified `6ede96e`; launcher/pin/production code/assertions/8,000 ms budget unchanged). Clean-host **Codex exact-commit PASS**: full maintained **1148/1148**, T-PS-6c **20/20**, typecheck/build/publication/secrets PASS (UI evidence commit `4af65f5356c0569348353f5b65969ebada3a9e83`).
- **Disposition:** dashboard full-suite stability observation **CLOSED for `acd3740`**. Historical 1147/1148 host-contention run and BLOCKED attempt preserved, not erased. Frozen `e6a4316` remains the owner-conditional accepted UI checkpoint; **its own full-suite gate remains OPEN** (exact bytes lack the fixture fix), so integration/full-suite evidence uses `acd3740`.
- Attribution: Codex independent exact-commit verification — not owner acceptance/merge.

## 2. CP-P9 manual assertions — verified (Claude APPROVED + Codex PASS)

- Final implementation `57e74271d847085bf5f43ff3782970aa6fb6556e` (parent `5167a33`). Claude final review **APPROVED** (targeted 16/16, routes/config 73/73, typecheck); Codex exact-commit **PASS** (full **1113/1113**, API **879/879**, N1 resolved via 50 probe assertions, typecheck/build/publication/secrets PASS). Evidence `91a0794d748e11c8758e82941e107bd3ac05ea9c` (`docs/evidence/MYRA-L2-CP-P9-final-verification-2026-12-01.md`).
- Scope: encrypted manual assertions/pending-confirmed-revoked/revision CAS/caps/context labelling/deletion cascade; schema v3 forward migration from valid pre-P9 v2; manual endpoint availability independent of extraction activation. Low findings L1–L3/A17 and possible structural-metadata owner confirmation (I1) remain recorded.
- **Implementation-checkpoint verification only** — not owner acceptance, merge, security or publication approval.

## 3. OD-9 single-process lock — implementation note

- Evidence `docs/evidence/MYRA-L2-OD9-lock-implementation-2026-12-01.md` in `f9b031f` (parent `91f2f36`): SQLite transactional lock file at `<dataDir>/extraction.lock.sqlite` (one owner row, `BEGIN IMMEDIATE` atomic stale recovery, never silently deletes a live lock); acquired before private-store construction/reconciliation, released after shutdown reconciliation; PID-reuse fail-closed limitation recorded.
- **Assessment:** no owner amendment required for the security intent or location; an amendment would be needed only if the owner intended the "lock file" wording to mandate the plain-file **format** specifically. No gate weakened; implementation behind default-off extraction flag.

## 4. Spawned-server/HTTP race coverage — `8242881` + `b1b4f5e` (builder tests only)

- `824288114f4c2226abb425ff9c75a7294aa9b174` (parent `91a0794`): spawned `main.ts` lock-held fail-closed/normal readiness; HTTP multi-generation/expiry acknowledgement tests.
- `b1b4f5ec25b56efc7569be094e7e0831d17db8c9` (parent `02fd0f0`; current persistence tip): adds spawned **unsupported-schema / migration-failure** case — real `main.ts` with an isolated runtime whose extraction schema marker is advanced to an unsupported version: `/api/health` 200 and `/api/ready` 200 (private storage live), extraction capability mounted through the authenticated degraded router (unauthenticated request → 401, not 404), server does not crash, extraction fails closed/disclosed.
- Builder gates after the addition: full maintained **1118/1118**, API **884/884**, typecheck/build/audits/publication/secrets PASS (builder-only figures).
- **Attribution/limits:** these are builder tests; **no independent verification of the test-only additions is claimed**. Not covered: successful reconciliation retry after a spawned fault, shutdown lock-release ordering under Windows SIGTERM, extraction-enabled spawned workflow. Full T-U/HTTP race matrix remains partial.

## 5. CP-P10 UI/frontend integration — progress, Claude failover evidence, Codex-credits blocker

- **UI commits:** `24c09a0` (CP-P10 integration foundation: Option B persistent warning/destructive acknowledgement, verified upgrade shape, manual-assertion API client + ManualEntry UI; coordinator full 1209/1209) → `84be477` (UI-R1 acknowledged-then-refresh-failure truthful state; 1241/1241) → `28f78ef` (UI-R2 session validation on exceptional request paths; 1250/1250) → `40f465d` (UI-R3 CSRF-rejection session validation; coordinator full maintained **1252/1252**, typecheck/build/publication/secrets PASS).
- **Builder Playwright:** 27/27 (builder-reported only, not independently re-run by the builder lane).
- **Claude failover review of `40f465d`: APPROVED** (owner-authorized failover; not Codex) — UI-R3 closed by inspection; UI-R1/R2 remain closed; targeted dashboard suites **253/253**, typecheck PASS; informational residual observations (narrow ack→latest session-switch gap, manual-entry stale-session copy/clear gap, stricter pre-CSRF unauthenticated return not in commit message).
- **Fresh Claude failover exact-commit Playwright verification:** isolated clone at `40f465d`, copied dependencies; `npm run test:e2e:ui` (Chromium, workers 1, retries 0) **27/27 passed, 0 failed/skipped/flaky, exit 0, 34.1 s reported (36 s wall), one run, no retry-to-pass**; clean clone before/after, Vite port cleaned, no source edits. UI evidence commit `eba09dc0e62ee9802827b81c5359ab2cb4e8ebfd` (parent `8c7abdb`; `docs/evidence/MYRA-L2-CP-P10-ui-integration-progress-2026-12-01.md`).
- **This is FAILOVER browser evidence, not Codex verification.** Chromium only; synthetic in-memory client (no real server/auth/CSRF/session paths); dependency integrity not re-audited; no code review by that invocation.
- **BLOCKER — Codex workspace out of credits:** final exact-commit Codex verification of UI `40f465d` is BLOCKED/outstanding. Independently reproduced at this checkpoint: `codex exec` exit 1 with `{"type":"error","message":"Your workspace is out of credits. Ask your workspace owner to refill in order to continue."}`. Codex login works; execution fails; **no Codex count/verdict exists for the final UI commit; CP-P10 is not checkpoint-verified.**
- **Owner decision required:** (A) refill Codex workspace credits and run the exact-commit Codex verification, **or** (B) explicitly authorize Claude failover as the independent-verification standard for CP-P10/final UI. Claude failover review/browser evidence does not replace Codex verification and is not owner acceptance.

## 6. Remaining CP-P10 work and open gates

- **CP-P10 remaining:** real-backend UI/API end-to-end wiring (dashboard main still uses its synthetic preview wiring); independent browser coverage beyond Chromium; edit UI; confirmed-only reload/manual session-change cleanup; contract file absent from the UI branch.
- **Publication history remains BLOCKED** by the pre-existing reachable `19c3e8a` / `.probe-a7/out.txt` session-cookie finding; target commits have zero findings; no history rewrite/push authorized.
- **Owner acceptance/merge**, security, publication, integration and exact-commit Codex gates remain OPEN. R13/R12/R14/R16/R18/R19 remain OPEN/residual. Frozen `e6a4316` and prior dashboard evidence untouched.
- No push, merge, deployment, real-records processing, owner-runtime access or provider transmission; synthetic data only.

## 7. Evidence citations and attribution summary

| Area | Commit/evidence | Attribution |
|---|---|---|
| Dashboard clean-host gate closure | `acd3740`; UI evidence `4af65f5` | Codex exact-commit PASS (not owner acceptance) |
| CP-P9 manual assertions | implementation `57e7427`; evidence `91a0794` | Claude final APPROVED + Codex exact-commit PASS |
| OD-9 lock note | evidence in `f9b031f` | builder implementation note; assessment only |
| Spawned/HTTP race coverage | `8242881`, `b1b4f5e` | builder tests only; no independent verification claimed |
| CP-P10 UI | `24c09a0`→`84be477`→`28f78ef`→`40f465d`; failover evidence `eba09dc` | Claude failover review APPROVED + Claude failover Playwright 27/27; **Codex verification BLOCKED (credits); no Codex verdict; CP-P10 not checkpoint-verified** |
