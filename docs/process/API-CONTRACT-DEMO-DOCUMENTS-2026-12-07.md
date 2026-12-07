# API contract — bundled demonstration documents and saved-resource summaries

Status: builder contract note for the 2026-12-07 unified Document Assistance slice. Synthetic/fictional data
only. This note is not independent verification, owner acceptance, merge approval or a production-security claim.

## Bundled demonstration catalog

The server generates three fixed, clearly fictional PDFs at startup from server code. Every page carries a
`FICTIONAL DEMONSTRATION DOCUMENT - NOT A REAL LEGAL RECORD` line. The exact plaintext SHA-256 of each document
is the extraction allow-list; the hashes are not accepted from a client.

- `demo-pre-adverse-notice` — fictional employer, pre-adverse-action marker, investigative-consumer-report
  type, reference number and notice date.
- `demo-court-hearing-notice` — fictional court, case number and hearing date.
- `demo-reentry-appointment-notice` — fictional issuing office, reference number and appointment date.

## `GET /api/demo-documents`

Signed in, loopback `Host` only, `Cache-Control: no-store`, `X-PSC-Session-Ref` response header.

```json
{
  "documents": [
    { "id": "...", "titleEn": "...", "titleEs": "...", "summaryEn": "...", "summaryEs": "..." }
  ]
}
```

No bytes, hash, filename or stored-document id is exposed. Signed out: `401 {"error":"unauthenticated"}`.
Foreign Host: `403 {"error":"forbidden"}`. Unsupported method: `405` with `Allow: GET`.

## `POST /api/demo-documents/:id/open`

Signed in, loopback `Host`, exact approved `Origin`, CSRF header, current `X-PSC-Session-Ref`; no request body.
The catalog bytes are stored through the same encrypted private-store path as an upload, in one server-owned
demonstration case per account.

```json
{ "caseId": "case_...", "documentId": "doc_..." }
```

- Replaying the same catalog id returns the same ids.
- If the person deleted the document, it is re-created in the same reserved case.
- If the person deleted the case, a new reserved case and document are created.
- Unknown catalog id: uniform `404 {"error":"not-found"}`.
- Missing/stale session reference: `409 {"error":"account-changed"}`.
- Bad Origin or missing CSRF: `403 {"error":"forbidden"}`.
- Existing per-account case/document limits still apply; a limit refusal is
  `400 {"error":"invalid-request"}`.
- Account deletion purges the reserved case, its encrypted documents and the server-owned mapping rows.

## Extraction gate

`PSC_EXTRACTION_ENABLED` remains the feature switch. When enabled, extraction start, extraction reads, review
mutations, invalidation acknowledgement and manual assertions require the stored document's plaintext SHA-256
to be in the bundled catalog. Myra consolidated context also omits documents outside the allow-list, including
any legacy extraction rows.

For an owned, ready document whose plaintext hash is **not** in the catalog:

- `POST /api/cases/:caseId/documents/:documentId/extractions` → `404 {"error":"not-found"}`
- `GET .../extractions/latest` → `404 {"error":"not-found"}`
- `PATCH .../extractions/:extractionId/fields/:fieldId` → `404 {"error":"not-found"}`
- `POST .../extractions/invalidation/ack` → `404 {"error":"not-found"}`
- `GET/POST/PATCH .../manual-assertions` → `404 {"error":"not-found"}`
- `GET /api/cases/:caseId/context` → `200`, but the non-catalog document contributes no extraction or manual
  context entries.
- Upload, document metadata read and encrypted download are unchanged (`201`/`200`); the upload is stored.

With extraction disabled, the existing `503 {"error":"extraction-inactive"}` (or the existing
`extraction-unavailable` degradation response) is returned before the catalog gate. Another account's ids,
malformed ids and non-catalog documents all receive the same uniform `404`.

## `GET` / `POST /api/resources/saved`

Unchanged except that every returned resource now includes the approved catalog-backed fields
`summaryEn`, `summaryEs`, `limitationsEn`, `limitationsEs`, resolved from
`apps/server/src/legal/authoritativeCorpus.ts` at read time. They are not stored per account and are never
invented.
