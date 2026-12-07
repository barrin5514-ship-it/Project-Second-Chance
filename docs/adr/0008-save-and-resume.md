# ADR 0008 — account save-and-resume and the encrypted employment-notice draft

- Date: 2026-12-07
- Status: implementation choice, awaiting independent verification and owner merge approval
- Scope: owner direction of 2026-12-07 (approved: account-based save-and-resume, accurate progress
  completion states, and a drafting editor whose work survives a reload)
- Related: `docs/process/API-CONTRACT-SAVE-RESUME-2026-12-07.md`,
  `docs/evidence/SAVE-RESUME-TDD-2026-12-07.md`, FR-14, FR-15, NFR-14, R05, R11, R12, R17, R25

## Context

The dashboard path and the employment-notice walkthrough were browser-only in the existing UI. The PRD requires
that a draft use user-confirmed facts, require review and approval before copy/export, and never auto-send (FR-14,
FR-15). NFR-14 requires saved work to survive ordinary failures. The PRD's “Notice / Draft” logical schema calls
for a draft body reference, a version, an approval version and approval time, and explicitly warns that notices,
drafts and other sensitive content must not be stored unprotected in SQLite.

The project already has:

- SQLite metadata, Argon2id accounts, server sessions, account lifecycle/deletion and ordered account purge;
- loopback/Host, exact Origin, CSRF and strict local JSON parsing in the saved-resources routes;
- an established private-storage AEAD: `apps/server/src/private/crypto.ts` seals and opens AES-256-GCM envelopes
  under a master key held outside the database and repository, with keyed AAD binding owner/record/version.

The owner's approved scope is bounded: one synthetic demonstration account's progress, resume bookmark and
employment-notice response draft. There is no send/file/export action by the server and no new dependency.

## Decision

1. **Fixed progress vocabulary.** The five dashboard steps are exactly `get-started`, `review-documents`,
   `build-plan`, `address-records`, `next-steps`. A state is exactly `not-started`, `in-progress` or `completed`.
   The resume bookmark is `employment-notice`, an integer step `1`–`5`, and document `fictional-notice-001`.
   No client-supplied free text, label, note or account id is accepted.
2. **Explicit progress writes only.** `PUT /api/progress` performs exactly one of two operations: update one named
   step, or replace the resume bookmark. The server never derives one step from another, never marks a step complete
   because a page or walkthrough was visited, and never changes a step when the resume position is saved. Reads
   return all five steps in canonical order and default missing rows to `not-started`.
3. **Progress persistence.** Two owner-keyed SQLite tables:
   `dashboard_progress(owner_id, step_id, state, updated_at)` with primary key `(owner_id, step_id)`, and
   `dashboard_resume_position(owner_id, walkthrough, step, document_id, updated_at)` with primary key `owner_id`.
   Rows are read back through enum validation. An unknown stored step, state, walkthrough, step number or document
   id is tampered data and produces `503 unavailable`, never a silent default.
4. **Draft persistence and encryption.** One `employment_notice_drafts` row per account stores only:
   - an authenticated-encryption envelope (`envelope BLOB`) produced by the existing `sealEnvelope` with
     `kind = 'blob'` and AAD `psc1|blob|<owner>|employment-notice|response-draft|v<version>`;
   - the monotonic `version`;
   - a keyed SHA-256 content binding (`content_binding`) computed with the existing private key material through
     `draftContentBinding` (HMAC, not a plaintext hash);
   - nullable approval columns (`approval_version`, `approval_binding`, `approved_at`) and timestamps.
   No plaintext column, file, reversible encoding or log line is written.
5. **Approval binding.** `POST /api/drafts/employment-notice/approval` requires the current `version`. The server
   opens and validates the stored envelope, then stores `approval_version = version` and
   `approval_binding = content_binding`. A stale version is `409 conflict`. A save of different text clears the
   approval columns in the same SQLite write. Re-saving byte-identical text increments the version but keeps the
   approval because the keyed content binding is unchanged. A row whose approval metadata no longer matches its
   content fails closed rather than reporting an approval.
6. **Bounded text.** Draft text is 1–8000 JavaScript characters and at most 16384 UTF-8 bytes, with C0 controls
   other than tab, line feed and carriage return rejected. The PUT transport body limit is 64 KiB (enough for the
   bounded text after JSON escaping); the approval body limit is 1 KiB. Empty text is rejected; `DELETE` removes
   the draft.
7. **No send/file/export.** The API has no route that transmits, files or exports a draft. `POST /send`, `/file` and
   `/export` fall through to the generic `404`. Approval only records that the user reviewed this exact content;
   copying remains a browser action.
8. **Security order and lifecycle.** Both routers run `no-store` headers → loopback Host → authenticated session →
   exact Origin → CSRF for mutations → exact `application/json` media type → bounded body → strict body shape →
   server-derived owner query. They are mounted after the existing global account-lifecycle guard. Disabled or
   deleting/deleted accounts receive `401`. Successful responses set the existing one-way `X-PSC-Session-Ref`.
9. **Account purge.** `createAccountPurge` removes progress, the resume bookmark and the draft row before the
   account row, alongside saved resources and manual assertions. A purge failure aborts account deletion. A fallback
   purge remains wired if the draft store itself failed after private storage opened.
10. **Fail closed when storage is unavailable.** If private storage cannot initialize, the draft router stays
    mounted behind the same auth/Origin/CSRF checks but every operation returns `503`, rather than pretending the
    draft is absent. Progress stays available because it needs only the account database.

## Schema

```sql
CREATE TABLE IF NOT EXISTS dashboard_progress (
  owner_id TEXT NOT NULL,
  step_id TEXT NOT NULL,
  state TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (owner_id, step_id)
);

CREATE TABLE IF NOT EXISTS dashboard_resume_position (
  owner_id TEXT PRIMARY KEY,
  walkthrough TEXT NOT NULL,
  step INTEGER NOT NULL,
  document_id TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS employment_notice_drafts (
  owner_id TEXT PRIMARY KEY,
  envelope BLOB NOT NULL,
  version INTEGER NOT NULL,
  content_binding TEXT NOT NULL,
  approval_version INTEGER,
  approval_binding TEXT,
  approved_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

## Alternatives rejected

- **Browser `localStorage`/`IndexedDB` as the source of truth.** No account isolation, no reload across devices, no
  account purge, and it conflicts with the owner's account-based save-and-resume scope.
- **Plaintext or reversible draft text in SQLite.** Directly violates FR-03/the PRD's sensitive-content rule and
  R12. The project already has an AEAD envelope; a second scheme would be unjustified.
- **A separate draft blob file.** The private document store's file lifecycle is built for uploaded documents and
  large blobs with staging/reconciliation. A single small draft is simpler and safer as an authenticated envelope
  row; it avoids a second file-lifecycle surface and keeps purge atomic in SQLite.
- **Approval as a client boolean or a label only.** A client flag or `approved = true` column does not bind approval
  to content; editing after approval would leave an approved label on new text. The version + keyed binding makes
  the stale approval detectable and rejects stale approval requests.
- **Version-only approval binding.** It would either clear approval on a byte-identical re-save or require a
  separate “same content” special case. The keyed content binding is exact, does not store a plaintext-derived
  reversible value, and lets a stored row's content and approval be checked together.
- **A server-side send/file/export endpoint.** Explicitly out of scope and prohibited by FR-15/R17.
- **A new dependency or ORM.** `better-sqlite3` and the existing `node:crypto` envelope are sufficient.
- **Free-text step names, notes or document names.** They would accept unbounded user content and make completion
  claims unverifiable. Fixed enums keep the progress model exact.

## Consequences

- A reload can restore the five steps, the walkthrough bookmark and the draft from the account.
- Draft plaintext exists only in request/response memory and inside the AEAD envelope at rest. SQLite, the database
  file and logs contain no plaintext; tests scan the file for a synthetic canary.
- A changed draft loses approval atomically; the client must approve the new version before enabling copy.
- Tampered ciphertext, version, content binding or approval metadata returns `503 unavailable` and is not silently
  repaired or exposed. `DELETE` does not decrypt, so an owner can discard a tampered row safely; a subsequent read
  returns `null`.
- Account deletion removes these rows before the account row. A purge failure blocks deletion.
- No new dependency, no `apps/web` change, no provider request and no send capability.
- Rate limiting is not added. The mutations are small, per-account SQLite operations with no provider cost; this can
  be revisited if abuse appears.

## Assumptions and open owner questions

Assumptions recorded for this implementation (human answers were not available in the non-interactive build):

- The five dashboard path slugs map to the existing UI path labels (`Get started`, `Review documents`,
  `Build your plan`, `Address records`, `Next steps`).
- The walkthrough has five steps, matching the existing `EmploymentJourney` UI.
- The only walkthrough fictional document is the existing `fictional-notice-001` sample; no new document identity
  is introduced.
- One employment-notice draft per account is the approved scope; multiple notices/drafts are not implemented.
- Approval is an explicit separate action; the client sends the version it displayed.

Open owner questions (outside this scope; not acted on):

- Should a completed walkthrough clear or retain the resume bookmark automatically? This implementation retains it
  and never changes step states implicitly.
- Should multiple employment notices or multiple drafts per account be supported in a later slice?
- Should approval be tied to a version number as well as the content binding in the API response, or is the
  computed `approved` boolean sufficient for the UI?
- Should these endpoints gain a server-side rate limit before any hosted demonstration?

This ADR records an implementation choice. It is not owner acceptance, independent verification, merge approval,
legal review or production-readiness evidence.

## Amendment — 2026-12-07 review follow-up

- **Decision 5 (approval binding) is extended, not replaced.** `DELETE /api/drafts/employment-notice/approval`
  clears `approval_version`, `approval_binding` and `approved_at` for the current row and returns the draft with
  `approved: false`; it returns `404` when no draft exists and does not change the text or `version`. The approval
  route's `Allow` header is `POST, DELETE`.
- **Decision 4/5 (draft writes) is extended.** `PUT /api/drafts/employment-notice` now takes exactly
  `{ text, expectedVersion }`; `null` creates-only and an integer updates-only the exact stored version. A mismatch is
  `409 conflict` with nothing written. The check and write share one SQLite transaction and the update is
  additionally guarded by `WHERE version = expectedVersion`.
- **Decision 8 (security order) is extended.** Every mutation of progress, the draft, its approval and saved
  resources also requires `X-PSC-Session-Ref` equal to the current session reference. A missing or different value is
  `409 account-changed` after authentication/Origin/CSRF and before the body parser, with no store read or write.
  Saved-resource responses now set the same header, and their payload includes the catalog's approved
  `summaryEn`, `summaryEs`, `limitationsEn` and `limitationsEs` verbatim.
- The session reference remains a one-way label, not an authenticator, and it is not stored.

The earlier sections remain the historical record of the first implementation.
