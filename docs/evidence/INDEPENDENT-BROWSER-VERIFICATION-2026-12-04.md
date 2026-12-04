# Independent Chromium verification status — 2026-12-04

## What was attempted

1. **Direct verifier-worktree browser run (builder operator):**
   - `PLAYWRIGHT_BROWSERS_PATH` pointed at the installed Chromium directory.
   - From the isolated verification worktree, the focused landing spec passed **2/2**.
   - This proves the browser binary is present and usable in that worktree, and that the Playwright configuration works there.

2. **BGLAD Codex, default profile sandbox:**
   - Exact checkpoint `4d84279b89cc28f562e78d82642640b60057201d` confirmed clean before/after.
   - 91 affected unit tests, typecheck, build and publication check passed.
   - The focused browser command launched `npx.cmd playwright ...`; all 15 tests hit browser-launch setup failures before assertions. The runner remained open and was interrupted through its own execution session. No application/source change was made.

3. **BGLAD Codex, workspace-write sandbox:**
   - Exact checkpoint confirmed clean before/after.
   - Same 15 browser tests hit Chromium launch setup failures; no assertions executed; no source/tests modified.
   - No wider/`danger-full-access` escalation was used; tests were not weakened.

## Interpretation

This is a **verifier sandbox/process-launch limitation**, not an application test failure and not a missing browser installation. Builder browser evidence remains:

- **54/54** full UI browser suite
- Landing **2/2**, guidance **5/5**, demo cases **2/2**, legal support **2/2**, sitewide **4/4** focused specs

These are builder-run, not independent reviewer-run. The independent unit/typecheck/build/publication/source verification at `4d84279` is Codex PASS and Claude PASS.

## Resolution needed

Any one of the following, without weakening tests:

- allow Chromium/child browser processes under the independent verifier sandbox policy;
- provide a dedicated independent browser runner outside the Codex sandbox;
- have the independent reviewer record the same focused command from an environment where Chromium launch is permitted.

Until then, no claim of independent browser verification is made. Feature-level functional behavior is covered by builder browser tests plus independent unit/source verification.

No real records, credentials, live provider session or paid resources were used.
