# Myra Case Review: build specification (2026-12-09)

Status: owner-approved feature (2026-12-09), built in the isolated branch `feature/case-review-2026-12-09`, cut from integration commit `3e75b6b`. Nothing here is merged, pushed or deployed. It inherits the unverified-by-merge status of the integration branch it was cut from.

## Safeguards that bind every part of this build

- Synthetic documents only. R13 stays OPEN: no upload of real records, no change to the upload gate. The extractor only reads documents whose SHA-256 is on the server's fictional allow-list; the Case Review pack is added to that allow-list and nothing else is.
- No legal advice, no guilt or innocence statements, no "violation", "illegal", "unlawful", "entitled", "you will win" language, no outcome promises. A flagged item is always a **question for an attorney** ("potential concern to review"), never a finding.
- No invented citations. A citation is shown only when it comes from the reviewed authoritative source catalog (`apps/server/src/legal/authoritativeCorpus.ts`) through a static, reviewed map from rule id to source ids. Where no source applies, the issue says exactly: "No verified source is available in this app for this point." The catalog has official-source pages (not statute text), so citations are source-level, not pinpoint statutory cites. That limit is stated in the report.
- No fabricated evidence: every event and issue carries evidence references (document id, page number, exact excerpt) and a test proves each excerpt appears verbatim on that page of the generated PDF.
- Per-account isolation, sign-in required, CSRF on every mutation, `Cache-Control: no-store` on case data and PDF. A case belongs to the account that opened it; another account gets 404.
- The report is never transmitted. It is generated on request, shown for review, approved by the person, then downloaded by the person. The server stores no copy of the PDF.
- Myra: creating or changing a stored record always needs the person's Confirm card. Ordinary navigation, highlighting and explaining need no card once assistance is on. Myra never says an action happened unless the app read it back.
- English and Spanish for every user-visible string, including the PDF.
- No new live provider session, no spend, no billing change. Tests use fakes.

## What is reused (inspect before writing anything new)

- Encrypted private cases and documents: `apps/server/src/private/privateRoutes.ts`, `privateStore.ts` (`/api/cases`, documents). Several documents per case already work.
- Fictional PDF writer and allow-list gate: `apps/server/src/demoDocuments/*` (`demoDocumentPdf.ts`, `demoDocumentCatalog.ts`, the extraction gate test).
- Extraction and review (MYRA-L2): `apps/server/src/private/extraction*.ts`, field keys `document-type, case-number, court-name, organization-name, stated-date, quoted-passage` with page and span provenance; review UI `apps/web/src/dashboard/DocumentReview.tsx`.
- Authoritative sources: `apps/server/src/legal/authoritativeCorpus.ts`, `authoritativeRetrieval.ts`.
- `pdf-lib` is already a runtime dependency (use it for the report; standard Helvetica, WinAnsi, which covers Spanish accents).
- Myra assistance framework: `apps/web/src/myra/assist/` (registry of `data-myra-control` ids, tier policy, executor with read-back, cards, tours, workflows, page awareness).
- Dashboard shell and views: `apps/web/src/dashboard/DashboardApp.tsx`, i18n catalogs `apps/web/src/i18n/messages/{en,es}.ts`.

## Design decision (reversible, flagged for the owner)

The extractor reads one value per field key per document and is a hardened, independently reviewed isolated process. A timeline needs several dated events per document. Changing the extractor is high risk and slow. Default: the fictional pack ships a **reviewed event index** written by us next to the document text (id, document, page, excerpt, date, kind, plain-language label in en/es). The UI labels the source honestly: "From the fictional case index" for indexed events and "Read from the document" where the extractor's own stated-date/case-number/court fields are shown. The extractor is reused for the document inventory (type, case number, court, party). Replacing the index with extractor output later is a separate, reviewed change.

## The fictional case pack

One fictional case, "State v. Casey Ortiz (fictional)", in a fictional county, 7 documents, 1 to 3 pages each, ASCII text, banner and footer on every page (same convention as the existing demo catalog), deterministic bytes:

1. Notice of Hearing (hearing date A).
2. Charging summary (allegations, with the case number).
3. Order setting hearing (hearing date B, **deliberately different from A**).
4. Probation conditions order.
5. Employment adverse-action letter (references the case).
6. Continuance order (case number with a **deliberately transposed digit**).
7. A second copy of document 1 (**duplicate**, same bytes).

Deliberately missing: proof of service, disposition order. Deliberate sequence anomaly: one order dated before the charging summary it relies on.

## Data model (server module `apps/server/src/caseReview/`)

Event: `{ id, documentId, page, excerpt, date (ISO) | null, kind: 'allegation'|'court-finding'|'confirmed'|'uncertain', labelEn, labelEs, plainEn, plainEs, source: 'case-index'|'extracted' }`. `corrected` overlay per account: `{ date?, label?, note?, correctedAt }`, marked "corrected by you" and never presented as verified.

Issue (deterministic rules, no model): `{ id, ruleId, severity: 'review', titleEn/Es, explanationEn/Es (hedged), evidence: [{ documentId, page, excerpt }], citations: [{ sourceId, authority, title, officialUrl, jurisdiction }], citationStatus: 'verified-source'|'none-available' }`.

Rules: `date-conflict`, `case-number-mismatch`, `duplicate-document` (hash equality, then same key fields), `missing-record` (expected record types absent), `sequence-anomaly`. Every rule has a static reviewed map to zero or more catalog source ids.

Persistence: corrections and report approval in SQLite metadata tables, per owner id; any free text the person writes is encrypted with the existing private-store envelope (follow `manualAssertionStore.ts`).

## API contract (all routes require sign-in; mutations also need CSRF; JSON; `no-store`)

- `GET  /api/case-review/pack` -> `{ title, documents: [{ id, kind, titleEn, titleEs, pages }] }` (public metadata of the fictional pack, still sign-in gated).
- `POST /api/case-review/open` -> idempotent; creates the private case with the 7 documents for this account. Returns `{ caseId, created: boolean }`.
- `GET  /api/case-review/:caseId` -> `{ caseId, overview, inventory[], events[], issues[], missing[], duplicates[], limitsEn, limitsEs }` with corrections applied.
- `PUT  /api/case-review/:caseId/events/:eventId` body `{ date?, label?, note? }` -> the corrected event. Bounded lengths; control and bidi characters rejected; no SSN-like or card-like numbers.
- `DELETE /api/case-review/:caseId/events/:eventId/correction` -> restores the indexed value.
- `POST /api/case-review/:caseId/report/preview?lang=en|es` -> `{ digest, sections: [...] }`. The digest is a SHA-256 over the exact report content.
- `POST /api/case-review/:caseId/report/approve` body `{ digest }` -> marks that digest approved for this account; the digest must equal the current report content.
- `GET  /api/case-review/:caseId/report.pdf?lang=&digest=` -> the PDF, only when `digest` is the approved digest and content still matches; otherwise 409. `Content-Disposition: attachment`. Not stored, not sent anywhere.

## Report contents

Title page with the fictional banner and "Draft for attorney review"; case overview; document inventory; chronological timeline with document and page references; potential concerns with evidence and any verified source; missing information; suggested questions for an attorney (generated from issues, phrased as questions); limitations and disclaimer ("not legal advice, not a finding of any kind, fictional data"). Page footer with page numbers.

## Interface (Claude)

A "Case Review" dashboard view, linked from the dashboard and from Document Assistance ("Review the whole case"). Plain language, no jargon. Sections on one page, each reachable by a skip link: Overview, Documents, Timeline, Concerns to review, Missing information, Report. Timeline events show a kind badge (Allegation, Court finding, Confirmed, Uncertain) with text, not colour alone, a "see the page" evidence link (opens the document page excerpt), and "Correct this" (the person edits; saving is explicit). Keyboard operable, visible focus, reduced motion respected, readable at 320 px, persistent Myra companion unchanged.

"Ask about this case": a written box answered by deterministic matching over the case data (no model, works offline): it returns the matching events or concerns with their evidence, or "I can't answer that from your documents."

## Myra tools (client-side, assist framework)

`case_review_open` (Confirm card, creates the case), `case_review_status`, `case_go_to_event`, `case_highlight_evidence`, `case_explain_event`. Registered only with assistance on; results carry `verifiedBy` read-back labels. Control ids: `case.timeline`, `case.event.<id>`, `case.evidence.<id>`, `case.report.preview`, `case.report.approve`. **Attaching these tools to the live persona is an owner step in Anam Lab** (same as earlier stages); the written guide and the deterministic Q&A work without it. The app sends the live provider only short neutral labels for the fictional case, never excerpts or free text the person typed.

## Tests required (write first, observe RED)

Server: per-account isolation (second account 404); sign-in and CSRF; idempotent open; every event excerpt appears verbatim on its page of the generated PDF; each deliberate defect in the pack is found by exactly its rule and no other rule fires falsely on a clean control case; no issue without evidence; every citation id exists in the catalog; forbidden-language scan over every en/es string and the PDF text; report approval digest binding (changed content gives 409); PDF is valid, contains the disclaimer and fictional banner on every page, and stores nothing; bounded and sanitized corrections.
Web: view renders the case, English and Spanish; keyboard path; evidence links; correction needs explicit save; report cannot be downloaded before approval and approval is reset when content changes; Myra tools reject without assistance and without read-back; zero provider calls.
End to end (Playwright, both viewports): open the fictional case, see the timeline and the planted concerns, correct an event, preview, approve and download the PDF.

## Verification plan

Builder tests (this branch), full unit suite, typecheck, browser run in a throwaway copy on separate ports, then the project's independent gates: Codex runs the checks on an exact committed hash, Claude reviews. Findings fixed test first, at most two automatic correction rounds, then recorded for the owner.
