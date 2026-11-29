# MYRA-L2 Extraction Engine Contract (first increment; security review required)

Date: 2026-11-29. Base: `33e98318b1a19c035deced3d9266d929d45d74d7`.
Status: contract-first proposal for independent review. No persistence/API/session/UI in this increment.

## Scope

A pure server-side function that converts an already-validated synthetic PDF byte buffer into bounded extracted text, page/character provenance, and candidate structured fields. It does not read or write private storage, expose HTTP, persist, correct, aggregate case context, access auth/session state, use OCR, external services, AI, real records or client-supplied parser options.

## Inputs and outputs

Input:
- `bytes: Buffer` — already passed the existing upload validation for PDF, MIME, page count, trailing bytes and structural checks.
- `documentSha256: string` — authenticated caller-supplied metadata for binding in output only; not stored or logged.
- numeric extraction limits fixed by the engine (no caller override in production).

Output (success):
```
{
  extractorVersion: string,
  documentSha256: string,
  pages: [{ page: number, text: string, charStart: number, charEnd: number }],
  fields: [{
    id: string, key: string, value: string,
    state: 'extracted' | 'unknown',
    source: { page: number, start: number, end: number, excerpt: string } | null
  }],
  warnings: string[],
  limits: { maxPages, maxChars, maxFieldLength }
}
```
Offsets are half-open UTF-16 code-unit spans into the concatenated page text; page numbers are 1-based; every non-null source span must satisfy `text.slice(start,end) === excerpt`. Unknown fields have `source:null`. No inferred deadline is emitted as extracted fact; no legal conclusion is emitted.

Output (failure): a typed error only, never a partial trusted payload:
`unsupported` (encrypted/image-only/no usable text), `invalid` (malformed/ambiguous text structure), `too-large` (page/char/stream bound), `timeout`, `unavailable` (parser/worker failure).

## Extraction rules

- PDF text only, using the maintained local `pdf-lib` (no new parser dependency unless separately reviewed).
- Parse page content streams/operators locally; only text-show operators are interpreted. Never execute JavaScript, embedded actions, launch actions, forms, attachments, macros, links or external resources. Never fetch network URLs.
- Candidate keys limited to explicit synthetic patterns: document type, stated dates, case/reference numbers, court/organization names, pre-adverse/adverse-notice markers and important quoted passages. Only direct textual evidence; missing => unknown. Conflicting values remain separate candidates; no resolution is invented.
- Scanned/image-only/no-text PDFs => `unsupported`, not OCR.
- The original bytes are unchanged and not written anywhere by this engine.

## Resource isolation and limits

- Existing upload validation already bounds 5 MiB / 50 pages; extraction re-checks PDF byte length and page count.
- Hard limits: 50 pages; 200,000 total extracted characters; 2,000,000 bytes per decoded content stream; 200 candidate fields; 1,000 characters per field value; 5,000 ms wall-clock; worker memory limit 64 MiB. Exceeding any => typed failure, no partial output.
- Run in a dedicated worker thread with `resourceLimits`; terminate on timeout and await termination before returning. The worker is a fault-isolation boundary, not a security sandbox or full malware detector.
- No unbounded array/string accumulation: check limits during parsing and before worker result serialization. Existing structural PDF validation is retained and is not malware detection.

## Security and acceptance criteria

1. Malformed, encrypted, image-only, 50+ page, oversized-content and decompression-bomb-like synthetic fixtures fail typed; no partial output or resource exhaustion.
2. Text offsets/excerpts exact; page numbers correct; Unicode/NUL/astral input handled without corrupting spans.
3. Hostile prompt-injection text remains inert data; no tool execution, network fetch, filesystem write or authorization effect.
4. No external provider/OCR/AI/real records; no persistent storage/logging/temp artifacts.
5. Original bytes unchanged; output bound to supplied checksum/extractor version.
6. Existing upload/private-document/A7 tests remain green.
7. Prospective behavioral RED/GREEN tests, malformed-document negative tests, worker timeout/termination tests, and source-provenance tests. Test fixtures are generated synthetic PDFs; no real records.
8. Changes affecting the public API/persistence/auth are out of scope; separate reviewed contracts required before those increments.

## Dependency inventory / implementation gate

- Expected new files: `apps/server/src/private/extractionEngine.ts`, `extractionEngineWorker.mjs`, contract tests and synthetic fixture helpers.
- Existing dependencies: `pdf-lib`, existing PDF validation/upload code; no new dependency proposed.
- Independent Codex review of this engine contract is required before implementation. Every finding must be resolved or explicitly deferred with owner authorization.
- Independent testing and review of the exact committed checkpoint are required; builder self-tests are not acceptance.
