# MYRA-L1 A7 Task 2 — publication scanner corrections (builder handoff, UNVERIFIED)

Date: 2026-11-29. Builder: Claude Code. Branch `wip/a7-claude-unverified`, based on `dd728b0`.
Not independently tested or reviewed. Builder tests do not replace independent verification.

## Changes

1. Decoded signed session values (`s:<sid>.<signature>`, base64 signature with `+`/`/`)
   stored apart from the cookie name (storage-state JSON, YAML-like dumps, Netscape jar
   lines) are now a `session-cookie` finding in both `scripts/check-publication-safety.mjs`
   and `scripts/check-publication-history.mjs`. A preceding letter/digit/underscore is
   excluded (`class:...` is not flagged); short `s:x.y` text is not flagged.
2. History scanner fails closed: `git grep` exit 1 with empty stderr is the only accepted
   "no match"; any other status throws `publication-history: scan failed (...)` and the CLI
   exits 2 without printing the clean-history message.
3. Found while making (2) fail closed: the `private-key-marker` pattern begins with `-----`,
   so `git grep` parsed it as an option and exited 129. The old catch-all silently skipped
   it, so **history was never scanned for private-key markers before this change**. Fixed
   with `-e`.

## TDD evidence (node `--test`, fictional fixtures built at runtime; no real values shown)

- RED (before implementation): safety 10 pass / 2 fail (decoded value; CLI decoded value);
  history 4 pass / 3 fail (decoded value in old commit; `git grep` failure threw nothing —
  "Missing expected exception"; CLI exited 0).
- After fail-closed but before `-e`: all 5 detection history tests failed with
  `scan failed (git grep exit 129) ... for private-key-marker`, exposing defect 3. A new
  private-key-in-history test failed against the HEAD scanner (missed detection), then
  passed after `-e`.
- GREEN: `node --test scripts/check-publication-safety.test.mjs` 12/12 exit 0;
  `node --test scripts/check-publication-history.test.mjs` 8/8 exit 0.
- Failure injection is a real infrastructure fault: a fixture repo whose blob object file
  is deleted.

## Repository checks (builder-run)

- `npm run check:publication`: exit 0, no findings.
- `npm run check:publication:history`: exit 1, one finding: `19c3e8a:.probe-a7/out.txt:
  session-cookie`. It is pre-existing (it matches the old rule, not the new decoded rule)
  and was already recorded in `MYRA-L1-A7-builder-2026-11-28.md`. No remote branch contains
  it. History was not rewritten (requires owner authorization).

## Limitations

- The current-file scanner still skips files it cannot stat/read without a finding (not in
  this task's scope); only `git grep` failures fail closed.
- Pattern-based detection; values that are not `s:`/`s%3A` signed express-session form
  are not covered.
- Full regression not run (reserved for DeepSeek).
