# Agent coordination record â€” 2026-12-05

Concise, reusable state for future sessions. Keep this file short; append dated amendments rather than
rewriting history.

## Roles

| Agent | Owns | Interface |
| --- | --- | --- |
| DeepSeek | Coordination, backend, integration | DSH session |
| Claude | Frontend, UI/UX, accessibility | `claude -p --output-format json --permission-mode acceptEdits --allowedTools Read,Glob,Grep,Edit,Write,Bash` |
| Codex | Independent testing, security review, verification | `codex exec --json --ephemeral -s workspace-write -` (prompt on stdin) |

Both CLIs are installed and authenticated (Claude Code 2.1.312 via claude.ai; codex-cli 0.166.0 via
ChatGPT). Pass long prompts on **stdin** with `-`; passing them as an argument splits on whitespace.

## Worktrees (one owner each â€” never two agents in the same tree)

| Path | Branch | Owner |
| --- | --- | --- |
| `<public>\PSC-L2-Persistence\ProjectSecondChance` | `feature/myra-l2-persistence` | DeepSeek |
| `<public>\PSC-L2-UI\ProjectSecondChance` | `feature/myra-l2-dashboard-ui` | shared source of truth |
| `<public>\PSC-Claude-VoiceAttribution\ProjectSecondChance` | `feature/myra-l2-voice-attribution` | Claude |
| `<public>\PSC-Verify-OptionA-243c57e\ProjectSecondChance` | detached, moved per target | Codex |

Codex verification needs a **real local `node_modules`**, not a junction outside its sandbox: Vite writes
`node_modules/.vite-temp` and fails with `EPERM` through a junction. For the browser suite, copy
`chromium_headless_shell-<rev>` into `.pw-browsers` inside the workspace, set `PLAYWRIGHT_BROWSERS_PATH`,
and run the dev server yourself with `PSC_E2E_EXTERNAL_SERVER=1` on port 5183 â€” Playwright's own
`webServer` shutdown can hang on Windows.

## Checkpoints

| Commit | Branch | Meaning | State |
| --- | --- | --- | --- |
| `4c60089` | detached | accepted baseline (backend) | protected |
| `4843b34` | detached | accepted baseline (UI) | protected |
| `e6a4316` | detached | frozen fallback | protected |
| `64f0597` | `feature/v0-s2-myra-anam-integration` | isolated Anam gateway experiment in the Documents clone | protected, do not merge |
| `243c57e` | `feature/myra-l2-dashboard-ui` | Option A: voice module restored, narration removed | superseded by `ff6d163` |
| `ff6d163` | `feature/myra-l2-voice-attribution` | browser read-aloud never attributed to Myra, no overlap | candidate, verification in progress |
| `732bc45` | `feature/myra-l2-persistence` | PDF worker lifecycle test gets its own wall-clock bound | candidate |
| `bc015e0` | `feature/myra-l2-persistence` | avatar naming corrected to Mia | candidate |

## Owner decisions in force

- Assistant **Myra**, avatar **Mia** (`e9d42cb2-cfb1-479e-ada5-2b45150d024e`), voice **Dana**. Saved persona
  `e2e06a71-3bef-40c6-abe3-629c212c01e8` is not to be changed. See
  `docs/evidence/AVATAR-NAMING-CORRECTION-2026-12-05.md`.
- Myra is the only assistant voice. Explicitly labelled, user-initiated local browser read-aloud may
  exist, but its speech must never be attributed to Myra, and it must not overlap Myra speech.
- Production `PDF_VALIDATION_TIMEOUT_MS = 3000` stays. Tests may state their own wider bound.
- Still open: read-aloud scope beyond the six reviewed screens; whether on-demand page read-aloud
  belongs to Myra or stays a labelled local feature.

## Evidence rules that keep biting

- Working-tree PASS is not committed-checkpoint PASS; verify the exact commit hash.
- Test-first evidence must show a real behavioural failure first. New "control is absent" assertions are
  regression guards, not RED evidence â€” label them as such.
- Do not claim PASS for a check that did not execute. A stalled Playwright runner that printed 70 `ok`
  lines but no exit code is **observed pass, uncertified**.
- Historical evidence is append-only; correct it with a dated amendment.

## Resume checklist

1. `git -C <worktree> status --porcelain` and confirm HEAD and branch before touching anything.
2. Preserve uncommitted work first: `git diff > <outside-repo>.patch` plus `git stash create`.
3. Run builder checks, then hand the exact commit to Codex, then to Claude for review.
4. Record results here with hashes, counts and any check that did not run.

## Verification log

- **2026-12-05 â€” `a842031` (`feature/myra-l2-voice-attribution`): Codex VERIFIED.**
  Typecheck exit 0; unit 95 files / 1,471 tests, 0 failures, exit 0; build exit 0; browser 70/70 exit 0;
  tree clean. Publication check fails only on the injected `.pw-browsers` Chromium locale file, which
  passes on a clean tree without it. Session-change bypass fixed; test-only reset guarded by `VITEST` and
  absent from the production bundle; no safety, privacy, synthetic-only or attempt-guard assertion
  weakened.
- **2026-12-05 â€” `243c57e`, `ff6d163`, `934fa1d`: CHANGES_REQUIRED**, each superseded by the commit after
  it. Their findings are resolved in `a842031`.
- **Still independently unverified:** `732bc45` (PDF worker test bound) and `bc015e0` (avatar naming) on
  `feature/myra-l2-persistence`. Neither has had Codex verification yet.

## Open risk: intermittent server-suite failures

Full parallel runs failed intermittently in **different** server files, each passing in isolation:
`extractionCore.test.ts` (WinAnsi, ~9.8 s) and `privateRoutes.test.ts` (expected 503, got 400).
Three of four later full runs were clean (1,461 then 1,471 tests). This is load/timing fragility, not a
known product defect, and it must be dispositioned before feature lock because independent verification
requires a clean full run. Do not raise global timeouts or skip tests to hide it.

## Verification log — round 3

- **`6f0f334` — Codex all command checks PASS** (typecheck, build, publication, 89 files / 1,228 tests),
  but CHANGES_REQUIRED: the PDF deadline override had no enforced test-only boundary.
- **`67fc65d` — guard fix.** Codex PASS on the guard itself (fails closed unless `VITEST` is exactly true;
  production path traced to the 3,000 ms default; no assertion weakened) and PASS on the dedicated
  3/3 timeout tests and publication. Verdict still CHANGES_REQUIRED because its regression run hit a
  5,000 ms test timeout in `extractionRoutes.test.ts:2101`, an unrelated fixture-heavy test.
- **Uncontended re-runs of the same commit: 537/537 twice** (189 s, 179 s), typecheck exit 0. The failure
  did not reproduce. Every failure observed across all rounds has been a wall-clock timeout under
  concurrent load, never a logic defect.
- **Not applied:** a scoped `testTimeout` for the server project, justified by the extraction engine's
  own 8 s wall budget exceeding Vitest's 5 s default. It is a harness budget, not an assertion change,
  but it needs independent review and an owner-visible rationale before it is committed.
- **Documentation reconciliation:** `docs/evidence/DOC-CONTRADICTION-ADDENDUM-2026-12-05.md` resolves the
  seven contradictions the frontend audit found.

## Standing caution for verification

Run only one heavyweight suite at a time. Three concurrent agent suites were the source of every
intermittent failure recorded here. A red run under contention should be re-run uncontended before it is
treated as a defect.

## Rejected approach — do not repeat (2026-12-05)

A file-scoped `vi.setConfig({ testTimeout: 30_000 })` in `extractionRoutes.test.ts`, intended to stop the
5 s timeouts on fixture-heavy tests, **broke an unrelated assertion**: "enforces correction value rules, NFC
and the 1,000-unit bound" failed with `expected 2000 to be 1000` while the same test passed once the patch was
reverted. The patch was removed and the tree restored to `1206782`.

The 5 s timeout pattern therefore remains open. Three different tests in that file have timed out across runs
(`:2101`, `:1785`, and the correction-rules case), always under concurrent load and never in a solo run
(`1,229/1,229` uncontended). The next attempt must use per-test timeout arguments or a project-level
`testTimeout`, and must be verified against this exact file before being kept.
## Verification log — round 7 (final backend state)

- **`f4a2ca3` — Codex VERIFIED.** Its own run: 89 files / **1,229 tests passed**, 383 s, typecheck 0,
  publication clean, tree clean before and after. Server project only has `testTimeout: 20_000`; the web
  project keeps the 5 s default. Diff contained no test or assertion change (30 insertions, 10 deletions,
  all documentation plus the config). The 8 s engine limit and its explicit assertions are untouched.
- **Documentation defects from round 6 are confirmed corrected** (authorized earlier live sessions
  acknowledged; Lab-side confirmation still pending; guard PASS distinguished from the earlier regression
  timeout).
- **Known limitation recorded by the verifier:** `extractionRoutes.test.ts:269` calls `extractPdf` directly,
  so that fixture call is not bounded by the engine's 8 s timer. The passing run supports the harness
  accommodation; it does not prove the cause of every historical timeout.
- **Bounded risk accepted:** the 20 s budget could hide a slowdown that previously failed between 5 and 20 s
  in server tests without explicit timing assertions. A persistent async hang still fails at 20 s;
  synchronous event-loop blocking could defeat timer enforcement.

## Current verified tips

| Area | Commit | Status |
| --- | --- | --- |
| UI (frontend, Myra voice attribution, speech gate) | `a842031` | Codex VERIFIED |
| Backend (PDF guard, harness budget, docs) | `f4a2ca3` | Codex VERIFIED |

Both tips are on unmerged feature branches. Nothing is pushed, merged or deployed.

## Open work: E1-S3 seven-day deletion (round 10)

Branch `feature/e1-s3-seven-day-deletion`, story at `docs/stories/E1-S3-seven-day-deletion.md`
(commits `5c80cec`, `5a37c65`). **No code changed yet.**

Key finding: `mode: 'immediate'` in `accountDeletionService.ts` already disables the account, destroys
sessions, revokes the Myra permission, cancels pending operations, purges data and marks the lifecycle
`deleted`, synchronously and with no undo. OD-61 does not need a new engine.

The delta, in order:

1. Refuse `mode: 'recovery'` at the route boundary; narrow the service to immediate-only. The recovery branch
   (`:42`, `:66`, `:70`) exists only for the superseded OD-33 30-day undo.
2. Surface requested-versus-completed honestly; seven days is a maximum, never verified compliance.
3. Build the accessible owner-facing request and confirmation UI (none exists; OD-61 wants a spoken
   confirmation).
4. Deliberately rewrite the tests that encode OD-33 policy (`accountRoutes.test.ts`,
   `accountLifecycleStore.test.ts`, `recoveryExpiryService.test.ts`). Do not delete them to get green.

Do **not** edit `RECOVERY_WINDOW_MS` alone while leaving the recovery branch reachable.

Recommended first commit: a failing behavioural test that recovery mode is refused and that immediate mode
still purges and marks deleted, then the minimum route/service change, then the policy-test rewrite.

## Resuming cheaply in a new session

Read this file first, then `docs/stories/E1-S3-seven-day-deletion.md`. Verified tips are UI `a842031` and
backend `f4a2ca3`; the deletion branch sits on top of `e27d183`. Run one heavyweight suite at a time. Use
`codex exec ... -` with the prompt on stdin, and give Codex a real workspace-local `node_modules` plus a
workspace-local Chromium copy for browser runs.

## Verification log — round 15/16 (OD-61 partial)

- **`df951f3` — Codex CHANGES_REQUIRED.** Route-level refusal worked and every command passed, but recovery was
  still reachable at the service layer and through `POST /api/account/recovery/verify`. My own story had
  forbidden exactly that layer mismatch.
- **`305bb94` — Codex VERIFIED (bounded).** Service refuses recovery before `beginDeletion`; recovery branches
  removed; typecheck 0; account suite 53/53; full suite **1,229/1,229** (365 s); publication clean; no assertion
  weakened. Codex explicitly recorded that **OD-61 is only partially satisfied**: the recovery-verify endpoint
  remains mounted and can restore an eligible legacy pending account.
- **`f0e1437`** corrects three inaccuracies Codex found in the story: recovery is not unreachable from the API,
  branch references were stale, and synchronous completion does not establish seven-day compliance.

### OD-61 remaining work (exact)

1. Disable `POST /api/account/recovery/verify`; remove its deps and test deliberately, keeping its
   authorization and rate-limit behaviour visible in the diff.
2. Decide the fate of legacy `recovery_pending` accounts.
3. Remove the unreachable `recovery_pending` result and ledger branch in `accountDeletionService.ts`.
4. Bound backup retention against the seven-day promise, or disclose the limit honestly.
5. Accessible visual and voice confirmation.
6. Independent verification of seven-day completion before any compliance statement.

### Lesson recorded

A route-only restriction is not a policy change. Both times this was caught, it was caught by the independent
verifier, not by the builder. Always restrict at the service layer and then enumerate every other callable
entry point before describing a policy as enforced.

## Canonical repository roots — 2026-12-05 amendment (post-misidentification)

A session on 2026-12-05 inspected the **Documents clone** and wrongly treated it as the active repository. It is
not. Paths below are written relative to `%PUBLIC%` (the Windows public profile root; the `<public>` placeholder
in the worktree table above means the same thing). Literal absolute user paths are deliberately not written into
this file because `check:publication` rejects them.

| Role | Canonical path | Branch / HEAD | Owner |
| --- | --- | --- | --- |
| Primary backend | `%PUBLIC%\PSC-L2-Persistence\ProjectSecondChance` | `feature/e1-s3-seven-day-deletion` @ `4167ea1`, clean | DeepSeek |
| Dashboard UI | `%PUBLIC%\PSC-L2-UI\ProjectSecondChance` | `feature/myra-l2-dashboard-ui` @ `243c57e` (superseded) | shared |
| Claude corrective | `%PUBLIC%\PSC-Claude-VoiceAttribution\ProjectSecondChance` | `feature/myra-l2-voice-attribution` @ `a842031`, clean | Claude |
| Codex verification (UI) | `%PUBLIC%\PSC-Verify-OptionA-243c57e\ProjectSecondChance` | detached @ `a842031`; dirty only by injected `.pw-browsers/` | Codex |
| Codex verification (backend) | `%PUBLIC%\PSC-Verify-Backend-051a123\ProjectSecondChance` | detached @ `2b9be2e`, clean | Codex |

**Never treat this as the active repository:** the Documents checkout
(`…\Documents\ChatGPT\Next Chapter Project\ProjectSecondChance` @ `64f0597`) is an isolated older copy of the Anam
gateway experiment. It is protected, must not be merged, rebuilt or used for E1-S3 work, and its uncommitted files
must be preserved. `docs/process/COORDINATION-GAP-2026-12-05.md` inside that copy describes **only** that copy.

### Table correction

The worktree table above lists the primary as `feature/myra-l2-persistence`. That row is superseded: the primary
worktree stands on `feature/e1-s3-seven-day-deletion` at `4167ea1` (clean tree). `feature/myra-l2-persistence`
remains the branch holding the still-unverified `732bc45` (PDF worker test bound) and `bc015e0` (avatar naming)
candidates recorded earlier.

### Checkpoint confirmation — 2026-12-05

| Commit | Area | Confirmed state |
| --- | --- | --- |
| `a842031` | UI voice attribution, speech gate | Exists; Codex VERIFIED per the log below; not an ancestor of backend HEAD (separate branch/area) |
| `f4a2ca3` | backend harness budget | Exists; Codex VERIFIED; ancestor of `4167ea1` |
| `305bb94` | service-layer recovery refusal | Exists; Codex VERIFIED (bounded, OD-61 partial); ancestor of `4167ea1` |
| `2b9be2e` | replayed-deletion ledger test | Exists; ancestor of `4167ea1`; no verdict recorded for it in this file |

### Root cause and rule

The misidentification was possible because the Documents clone carries a plausible partial history and because the
two required documents are absent there. **Rule for future sessions:** before reading any story or checkpoint,
confirm the primary root is `%PUBLIC%\PSC-L2-Persistence\ProjectSecondChance` and that `git worktree list` matches
the table above. If the expected story is missing, stop and check the root before concluding the work is missing.

## Verification log — 2026-12-05 (E1-S3 backend and deletion UI)

- **`2b9be2e` — Codex VERIFIED (PASS).** 1,230/1,230 tests across 89 files; typecheck, build and publication exit 0.
  The replay guard was assessed as genuine: an in-memory probe compared the current expression with the
  pre-`e856842` expression recovered from Git and confirmed the test rejects the old behaviour. This resolves the
  missing verification record. Evidence: `docs/evidence/CODEX-VERIFY-2b9be2e-9e2ec45-2026-12-05.md`.
- **`3464650` — Codex VERIFIED (PASS).** 1,228/1,228 tests across 89 files; typecheck, build and publication exit 0;
  26/26 independent probe checks. Confirmed the legacy recovery endpoint is unreachable (404 on the canonical path
  and its uppercase/trailing-slash variants, with zero stale recovery or session callbacks), the deletion guards are
  intact, the six endpoint tests were deliberately removed with their rate-limit/authorization coverage re-expressed
  on the deletion route, the retained sweep is correct, and immediate deletion now persists a NULL backup expiry.
  Evidence: `docs/evidence/CODEX-VERIFY-BACKEND-3464650-2026-12-05.md`.
- **`abfc0de` — Codex CHANGES_REQUIRED.** All 1,487 tests passed, but an ambiguity defect blocked acceptance: after a
  lost deletion response, a failed retry could still say "Nothing was deleted", and the dismiss control still promised
  to keep the account. Evidence: `docs/evidence/CODEX-VERIFY-UI-abfc0de-2026-12-05.md`. Correction requested from
  Claude rather than patched by the builder.
- **`2f30553` — Codex VERIFIED (PASS).** Correction commit on top of `abfc0de`; 1,498/1,498 tests across 97 files;
  typecheck and build exit 0; publication reported only the known injected `.pw-browsers` locale artifact, which was
  left untouched. Uncertainty now persists across retries and close/reopen, the request id is reused, and the dismiss
  control is truthful. Evidence: `docs/evidence/CODEX-VERIFY-UI-2f30553-2026-12-05.md`.

### Checkpoint additions

| Commit | Branch | Meaning | State |
| --- | --- | --- | --- |
| `9e2ec45` | `feature/e1-s3-seven-day-deletion` | legacy recovery-verify endpoint removed | verified as part of `3464650` |
| `3464650` | `feature/e1-s3-seven-day-deletion` | immediate deletion records no backup expiry | Codex VERIFIED |
| `be9a610` | `feature/e1-s3-seven-day-deletion` | imported verification evidence and backup disclosure | documentation |
| `abfc0de` | `feature/myra-l2-voice-attribution` | accessible account-deletion UI | superseded by `2f30553` |
| `2f30553` | `feature/myra-l2-voice-attribution` | outcome uncertainty preserved across retries | Codex VERIFIED |

Backup retention and deletion limits are disclosed in
`docs/evidence/BACKUP-RETENTION-AND-DELETION-LIMITS-2026-12-05.md`; the synthetic restore rehearsal was re-run at
`3464650` and passed (restored login 200, matching document hash, missing-key readiness 503).

### Integration gap — open, not glossed

The backend branch and the UI branch diverge by **356 commits (backend-only) and 141 commits (UI-only)**. Neither
contains the other's half: the backend branch has no deletion UI, and the UI branch has no account routes, so the
deletion flow cannot be exercised end to end. Producing an integrated acceptance candidate requires a merge, which
still needs separate owner approval. Do not describe the two verified branches as an integrated candidate.

## Integration — 2026-12-05 (owner-approved controlled local integration)

**Worktree:** `%PUBLIC%\PSC-Integration-2026-12-05\ProjectSecondChance`, branch
`integration/e1-s3-ui-2026-12-05`. Both source branches and every protected checkpoint are untouched:
`0e074c4` (backend) and `2f30553` (UI) were integrated by merge, never moved. No push, deployment or merge into a
source branch occurred.

**Dry-run assessment.** Merge base `2572a5b`. Since the base: 261 backend-side files, 141 UI-side files, **3
overlaps**. `git merge-tree` predicted two content conflicts, both confirmed.

**Merge `dd44dbc` — conflict resolutions:**

| File | Resolution |
| --- | --- |
| `apps/server/src/private/testFixtures/containment/descendant.mjs` | Both sides made the same containment-fixture change. Took the UI side. Codex measured the only difference from the backend blob as a missing final newline in the backend version, so the merge message's "byte-identical" wording is one newline too strong; behaviour is identical. |
| `tests/e2e/foundation.spec.ts` | The backend side only corrupted an em dash into mojibake in an expected string; the UI side rewrote the test for the current landing and Myra product. Took the UI version. |
| `vitest.config.ts` | Auto-merged; retains the server `testTimeout: 20_000`, sequential workers and the `server-native` extraction group. |

**Dependency alignment.** Merged `package.json` and `package-lock.json` are byte-identical to the UI branch, which adds
`@anam-ai/js-sdk@4.30.1`; the integration `node_modules` was aligned to that set.

**Follow-up commits.** `b61f5c8` corrects a truthfulness mismatch found by frontend review: immediate-mode
`permanentDeletionAt` equals `requestedAt`, so the result screen had labelled the request instant as the seven-day
maximum. The row is now the service-reported purge target, explicitly not a completion confirmation. `4bd74a4` adds
`docs/presentation/PRESENTATION-REFRESH-2026-12-05.md` and a dated runbook addendum.

### Verification of the integrated candidate

- **Codex, commit `4bd74a4`:** typecheck exit 0; full unit suite **1,758/1,758 tests across 123 files**, exit 0; build
  exit 0; publication scan exit 1 solely from the injected `.pw-browsers` locale artifact. Real-server probes
  **32/32 assertions, exit 0**: immediate deletion removed access and purged the account/case rows and ledger to
  `deleted`; a legacy `recovery_pending` account past its deadline was purged while a future-dated one stayed
  `recovery_pending` and was **not** accelerated.
- **Codex browser run at that time:** observed but **uncertified** — the injected browser set lacked the full
  Chromium channel used by two back/forward-cache tests, the run ended without a natural exit, and one mobile
  assertion failed in both projects.
- **Environment gap closed:** `npx playwright install chromium` added `chromium-1255`, `ffmpeg-1013` and
  `winldd-1007` to `.pw-browsers` (tooling only, no application change).
- **Builder browser re-run after that install:** **64 passed, 2 failed, 2 skipped**, natural summary and exit 1 in
  2.3 minutes — the earlier teardown hang did not recur. The legal back/forward-cache tests now pass. The only
  failure is the legacy phone-viewport assertion at `tests/e2e/foundation.spec.ts:102`, which requires the footer
  disclosure to be inside the initial 375×667 viewport.

### Open decision blocking browser PASS

The failing assertion was introduced for the pre-refinement landing and carried forward; the owner-approved landing
reference and the implemented landing both place that disclosure in the footer. Two options, neither to be applied
unilaterally:

1. **Recommended:** update the obsolete assertion to verify the disclosure exists and the legal page is reachable,
   matching the approved footer design. This changes an acceptance assertion, so it needs owner approval.
2. Add a compact above-the-fold disclosure on phone, changing the approved design.

### Live Myra verification — blocked, not started

**0 sessions, 0 provider requests, 0 minutes, $0.** No `ANAM_API_KEY` exists in this environment: the canonical
repository has only `.env.example`, and the key is absent from the process, user and machine scopes. Free-tier
allowance therefore cannot be confirmed, which the owner's condition requires before starting. The only key found
sits in the ignored `.env` of the isolated Documents clone; it was **not** read or reused. The three Client Tools
(`navigate_to_section`, `propose_draft_response`, `propose_review_correction`) and the saved persona are present in
code, but the provider-side persona/tool configuration cannot be verified from here.

### Estimates

- Owner decision on the phone disclosure: immediate.
- Re-run and certify the browser suite after that decision: about 10 minutes.
- Fresh Codex verification of the final commit: about 30–45 minutes (unit suite dominates).
- Live Myra session, once a key and confirmed allowance exist: under 3 minutes of session plus setup.

## Myra sitewide video companion — round 1 (2026-12-05)

Owner requirement recorded in `docs/planning/CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md` (M1–M10, all PENDING).
Architecture assessment: `docs/evidence/MYRA-SITEWIDE-COMPANION-ARCHITECTURE-2026-12-05.md`.

**Baseline that still passes independent verification:** `d9f9e92` (the integration record commit). Browser state there:
64 passed / 2 failed / 2 skipped, the two failures being the known phone-footer assertion that awaits an owner decision.

**Round-1 implementation:** `77b7f16` on `integration/e1-s3-ui-2026-12-05` (Claude). It introduces `AppShell`
(client-side internal navigation with pushState/popstate), a single never-unmounted `MyraCompanionHost` wrapping
`AnamMyraPanel`, desktop picture-in-picture with small/medium/large sizes persisted locally, a mobile bar/sheet, and
router-driven `navigate_to_section` and voice navigation. Typecheck and build pass; no existing test file or assertion
was modified.

**Independent verdict: CHANGES_REQUIRED** — `docs/evidence/CODEX-VERIFY-MYRA-COMPANION-77b7f16-2026-12-05.md`.

- Custom browser probe: 14 passed, 3 failed, 1 uncertified. Failures: the panel body overlays the pointer size
  controls; the expanded mobile sheet covers the primary action after scrolling; settled focus lands on the account
  onboarding H3 instead of the new H1 because `AccountPage`'s async effect refocuses after the shell.
- Native Playwright regression: **10 passed / 56 failed / 2 skipped**, teardown stalled, no natural exit. 52 failures
  are strict-mode ambiguity from a second exposed `role="status"` added by the shell; 2 are the landing no-form
  assertion seeing the hidden mounted companion's controls; 2 are the known phone-footer assertion. Most authenticated
  security scenarios therefore never reached their substantive assertions and remain uncertified.
- Full unit suite stalled with no totals; interrupted and uncertified.
- Source finding: a session started on `/myra` still belongs to that page's own panel and ends on navigation; shell
  ownership is one-directional today.

**Open work, in order:** (1) fix pointer stacking for the size controls; (2) mobile sheet sizing/padding so a primary
action can be scrolled clear; (3) coordinate shell heading focus with account's asynchronous focus; (4) make `/myra`
use the shell-owned companion or move its session into the host; (5) correct the status/form locator collisions in the
existing tests without weakening their behavioural protection; (6) diagnose the unit-suite stall; (7) re-run the full
unit suite and a certified browser regression, then Codex re-verification.

Do not treat `77b7f16` as an accepted candidate. The owner's pending decision on the legacy phone-viewport disclosure
assertion is unchanged, and no provider session or spend occurred.

## Myra companion round 2 — correction verified (2026-12-05)

Claude correction `b157cd9` on top of `46ca423` fixes all seven round-1 findings: pointer-safe size controls, a shorter
mobile sheet with matching page padding, shell/page focus coordination, single `/myra` session ownership, scoped
status locators, lazy companion content so the landing contributes no form controls, and unit-suite slowness
diagnosed as reporter buffering rather than a hang.

**Independent verdict: CHANGES_REQUIRED solely from the pending phone-footer decision** —
`docs/evidence/CODEX-VERIFY-COMPANION-b157cd9-2026-12-05.md`.

- Typecheck 0; **unit 1,785/1,785 tests, 126 files, exit 0**; build 0.
- Browser regression: Chromium 37/1, narrow 34/1/3 — the only failures are the two known phone-footer assertions.
  Zero status-ambiguity and zero hidden-form failures remain.
- All six targeted corrections were independently re-verified with synthetic browser evidence. No E2E assertion was
  weakened or removed; test edits scope queries or change the bfcache navigation method with unchanged assertions.
- Verifier browser teardown stalled again in its environment (no natural exit); Claude's final run exited naturally.

**Remaining gates, in order:** (1) owner decision on `foundation.spec.ts:102`; (2) independent re-run of a final
certified browser pass once that decision lands; (3) live Mia/Dana and the three-minute voice-guided journey, which
cannot run here because no `ANAM_API_KEY` exists and automation has no microphone; (4) final owner acceptance.

## Final consolidated scope — classification recorded (2026-12-05)

The owner's final MVP scope was assessed by inspection only; **no code was changed in this round**. The full
requirement classification is in `docs/planning/CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md`
(section "Final consolidated scope — requirement coverage classification").

Headline findings:

- **Verified:** authentication, private encrypted documents/extraction/review, seven-day deletion (backend `3464650`
  PASS, UI `2f30553` PASS), the integrated baseline `d9f9e92`, synthetic demo cases, privacy/security controls.
- **Awaiting verification:** the sitewide companion `b157cd9` — six corrections independently verified, blocked only
  by the pending footer decision; live video/voice uncertified.
- **Partial:** page-aware guidance, voice navigation and one-field dictation, legal citations over a **synthetic
  corpus**, resource directory data, deadline wording reconciliation.
- **Outstanding/blocked:** multilingual usability (absent entirely), authoritative RAG with verified real citations,
  verified resource telephone/eligibility/application data, the complete voice-guided journey and the live Anam
  session (no key), and final owner acceptance (footer decision).

**Schedule risk reported immediately:** multilingual usability and authoritative RAG are unimplemented multi-day
workstreams with external source dependencies; they cannot reach December 10 feature lock without a scope decision or
an extension. The verified core and the companion remain on track once the footer decision and the Anam credential
are supplied.

No provider session, spend, push, protected-branch merge or deployment occurred.

## Closeout checkpoint `651192b` (2026-12-05)

- **Owner decision applied:** the obsolete phone-viewport disclosure assertion now checks presence, readability,
  scroll-into-view, "No real records", the `/legal` link and no horizontal overflow. Recorded in
  `docs/evidence/OWNER-APPROVED-LANDING-ASSERTION-2026-12-05.md`; no other assertion changed.
- **Publication artifact resolved** by ignoring the generated `.pw-browsers/` cache; the scanner source is unchanged.
- **Browser suite:** 73 passed, 0 failed, 3 skipped, **natural exit 0**. Skips are project targeting only (two bfcache
  tests run on the full Chromium channel, one desktop PiP test skipped on the narrow project).
- **Anam:** key valid; token mint HTTP 200 with persona `e2e06a71-3bef-40c6-abe3-629c212c01e8`; no stock overrides;
  no usage API exists, so free-tier allowance could not be confirmed and **the live session was not started**
  (0 minutes, $0). Evidence: `docs/evidence/ANAM-VERIFICATION-2026-12-05.md`.
- **Owner testing:** `docs/presentation/OWNER-HANDS-ON-TESTING-2026-12-05.md`.
- Final independent verification of `651192b` is recorded in `docs/evidence/CODEX-VERIFY-FINAL-651192b-2026-12-05.md`.

Remaining gates: live Mia/Dana and voice-journey verification (owner dashboard allowance check, then one three-minute
session), multilingual usability, authoritative RAG, and final owner acceptance.

### Final verification detail

- **Codex on `651192b`: CHANGES_REQUIRED** for one native-containment unit failure (`launcher handle duplication
  error 6`) and a stalled browser teardown with no natural exit. Everything else it ran passed: typecheck 0, build 0,
  publication 0 findings, browser 73/0/3, disclosure and scanner inspection confirmed, zero Anam requests.
- **Flake characterised:** `extractionNativeIndependent.test.ts` passed **18/18 twice in isolation**, and a clean
  builder full-suite run on the identical commit passed **1,785/1,785, 126 files, exit 0** (444.6 s). The commit
  changes no native code. The verifier's teardown stall has recurred only in its environment; the builder run of the
  same browser suite completed naturally with exit 0 in 2.3 minutes.
- No product check is failing in a clean run. One confirmation Codex run before owner acceptance is advisable, but
  acceptance is not declared here.

### `5fb64f1` — natural browser exit and a second contention flake

- `playwright.config.ts` now honours `PSC_E2E_EXTERNAL_SERVER=1`; the verifier ran against coordinator-started,
  isolated, no-key servers and got **73 passed / 0 failed / 3 skipped with a NATURAL exit 0**, no intervention.
- Codex's unit run hit a single 5 s timeout in `EmploymentJourney.test.tsx` ("invalidates draft approval when the
  draft is edited") — a different test from the previous run's native-handle failure. The file passes **24/24 twice
  in isolation** and the full builder suite passes **1,785/1,785**. Both verifier failures are environment
  contention, not product defects.
- Decision before acceptance: one further confirmation run, or an owner-approved harness budget for the web project
  (5 s default today; the server project already has a documented 20 s budget). Not changed unilaterally.

## Multilingual + authoritative RAG round (2026-12-06)

| Commit | Meaning |
| --- | --- |
| `4e6c21c` | Authoritative official-source catalog, retrieval service and `/api/legal/official` route (DeepSeek) |
| `577922f` | English/Spanish i18n layer, selector, persistence, translated surfaces (Claude) |
| `6c61c78` | Clean merge of the i18n branch into the integration branch |
| `f229113` | Official-sources panel and client on the legal page (DeepSeek) |

**Method:** DeepSeek and Claude ran in separate isolated worktrees (single-writer ownership) and were coordinated
directly through the CLI agents. **BGLAD availability was verified** with `node bglad/orchestrator.mjs preflight`:
Codex (ChatGPT login), Claude Code (claude.ai) and DSH are all available and authenticated. **No BGLAD `run` was
executed this round**, so this round's coordination is direct-agent coordination, not verified BGLAD execution.

**TDD evidence:** authoritative service tests observed red (2 mis-ranking failures) then green 11/11; route tests
observed red 7/7 against an empty router then green 7/7; official client red 3/3 then green; official panel red 4/4
then green. Claude reported behavioural RED for the i18n units (detection 3/4, store 6/9, selector 4/4, legal client
5/7, integration 14/19).

**Fresh results:** unit **1,853/1,853, 135 files, exit 0**; browser **73/0/3 natural exit 0**; typecheck 0;
publication clean. Independent Codex verification of the combined candidate is pending.

**Deliberate separation:** the synthetic retrieval route is unchanged and still `syntheticOnly: true`; authoritative
results come only from the new route and are labelled `origin: authoritative`, `synthetic: false`.

## Translation completion and confirmation PASS — `5c5ec3f` (2026-12-06)

- Claude completed the remaining page coverage (`fd017ac`) and, after an independent finding, the dashboard guidance
  and fictional-case controls (`3b8fbeb`); both merged cleanly (`24f4fd7`, `5c5ec3f`).
- Codex first returned **CHANGES_REQUIRED at `24f4fd7`** because Spanish `/dashboard` still rendered English
  onboarding and fictional-case controls while inheriting `lang="es"`. That report is preserved.
- **Codex PASS at `5c5ec3f`:** unit **1,878/1,878, 137 files, exit 0**; typecheck/build/publication 0; browser
  **73/0/3 with a NATURAL exit 0**; dashboard Spanish recheck passed (English fixture text correctly tagged
  `lang="en"`, no 375×667 overflow); Spanish spot checks and catalog parity 501/501 passed; no assertion weakened.
- **Native containment:** investigated, not patched — `docs/evidence/NATIVE-CONTAINMENT-AND-TEARDOWN-INVESTIGATION-2026-12-06.md`.
  The verifier's error 6 is a handle-snapshot race during launcher teardown; the same file passes 18/18 twice in
  isolation and the full suite passed in the final confirmation run with no timeout.
- **Browser teardown:** resolved by the external-server mode; both builder and verifier obtained natural exits.
- **BGLAD:** availability confirmed by `preflight` (Codex/Claude/DSH authenticated). No BGLAD `run` was executed, so
  this remains direct-agent coordination, not verified BGLAD execution.
- **Live Myra:** not started; the owner will confirm free-tier allowance separately. 0 minutes, $0.

## Owner-approved visual direction — `057acbd` (2026-12-06)

- `0b7e4c2` docked the single persistent companion as the dashboard's right-hand card (>=75rem), with fold-back to
  the corner PiP when leaving and restore without remount. Claude's first run hit its **weekly usage limit** mid-task;
  the uncommitted work was preserved and the round resumed after the 4am reset — no work was lost or restarted.
- Codex on `aae7ba0`: CHANGES_REQUIRED — consent sat below provider details and out of view; the card overflowed the
  viewport by ~50px; the mobile sheet overlaid content.
- `3be72f6` regrouped consent/Start/disclosure at the top, fitted the card to the viewport and unified mobile sheet
  height with page padding; merged at `057acbd`. Measurements: consent 1232→454px, card bottom 950→884px, mobile
  375px with ≥103px clearance.
- Codex re-check: publication 0 in a clean tree, **visual probe 37/37**, browser **73/0/3 natural exit 0**, unit
  **1,881/1,881**. The only uncertified item is the verifier's old-panel mutation assertion, blocked because a
  whole-file substitution does not compile against the newer module surface; no safe targeted mutation was run.
- No provider contact, spend, push, merge into a source branch or deployment. Owner design review remains the gate.

## Overnight authorized work — 2026-12-06/07

Owner authorization covered routine, reversible work inside approved scope. The UI/UX refinement package, the legal
navigator expansion and the justice-system addendum remain **gated**: they require owner approval/source allowlists, so
their assessments were recorded and no code was written for them.

Completed:

- **Spanish completeness** (Claude, `9961175`..`e95486b`, merged at `f0508bb`): deletion result panel, deletion dialog
  failure messages with the "nothing deleted" vs "may already be removed" distinction preserved, `/dashboard/live`,
  live-panel labels and all eight live-panel alerts, privacy page, and shell page-load fallbacks. Myra-bound and
  server-provided English is tagged `lang="en"`; DELETE stays literal; behaviour unchanged.
- **Authoritative source audit** (`33b76ed`): all six catalog URLs returned HTTP 200 with their expected authority
  titles. No catalog change; the record states reachability is not legal-accuracy, eligibility, contact or future
  availability proof.
- **Nightly accessibility/responsiveness probe**: 6 pages × 2 viewports, measuring horizontal overflow, visible H1
  count, document language, companion presence and console errors. Found `/myra` overflowing by ~5px at 375px because
  `.myra-auth-card` used content-box sizing. Fixed in `be16b1a` with a Playwright regression test (RED in both
  projects first). Re-probe: **0 overflow pages / 12**.
- **Regression:** unit **1,930/1,930, 141 files, exit 0**; browser **75 passed / 0 failed / 3 skipped, natural exit 0**;
  typecheck, build and publication clean.

Not started, by design: banner removal, steppers, correction redesign, draft editor, legal-support redesign, adaptive
interaction modes, legal-navigator expansion, justice-system/document-type expansion, saved resources.
No provider session, spend, push, protected-branch merge or deployment occurred.

## Final UI/UX approval round — 2026-12-06 evening

All seven owner decisions (OD-1..OD-7) were resolved and implementation was authorized.

- **Claude `50f6715` (merged at `c4a5c83`):** one Myra on /dashboard (duplicate hero removed), Small/Medium/Large
  removed, "Your choice" banner removed and replaced by one compact guidance line, and a FLIP slide/shrink between the
  docked card and the corner PiP (same node, 300 ms, instant under reduced motion, no remount or token re-mint).
  Screenshots and a transition recording are in `docs/presentation/design/2026-12-06-final/`.
- **DeepSeek accessibility:** approved axe-core 4.14.1 tooling (`1d80899`, baseline 52 nodes); landing accessible-name
  fix plus guard (`1ab5a59`); dashboard demo-card contrast fix (`b33d38a`) — `.dash button` had painted the cards teal
  (1.15–2.42:1) and the meta line was 4.31:1. Audit now reports **0 violations across 12 combinations**.
- **Structural test updates:** landing brand assertion (`af925a2`) and companion size-controls test (`699dcce`) now
  match the approved removal; minimise/expand clickability and header/body separation remain asserted.
- **Regression:** unit **1,939/1,939, 142 files, exit 0**; browser **79 passed / 0 failed / 3 skipped, natural exit 0**;
  typecheck, build and publication clean.
- **Blocked (OD-1):** Dana's language metadata cannot be read with the current key (`403` on personas and voices), and
  no Spanish voice can be selected without persona/voice read+write or an owner-assigned Spanish voice. Full record and
  remediation: `docs/evidence/ANAM-MULTILINGUAL-2026-12-06.md`. The Spanish UI keeps its honest English-live-voice note.
- **Also done:** terminology cleanup, steppers, document consolidation, saved resources and legal-navigator expansion
  are **not** implemented yet; they are the next workstreams after this checkpoint.

### Independent verification

- First round at `699dcce`: CHANGES_REQUIRED — a real defect (a reduced-motion change made immediately before
  navigating still ran the 300 ms FLIP) plus a verifier-environment typecheck failure (axe missing in its worktree).
- `3fabc60` reads `matchMedia` synchronously at transition time; a deterministic unit test flips the preference without
  a change event and asserts `animate()` is never called (RED first, and Codex confirmed removing the fix fails the
  test with one 300 ms animation).
- **Second round at `3fabc60`: PASS.** Typecheck/build/publication 0; unit **1,940/1,940, 142 files**; browser
  **80 passed / 0 failed / 4 skipped, natural exit 0**; axe **0 violating nodes / 12 combinations**. No weakened
  assertions, one companion node, no size controls, no choice banner, zero bootstrap/token requests, consent unchanged.
