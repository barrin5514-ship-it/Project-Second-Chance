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
