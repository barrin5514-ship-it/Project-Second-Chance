# CP-P9 — final independent verification (Claude APPROVED + Codex PASS) (2026-12-01)

Status: final verification record for the owner-approved F-09 manual-assertion path (CP-P9). Both independent reviewers verified the **final exact commit** `57e7427`. This is implementation-checkpoint verification only; it is not owner acceptance, merge approval, or closure of security, publication, integration, dashboard or CP-P10 gates.

## Final commit

`57e74271d847085bf5f43ff3782970aa6fb6556e` (parent `5167a33`; baseline CP-P6/P7/P8 verified at `0ec764a`; clean tree).

## Claude final review — APPROVED

- Verdict **APPROVED** for CP-P9 at the exact commit; targeted manual store 16/16 (8 tests incl. N1 regression), manual routes 3/3, route/config 73/73, typecheck PASS.
- F1–F4 and N1 closed; no new metadata-laundering path. Low nonblocking findings recorded:
  - L1: field/page validation is in the store after resource lookup rather than the resource-independent allowlist (status/ordering deviation only; no extra existence leak beyond uniform 404).
  - L2: an attacker with database write access could roll the entire row back to an earlier authenticated revision (same residual limitation as extraction reviews; no external monotonic counter in this slice).
  - L3: A17 coverage gaps (case-deletion cascade route test, no-usable-text/error-document manual context, stronger “existing extraction unchanged” assertion, documented POST replay duplicate semantics).
  - I1: plaintext `field_id`/`page`/`confirmation_state` structural columns; values/labels encrypted. Contract wording may warrant owner confirmation that this metadata is acceptable (it matches extraction review metadata).
- Full/API/build/publication/secrets were not rerun by Claude; builder/Codex figures cover those separately.

## Codex final verification — PASS

- Reviewer: Codex, independent; exact commit, clean clone with copied dependencies; clean before/after; diff 3 files (store, regression test, append-only evidence) reviewed.
- Full maintained: **1113/1113 passed**, 72 files, 371.91 s, one attempt.
- API: **879/879 passed**, 52 files, 298.19 s, one attempt.
- N1: **RESOLVED** — stale edit returns 409; `data_version` rollback and `payload_version` tamper fail integrity; rejected mutations leave rows/revisions unchanged. 50 independent synthetic assertions passed.
- typecheck/build/publication/secrets PASS; publication self-tests 12/12 and history tests 8/8.
- **Publication history remains BLOCKED** by the pre-existing reachable commit `19c3e8a` / `.probe-a7/out.txt` session-cookie finding; target commit has zero findings. This is a preserved open blocker, not introduced by CP-P9.
- No new Codex findings; missing coverage: no browser/E2E, live provider, real records, recovery rehearsal, dependency audit; historical RED ordering not replayed.

## CP-P9 scope verified

- Encrypted manual values/labels with manual-assertion AEAD AAD; closed field enum/page/value validation (NFC/control/bidi/PUA/FFFD/whitespace); pending/confirmed/revoked; append-only encrypted revision history; authenticated dataVersion/payloadVersion; CAS; per-document caps; confirmed-only context entries labelled `manual-assertion` / `notIndependentlyVerified`; document/case deletion cascade; no extraction-field mutation and no engine run; manual endpoints available while extraction is inactive; route-local parsing/F-11/F-06 handling; shared mutation budget.
- Migration v3: valid pre-P9 v2 databases advance transactionally to v3 with row preservation; older cascade-less/incomplete v2 databases still fail closed by design.
- OD-9: lock file remains in `dataDir`; SQLite `BEGIN IMMEDIATE` owner row gives safe stale recovery/never unlinks a live lock; amendment assessment recorded (no owner amendment required unless owner intended plain-file format specifically).

## Remaining open

- Owner acceptance/merge; security/publication-history gates (including pre-existing publication blocker); dashboard clean-host Codex PASS recorded separately for `acd3740`; CP-P10 UI warning/frontend integration; spawned production-server fault tests; full T-U/HTTP race matrix; A17 low coverage gaps; CP-P9 owner confirmation of structural metadata if desired.
- No push, merge, deployment, real records, owner-runtime access or provider transmission; frozen `e6a4316` untouched.
