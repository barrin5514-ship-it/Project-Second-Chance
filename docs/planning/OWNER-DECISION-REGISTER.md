# Owner Decision Register — 2026-11-30

Permanent record of owner decisions resolved on 2026-11-30. Historical OD packet: `docs/evidence/MYRA-L2-owner-decision-packet-2026-11-30.md` (commit `8c7338d`). This register does not rewrite the original provenance limitation.

## Decisions

| # | ID | Owner decision | Status |
|---|---|---|---|
| 1 | OD-1 | Separate HKDF-SHA256 subkeys `extraction-key-v1` and `extraction-index-key-v1` from the existing master key; ADR-0003 addendum required. | APPROVED |
| 2 | OD-2 | Persist wall-timeout as retryable error; explicit user retry only; no automatic rerun. | APPROVED |
| 3 | OD-3 | Delete outdated extraction results and corrections after extractor-version upgrades; preserve original documents; warn before correction removal; never charge again for system-upgrade reprocessing. | APPROVED |
| 4 | OD-4 | Block extraction routes while feature inactive; preserve original document access and required deletion purges. | APPROVED |
| 5 | OD-5 | Adjustable 10 extraction starts per 10 minutes per account; 60 PATCH requests per minute per account. | APPROVED |
| 6 | OD-6 | Only reviewed/confirmed extracted information enters Myra personalized case context. | APPROVED |
| 7 | OD-7 | No separate page-text route in this MVP slice; future enhancement. | APPROVED |
| 8 | OD-8 | Defer additional secure_delete/WAL physical-erasure mitigation; mandatory encryption/deletion/authorization/backup/privacy remain; no guaranteed physical-erasure claim. | APPROVED |
| 9 | OD-9 | Single-process lock with concrete safe stale-lock recovery; never silently delete a live lock. | APPROVED |
| 10 | OD-10 | Continue bounded authorized processing after client disconnect; prevent duplicate processing; respect deletion invalidation. | APPROVED |
| 11 | OD-11 | Plaintext generic structural `field_id` labels only; encrypt sensitive values; no personal information in structural labels. | APPROVED |
| 12 | OD-12 | Original 14-finding review unrecoverable; authorize fresh comprehensive Codex independent contract review; preserve provenance limitation. | APPROVED |
| 13 | R13 | Controlled synthetic-only uploads approved for capstone; synthetic-only boundary enforced; no real/untrusted documents; R13 remains blocker before real-user access/public release; no complete upload-memory-containment claim. | APPROVED WITH OPEN BLOCKER |
| 14 | ENGINE | Conditional owner acceptance of technical engine checkpoint `7fc6c64`, evidence commit `2572a5b`, synthetic-only development only. Preserve all residual findings. Evidence-only commit has no runtime changes. | CONDITIONAL |
| 15 | F-09 | Approve a narrow manual-assertion path for unsupported/unreadable documents: distinct from automatic extraction, encrypted, authorized, allowlisted fields, provenance, explicit confirmation required before Myra context, labelled not independently verified, deletion protections, no OCR/new dependencies. Estimated additional work 4–8 active hours; implementation at CP-P9 after core persistence/API. | APPROVED |

## Gate effects

- Gate 2 (OD-1..OD-11) is satisfied by this owner approval.
- Gate 1 provenance action is satisfied by OD-12 option B: fresh comprehensive Codex review is required and must not treat P-01..P-14 as an original mapping.
- Gate 3 engine conditional acceptance is recorded; production/real-record authorization is not granted.
- CP-P0 may start only after the fresh Codex contract review and correction of confirmed blocking defects.

## Boundaries

No push, merge, deployment, publication, owner-runtime access, real records, paid processing or unauthorized external AI. R13 must remain visible as a security blocker.
