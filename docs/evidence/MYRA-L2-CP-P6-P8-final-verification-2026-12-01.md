# CP-P6/P7/P8 — final independent verification (Claude APPROVED + Codex PASS) (2026-12-01)

Status: final verification record for the CP-P6 retention/acknowledgement re-derivation and CP-P7/P8 wiring/deadline-scheduler checkpoint. Both independent reviewers verified the **final exact commit** `0ec764a` after two correction rounds. This is implementation-checkpoint verification only; it is **not owner acceptance**, merge approval, or closure of security, publication, integration or dashboard gates.

## Final commit

`0ec764a7139229d7dbe572b672daef9a0ec9bcf6` (parent `977cf10`, baseline verified `d8b5c11`; clean tree).

## Claude final review — APPROVED

- Reviewer: Claude Code (Opus 5.5), independent; did not author the implementation. Read-only review plus targeted tests.
- Verdict: **APPROVED** for the reviewed tree state. CL-1..CL-7 and CL-R1..CL-R3 closed; two low/info observations only (source-level lock-order assertions are defence in depth; lock released before HTTP close drains, pre-existing; degraded-wiring recovery requires restart, fail-closed/disclosed).
- Targeted run: 10 extraction/lock/config/integration/hygiene files, **134/134 passed**; targeted CL-R selection 7 passed; `tsc --noEmit` exit 0.
- Limitations preserved: full/API/build/publication/secrets not rerun by Claude; no observed RED for the newest regression tests; contract branch `dc09128` separately reviewed earlier.

## Codex final verification — PASS

- Reviewer: Codex (codex-cli, independent; DeepSeek builder), exact commit, clean isolated clone with copied dependencies, no uninstalled overlay; clean before/after; historical evidence preserved.
- Verdict: **PASS, findings []**.
- Full maintained: **1101/1101 passed**, 71 files, 351.59 s, one attempt, no retry-to-pass.
- API: **867/867 passed**, 51 files, 276.42 s, exit 0.
- typecheck PASS, build PASS (chunk warning only), publication scan PASS, secrets PASS; inline degraded-router probe 12/12 checks (auth rejection, authenticated 503/Retry-After, safety headers); dependency inventory complete/no uncommitted overlay.
- Prior findings: Codex F1–F6 and Claude CL-1..CL-7 / CL-R1..CL-R3 addressed within the verified scope.
- Preserved limits: no spawned production-server wiring-failure/shutdown fault test (source-level); T-U HTTP multi-generation/ack-expiry race matrix partial; timer precision is a measured sample, not a guarantee; PID-reuse lock liveness remains fail-closed limitation; no browser/UI acceptance, CP-P9/CP-P10; publication-history/minimum-Node/process census not performed; owner acceptance absent.

## Evidence chain

- Contract approval: `dc09128` (Option B) via Codex PASS (`0b12d6a`/`a732cc4`).
- CP-P6 re-derivation: `e423dcd` (RED/GREEN evidence).
- CP-P7/P8 wiring/scheduler: `fd03aaa`; corrections `4866e8c`, `1d45eb6`, `d8b5c11` (Codex PASS), then Claude-driven `331668b`, `977cf10`, `0ec764a` (final PASS/APPROVED).
- RED evidence is labelled per group; post-implementation acceptance tests are labelled regression, not RED. Historical failures/gates remain preserved.

## Still OPEN (not closed by this record)

- Owner acceptance/merge; dashboard full-suite stability gate (Codex `acd3740` run was 1147/1148 under host contention — clean-host rerun pending); integration/UI wiring and CP-P10 warning UI; CP-P9 manual-assertion path preserved/unimplemented; security/publication-history/process-census gates; T-U full matrix; spawned-server fault tests.
- No push, merge, deployment, real records, owner-runtime access or provider transmission; frozen `e6a4316` untouched.
