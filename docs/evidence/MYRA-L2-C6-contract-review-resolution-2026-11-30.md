# MYRA-L2 — resolution of C6 §19 contract review findings R1–R14 (2026-11-30)

Status: builder-lane contract/ADR/acceptance resolution. **Affected implementation remains held** pending a fresh independent review of the amended contract commit. This record is not an independent review, not Codex verification and not owner acceptance.

## Reviewed target and review record

- Contract amendment reviewed: `f9b61117f4e8c64dffd867dffaf9b5a35216716e` (parent `12450ae`) on `feature/myra-l2-persistence-contract`.
- Previous builder ADR/acceptance record: `b6ff08ac462f8fb69aacb29edd1ff329beed990f` on `feature/myra-l2-persistence` (parent `aa173ea`).
- Independent review record: `b4a5a090a19573c0cdbb762b2bf4bc2b220be476` (cherry-picked to persistence as `a622d9e`), verdict **CHANGES_REQUIRED** with R1–R14 and a missing-tests list. Reviewer agent-1, owner-authorized failover; not Codex; not owner acceptance.

## Builder resolution commit

Contract branch `feature/myra-l2-persistence-contract`: **`0ee2156818a15b54c168ef58c83bc8a4766e3563`** (parent `f9b6111`; amended locally only to remove an EOF whitespace error before fresh review). Files: `docs/architecture/MYRA-L2-persistence-api-contract.md`, `docs/review/MYRA-L2-security-acceptance-2026-11-30.md`.

Resolution mapping:

- **R1 (version deletion warning gap):** §5.3 finalize and §5.5/§5.7 restart text now explicitly defer to §19; the extract route must return 409 `upgrade-acknowledgement-required` before claim/engine when a pending notice exists, and no version-mismatched row may be destroyed before acknowledgement/expiry; §19 supersession list now includes §5.3, §6.1, §6.2, §6.5, §6.8, §9.4, §11, §14 and §18.
- **R2 (warning schema):** normative §19.7 `upgrade` object (`oldExtractorVersions`, `newExtractorVersion`, `reviewLoss`, `deletionAt` epoch ms, `deletionAtIso`) for latest 200 and 409; §6.1 error-body allowance updated.
- **R3 (30-day guarantee/sweep failure):** §19.8 guarantees startup sweep (even inactive), periodic bounded sweep (≤60 minutes) and opportunistic reads; documented bounded overshoot; sweep/DB failure fails closed with capability degraded and new starts refused; sanitized counts only; no engine/provider/charge.
- **R4 (no silent destructive re-extraction):** 409 pending-notice gate; no engine/reservation/deletion; `{"retry":true}` cannot bypass; failed new extraction never deletes outdated data.
- **R5 (ack API contract conflicts):** §19.9 defines F-11/A13 precedence, 200 JSON body with ids/acknowledged/deletionAt and provenance/no-store/nosniff, inactive 503, 429/Retry-After, 415/413/400, uniform 404 only after valid input, concurrent/sequential idempotency, DB-failure rollback to 503 with notice retained; A20 updated from 204 to 200 JSON.
- **R6–R10:** ack global-parser bypass (app.ts) and CP-P8 file/dependency inventory; multi-notice/generation invariants and reconciliation repair both directions; migration `expires_at` named; CP-P7 (wiring/startup sweep/inactive mode/lock/real engine) vs CP-P8 (warning/409/ack/expiry/periodic sweep) ownership split; §11 adds T-U-1..T-U-8; acceptance doc A10 amended and A20–A22 added; §14/§18 stale Codex-only and CP-P0→P7 wording updated with attributed failover; traceability pinned to contract `0ee2156` in ADR-0006.
- **R11–R14:** ADR BOM removal and EOF-amend provenance recorded; advance-notice/no-charge tests specified; CP-P10 UI persistent-warning/destructive-confirmation requirements added; C6-8 independent behavioural-verification row added to the matrix.

## Holds and next actions

1. Fresh independent review of contract `0ee2156` (reviewer must not be the author) is required before any affected implementation.
2. After review resolves: re-derive CP-P6 retention/acknowledgement coverage against reviewed semantics, advance CP-P7 wiring/startup reconcile, CP-P8 acknowledgement/retention/expiry, CP-P9 manual assertions, CP-P10 UI and integration.
3. Existing CP-P6 corrections `a74fa14` are not final acceptance evidence for F-08 retention/acknowledgement and are explicitly re-derived; the accepted dashboard checkpoint `e6a4316` and its remediation commits are untouched.
4. No product code, schema or tests changed in this resolution; no push, merge, deployment, real records, owner runtime or provider transmission occurred.
5. Contract worktree has no installed dependencies, so `check:publication`/`test:publication` could not run there; the earlier independent review's repository text scan covered the three changed files, and this record retains that limitation for the fresh review.
