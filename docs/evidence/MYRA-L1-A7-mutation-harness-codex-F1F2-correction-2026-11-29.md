# MYRA-L1 A7 mutation harness — Codex F1/F2 correction (addendum, 2026-11-29)

Builder: Claude Code (A7 builder for this correction). This is builder evidence only;
it is not independent verification, review or owner approval. Earlier A7 evidence,
including the actual mutation run recorded as 32 DETECTED / 6 SURVIVED
(`MYRA-L1-A7-mutation-run-2026-11-29.json` / `.log`, commit `1c2f21a`), is preserved
unchanged. The full mutation run was **not** repeated here (assigned to DeepSeek),
so those totals are neither re-confirmed nor changed by this addendum.

Base: `wip/a7-claude-unverified` at `772061153ad280e9dd896d0a3e9e59b3dd52afbb`.
Scope: `docs/evidence/MYRA-L1-A7-mutation-harness.mjs` and its test file only. No
app, auth, browser or scanner code was modified.

## Defects (Codex-confirmed)

- **F1 (MEDIUM):** `failureKind` joined all of a test's `failureMessages` and matched
  the assertion pattern on any line, so a test failing with an `AssertionError` plus a
  cleanup `TypeError` was classified `assertion` and could make a mutation DETECTED.
- **F2 (LOW):** `parseArgs` silently ignored unknown options (e.g. `--typo`), leaving the
  selection empty, which `runHarness` treats as "run every mutation".

## Fix

- F1: each message is classified on its own (`messageKind`); the assertion pattern now
  must match the message's own first line. Per test: no messages → `error`; any timeout
  → `timeout`; any non-assertion message → `error`; only all-assertion → `assertion`.
  `classify` already makes any non-assertion failure INCONCLUSIVE.
- F2: any argument starting with `-` other than `--discover`, `--out` and the `--out`
  value throws `unknown option: ...` inside `parseArgs`, which `runHarness` calls before
  any baseline or mutation; the CLI exits 2. The `--out` handling itself is unchanged.

## TDD evidence (`node --test docs/evidence/MYRA-L1-A7-mutation-harness.test.mjs`, Node v26.13.0)

Eight tests were added before the fix.

RED (before the fix): exit 1, tests 31, pass 26, fail 5. The failures were the expected ones:
- `an assertion plus a cleanup error in one test is an error, not an assertion`: actual `'assertion'`, expected `'error'`
- `a message that is an error first and mentions an assertion later is an error`: actual `'assertion'`, expected `'error'`
- `an intended test failing on an assertion and a cleanup error is INCONCLUSIVE`: actual `'DETECTED'`, expected `'INCONCLUSIVE'`
- `an unrecognized option is rejected`: `Missing expected exception`
- `runHarness refuses an unrecognized option before any baseline or mutation runs`: `Missing expected exception`

Three of the new tests passed at RED. They are characterization guards for existing
behavior, not RED evidence: `an assertion plus a timeout in one test is a timeout`,
`several assertion messages in one test are still an assertion`, and
`runHarness refuses a bare --out before any baseline or mutation runs`.

GREEN (after the fix): exit 0, tests 31, pass 31, fail 0.

During implementation, the first draft of the F2 filter would have exempted argument index 0
when `--out` was absent. I found this by reading the code and corrected it before the GREEN run,
so it was never observed GREEN in the faulty form.

## CLI checks

- `node docs/evidence/MYRA-L1-A7-mutation-harness.mjs --typo` → `unknown option: --typo`, exit 2
- `node docs/evidence/MYRA-L1-A7-mutation-harness.mjs A1 --out` → `--out requires a file name`, exit 2

## Targeted real mutation check

`node docs/evidence/MYRA-L1-A7-mutation-harness.mjs --discover A1 C1 W1 W12 A3 G3 C4` →
`{"DETECTED":6,"SURVIVED":1}`, EXIT=0. This covers server assertions, a Testing Library
`Error: Unable to find` message (W1) and an unsupported mutation (C4). Every result matched
its mapped expectation, and every intended failure classified as `[assertion]` under the
stricter per-message rule. Afterwards `git status` showed only the two harness files changed,
so the app sources were restored. Log: `MYRA-L1-A7-mutation-targeted-codexF1F2-2026-11-29.log`.

## Limitations

- Only 7 of the 38 mutations were re-run. Whether the 32/6 totals still hold under the
  corrected classifier needs the full run (DeepSeek) and independent verification.
- The full project regression suite was not run (assigned to DeepSeek).
- No independent test (Codex) or review (Claude follow-up) of this correction has occurred.
