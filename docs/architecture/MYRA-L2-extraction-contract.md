# MYRA-L2 Extraction Contract (draft for independent security review)

Date: 2026-11-29. Base: `33e98318b1a19c035deced3d9266d929d45d74d7`.
Status: contract-first proposal; dependent implementation must not begin until independent review.

## Scope

Local extraction of already-uploaded synthetic PDF documents into provenance-bearing text and candidate fields, secure persistence, owner review/correction, and an authorized case-context/read interface. No external OCR, AI, provider, real records, new upload formats, or document execution.

## Data model / persistence boundary

New encrypted-at-rest table `private_extractions` in the existing private SQLite database:

- `id TEXT PRIMARY KEY`
- `owner_id TEXT NOT NULL`
- `case_id TEXT NOT NULL`
- `document_id TEXT NOT NULL`
- `document_sha256 TEXT NOT NULL`
- `extractor_version TEXT NOT NULL`
- `status TEXT NOT NULL CHECK (status IN ('ready','unsupported','error'))`
- `data BLOB NOT NULL` — authenticated-encrypted JSON payload
- `data_version INTEGER NOT NULL`
- `created_at INTEGER NOT NULL`
- `updated_at INTEGER NOT NULL`
- `UNIQUE (owner_id, document_id, extractor_version, document_sha256)`

All reads require `owner_id + case_id + document_id`; foreign resources return the existing indistinguishable not-found outcome. No extraction row may outlive an authorized document/case read; stale checksum/version rows are rejected by checksum compare. Deleting a document/case removes associated extraction rows. Extracted content is never stored in plaintext DB columns, logs, temp files, browser storage, or test artifacts. Encryption uses the existing private-data key material and an extraction-specific AAD bound to owner, case, document, data version and extractor version. No new key system.

Encrypted payload shape (JSON):
`{ extractorVersion, documentSha256, pages:[{page:number,text:string,charStart:number,charEnd:number}], fields:[{id,key,value,state:'extracted'|'corrected'|'confirmed'|'unknown',source:{page,start,end,excerpt}|null}], warnings:string[] }`

Fields are candidate/provenance data, never legal advice or verified deadlines. Missing values are `unknown`; no inference is stored as extracted fact.

## API contract

All routes are authenticated, exact-Origin/CSRF protected mutations, owner-authorized, no-store; unknown/foreign IDs return 404-equivalent; private content never appears in logs or query strings.

1. `POST /api/cases/:caseId/documents/:documentId/extractions`
   - body: `{}` only (unknown keys 400)
   - 401 unauthenticated; 404 unknown/foreign; 409 document not ready or unsupported state if required; 415 non-PDF; 413/422 resource limits; 503 storage/extraction unavailable.
   - idempotent for same document checksum + extractor version: return existing ready/error/unsupported record, never duplicate.
   - creates a job synchronously for the current local synthetic bounds; response `202` for processing is allowed only if a real durable job implementation exists; otherwise `200` with final safe result.
   - response: `{ extraction: { id,status,extractorVersion,documentSha256,createdAt,updatedAt,fields:[...],pagesCount,warnings } }`; safe fields only, no internal paths/errors.

2. `GET /api/cases/:caseId/documents/:documentId/extractions/latest`
   - 200 safe extraction or 404 when none; authorization identical to document read; stale/mismatched checksum returns 409 or unavailable, never old data.

3. `PATCH /api/cases/:caseId/extractions/:extractionId/fields/:fieldId`
   - body allowlist: `{ state: 'corrected', value: string(<=200) }` or `{ state:'confirmed' }` or `{ state:'unknown' }`; unknown keys 400.
   - exact owner/case/document authorization; source provenance preserved; original extracted value never overwritten; corrected/confirmed value separate with provenance to extractor version/checksum; optimistic `data_version` required to prevent stale overwrite.
   - no arbitrary field creation; no updating pages/text.

4. `GET /api/cases/:caseId/context`
   - owner-authorized, safe confirmed/corrected extracted fields and provenance only; no documents/raw text unless explicitly needed; designed for future Myra server-side use, not direct provider access. No external transmission.

## Extraction behavior and bounds

- Formats: existing validated `application/pdf` only. No upload-format expansion.
- PDF text extraction is local, deterministic, bounded and isolated from untrusted content. PDF scripts/macros/actions are never executed. Existing structural PDF validation is retained, not described as malware detection.
- Bounds: max 50 pages (existing); max extracted characters per document (proposal 200,000); max pages processed per request; max extraction time/worker memory; oversized/encrypted/unreadable/image-only => `unsupported`/`error` safely, original document preserved, no partial trusted result.
- Source provenance: page number, start/end offsets in extracted text, excerpt; field extraction only from explicit token/line patterns; no invention, no inferred deadlines as verified.
- Unsupported/scanned documents: status `unsupported`, clear user message, manual entry/correction remains possible; OCR deferred.
- Duplicate requests deduplicate; interrupted/restarted processing never marks incomplete extraction ready; stale authorization/document changes fail closed.

## Security acceptance criteria

1. Malformed/oversized/encrypted/50+ page/image-only PDFs fail safely with no resource exhaustion.
2. Cross-account/cross-case/foreign document IDs denied at every read/write.
3. Expired/revoked session during extraction/read/correction yields no stale content.
4. Deleted document/case cannot return extraction data.
5. Extraction data encrypted at rest and absent from logs/temp/browser/download/test artifacts.
6. Original PDF unchanged; extraction binds to checksum/version.
7. Conflicting extracted values preserved; user corrections/confirmations distinguish original vs corrected; optimistic concurrency.
8. Prompt injection text is data only; no tool execution/authorization effect.
9. No external provider/AI/OCR or real data.
10. Existing private-document and A7 session controls remain green; full regression gates pass.

## Implementation order

1. Extraction engine + synthetic fixtures/tests (text PDF, malformed, image-only, prompt-injection, bounds).
2. Encrypted persistence + authorized API routes/tests.
3. Review UI for fields/provenance/corrections + browser workflow.
4. Authorized case-context interface + tests.
5. Independent verification and Codex review.

Changes to this contract require impact analysis and independent review before dependent implementation.
