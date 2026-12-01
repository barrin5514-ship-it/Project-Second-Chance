# MYRA-L2 CP-P6 — case context and F-08 upgrade warning

Date: 2026-11-30. Branch `feature/myra-l2-persistence`, base CP-P5 correction `2546d43`. Builder: DeepSeek.
Status: implementation checkpoint; independent verification pending. This is builder evidence only.

## Scope delivered

- `GET /api/cases/:caseId/context` (contract §6.7):
  - Owner-authorized, read-only, active-only route with uniform 404 for malformed/foreign/unknown/non-ready cases and 405 with `Allow: GET`; session provenance headers and no-store/nosniff apply.
  - Includes only fields whose latest authenticated review is `confirm`, `correct` or `mark-unknown` on current-generation `ready` extractions of `ready` documents in the case. Unreviewed fields, reverts, page text, warnings-only data, document names and other cases are excluded (OD-6).
  - Entry shape: `documentId`, `extractionId`, `fieldId`, `key`, `basis` (`user-confirmed | user-corrected | user-marked-unknown`), `value` (confirmed original text / corrected user value / null for marked-unknown), `original` (state, excerpt text, page-relative source, unknownReason), `extractorVersion`, `reviewedAt`, `revision`.
  - Ordering `(document createdAt, documentId, field order)`; bounds 2,000 entries and 1 MiB serialized, stopping at the last whole entry with `incomplete: true`; no partial/piecemeal entries. Bounds are injectable for test coverage.
  - `synthetic: true` and `contentIsData: true` framing; no page-text route; no provider/AI call and no engine call in this route.
- F-08 upgrade warning foundation (contract §17/§18, OD-3):
  - `extractionStore.reconcile()` no longer silently deletes outdated-generation rows for ready documents/cases; it records a persisted non-sensitive invalidation notice (`owner_id, document_id, old_version → current_version`) and leaves the outdated rows unserved (reads and context remain current-generation only).
  - `GET .../extractions/latest` surfaces `upgrade: { oldExtractorVersion, newExtractorVersion, reviewLoss: true }` while a notice is pending and no current extraction exists.
  - Explicit re-extraction deletes the outdated rows/corrections and clears the notice; `acknowledgeInvalidation` exists in the store but the contract does not yet define an HTTP acknowledgement route (recorded gap for CP-P8/contract review).
- Store additions: `pendingInvalidation`, `acknowledgeInvalidation`, reconcile notice creation; finalize acknowledgement on re-extraction.
- No manual-assertion implementation: CP-P9 remains preserved/unimplemented.

## TDD honesty and deviation

- CP-P6 implementation preceded its route tests in this session. **No prospective RED is claimed for the CP-P6 route/notice behavior.** Tests are post-implementation regression coverage. This is the same recorded process deviation as CP-P5 (R5-10) and requires owner disposition; it is not hidden.

## Correction pass after actual Claude independent review of `fc8c26d`

Claude's independent review returned CHANGES_REQUIRED. Disposition:

- **C6-1 (medium, owner/contract decision, not resolved here):** retaining outdated ready-document rows unserved with a persisted notice conflicts with the literal §5.5/§5.7/A10 "deleted at startup/upgrade" text, while OD-3 and binding §17 F-08 require warning before destructive deletion. Escalated for an owner/contract amendment choosing warn-then-delete-on-explicit-action (with retention bound) or startup-delete-with-notice. CP-P7 startup-reconcile wiring stays held on that decision.
- **C6-2 (medium, owner/contract gap, not resolved here):** no HTTP acknowledgement route is defined; the current store acknowledgement only stamps `acknowledged_at` and would retain outdated corrections. Must be defined so acknowledgement deletes the outdated data or retention is explicitly approved. Recorded deferral; no full "until acknowledged" claim is made.
- **C6-3 (medium, partial):** added notice purge with document deletion and outdated-row exclusion by construction. A scenario with actual reviews attached to an outdated row cannot be constructed through the review store (reviews bind the current generation by design); the limitation is recorded rather than faked.
- **C6-4 (medium, addressed):** added tests for reverted-field exclusion, user-corrected basis/value, byte-bound incomplete with zero partial entries, integrity 503 with no partial list, entry-bound incomplete, and upgrade-notice deletion. Other-case/non-ready exclusions are covered by the existing 404/scope tests and current-generation-only reads.
- **C6-5 (low, addressed):** `pendingInvalidation` now computes real `reviewLoss` from the outdated generation's review rows and the reconcile upsert refreshes `new_version` on a later upgrade.
- **C6-6 (low, partially addressed):** context byte accounting is incremental rather than re-serializing the growing body. The duplicate extraction decryption in the read+review path remains a recorded low-priority optimization.
- **C6-7 (low, addressed):** this document's stale pending-gates line and duplicate Gates heading are corrected; historical claims above are preserved as written.
- **C6-8 (process, owner disposition):** consecutive post-implementation test deviations (CP-P5/CP-P6) remain disclosed. Subsequent behavior changes will follow prospective RED.

## Files

- `apps/server/src/private/extractionRoutes.ts`, `extractionRoutes.test.ts` (context route, upgrade notice, tests)
- `apps/server/src/private/extractionStore.ts` (invalidation notice + reconcile/F-08 behavior)
- `docs/adr/0006-extraction-persistence.md` (dated CP-P6 addendum)
- `docs/evidence/MYRA-L2-CP-P6-context-invalidation-2026-11-30.md` (this file)

## Gates

## Gates

Correction-tree run on 2026-11-30 after the C6-4/C6-5/C6-6/C6-7 fixes:

- Full maintained: **1061/1061 passed**, 67 files, 432 s (`npm test -- --no-cache --maxWorkers=1 --no-file-parallelism --testTimeout=30000`).
- API: **827/827 passed**, 341 s.
- Targeted context/F-08 tests: **7/7 passed** (upgrade warning/retention, notice purge on deletion, reviewed-only inclusion/exclusions, entry bound, byte bound, corrected/reverted/tamper, 404/401/405/inactive).
- Typecheck PASS; build PASS; `npm audit` and `npm audit --omit=dev` 0 vulnerabilities; publication safety, publication tests and secret verification PASS. Publication history retains only the pre-existing unrelated `19c3e8a` blocker.
- Original `fc8c26d` evidence remains historical: full 1058/1058, API 824/824 before this correction pass.



## Limits / next

- The F-08 acknowledgement HTTP surface is not defined by the contract; only re-extraction clears the notice today. A UI/contract decision is required before claiming the full "until acknowledged" requirement.
- F-08 notice rows are created by the startup/reconcile path, which is not yet wired into production startup (CP-P7). Until then this behavior is proven at the store/route level with an explicit reconcile call.
- Context excludes legacy-generation rows by construction; those rows are retained only for the F-08 warning and are never served.
- The hostile-content verbatim test (T-X-4) is not yet added; the route has no provider/fetch path and no page text.
- No UI/API integration exists yet; the dashboard remains UI-only synthetic.
- No real records, owner runtime, providers, push, merge, deployment or publication occurred.
- Independent verification of this exact commit is pending.
