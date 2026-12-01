# CP-P6/P7/P8 — Claude review corrections (CL-1..CL-7) (2026-12-01)

Status: append-only correction evidence for Claude's independent review of `d8b5c11` / evidence `50e4eb9` (verdict CHANGES_REQUIRED; CL-1..CL-7). Builder evidence only; fresh Claude re-review and any required Codex re-verification of this new commit remain open. No owner acceptance.

## Claude findings addressed

- **CL-1 (medium): partial extraction-wiring failure left private routes live with no retention disclosure and a false log.** `main.ts` now mounts a degraded extraction router (`createUnavailableExtractionRouter`) when private storage initialised but extraction wiring failed; capability reports `enabled:false/reason:"degraded"` and extraction paths return `503 extraction-unavailable` + `Retry-After: 60`; the log is accurate. Added a route test for the degraded capability router. If private storage itself failed, private routes remain fail-closed 503.
- **CL-2 (medium): §19.8/A21 precision measurement missing.** Added `docs/evidence/MYRA-L2-CP-P8-timer-precision-2026-12-01.md`: 20 sequential 250 ms timer samples on win32/Node v26.13.0 measured 0 ms min, 13 ms median, 14 ms p95/max, explicitly labelled as physical-deletion latency and not a retention allowance.
- **CL-3 (medium): missing A20/§19.6/T-U route tests.** Added route regressions for: foreign-account ack 404; shared PATCH/manual budget 429 after a parsing-valid ack; `{"retry":true}` not bypassing the pending-notice 409 and consuming no reservation; 409 precedence over current-row replay; ack success headers/session reference. RED is not claimed for behavior that already existed; these are labelled regression coverage. Remaining partial matrix is documented.
- **CL-4 (low): retention failures not logged.** Scheduler `onFailure` and startup/reconcile retry failures now log sanitized codes/state only, never deadlines, ids or content.
- **CL-5 (low): failed read/extract sweeps not recorded as degraded.** Router now tracks `sweepDegraded`, includes it in capability degradation, refuses new starts as `503 extraction-unavailable`, and lets current-generation reads continue where safe; successful sweeps clear it.
- **CL-6 (low): lock scope/order weaknesses.** The single-process lock is now acquired **before** private-store construction/reconcile, keyed to the auth/private database path (`.extraction-lock.sqlite`), and the lock tests include real two-process contention plus same-process and stale-owner cases. PID-only liveness reuse remains a documented limitation (fail-closed).
- **CL-7 (info): version-rollback sweep guard.** Expiry/acknowledgement deletion now only removes rows whose extractor version differs from the current generation; a notice whose old version equals the current version cannot delete current rows.

## Gates

- First full/API run after these changes failed one route test whose expectation predated the new degraded-mutation semantics (ack after failed sweep now returns `503 extraction-unavailable`); the failure is preserved, the expectation was corrected to the contract semantics, and full/API were rerun.
- Final full maintained: **1098/1098 passed**, 322.42 s, exit 0.
- Final API: **864/864 passed**, 251.82 s, exit 0.
- Typecheck PASS, build PASS, audits 0, publication safety/tests PASS, secret verification PASS.
- New lock two-process contention test PASS; unavailable-router capability test PASS; timer-precision evidence recorded.

## Remaining limits

- Claude's review of this correction commit is pending; Codex PASS applies to the previous commit (`d8b5c11`), so a final exact-commit independent re-check may be required before checkpoint PASS.
- No spawned production-server fault test; degraded-wiring behavior is source/component-tested.
- T-U-1..T-U-8 remains partial (HTTP multi-generation matrix, ack/expiry races, measured long-run precision, browser UI warning CP-P10); dashboard full-suite gate remains open separately; no owner acceptance.
- No push, merge, deployment, real records, owner runtime or provider access; frozen `e6a4316` untouched.
