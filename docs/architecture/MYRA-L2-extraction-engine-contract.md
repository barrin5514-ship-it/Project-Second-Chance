# MYRA-L2 Extraction Engine Contract (first increment; security review required)

Date: 2026-11-29. Original draft base: `33e98318b1a19c035deced3d9266d929d45d74d7`; first draft committed at `886e9d4`.
Revision 2 (2026-11-29): rewritten to address Codex engine findings B1-B4. The revision is a proposal awaiting Codex re-review; it does not claim that any finding is closed.
Status: contract-first proposal for independent review. No persistence, API, session or UI work is in this increment. **The engine dependency is pending owner approval. Nothing is installed and no extraction code exists.**

## 1. Scope

A server-side engine that takes an already validated synthetic PDF byte buffer and returns one of two things: bounded per-page text with candidate structured fields that carry exact page and span provenance, or a typed failure. It does not read or write private storage, expose HTTP, persist anything, apply corrections, aggregate case context or access auth/session state. It does not use OCR, external services, AI, real records or client-supplied parser options.

Changes from revision 1 (summary):
- The engine moves from a custom `pdf-lib` content-stream interpreter to established PDF.js page text extraction (B2). `pdf-lib` keeps its existing validation responsibilities and is also used for the structural pre-scan described in section 5.
- Bounds become enforceable, and their limits are stated explicitly (B1).
- Spans are now per page, and canonicalization is defined (B3).
- An exact typed outcome matrix and test inventories are added (B4).

## 2. Dependency decision (pending owner approval)

### 2.1 Proposed engine

| Item | Value |
|---|---|
| Package | `pdfjs-dist` (Mozilla PDF.js), license Apache-2.0 |
| Proposed exact pin | `6.5.438` (exact version with no caret or tilde; npm `latest` at the time of the query) |
| Registry integrity | `sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==` |
| Package `engines` | `node >=22.13.0 \|\| >=24`. The project currently declares `>=22.2.0`, so the root `engines` floor must be raised to `>=22.13.0` as part of the same owner-approved dependency change. The local runtime observed is Node v26.13.0. |
| Runtime dependencies | none |
| Optional dependency | `@napi-rs/canvas ^1.0.13` (native addon). It cannot be reliably omitted, because `--omit=optional` would also drop platform binaries that other tooling needs. Mitigation: the extraction child process runs with `--no-addons`, so the addon cannot load. A required test proves that text extraction works under `--no-addons`. The resolved version and integrity must be recorded from the lockfile after installation. |
| Import path | `pdfjs-dist/legacy/build/pdf.mjs` (the Node-compatible build). No viewer, `web/` or scripting modules may be imported. |

### 2.2 Advisory evidence (GitHub Advisory Database, `ecosystem=npm&affects=pdfjs-dist`, queried 2026-11-29)

| Advisory | Affected | Patched | Nature |
|---|---|---|---|
| GHSA-hq66-cqwq-w95j / CVE-2026-16633 (high) | `>=5.6.83 <6.2.108` | 6.2.108 | Attacker JavaScript execution when `enableScripting` is true and there is no CSP (viewer/browser context) |
| GHSA-wgrm-67xf-hhpq / CVE-2024-4367 (high) | `<=4.1.392` | 4.2.67 | Arbitrary JavaScript through `isEvalSupported: true` (font path `eval`) |
| GHSA-7jg2-jgv3-fmr4 / CVE-2018-5158 (high) | `<1.10.100`, `>=2.0.0 <2.0.550` | 1.10.100 / 2.0.550 | Script injection in the viewer |

Version 6.5.438 falls outside every listed affected range as of the query date. This is a point-in-time check, not a guarantee. `npm audit` must be rerun, and its output recorded, after installation and at every checkpoint. The safe configuration in section 4 independently disables both advisory mechanisms (eval and scripting).

### 2.3 Alternatives evaluated

| Candidate | License | Runtime / integration | Security / maintenance notes | Disposition |
|---|---|---|---|---|
| **PDF.js (`pdfjs-dist`)** | Apache-2.0 (permissive) | Pure JS/WASM-free text path in Node; npm-pinnable with lockfile integrity; fits the approved Node/TypeScript modular monolith | Maintained by Mozilla with a high-profile security response. Past advisories concern eval and scripting, which are both disabled here. It is memory-safe JS, so parser faults become exceptions rather than native memory corruption. It exposes per-page `getTextContent` items. | **Recommended** |
| Poppler (`pdftotext`) | GPL-2.0-or-later / GPL-3.0 (copyleft) | Native C++ binary outside npm. It needs a system install on Windows and on any host, and it is spawned as an external executable. | Mature, but native parsing carries a memory-corruption CVE history. A system package cannot be pinned through the project lockfile. Copyleft adds distribution obligations if bundled. | Rejected for this increment |
| PyMuPDF (MuPDF) | AGPL-3.0 or Artifex commercial | Needs a Python runtime plus native MuPDF | AGPL obligations apply to a network service unless a commercial license is bought, which would be a paid decision outside this authorization. Native memory safety is a concern. One advisory was found: GHSA-cxqh-p2w9-fmr7 (path traversal in the CLI). | Rejected (license and paid-plan boundary) |
| pypdf | BSD-3-Clause | Pure Python. It adds a second language runtime and IPC outside the approved stack. | Fifteen listed advisories, many of them 2026 high-severity DoS issues (infinite loops, large memory use in xref/page-tree/content-stream parsing, for example GHSA-5849-834g-hvw5 and GHSA-cgf9-327m-v77c). Text-layout fidelity is lower. | Rejected (stack boundary; DoS history) |
| Custom parser over `pdf-lib` (revision 1) | n/a | n/a | It would be a hand-written PDF content and text decoder. Font encoding, ToUnicode and CMap handling would all be custom. | **Rejected (no custom PDF parser)** |

Limitations: license statements for Poppler and PyMuPDF come from their upstream licensing as generally documented and were not re-fetched in this session. pypdf and PyMuPDF advisories were queried from the GitHub Advisory Database (`ecosystem=pip`) on 2026-11-29. The Poppler advisory history was not queried, because it is not in that database's npm or pip ecosystems.

**No installation, lockfile change or `engines` change happens until the owner approves this dependency.** Approval of this contract by a reviewer is not dependency approval.

## 3. Interface

```ts
extractDocument(input: {
  bytes: Buffer;            // passed existing upload validation (PDF, MIME, 5 MiB, 1..50 pages, structure, trailing bytes)
  documentSha256: string;   // caller-supplied lowercase hex; bound and compared, never logged
}): Promise<EngineOutcome>
```
Limits are module constants. Production exports offer no caller override. A separate test-only factory (`createExtractionEngineForTest`) may inject smaller limits or a substitute child entry. A source-hygiene test asserts that no production module imports that factory.

```ts
type EngineOutcome =
  | { status: 'ready'; extractorVersion: string; documentSha256: string;
      pages: Array<{ page: number; text: string; charStart: number; charEnd: number;
                     textState: 'text' | 'no-text' }>;
      fields: Array<{ id: string; key: string; value: string; state: 'extracted' | 'unknown';
                      transform: null | { kind: 'date-iso'; normalized: string };
                      source: { page: number; start: number; end: number; excerpt: string } | null }>;
      warnings: EngineWarning[];
      limits: EngineLimits }
  | { status: 'failed'; kind: FailureKind; reason: FailureReason };   // never carries text or fields
```
`extractorVersion` = `myra-l2-engine/<contract revision>+pdfjs-dist@<exact installed version>`. Failure objects never include parser messages, stack traces, file paths or document text.

## 4. PDF.js safe configuration (mandatory, asserted by test)

`getDocument({ data: <copy as Uint8Array>, isEvalSupported: false, enableXfa: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: true, disableAutoFetch: true, disableStream: true, disableRange: true, useWorkerFetch: false, isOffscreenCanvasSupported: false, verbosity: 0 })`
- Source is always the `data` buffer and never a `url`. No `cMapUrl` and no `standardFontDataUrl` in this increment, so no network or filesystem fetch is triggered by the document. Text whose decoding needs absent CMaps follows the undecodable rule in section 6.
- No calls to `render`, `getOperatorList`, `getAnnotations`, `getAttachments`, `getJSActions`, `getOpenAction`, `saveDocument` or any scripting or viewer API. The engine calls only `getDocument`, `numPages`, `getPage`, `page.streamTextContent()` (or `getTextContent`), `getFieldObjects()` (detection only, section 6) and `destroy()`.
- PDF.js runs with its fake (in-process) worker inside the dedicated child process. No PDF.js worker thread or URL is configured.
- Defense in depth: the child is launched with `--disallow-code-generation-from-strings`. A test asserts that `eval` and `new Function` throw inside the child.

## 5. Resource bounds and isolation (B1)

### 5.1 Fixed limits

| Bound | Value | Enforced where | Exceeded outcome |
|---|---|---|---|
| Input bytes | 5 MiB (`MAX_UPLOAD_BYTES`) | Upload validator; engine rechecks in the parent before spawning | `failed/too-large/input-bytes` |
| Pages | 1..50 (`MAX_PDF_PAGES`) | Upload validator (51 → `UploadValidationError('invalid')`); engine rechecks the pdf-lib count and the PDF.js `numPages` | `failed/too-large/pages` |
| Indirect objects | 20,000 | Pre-scan | `failed/too-large/objects` |
| Decoded bytes per non-image stream | 2,000,000 | Pre-scan, using `zlib.inflateSync({ maxOutputLength: cap + 1 })` | `failed/too-large/stream-decoded` |
| Aggregate decoded bytes (all non-image streams, including object streams, fonts and forms) | 25,000,000 | Pre-scan running total | `failed/too-large/aggregate-decoded` |
| Stream filters (non-image) | none or single `FlateDecode`; predictors only on XRef streams | Pre-scan | `failed/unsupported/filter` |
| Form XObject graph | acyclic, nesting depth ≤ 8 | Pre-scan, via the resource-graph walk | `failed/unsupported/form-xobject` |
| Expanded content work | ≤ 50,000,000 bytes, computed as the sum over every page of decoded content bytes plus, for each `Do` token naming a Form XObject, that form's expanded work (memoized, conservative) | Pre-scan | `failed/too-large/operator-work` |
| Text items (all pages) | 100,000 | Counted while streaming items | `failed/too-large/text-items` |
| Canonical characters (all pages) | 200,000 UTF-16 code units | Counted while streaming items | `failed/too-large/output-chars` |
| Fields | 200 | Matcher, rechecked in the parent | `failed/too-large/fields` |
| Field value | 1,000 code units | Matcher. A longer match is not emitted and adds a counted warning `field-value-too-long`. | warning (not silent) |
| IPC result message | 4 MiB serialized | Parent, checked before parsing | `failed/too-large/result` |
| Wall clock per request (spawn → exit observed) | 5,000 ms | Parent timer | `failed/timeout/wall` |
| Child V8 heap | `--max-old-space-size=96 --max-semi-space-size=8` | Child launch flags | V8 OOM → crash → `failed/unavailable/child-crashed` |
| Child RSS watchdog | 256 MiB | Child self-check interval (best effort) | Child exits with a dedicated code → `failed/too-large/memory` |
| Concurrency | **1 in-flight extraction per server process**, which implies at most 1 per account. A second request fails fast with no queue. | Parent semaphore held until child exit is observed | `failed/busy/concurrency` |

The pre-scan uses `pdf-lib` to enumerate objects and streams and Node `zlib` to measure bounded inflation. It is a structural bound check and not a text decoder. It also runs inside the child process, before PDF.js loads, so any decompression pdf-lib performs while loading falls under the same heap, timeout and kill boundary. The `Do` token count uses a conservative byte-level scan of decoded content. Over-counting (for example, `Do` inside strings) can only cause rejection, never under-bounding. `Image` XObject streams are not inflated (text extraction does not decode them), but their encoded lengths count against the 5 MiB input.

### 5.2 Process model

- **One dedicated child process per request** (`child_process.fork`) is used, not a pooled worker thread. Reasons: OS-level kill, a separate heap and address space, and the fact that native or external allocations die with the process.
- Launch: `execArgv: ['--no-addons', '--disallow-code-generation-from-strings', '--max-old-space-size=96', '--max-semi-space-size=8']`, `env: {}` (the parent environment and any `.env`-derived values are **not** inherited), `stdio: ['ignore','ignore','ignore','ipc']` (nothing is logged), `serialization: 'advanced'`, and the module directory as `cwd`. If the pinned Node's permission model (`--permission` with read access only to the engine and `pdfjs-dist` paths, no write, no child process, no worker) runs PDF.js correctly, it is added. Its effect must be shown by a test, not assumed.
- Protocol: the parent sends one message containing a **copy** of the bytes. The child replies with exactly one result message and then exits. The parent ignores any further messages and treats a second message as `failed/unavailable/protocol`.
- **Kill and await:** on timeout, an oversized message, a protocol violation or parent cancellation, the parent calls `child.kill('SIGKILL')` (TerminateProcess on Windows) and **awaits the `exit` event** before settling the promise and releasing the semaphore. If no exit is observed within a 2,000 ms grace period, the engine settles `failed/unavailable/termination-unconfirmed`, keeps the slot held and enters a degraded state. Subsequent calls then fail `failed/unavailable/degraded` until the server restarts (fail closed).
- **The parent never trusts child output.** It validates the result schema strictly: types, counts, limits, page ordering, per-page offsets, `page.text.slice(start,end) === excerpt` for every source, and `value` per the transform policy. Any violation becomes `failed/unavailable/invalid-result`, with no partial output.
- **Memory limitation, stated explicitly:** V8 heap flags (and worker `resourceLimits`, which this design does not use) cap only the JS heap. They do **not** cap ArrayBuffer and typed-array backing stores, zlib buffers, or other external and native memory. The RSS watchdog is best effort: it runs on the child's event loop and cannot fire during a long synchronous decode. The hard backstops for external memory are the pre-scan decoded-byte caps (which limit what is decoded up front), the 5 s wall timeout and the process kill. Neither the OS cgroup/job-object limits nor any other mechanism is applied. The child process is a fault-isolation boundary, **not** a security sandbox or malware detector.
- Relation to the existing validator: `pdfValidation.ts` runs pdf-lib in a worker thread with `resourceLimits`. That worker has the same external-memory limitation (pdf-lib inflates object streams while loading), so it is flagged for re-review and not changed here.

## 6. Supported inputs and extraction semantics (B2)

Text comes only from PDF.js `TextItem.str` values produced by `page.streamTextContent()` with `includeMarkedContent: false`, processed page by page in ascending page order. The engine never interprets content-stream operators itself.

| Input class | Detection | Outcome |
|---|---|---|
| Generic text PDF (standard 14 fonts, or embedded fonts with usable ToUnicode / standard encodings) | All pages decode | `ready`, every page `textState: 'text'` |
| Encrypted (any `/Encrypt` in a trailer, including an empty user password that PDF.js would open silently) | Pre-scan trailer check; also PDF.js `PasswordException` | `failed/unsupported/encrypted` |
| Image-only / no text | Every page's canonical text is empty or whitespace only | `failed/unsupported/no-text` (no OCR) |
| Mixed (at least one text page and at least one empty page) | Per-page whitespace check | `ready` with `textState: 'no-text'` on those pages and warning `{ code: 'pages-without-text', pages: [...] }`. This is not silent. Fields come only from text pages. *Proposal for review: an alternative is to fail closed (`unsupported/mixed`).* |
| Form XObjects | PDF.js includes their text as items in page order | Supported, subject to the section 5 acyclic, depth-8 and expanded-work bounds. Otherwise `failed/unsupported/form-xobject` or `too-large/operator-work`. |
| Interactive AcroForm field values / XFA | `getFieldObjects()` returns any field with a non-empty value, or the document is XFA | `failed/unsupported/interactive-form`. Values held in widget appearances or the form dictionary are not page content and would otherwise be missed silently. |
| Annotations, attachments, actions, JavaScript, links | Not requested (section 4) | Ignored. They never contribute text and never execute. |
| Undecodable text (unsupported font encoding, missing CMap, glyphs mapped to U+FFFD or the Private Use Area, unpaired surrogates) | Any such code point in any page's item text | `failed/unsupported/undecodable-text`. No partial document is returned. |
| C0/C1 control characters, including NUL (U+0000–U+001F other than PDF.js-provided `\n` via `hasEOL`, U+007F–U+009F) inside item text | Item scan | `failed/invalid/control-characters` |
| Malformed or recovered structure | PDF.js `InvalidPDFException` / `UnknownErrorException` / any parse error under `stopAtErrors`; pdf-lib and PDF.js page counts disagree | `failed/invalid/malformed` or `failed/invalid/parser-disagreement` |
| Any page's `streamTextContent` rejects | Per-page error | Whole request `failed/invalid/page-text` with no partial pages |

**No silent partial trusted output:** an outcome is either `ready` with all pages accounted for (each either `text` or explicitly `no-text` with a warning) or `failed` with no text or fields.

## 7. Canonical text, spans and checksum (B3)

### 7.1 Checksum binding
The parent computes SHA-256 (Node `crypto.createHash('sha256')`) of the immutable input bytes **before** spawning. The caller's `documentSha256` must match `^[0-9a-f]{64}$` and must equal the computed digest under `crypto.timingSafeEqual`. A mismatch returns `failed/invalid/checksum-mismatch` without spawning. The parent keeps its own buffer and sends the child a copy. After the child exits, the parent recomputes the digest of its buffer and requires equality (`failed/unavailable/input-mutated` otherwise). The output `documentSha256` is the computed value.

### 7.2 Canonical page text
For each page *p* (1-based, ascending; never reordered by geometry or structure tree):
1. Iterate `TextItem`s in PDF.js emission order and skip marked-content markers.
2. Append `item.str.normalize('NFC')`. Where `item.hasEOL` is true, append `"\n"`. No synthetic spaces are inserted, nothing is trimmed inside a page and nothing is collapsed.
3. Remove trailing `"\n"` characters from the end of the page text only.
4. Apply the control and undecodable checks in section 6 to the result.

Bidirectional controls (U+202A–U+202E, U+2066–U+2069, U+200E, U+200F) are preserved in page text and trigger warning `bidi-controls` with the page list. Any field whose value would contain them is emitted as `state: 'unknown'`, `source: null`, with a warning.

Informational document text is the page texts joined by `"\f"` (U+000C). U+000C cannot occur in canonical page text, because C0 controls are rejected. `pages[i].charStart/charEnd` are half-open offsets of page *i* within that joined text. They exist only for compatibility with the parent contract payload and are **not** used for provenance.

### 7.3 Spans and field matching
- `source = { page, start, end, excerpt }`, with half-open UTF-16 offsets into **that page's** canonical text. The invariant is `0 ≤ start < end ≤ page.text.length` and `pages[page-1].text.slice(start, end) === excerpt`, checked in both the child and the parent.
- Spans must not split a surrogate pair. Both `start` and `end` must fall on code-point boundaries.
- Matching runs **per page only**. A candidate never spans a page boundary. Text broken across pages produces no field, or separate per-page candidates, and never a joined value.
- Repeated occurrences of the same key and value on one page or on several pages produce separate candidates, each with its own exact span. They are never deduplicated into one span. Conflicting values remain separate, and nothing is resolved.
- Candidate keys are limited to the explicit synthetic patterns of the parent contract (document type, stated dates, case/reference numbers, court/organization names, pre-adverse/adverse-notice markers, important quoted passages). Only direct textual evidence counts. If nothing matches, the key gets `unknown` with `source: null`. No deadline is inferred and no legal conclusion is emitted. Prompt-injection text is matched as inert data only.
- **Field value transformation policy:** `value === excerpt` always, so the raw evidence is never altered. A normalized form, if any, goes only in `transform` (this increment allows only `date-iso`, set when the excerpt is an unambiguous full date in a supported explicit format; otherwise `transform: null`). Matcher patterns exclude leading and trailing whitespace from spans. Nothing is trimmed after matching.
- Field `id` = `f-<page>-<start>-<end>-<key>`, which is deterministic and unique within an outcome.

## 8. Typed outcome matrix (B4)

Upload-validator outcomes happen **before** the engine. They are existing behavior, recorded for traceability, and not changed here.

| Input | Upload validator (existing) | Engine outcome (direct call, defense in depth) | Parent-contract status |
|---|---|---|---|
| Text PDF, 1 page | accepted | `ready` | `ready` |
| Text PDF, **exactly 50 pages** | accepted | `ready` | `ready` |
| PDF with **51 pages** | `UploadValidationError('invalid')` | `failed/too-large/pages` | n/a (upload rejected) |
| Bytes > 5 MiB | `UploadValidationError('too-large')` | `failed/too-large/input-bytes` | n/a |
| Exactly 5 MiB valid text PDF | accepted | `ready` (or a pre-scan bound failure if its streams exceed caps) | `ready` / `error` |
| Malformed / corrupt | `invalid` where detected; otherwise reaches the engine | `failed/invalid/malformed` / `parser-disagreement` / `page-text` | `error` |
| Encrypted | rejected by validator encryption check where detected | `failed/unsupported/encrypted` | `unsupported` |
| Image-only / no text | accepted | `failed/unsupported/no-text` | `unsupported` |
| Mixed text and empty pages | accepted | `ready` + `pages-without-text` warning | `ready` |
| AcroForm values / XFA | accepted | `failed/unsupported/interactive-form` | `unsupported` |
| Undecodable encoding / missing CMap | accepted | `failed/unsupported/undecodable-text` | `unsupported` |
| NUL / control characters in text | accepted | `failed/invalid/control-characters` | `error` |
| Disallowed filter, cyclic or deep Form XObject | accepted | `failed/unsupported/filter` / `form-xobject` | `unsupported` |
| Compressed object-stream or decode bomb, many streams | accepted (structural) | `failed/too-large/stream-decoded` / `aggregate-decoded` / `objects` / `operator-work` | `error` |
| Output over 200,000 chars / 100,000 items / 200 fields / 4 MiB result | accepted | `failed/too-large/output-chars` / `text-items` / `fields` / `result` | `error` |
| Checksum mismatch | n/a | `failed/invalid/checksum-mismatch` (no spawn) | `error` |
| Wall timeout | n/a | `failed/timeout/wall` (killed, exit awaited) | `error` |
| Child crash / OOM / non-zero exit / protocol violation / invalid result | n/a | `failed/unavailable/child-crashed` / `protocol` / `invalid-result`; RSS watchdog → `failed/too-large/memory` | `error` |
| Concurrent second request | n/a | `failed/busy/concurrency` | not persisted (retryable) |
| Kill not confirmed | n/a | `failed/unavailable/termination-unconfirmed`, then `degraded` | `error` |

`FailureKind` = `unsupported | invalid | too-large | timeout | busy | unavailable`. Each `reason` is a closed enum, exactly as listed above.

### 8.1 Requirement and risk mapping

| Risk / requirement | Contract controls | Evidence still required |
|---|---|---|
| R13 (parser exhaustion, malicious upload; FR-06, NFR-03/19, AD-08) | §5 bounds, child process, kill and await, pre-scan, safe config, `--no-addons`, no network | B1 test matrix (T-B1-*) on the committed checkpoint |
| R14 (unsupported extraction presented as fact; FR-08–10) | §6 typed unsupported classes, no OCR, no silent partial output, `value === excerpt` | T-B2-*, T-B3-* |
| R16 (prompt injection; NFR-19/20, AD-04/07/08) | Text is inert data; no scripting, eval or actions; no tool or authorization paths in the engine | T-R16-1 hostile fixture |
| R22 (missing provenance; FR-10/18/25, NFR-17) | Per-page exact spans, checksum binding, `extractorVersion`, fixtures labeled synthetic | T-B3-* |
| R23 (honest evidence; AD-09, NFR-18–20) | Prospective RED/GREEN, independent verification of the exact commit, owner approval of the dependency | §10 gates |

## 9. Test matrix (prospective; none written or run yet)

All fixtures are **synthetic and generated** in test helpers with `pdf-lib`, using `save({ useObjectStreams: true })` for object streams, or hand-assembled bytes for the malformed and bomb cases. The exception is an encrypted fixture produced by an established tool, with the generating command and tool version recorded in the evidence. No real records. No fixture contains private data.

- **B1 bounds:** T-B1-1 compressed object stream that inflates past 2,000,000 → `stream-decoded`. T-B1-2 many streams that are each under the cap but whose sum exceeds 25,000,000 → `aggregate-decoded`. T-B1-3 more than 20,000 objects → `objects`. T-B1-4 a Form XObject invoked many times (expansion bomb) → `operator-work`. T-B1-5 cyclic or depth-9 forms → `form-xobject`. T-B1-6 output of 200,001 chars → `output-chars`, and exactly 200,000 → `ready`. T-B1-7 more than 200 fields → `fields`. T-B1-8 a 1,001-char field value is dropped with a warning, and 1,000 is emitted. T-B1-9 timeout via the test factory (hanging child entry): settles only after the `exit` event, the slot is released afterwards, and no orphan process remains (the PID no longer exists). T-B1-10 crash (child exits non-zero, or V8 OOM via a small-heap test factory) → `child-crashed`. T-B1-11 concurrency: a second call during the first → `busy`, and a call after the first child exits succeeds. T-B1-12 kill not confirmed (test factory ignores the kill) → `termination-unconfirmed`, then `degraded`. T-B1-13 a result message over 4 MiB → `result`. T-B1-14 the child environment is empty, stdio is ignored, `eval` throws, and native addon loading fails under `--no-addons` while text extraction still succeeds. T-B1-15 disallowed filter (LZW/ASCII85/chained) → `filter`.
- **B2 support:** T-B2-1 a generic multi-page text PDF gives the exact expected page texts. T-B2-2 encrypted, including an empty user password → `encrypted`. T-B2-3 image-only → `no-text`. T-B2-4 mixed → `ready` with `pages-without-text`. T-B2-5 Form XObject text appears in page order. T-B2-6 AcroForm with values → `interactive-form`. T-B2-7 font without ToUnicode / unmappable glyphs → `undecodable-text`. T-B2-8 malformed xref recovered differently by the two parsers → `parser-disagreement` or `malformed`. T-B2-9 safe config: a spy or stub asserts the exact `getDocument` options and that no forbidden API is called. T-B2-10 a document with JavaScript, OpenAction, Launch and an attachment extracts text with no execution, fetch or filesystem write.
- **B3 provenance:** T-B3-1 the excerpt equals the span text on the correct page, and a span checked against the wrong page fails validation. T-B3-2 the same value repeated on one page and across pages gives distinct candidates with distinct spans. T-B3-3 a value split across a page break produces no joined candidate. T-B3-4 checksum mismatch, an uppercase or invalid digest → `checksum-mismatch` with no child spawned. T-B3-5 input mutated after the call → detected. T-B3-6 astral characters (emoji, CJK Extension B), combining sequences normalized by NFC, and a span never splits a surrogate pair. T-B3-7 NUL / C0 in item text → `control-characters`. T-B3-8 bidi controls give a warning, and fields containing them become `unknown`. T-B3-9 a parent validator rejects a forged child result whose excerpt does not match → `invalid-result`. T-B3-10 `transform.date-iso` is only set for unambiguous dates, and `value` is always the excerpt.
- **B4 boundaries:** T-B4-1 50 pages accepted and 51 rejected at both the upload validator (existing test retained) and the engine. T-B4-2 exactly 5 MiB and 5 MiB + 1 byte. T-B4-3 every `reason` enum value is reachable by at least one test, and failures never carry text, stack traces or paths.
- **R16:** T-R16-1 a hostile fixture asking for secrets, cross-account access or tool calls is returned as inert field or page text, with no side effects.
- **Regression:** the existing upload, private-document, worker-lifecycle, source-hygiene, A7 session and publication suites stay green.

## 10. Dependency and test inventories; gates

- **Proposed new source files:** `apps/server/src/private/extractionEngine.ts` (parent: checksum, semaphore, spawn, kill and await, result validation), `apps/server/src/private/extractionEngineChild.mjs` (pre-scan plus PDF.js extraction), `apps/server/src/private/extractionPreScan.ts`, `apps/server/src/private/extractionCanonical.ts` (canonicalization and matcher).
- **Proposed test files:** `apps/server/src/private/extractionEngine.test.ts`, `extractionPreScan.test.ts`, `extractionCanonical.test.ts`, and `apps/server/src/private/testFixtures/extractionFixtures.ts` (synthetic generators), plus a recorded encrypted fixture.
- **Source dependencies:** `pdfjs-dist@6.5.438` (new, pending owner approval); `pdf-lib@1.17.1` (existing); Node built-ins `child_process`, `crypto`, `zlib`; existing `uploadValidation.ts` constants (`MAX_UPLOAD_BYTES`, `MAX_PDF_PAGES`).
- **Test dependencies:** the existing test runner and `pdf-lib`. No new test dependency.
- **Configuration change:** root `package.json` `engines.node` to `>=22.13.0`, the exact `pdfjs-dist` pin and the lockfile, all part of the owner-approved dependency commit.
- **Gates, in order:**
  1. Codex re-review of this revision, with every B1-B4 item resolved or deferred with owner authorization.
  2. Owner approval of the dependency.
  3. Installation with recorded `npm audit` and lockfile integrity.
  4. Implementation by the assigned builder with **prospective RED → GREEN → refactor per behavior**. A missing module or import error is not RED evidence, and no safety assertion may be weakened.
  5. A scoped commit containing the implementation, tests and every dependency together, per `bglad/checkpoint-integrity.mjs`.
  6. Independent tests of that **exact committed checkpoint** in a clean isolated workspace, by a model other than the builder.
  7. Independent review of the same commit.
  8. Owner merge decision.
- Builder self-tests are not acceptance. Under this contract, no risk is closed and no bound is claimed verified until that evidence exists.

## 11. Open items for reviewer and owner decision

1. Mixed text and empty pages: `ready` with an explicit warning (as proposed) versus fail closed.
2. Whether the Node permission model is adopted once it has been tested with the pinned Node and PDF.js.
3. The parent contract (`MYRA-L2-extraction-contract.md`) still describes document-level offsets and `pdf-lib` extraction. It needs an aligned revision, with impact analysis, before persistence work. This revision did not edit it, by instruction.
4. External-memory limitation of the existing `pdfValidation` worker (§5.2), flagged for re-review.
