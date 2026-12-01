# MYRA-L2 CP-P9 manual assertions (2026-12-01)

Status: builder checkpoint evidence for the owner-approved F-09 manual-assertion path (contract §18). Builder evidence only; no independent verification yet, no owner acceptance.

## Prospective RED

- `manualAssertionStore.test.ts` (new, 5 tests) was written before implementation against a stub store. First run: **5/5 failed** behaviorally (`expected 'unavailable' to be 'invalid-value'`, `create failed` for valid creation, no revisions table for delete cascade, tamper listing). The failures were behavioral, not compile errors.
- Route tests for POST/GET/PATCH and context inclusion were added after the store/routes were implemented; they are **regression coverage**, not claimed as RED. This distinction is recorded honestly.

## Implementation

- **Migration:** `private_manual_assertion_revisions` (assertion id/revision/payload/created_at, FK cascade) alongside the existing `private_manual_assertions` table; schema verification now fails closed if the revisions table is missing. No new npm dependency.
- **Store (`manualAssertionStore.ts`):** encrypted manual payloads using the existing extraction key and canonical AAD (`kind: 'manual-assertion'`, binding owner/case/document/assertion id/field id/revision/document sha/`manual-assertion-v1`); closed `fieldId` key enum (`document-type` … `quoted-passage`), page 1..50, value 1..1,000 NFC-normalized units with control/bidi/PUA/FFFD/whitespace rejection via the shared review value predicate; confirmation state `pending|confirmed|revoked`; append-only encrypted revision history; optimistic `dataVersion` CAS on confirm/edit/revoke/delete; caps 200 assertions and 2,000 revisions per document (injectable for tests); no extraction-field creation/mutation and no engine interaction.
- **Routes:** `POST /api/cases/:caseId/documents/:documentId/manual-assertions` (201 JSON), `GET` (confirmed only), `PATCH .../:assertionId` with closed actions `confirm | edit | revoke | delete`; same Host/Auth/Origin/CSRF/session-reference/404 semantics as extraction routes; route-local parser after auth (global-parser bypass extended); 8,192-byte bound; shared PATCH/manual 60 per minute account budget after parsing; 409 version conflict, 422 invalid-value/manual-limit, 415/413/429/503 fail-closed.
- **Context:** only confirmed, current manual assertions enter `GET /api/cases/:caseId/context`, labelled `basis: 'manual-assertion'`, `source: 'manual_assertion'`, `notIndependentlyVerified: true`, with no fabricated span/original; pending/revoked/deleted excluded. Entry/byte bounds remain enforced.
- **Deletion:** existing document/case purge removes manual assertions; revision rows cascade. Extractor upgrades do not delete manual assertions.
- **Wiring:** production router receives the manual store; feature remains behind the default-off extraction flag and synthetic-only boundary. Manual assertions do not require extraction activation (they are independent user-provided data and never trigger an engine run).
- **Safety:** manual values never enter engine input, never become extracted fields/spans, are encrypted at rest, and no manual value is logged or returned in errors.

## Tests run (targeted)

- Manual store **5/5**, route manual tests **3/3**, migration **7/7**, extraction route suite typecheck PASS.
- Route tests cover create/pending-hidden, confirm/context inclusion, edit-reconfirm, revoke/context exclusion, no extraction mutation/engine calls, encryption at rest, foreign 404, invalid field/value/malformed body, version conflict, document-deletion cascade, and F-06 local-parser bypass (anonymous malformed body → 401).

## Limits / remaining

- Full maintained/API/build/audit/publication/secrets gates and independent Codex/Claude verification of this CP-P9 commit are still pending.
- No frontend/API client for manual assertions yet; CP-P10 UI (including the persistent retention warning) remains later.
- No pagination; GET returns all confirmed assertions for the document bounded by the caps/response limit. No fuzzy matching to extraction fields (out of scope by contract). Caps are tested at store level with reduced limits; no HTTP-level cap exhaustion test yet.
- Manual path is available while extraction is inactive by design; this is recorded for reviewer scrutiny.
- No push, merge, deployment, real records, owner-runtime access or provider transmission; frozen `e6a4316` untouched.

## Dated amendment — activation boundary and Codex verification corrections (2026-12-01)

**F4 clarification (activation boundary):** the default-off `PSC_EXTRACTION_ENABLED` flag gates the extraction engine/capability routes (start/read/ack context availability), **not** the approved manual-assertion path. Manual assertions are intentionally available while extraction is inactive because they are user-provided data that never starts the engine; they still require Host/Auth/Origin/CSRF/session-reference/ownership, closed parsing, rate limits and encryption. The earlier wiring paragraph's "behind the default-off extraction flag" phrasing applies to the engine path, not manual endpoint availability.

**Codex verification corrections (append-only):**
- **F1 (tampered metadata re-authentication):** manual updates now validate the complete existing authenticated record (payload versus row metadata/AAD) before constructing any replacement revision; a tampered row fails closed and cannot be legitimized by confirm/edit.
- **F2 (v2 database advancement):** extraction schema version advanced to **3** with a transactional forward migration from a valid pre-P9 version-2 database that adds the manual-revision table while preserving existing rows; regression starts from the pre-P9 v2 shape. Existing v2 DBs without the deadline column still fail closed as recorded for CP-P6.
- **F3 (revocation at revision cap):** revocation remains available at the per-document revision cap by becoming a bounded delete of that assertion (no new revision appended), so a confirmed assertion can always be removed from context while preserving the approved storage bound; documented semantics.
- **F4:** clarified above.

**N1 correction (Codex final verification of `5167a33`):** Codex reproduced an unauthenticated `data_version` rollback that could let a stale edit through, and noted `payload_version` was not validated. Manual payloads now authenticate `dataVersion` and `payloadVersion`; `decode()` requires them to match the row (`payload_version === 1`) and `update()` validates the complete existing record before constructing a replacement. New negative regressions cover stale-edit rejection, `data_version` tamper fail-closed and unsupported `payload_version` fail-closed. Final builder gates after this correction: full **1113/1113**, API **879/879**, typecheck/build/audits/publication/secrets PASS.
