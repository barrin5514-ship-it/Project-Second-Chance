# Task-10 checkpoint — dashboard gate closure, CP-P9 verification, spawned/race coverage, OD-9 assessment (2026-12-01)

Status: append-only documentation/register checkpoint recording independently verified state and remaining gates. It records verification results attributed below; it is **not owner acceptance, merge approval, security certification or publication approval**. No product code changed by this record; no push, merge, deployment, real records, owner-runtime access or provider transmission occurred.

## 1. Dashboard full-suite stability gate — CLOSED for `acd3740` (Codex clean-host PASS)

- **Verified target:** `acd3740c1631c8f3768361726d9c2ccb3ebf5bb4` (child of frozen `e6a4316`); only `apps/server/src/private/testFixtures/containment/descendant.mjs` changed; fixture blob `ff474b0d26e1c858478174c881fbfef3fa3d9de6` matches engine-verified `6ede96e`; launcher/pin/production code/assertions/8,000 ms budget unchanged.
- **Verification:** clean isolated clone, copied dependencies/no installs/no overlays; **Codex exact-commit PASS** — full maintained suite 1148/1148 (75 files, 485.15 s vitest / 489.06 s wall, one attempt, exit 0); T-PS-6c focused 20/20 sequential after the suite; typecheck/build/publication-scan/secrets PASS; clean before/after; ignored `dist/` only.
- **Attribution:** Codex independent exact-commit verification (not owner acceptance, not merge). Historical failures preserved and not erased: earlier Codex run under heavy host contention returned 1147/1148 (`passiveSessionCheck` absolute-lifetime timeout), and a subsequent attempt was BLOCKED by host stall; builder/Claude failover runs had passed 1148/1148 but did not substitute for Codex.
- **Disposition:** the dashboard full-suite stability observation is **CLOSED for `acd3740`** on the clean-host Codex PASS. Frozen `e6a4316` remains the owner-conditional accepted UI checkpoint; its exact bytes still lack the fixture fix, so **its own full-suite gate remains OPEN** and integration/full-suite evidence should use `acd3740`.
- Evidence commit: `4af65f5356c0569348353f5b65969ebada3a9e83` (parent `d94f9f2`; `docs/evidence/MYRA-L2-dashboard-ui-codex-clean-verification-2026-12-01.md`). UI branch tip at this record: `4af65f5`.

## 2. CP-P9 manual assertions — final implementation verified (Claude APPROVED + Codex PASS)

- **Final implementation commit:** `57e74271d847085bf5f43ff3782970aa6fb6556e` (parent `5167a33`; clean tree).
- **Claude final review: APPROVED** at the exact commit — targeted manual store 16/16 (8 tests incl. N1 regression), manual routes 3/3, route/config 73/73, typecheck PASS; F1–F4 and N1 closed; low nonblocking findings recorded (L1 validation-ordering deviation only; L2 database-write rollback residual limitation; L3 A17 coverage gaps; I1 structural plaintext metadata may warrant owner confirmation).
- **Codex exact-commit verification: PASS** — full maintained 1113/1113 (72 files, 371.91 s), API 879/879 (52 files, 298.19 s), one attempt each; **N1 RESOLVED** (stale edit 409; `data_version` rollback and `payload_version` tamper fail integrity; rejected mutations leave rows/revisions unchanged; 50 independent synthetic assertions); typecheck/build/publication/secrets PASS; publication self-tests 12/12, history tests 8/8.
- **Verified scope:** encrypted manual values/labels with manual-assertion AAD; closed field/page/value validation (NFC/control/bidi/PUA/FFFD/whitespace); pending/confirmed/revoked; append-only encrypted revision history; authenticated `dataVersion`/`payloadVersion`; CAS; per-document caps; confirmed-only context entries labelled `manual-assertion`/`notIndependentlyVerified`; document/case deletion cascade; no extraction-field mutation or engine run; manual endpoints available while extraction is inactive; route-local parsing/F-11/F-06 handling; shared mutation budget. Migration v3 advances valid pre-P9 v2 databases transactionally with row preservation; older cascade-less/incomplete v2 databases still fail closed by design.
- **Status:** implementation-checkpoint verification only — **not owner acceptance, merge approval, or closure of security/publication/integration/dashboard/CP-P10 gates.**
- Evidence commit: `91a0794d748e11c8758e82941e107bd3ac05ea9c` (parent `57e7427`; `docs/evidence/MYRA-L2-CP-P9-final-verification-2026-12-01.md`).

## 3. Spawned-server fault and HTTP multi-generation/expiry race coverage (builder-only)

- **Commit:** `824288114f4c2226abb425ff9c75a7294aa9b174` (parent `91a0794`; **test-only**: `extractionRoutes.test.ts`, new `serverStartup.test.ts`, and evidence doc; no production code).
- **Spawned production-server faults:** real `main.ts` child process with isolated synthetic temp runtime, extraction flag off, free loopback port; (a) normal startup `/api/health` 200, `/api/ready` 200 `privateStorage: ready`, lock file exists at `<dataDir>/extraction.lock.sqlite`; (b) lock-held fault — live lock holder with its PID, second server remains live on `/api/health` 200 but `/api/ready` 503 `privateStorage: unavailable`, lock owner row not silently replaced; children terminated/awaited before cleanup.
- **HTTP multi-generation/expiry coverage:** one HTTP acknowledgement removes two outdated generations (warning lists both sorted, rows/notices gone); acknowledgement after the 30-day deadline returns uniform 404 and leaves zero outdated rows/notices (expiry before ack); existing route coverage includes pending-notice 409 before engine/reservation/deletion, retry-cannot-bypass, 409-over-replay, concurrent ack single winner, inactive ack, storage-error ack with Retry-After, foreign ack 404, shared mutation budget, sweep-only degradation/recovery, manual assertion lifecycle/cascade.
- **Attribution/limits:** **builder tests only; independent verification of this test-only commit is not claimed.** Full 1117/1117 and API 883/883 are builder figures; not covered: migration-failure/reconcile-failure spawned startup, SIGTERM shutdown lock-release ordering (Windows signal semantics), extraction-enabled spawned workflow; full T-U/HTTP race matrix and browser E2E remain partial/open.
- Evidence: `docs/evidence/MYRA-L2-spawned-server-race-coverage-2026-12-01.md` in the same commit.

## 4. OD-9 single-process lock — implementation note and owner-amendment assessment

- Evidence: `docs/evidence/MYRA-L2-OD9-lock-implementation-2026-12-01.md` in commit `f9b031f` (parent `91f2f36`).
- **Mechanism:** lock **file** at `<dataDir>/extraction.lock.sqlite`; one owner row `(id=1, pid, started_at)`; acquisition inside SQLite `BEGIN IMMEDIATE` gives atomic compare-and-swap stale recovery; a live owner PID is never unlinked/overwritten; acquired before private-store construction/reconciliation and released only after shutdown private reconciliation. The earlier plain JSON marker protocol had a reproduced check/unlink race and was replaced to satisfy OD-9's "concrete safe stale-lock recovery" and "never silently delete a live lock" clauses; real two-process contention now shows one winner.
- **Assessment:** OD-9 required a lock **file in `dataDir`**; the implementation remains a lock file in `dataDir`, with SQLite as the transactional format to satisfy the stale-recovery safety clause. **No owner amendment is required for the security intent or location**; an amendment would be needed only if the owner intended "lock file" to mandate the specific plain-file **format**. The note flags that interpretation and requests ratification only under that reading. No gate is weakened.
- **Recorded limitations:** PID-reuse liveness is fail-closed (a reused PID makes the lock appear held until operator resolution; the process does not guess/delete); SQLite busy/unavailable/corrupt states fail closed; the lock is not a host security/authentication control and makes no physical-erasure claim.

## 5. Remaining open gates at this checkpoint (not closed by the above)

- **Publication history remains BLOCKED** by the pre-existing reachable commit `19c3e8a` / `.probe-a7/out.txt` session-cookie finding; target commits have zero findings. No history rewrite/push authorized.
- **Owner acceptance and merge** of CP-P9/CP-P7/P8/CP-P6 and any activation remain separate; no merge/push/deploy.
- **CP-P10 / frontend integration** (UI warning, secure UI/API integration) remains in progress/open.
- **Full T-U/HTTP race matrix and browser E2E** remain partial/open; spawned coverage gaps listed in §3.
- **CP-P9 low findings (L1–L3) and A17 coverage gaps** remain recorded; I1 structural plaintext metadata may need owner confirmation if desired.
- **OD-9 owner interpretation** (plain-file format) remains an open note only if the owner intended that specific format; otherwise no amendment required.
- Exact-commit independent (Codex) verification of the new test-only commit `8242881` is not claimed; its builder figures are not independent verification.
- R13/R12/R14/R16/R18/R19, integration, security and publication gates remain OPEN; frozen `e6a4316` untouched.
