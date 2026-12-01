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
