# MYRA-L2 Extraction Engine Contract (first increment; security review required)

Date: 2026-11-29. Original draft base: `33e98318b1a19c035deced3d9266d929d45d74d7`; first draft committed at `886e9d4`.
Revision 2 (2026-11-29): rewritten to address Codex engine findings B1-B4. The revision is a proposal awaiting Codex re-review; it does not claim that any finding is closed.
Status: contract-first proposal for independent review. No persistence, API, session or UI work is in this increment. **The engine dependency is pending owner approval. Nothing is installed and no extraction code exists.**
Revision 3 (2026-11-29): dated amendment in §12 responds to Codex re-review findings B1-R1, B1-R2, B2-R1, B4-R1 and DECISION-R1 and records owner decisions. Where §12 conflicts with §§1-11, §12 governs; the earlier text is preserved for provenance. Revision 3 is a proposal awaiting Codex re-review and does not claim that any finding is closed. Still nothing is installed and no extraction code exists.
Revision 4 (2026-11-29): dated amendment in §13 responds to the residual Codex findings B2-R1-residual, B1-R1-residual and B4-R1-residual. Where §13 conflicts with §§1-12, §13 governs; earlier text is preserved. Revision 4 is a proposal awaiting Codex re-review; it closes no finding. Still nothing is installed and no extraction code exists.
Revision 5 (2026-11-29): dated amendment in §14 records two owner decisions: a PowerShell Add-Type Job Object launcher, and a font oracle that replaces the unavailable `baseEncodingName`. Where §14 conflicts with §§1-13, §14 governs. The contract stays conditional pending Codex re-review and implementation verification, and no finding is closed.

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
| Wall clock per request (spawn → exit observed) | 8,000 ms | Parent timer | `failed/timeout/wall` |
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
| Mixed (at least one text page and at least one empty page) | Per-page whitespace check | `ready` with `textState: 'no-text'` on those pages and warning `{ code: 'pages-without-text', pages: [...] }`. This is not silent. Fields come only from text pages. *[Revision 3: the fail-closed alternative is withdrawn by owner decision; this row is superseded by §12.4.]* |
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

1. Mixed text and empty pages: `ready` with an explicit warning (as proposed) versus fail closed. *[Revision 3: decided by the owner (partial extraction with explicit page warnings); see §12.1 and §12.4. Not an open alternative.]*
2. Whether the Node permission model is adopted once it has been tested with the pinned Node and PDF.js.
3. The parent contract (`MYRA-L2-extraction-contract.md`) still describes document-level offsets and `pdf-lib` extraction. It needs an aligned revision, with impact analysis, before persistence work. This revision did not edit it, by instruction.
4. External-memory limitation of the existing `pdfValidation` worker (§5.2), flagged for re-review.

## 12. Amendment — revision 3 (2026-11-29)

Base: `6b122aba463d945dfab31ddad15b70f8596c9816`. This amendment responds to the Codex re-review findings recorded in `docs/evidence/MYRA-L2-extraction-tool-evaluation-2026-11-29.md`: B1-R1, B1-R2, B2-R1, B4-R1 and DECISION-R1. **Every finding stays open until Codex re-reviews this revision.** It does not claim that any control is verified. No dependency is installed, and no code or tests exist.

Superseded by this amendment, with the original text preserved above: the IPC protocol and the `serialization: 'advanced'` and `stdio` launch details (§5.2); the RSS watchdog row and the statement that no OS limit is applied (§5.1, §5.2); the forbidden-API list for `getOperatorList` and the use of `getFieldObjects` (§4, §6); the mixed, no-text, undecodable and control-character rows (§6, §8); the `EngineOutcome` type (§3); and the reason enum (§8). Anything not listed here remains in force.

### 12.1 Owner decisions recorded (2026-11-29, as stated in the owner's assignment)

1. **Conditional approval of `pdfjs-dist@6.5.438`.** The stated facts are: license Apache-2.0; integrity `sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==`; `engines` Node `>=22.13.0`; optional `@napi-rs/canvas`. Conditions recorded here are: an exact pin; a lockfile integrity equal to the value above; the root `engines` floor raised to `>=22.13.0`; `npm audit` recorded at installation; and the optional native addon never loaded (`--no-addons`, proven by test). Installation still follows the §10 gate order. Codex re-review of this revision comes before the dependency commit. *This ordering is the author's reading of "conditional" and needs owner confirmation if the owner intended otherwise.*
2. **Partial extraction is permitted**, with explicit per-page states and warnings, under the rules in §12.4. The fail-closed alternative for mixed documents is withdrawn.
3. **The Python/pypdf fallback is deferred.** No second engine is introduced in this increment.
4. **Windows Job Object containment is required** for the extraction child, under the mechanism in §12.2.

### 12.2 Process-memory containment (B1-R1)

**Response to the finding.** The pre-scan (§5.1) is reclassified as a *deterministic early-reject check*, not a memory bound. pdf-lib may inflate object streams while loading, before any pre-scan cap applies, and PDF.js may decode font and image data while it builds operator lists (§12.4). The RSS watchdog in §5.1 and §5.2 is **removed**, because it cannot fire during synchronous work. The hard ceiling for the extraction process's total committed memory (JS heap, ArrayBuffers, zlib and native allocations) is a Windows Job Object.

**Feasibility evidence, owner-supplied in the assignment.** This revision neither reproduced nor committed it. A PowerShell/.NET P/Invoke launcher created a job with committed process and job memory limits of 256 MiB and `KILL_ON_JOB_CLOSE`. It created the child suspended, assigned the child to the job and resumed it. A Node hello child exited 0 under the 256 MiB limit, and also exited 0 under a 1024 MiB limit. A child allocating 400 MiB under the 256 MiB limit exited 1. This shows practical committed-memory enforcement. **The mechanism is not integrated into or tested in this project.** It is contract evidence, not a production claim.

**Process tree.** The server (Node, never inside the extraction job) spawns the launcher. The launcher also stays outside the job, creates the job and starts the extraction child inside it.

**Required launcher sequence. Any failed step is fail-closed.**
1. `CreateJobObjectW(NULL, NULL)` creates an unnamed job. The handle is **not inheritable**, because `bInheritHandle` is FALSE in its security attributes and no `DuplicateHandle` is made into the child.
2. `SetInformationJobObject(JobObjectExtendedLimitInformation)` sets these flags: `JOB_OBJECT_LIMIT_PROCESS_MEMORY` and `JOB_OBJECT_LIMIT_JOB_MEMORY`, both at 268,435,456 bytes; `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`; `JOB_OBJECT_LIMIT_ACTIVE_PROCESS` with `ActiveProcessLimit = 1`, so no descendants are allowed; and `JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION`. `JOB_OBJECT_LIMIT_BREAKAWAY_OK` and `JOB_OBJECT_LIMIT_SILENT_BREAKAWAY_OK` must **not** be set.
3. Read-back: `QueryInformationJobObject` must return exactly those flags and limits. Any difference aborts the sequence.
4. Associate a job completion port (`JobObjectAssociateCompletionPortInformation`) so that `JOB_OBJECT_MSG_PROCESS_MEMORY_LIMIT`, `JOB_OBJECT_MSG_JOB_MEMORY_LIMIT`, `JOB_OBJECT_MSG_ACTIVE_PROCESS_LIMIT` and `JOB_OBJECT_MSG_ACTIVE_PROCESS_ZERO` are observed.
5. `CreateProcessW` uses `CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT` and never `CREATE_BREAKAWAY_FROM_JOB`. The application path is the absolute Node executable passed by the server (the server's `process.execPath`), and the command line is built without a shell. `bInheritHandles` is TRUE only together with `PROC_THREAD_ATTRIBUTE_HANDLE_LIST`, which lists exactly the child's stdin-read and stdout-write pipe handles; stderr is the NUL device. The environment block is explicit and minimal: empty, or only `SystemRoot` if a test proves Node needs it. No parent environment and no `.env`-derived value is passed.
6. `AssignProcessToJobObject(job, child)`, then verify with `IsProcessInJob(child, job) == TRUE` and `IsProcessInJob(launcher, job) == FALSE`.
7. `ResumeThread` must return 1.
8. If any of steps 1-7 fails, the launcher calls `TerminateProcess` on the suspended child (if one exists), waits for its handle, closes the job and exits with code `10` (containment-setup), or `11` if `CreateProcessW` itself failed. **The child never runs unless every step succeeded.**

**Termination and exit confirmation.**
- Job-wide termination: on a control request, on control-pipe EOF (server gone), on a memory-limit or active-process-limit message, or after the child exits, the launcher calls `TerminateJobObject` where the job is still non-empty. It then confirms that the job is empty through `JOB_OBJECT_MSG_ACTIVE_PROCESS_ZERO`, or through `JobObjectBasicAccountingInformation.ActiveProcesses == 0`, within 1,000 ms. Only after that does it close the job handle and exit.
- Closed launcher exit codes: `0` (child exited 0, job empty confirmed); `10` (containment-setup failure); `11` (child spawn failure); `12` (memory-limit message received, job terminated, empty confirmed); `13` (child exited non-zero, empty confirmed); `14` (terminated on control request, empty confirmed); `15` (active-process-limit message received, so a descendant was attempted; terminated, empty confirmed); `16` (invalid launcher arguments). **Any other code**, including the code from a server-side `TerminateProcess` of the launcher or an unhandled runtime exception, means *termination unconfirmed*.
- Server fallback: if the launcher has not exited within the 2,000 ms grace period after a control request, the server calls `TerminateProcess` on the launcher. Closing its last job handle triggers `KILL_ON_JOB_CLOSE`, but the server did not observe the outcome. It therefore settles `failed/unavailable/termination-unconfirmed` and enters the degraded state from §5.2.
- The control channel is a third pipe between server and launcher only. The child never receives it. The protocol is one byte, `0x54` ("T"), meaning terminate; EOF also means terminate.

**Platform.** This contract defines containment only for Windows. On any other platform, the engine settles `failed/unavailable/containment-unsupported-platform` without spawning. A Linux or macOS equivalent would need a separate amendment and re-review.

**Interaction with V8 flags.** `--max-old-space-size=96 --max-semi-space-size=8`, `--no-addons` and `--disallow-code-generation-from-strings` are retained. The job limit is the authoritative ceiling, and the V8 flags are defense in depth.

**Launcher inventory and pins (required before implementation).** The builder records the selection in an ADR. Required properties:
- The launcher source is committed. Choosing between a script and a compiled launcher is a builder ADR decision. An in-box Windows PowerShell 5.1 script with `Add-Type` compiles at runtime and may write temporary files, which the ADR must assess. A small C# console source compiled with the in-box .NET Framework `csc` is reproducible from committed source. No unreproducible binary may be committed. If a compiled artifact is used, its compiler version and SHA-256 are recorded, and the artifact is either rebuilt from source at checkpoint time or hash-verified.
- Recorded versions: the Windows build, the PowerShell or .NET Framework runtime and compiler version, the Node version (`process.execPath` and `process.version`), the `pdfjs-dist` and `pdf-lib` versions, and the launcher SHA-256.
- Launcher startup time counts within the 8,000 ms wall budget (owner-approved 2026-11-29). Any further change requires an ADR plus re-review, never silently.

**Still OPEN, stated explicitly.** The existing upload validator (`pdfValidation.ts`, a pdf-lib worker thread with `resourceLimits`) runs **in the server process, outside any job**. Its external and native memory exposure during pdf-lib loading is **not** contained by this amendment. It remains an open R13 item, requiring a separate decision and change. A job object also does not bound CPU beyond the wall timeout, disk access, or handle use by a compromised child. The child process is a fault-containment boundary, not a security sandbox.

### 12.3 Bounded result transport (B1-R2)

Node IPC (`fork`, `serialization: 'advanced'`) is **removed**. The launcher is started with `child_process.spawn(launcherPath, args, { stdio: ['pipe','pipe','ignore','pipe'], windowsHide: true, shell: false, env: <minimal> })`. Its stdin and stdout are handed to the child (§12.2 step 5). Pipe 3 is the launcher control channel.

**Input frame (server → child, stdin).** The frame is the ASCII magic `MYI1`, then the length as a uint32 big-endian, then the raw PDF bytes, then the server closes stdin. The child requires 1 ≤ length ≤ 5,242,880, exactly `length` body bytes and EOF immediately after them. Otherwise it writes no result and exits non-zero.

**Result frame (child → server, dedicated stdout pipe).**
- Format: the ASCII magic `MYR1` (4 bytes), then the body length as a uint32 big-endian (4 bytes), then the body. The body is UTF-8 JSON produced by a single `JSON.stringify(outcome)` with no indentation. The child writes nothing else to stdout. Dependencies' console output cannot reach stdout, because the child entry replaces `console.*` with no-ops and `verbosity: 0` is set. A test proves this.
- **Bounds:** 2 ≤ body length ≤ 4,194,304 (`MAX_RESULT_FRAME_BYTES`). The aggregate stdout bound is 8 + 4,194,304 bytes for the whole child lifetime. These rules are checked in this order:
  1. While fewer than 8 bytes have arrived, the server buffers into a fixed 8-byte header buffer only.
  2. If the magic is wrong → `unavailable/transport-header`. If the declared length is above the maximum → `too-large/result`. If it is below 2 → `transport-header`. All three are decided **before any body buffer is allocated** and before any parse, and each triggers immediate termination (§12.2 control request).
  3. Only then is exactly `length` bytes allocated (`Buffer.allocUnsafe(length)`, then filled). Chunks are copied in by offset, and the 8-byte header can arrive split across chunks.
  4. Any byte beyond `8 + length` → `unavailable/transport-trailing`, or `transport-duplicate` if those extra bytes begin with `MYR1`. Either way, immediate termination follows, and the extra bytes are discarded without parsing.
  5. If stdout ends before `8 + length` bytes → `unavailable/transport-truncated`.
  6. If stdout ends with zero bytes and the launcher exited 0 → `unavailable/missing-result`.
- **Decode and parse, only after stdout EOF and a confirmed launcher exit:** `new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })`. A leading BOM, `EF BB BF`, is rejected rather than stripped. Invalid UTF-8, then `JSON.parse` failure, then a **canonical round-trip check** (`JSON.stringify(JSON.parse(body))` must equal the decoded body exactly) are each → `unavailable/transport-malformed`. The round-trip check rejects duplicate keys, whitespace and non-canonical number or escape forms. Strict schema validation follows (§12.5), and any failure there → `unavailable/invalid-result`.
- **Exactly one complete frame, a clean EOF and a confirmed exit (launcher code `0`)** are all required before an outcome can be accepted. A child that keeps writing is cut off by the aggregate byte bound or the wall timeout, whichever comes first.
- Late bytes that arrive after settlement are discarded without buffering beyond the current chunk and without parsing.

### 12.4 Per-page states and partial policy (B2-R1, DECISION-R1)

**Every page in 1..`pageCount` has exactly one state.** No page is omitted.

| `state` | Meaning | `text` | Fields from this page |
|---|---|---|---|
| `text` | Every text-showing glyph on the page passed the font and glyph checks below | canonical page text, at least one non-whitespace character | yes |
| `blank` | Confirmed blank: the operator list has no text-showing operator, no image-painting operator, no shading and no path fill or stroke | `""` | no (nothing to extract) |
| `image-only` | No text-showing operator, but at least one image, shading or path paint (this may be scanned or vector-outlined text; there is no OCR) | `""` | no |
| `unsupported` | Text is present, but its font type or encoding is outside the supported subset | `""` | no |
| `uncertain` | Text is present, but decoding cannot be shown to be complete or correct | `""` | no |

Text from `unsupported` and `uncertain` pages is **withheld**, never returned as page text and never matched. This prevents garbled or substituted characters from being presented as fact (R14).

**Detection uses PDF.js inspection plus a structural pdf-lib font walk. It does not rely on U+FFFD alone.**
1. Safe-config amendment to §4: the engine may call `page.getOperatorList()` (default display intent; it never renders, and no canvas is created) and read font objects through `page.commonObjs`. `getDocument` additionally sets `fontExtraProperties: true` so that the font exports include `toUnicode`, `defaultEncoding`, `differences`, `composite`, `cMap`, `isSymbolicFont` and `isType3Font`. `getFieldObjects()` is **no longer called** (see item 6). *Verification requirement:* the exact export property names and `Glyph` fields (`unicode`, `isInFont`, `originalCharCode`) must be confirmed against the installed 6.5.438 source before implementation. If any of them is absent, every page that contains text settles `uncertain/font-inspection-unavailable`, and this section returns for re-review. Absent properties are never assumed.
2. **Structural font walk (pdf-lib, dictionary inspection only, not text decoding).** This covers every font resource reachable from each page, including Form XObject resources, within the §5.1 graph bounds. Each font is classified as follows.

   | Font dictionary | Basis or outcome |
   |---|---|
   | `/Subtype /Type3` | page `unsupported/type3-font` |
   | Has a `/ToUnicode` stream | basis `tounicode` (glyph checks still apply) |
   | Simple font (Type1/MMType1/TrueType) with no `/ToUnicode`, a non-symbolic `/BaseFont` from the standard 14 (excluding Symbol and ZapfDingbats), and `/Encoding` absent, `/WinAnsiEncoding`, `/MacRomanEncoding` or `/StandardEncoding`, or a dictionary with one of those `/BaseEncoding` values whose `/Differences` names are all Adobe Glyph List names or `uniXXXX` / `uXXXX[XX]` forms | basis `standard-encoding` |
   | Embedded simple non-standard font, no `/ToUnicode`, FontDescriptor `/Flags` nonsymbolic (bit 6 set, bit 3 clear), with a standard named encoding or AGL-only `/Differences` as above | basis `standard-encoding` |
   | Symbol or ZapfDingbats, or FontDescriptor symbolic flag set, with no `/ToUnicode` | page `uncertain/symbolic-font-no-tounicode` |
   | `/Differences` containing any non-AGL glyph name (for example `/g17` or `/glyph42`) with no `/ToUnicode` | page `uncertain/nonstandard-glyph-names` |
   | `/Subtype /Type0` with no `/ToUnicode` and an `Identity-H` or `Identity-V` encoding | page `unsupported/composite-font-no-tounicode` |
   | `/Subtype /Type0` with no `/ToUnicode` and a predefined CMap name (no `cMapUrl` is supplied) | page `unsupported/cmap-unavailable` |
   | Embedded font program present (`/FontFile`, `/FontFile2` or `/FontFile3`), but PDF.js export reports `missingFile: true` or a fallback or invalid-font flag | page `uncertain/font-load-fallback` |

   A page whose fonts produce several outcomes takes the most severe one. `unsupported` ranks above `uncertain`, and within each state the earliest row in the table wins, so the result is deterministic. A page whose text-showing operators use only `tounicode` or `standard-encoding` fonts proceeds to the glyph checks. Its `mapping` is `tounicode`, `standard-encoding` or `mixed`.
3. **Glyph checks (operator list).** These run on every glyph argument of every text-showing operator (`showText`, `showSpacedText`, `nextLineShowText`, `nextLineSetSpacingShowText`) on the page, including inside `paintFormXObjectBegin/End`. A glyph fails if any of the following holds:
   - its `unicode` is empty (other than a PDF.js space glyph);
   - it contains U+FFFD, a Private Use Area code point (U+E000–U+F8FF, U+F0000–U+10FFFF), an unpaired surrogate, or a C0/C1 control;
   - it has `isInFont === false` for an embedded font.

   Any failed glyph → page `uncertain/unmapped-glyphs`. Control characters in text-content items become page `uncertain/control-characters` (the document-level `invalid/control-characters` in §6 is superseded).
4. **Cross-check.** Take the non-whitespace code points from the operator-list glyph `unicode` values and from the page's `TextItem.str` values, in emission order. Compare them after applying NFKC to both sides (comparison only; output remains NFC per §7.2). Any difference → page `uncertain/text-content-mismatch`. False positives can only make a page uncertain, never extracted, so this is the safe direction. Tests must show that the generic synthetic fixture set does not trigger it.
5. **Invisible text.** Any text-showing operator under text rendering mode 3 or 7 → page `uncertain/invisible-text`.
6. **Forms and XFA (structural, pdf-lib).**
   - `/AcroForm` with an `/XFA` entry → document `failed/unsupported/xfa`.
   - Walk the `/AcroForm /Fields` tree with a depth of at most 16 and at most 1,000 fields; exceeding either bound → `failed/unsupported/interactive-form`. Any terminal field with a non-empty `/V`, or whose widget has an `/AP` appearance, is located through the widget's `/P` and the page `/Annots` arrays. Each such page becomes `unsupported/form-field-values`. If a valued field cannot be located on a page → document `failed/unsupported/interactive-form`, because the omission would otherwise be silent.
7. **Other omissions are warned, not silent.** A `text` page that paints images gets warning `images-not-read`. A page with any non-Link annotation that has an `/AP` gets `annotations-not-extracted`.
8. **Operator bounds** (new): at most 200,000 operators per page and 2,000,000 in total → `failed/too-large/operators`. The operator list is built inside the job. Its memory, including any image decoding that PDF.js performs, is bounded only by the job limit and the wall timeout.

**Document-level outcomes.**
- `ready` + `completeness: 'complete'`: every page is `text` or `blank`, at least one is `text`, and there is no `images-not-read` or `annotations-not-extracted` warning.
- `ready` + `completeness: 'partial'`: at least one page is `text`, and either some page is `image-only`, `unsupported` or `uncertain`, or an omission warning is present. Warning `pages-not-extracted` lists every non-`text`, non-`blank` page, and each page carries its own state and reason. Fields come **only** from `text` pages. Withheld pages produce no fields, and no value is inferred for them.
- `no-usable-text`: no page is `text`. The outcome carries per-page states, warnings (always including `no-usable-text`) and limits only. It carries no page text and no fields. This replaces `failed/unsupported/no-text` and `failed/unsupported/undecodable-text` from §6.
- No deadlines or other inferences are made under any outcome (R17). The §6 "Mixed" row and `pages-without-text` are superseded.

### 12.5 Closed schemas (B4-R1)

The parent validates every object with **exact key sets**. Unknown keys, missing keys, wrong types and out-of-enum values → `unavailable/invalid-result`. All integers are safe non-negative integers.

```ts
type EngineOutcome = ReadyOutcome | NoUsableTextOutcome | FailedOutcome;

interface ReadyOutcome {
  status: 'ready'; completeness: 'complete' | 'partial';
  extractorVersion: string;      // exactly 'myra-l2-engine/r3+pdfjs-dist@' + installed exact version
  documentSha256: string;        // ^[0-9a-f]{64}$ and === parent-computed digest
  pageCount: number;             // 1..50; === pages.length === parent pre-count
  pages: PageResult[];           // pages[i].page === i + 1
  fields: Field[];               // 0..200, order and uniqueness below
  warnings: Warning[];           // 0..16, order below, at most one per code
  limits: EngineLimits;          // deep-equals the parent's constants
}
interface NoUsableTextOutcome {
  status: 'no-usable-text'; extractorVersion: string; documentSha256: string;
  pageCount: number; pages: PageResult[];   // no page has state 'text'
  fields: [];                               // length 0
  warnings: Warning[];                      // includes { code: 'no-usable-text' }
  limits: EngineLimits;
}
interface FailedOutcome { status: 'failed'; kind: FailureKind; reason: FailureReason } // exactly these 3 keys

type PageBase = { page: number; charStart: number; charEnd: number };  // §7.2 offsets; informational only
type PageResult =
  | PageBase & { state: 'text'; text: string; mapping: 'tounicode' | 'standard-encoding' | 'mixed' }
  | PageBase & { state: 'blank' | 'image-only'; text: '' }
  | PageBase & { state: 'unsupported'; text: ''; reason: 'type3-font' | 'composite-font-no-tounicode' | 'cmap-unavailable' | 'form-field-values' }
  | PageBase & { state: 'uncertain'; text: ''; reason: 'unmapped-glyphs' | 'symbolic-font-no-tounicode' | 'nonstandard-glyph-names'
                 | 'font-load-fallback' | 'text-content-mismatch' | 'invisible-text' | 'control-characters' | 'font-inspection-unavailable' };

type Field =
  | { id: string; key: FieldKey; state: 'extracted'; value: string;
      transform: null | { kind: 'date-iso'; normalized: string };       // normalized ^\d{4}-\d{2}-\d{2}$
      source: { page: number; start: number; end: number; excerpt: string } }
  | { id: string; key: FieldKey; state: 'unknown'; value: null; transform: null; source: null;
      unknownReason: 'not-found' | 'not-found-in-extracted-pages' | 'candidates-withheld' };

type Warning =
  | { code: 'pages-not-extracted' | 'blank-pages' | 'images-not-read' | 'annotations-not-extracted' | 'bidi-controls'; pages: number[] }
  | { code: 'field-value-too-long' | 'field-unsafe-value' | 'ambiguous-date' | 'invalid-date'; count: number; pages: number[] }
  | { code: 'no-usable-text' };

interface EngineLimits {   // values are module constants; the parent compares by deep equality
  maxInputBytes: 5242880; maxPages: 50; maxObjects: 20000; maxStreamDecodedBytes: 2000000;
  maxAggregateDecodedBytes: 25000000; maxOperatorWorkBytes: 50000000; maxOperatorsPerPage: 200000;
  maxOperatorsTotal: 2000000; maxTextItems: 100000; maxOutputChars: 200000; maxFields: 200;
  maxFieldValueChars: 1000; maxResultFrameBytes: 4194304; wallTimeoutMs: 8000;
  terminationGraceMs: 2000; jobMemoryBytes: 268435456; v8MaxOldSpaceMb: 96;
}
```

**Semantics and invariants (checked by the parent).**
- `text` pages satisfy §7.2. Non-`text` pages have `text === ''` and `charStart === charEnd`. The joined-text offsets are recomputed by the parent and must match.
- `pages` arrays inside warnings are strictly ascending, unique, at least one element long and in 1..`pageCount`. `count` ≥ 1 and ≥ `pages.length`. `pages-not-extracted.pages` equals exactly the set of `image-only`, `unsupported` and `uncertain` pages. `blank-pages` equals exactly the `blank` set. Each warning is present if and only if its condition holds. Warnings are ordered by the declaration order of the `code` union above.
- `completeness` must equal the §12.4 rule recomputed by the parent from pages and warnings.
- **Extracted field:** `source.page` is a `text` page. `0 ≤ start < end ≤ text.length`, on code-point boundaries. `text.slice(start, end) === excerpt === value`, and `value.length ≤ 1000`. `id === 'f-' + page + '-' + start + '-' + end + '-' + key`. `transform` is non-null only for `stated-date` under §12.6, and `normalized` must equal the parent's own recomputation from the excerpt.
- **Unknown field:** emitted once per `FieldKey` that has zero extracted candidates, with `id === 'u-' + key`. `unknownReason` is `candidates-withheld` if any candidate for that key was withheld (too long or unsafe). Otherwise it is `not-found-in-extracted-pages` when `completeness === 'partial'`, and `not-found` when the result is complete. An unknown entry never asserts absence from withheld pages.
- **Order:** extracted fields by (`page`, `start`, `end`, `FieldKey` enum order), then unknown fields in `FieldKey` enum order. Within an outcome, `(page, start, end, key)` and `id` are unique.
- `failed` outcomes never carry text, fields, page states, parser messages, stack traces or paths.

**Failure kinds and reasons (closed; this supersedes §8's enum):**
- `unsupported`: `encrypted`, `xfa`, `interactive-form`, `filter`, `form-xobject`
- `invalid`: `input-type`, `malformed`, `parser-disagreement`, `page-text`, `checksum-mismatch`
- `too-large`: `input-bytes`, `pages`, `objects`, `stream-decoded`, `aggregate-decoded`, `operator-work`, `operators`, `text-items`, `output-chars`, `fields`, `result`, `memory`
- `timeout`: `wall`
- `cancelled`: `caller-abort`
- `busy`: `concurrency`
- `unavailable`: `degraded`, `containment-unsupported-platform`, `launcher-unavailable`, `spawn-failed`, `containment-setup`, `descendant-process`, `transport-header`, `transport-trailing`, `transport-duplicate`, `transport-truncated`, `transport-malformed`, `missing-result`, `child-crashed`, `input-mutated`, `invalid-result`, `termination-unconfirmed`

The removed reasons are `no-text`, `undecodable-text` and `control-characters` (replaced by page states and `no-usable-text`), `protocol` (split into the `transport-*` reasons) and the watchdog form of `memory` (now taken only from the job notification). Only the child may report the `unsupported`, `invalid/malformed|parser-disagreement|page-text` and child-side `too-large` reasons inside a valid frame. A child-reported reason that is reserved to the parent → `invalid-result`.

### 12.6 Matcher keys, patterns and dates (B4-R1, R17)

`FieldKey` enum, in order: `document-type`, `pre-adverse-notice-marker`, `adverse-notice-marker`, `case-number`, `court-name`, `organization-name`, `stated-date`, `quoted-passage`. There is no `deadline`, `due-date`, `eligibility` or outcome key.

**General rules:**
- JavaScript `RegExp` with flags `gu` (plus `i` where stated), run over each `text` page separately.
- Matches are non-overlapping per key, scanning left to right. Different keys may overlap.
- ` +` means one or more U+0020. A newline never matches inside a pattern, so markers broken across lines are not matched, which is a documented limitation.
- Spans exclude labels and surrounding whitespace.
- Patterns must have no nested or ambiguous quantifiers. A test bounds matcher time on a 200,000-character adversarial page.

| Key | Pattern (span = whole match unless a capture is named) |
|---|---|
| `document-type` | `/\b(?:investigative consumer report\|consumer report\|background check report)\b/giu` |
| `pre-adverse-notice-marker` | `/\bpre[- ]?adverse +action +notice\b/giu` |
| `adverse-notice-marker` | `/(?<!pre[- ]?)\badverse +action +notice\b/giu` (never also emitted where the pre-adverse key matched the same words) |
| `case-number` | `/\b(?:case\|docket\|reference\|file) +(?:no\.?\|number\|#) *:? *(?<v>[A-Z0-9](?:[A-Z0-9-]{1,38}[A-Z0-9]))\b/giu`; span = `v`, which must contain at least one digit |
| `court-name` | `/^ *court *: *(?<v>[^\n]{2,200}?) *$/gimu`; span = `v` |
| `organization-name` | `/^ *(?:employer\|company\|consumer reporting agency\|issued by) *: *(?<v>[^\n]{2,200}?) *$/gimu`; span = `v` |
| `stated-date` | see below |
| `quoted-passage` | `/"(?<v>[^"\n]{20,1000})"\|“(?<v2>[^“”\n]{20,1000})”/gu`; span = inner text; unbalanced or nested quotes yield no match; inner text longer than 1,000 is withheld with `field-value-too-long` |

**Stated-date formats.** Every match is a `stated-date`, which is never a deadline. The value is always the excerpt.
1. ISO: `/\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/gu` → `transform.date-iso` if it is a valid Gregorian date.
2. Month-name forms, case-insensitive, with English full names or the abbreviations `Jan Feb Mar Apr Jun Jul Aug Sep Sept Oct Nov Dec` and an optional trailing `.` on an abbreviation: `Month D, YYYY` and `D Month YYYY`, where D is 1-31 and YYYY is 1900-2099 → `date-iso` if valid.
3. Numeric: `/\b(\d{1,2})\/(\d{1,2})\/((?:19|20)\d{2})\b/gu` → **never transformed**, because the field order is a locale assumption. If both parts are 1-12 and they differ, the date is counted in `ambiguous-date`.

A calendar-invalid date in forms 1-2 (for example `2026-02-30`), or a form-3 part outside 1-31, is still emitted with the excerpt as its value, `transform: null` and a count in `invalid-date`. Two-digit years, relative dates ("within 5 business days") and computed dates are never matched or derived. Conflicting dates stay as separate candidates. Candidates containing bidi controls are withheld and counted in `field-unsafe-value`.

### 12.7 Lifecycle, precedence and exactly-once settlement (B4-R1)

`extractDocument(input: { bytes: Buffer; documentSha256: string; signal?: AbortSignal }): Promise<EngineOutcome>`. **The promise never rejects.** Every path settles one `EngineOutcome`.

**Pre-spawn checks, in this order; no spawn happens on failure:**
1. degraded → `unavailable/degraded`
2. semaphore held → `busy/concurrency`
3. `signal.aborted` → `cancelled/caller-abort`
4. `bytes` is not a `Buffer`, or the digest is not a string → `invalid/input-type`
5. length > 5,242,880 or < 1 → `too-large/input-bytes` or `invalid/input-type`
6. digest regex or `timingSafeEqual` mismatch → `invalid/checksum-mismatch`
7. `process.platform !== 'win32'` → `unavailable/containment-unsupported-platform`

Then the semaphore is acquired.

**Spawn.** A launcher `error` event before `spawn` (for example ENOENT or EACCES) → condition `launcher-unavailable`. Launcher exit code `11` → `spawn-failed`, `10` → `containment-setup`, `16` → `containment-setup`.

**Recorded conditions.** While the run is in flight, the parent records conditions in a set and never settles mid-flight. Every termination-triggering condition sends the control request once. Triggering conditions are: abort, wall timer, `too-large/result` or any `transport-*` violation, or the aggregate byte bound.

**Finalization** runs exactly once, when all of the following hold:
- the launcher `exit` event has been observed, or the grace period has expired and the forced-kill path ran;
- stdout has closed, or the grace period expired;
- all timers have been cleared.

The parent then classifies with this **fixed precedence**, highest first, and the first matching condition determines the outcome:

1. `termination-unconfirmed` (launcher exit code not in the closed set, or the forced-kill path ran)
2. `launcher-unavailable`, `spawn-failed`, `containment-setup`
3. `descendant-process` (launcher code `15`)
4. `too-large/memory` (launcher code `12`)
5. `cancelled/caller-abort`
6. `timeout/wall`
7. `too-large/result`, then `transport-header`, `transport-duplicate`, `transport-trailing`, `transport-truncated`
8. `child-crashed` (launcher code `13`, or code `14` without a parent-recorded reason)
9. `missing-result` (code `0`, zero stdout bytes)
10. `transport-malformed`
11. `input-mutated` (post-exit digest recheck, §7.1)
12. `invalid-result` (schema or invariant failure, including a child-reported reason reserved to the parent)
13. the child-reported `failed` outcome from a valid frame
14. the child's `ready` or `no-usable-text` outcome

**Exactly-once settlement:**
- A single `settle(outcome)` closure, guarded by a `settled` flag, is the only path that resolves the promise.
- The semaphore is released in the same synchronous step, **only** for precedence 2-14.
- On precedence 1, the slot is kept and the engine enters the degraded state. Recovery requires a server restart; there is no automatic recovery.
- Abort listeners and timers are removed at settlement.

**Late events.** After settlement, a late launcher exit, stdout data, an abort or a timer is ignored and never re-settles. A late exit after `termination-unconfirmed` does **not** clear the degraded state (fail closed). Late stdout bytes are not parsed. Only an in-memory content-free counter records late events, and nothing is logged.

**Wall clock.** The 8,000 ms timer starts immediately before `spawn` and covers launcher startup, containment setup, extraction and frame delivery.

### 12.8 Requirement and risk mapping additions

| Risk / requirement | Contract controls (proposed) | Evidence still required |
|---|---|---|
| R10 (framework drift or incompatible dependencies/runtime; AD-02/09) | Exact `pdfjs-dist@6.5.438` pin with integrity match; `engines` `>=22.13.0`; `npm audit` at install and at every checkpoint; recorded versions of Node, the launcher runtime and compiler, and Windows; extractor version string bound to the installed version; property-presence verification for PDF.js font and glyph exports (§12.4 item 1) | Lockfile diff, audit output, version record, and a test that `extractorVersion` equals `require('pdfjs-dist/package.json').version` |
| R13 (additions) | Job object containment (§12.2); bounded transport (§12.3); operator bounds; validator exposure recorded as OPEN | T-C-*, T-T-*; validator exposure stays OPEN |
| R14 (additions) | Per-page states; text withheld from unsupported and uncertain pages; `partial` explicit; unknown fields never assert absence | T-P-*, T-S-* |
| R17 (invented or ambiguous deadlines; FR-13–15, NFR-11, AD-04) | No deadline or due-date key; `stated-date` only, with an exact span; `value === excerpt`; numeric dates never transformed; `ambiguous-date` and `invalid-date` warnings; no relative or computed dates; conflicting dates kept separate; no send or file path in the engine | T-M-3..T-M-8; independent fixtures (`61c6ce4`) for missing and conflicting dates; legal review of interpretation remains required before any real use |

### 12.9 Test matrix additions (prospective; none written or run)

Every test is TDD-prospective (RED observed first; a missing module is not RED). The Windows-only tests run on the Windows dev host. On other platforms, the test asserts the `containment-unsupported-platform` outcome instead.

**Containment (T-C):**
- T-C-1: a child allocating 400 MiB of external memory (a Buffer, not heap) → `too-large/memory`, the job empty and the slot released.
- T-C-2: a child under the limit succeeds.
- T-C-3: each setup step is fault-injected through the launcher test switch (create, set, read-back mismatch, assign, resume) → `containment-setup`, and the child never ran (a sentinel side effect is absent).
- T-C-4: `IsProcessInJob` shows the server and launcher outside the job and the child inside it.
- T-C-5: the job handle is not inheritable and there is no breakaway: a child that attempts `CREATE_BREAKAWAY_FROM_JOB` or spawns a descendant → `descendant-process`.
- T-C-6: killing the launcher (`TerminateProcess`) kills the child through `KILL_ON_JOB_CLOSE`, and the parent settles `termination-unconfirmed` plus degraded.
- T-C-7: control-pipe EOF terminates the job.
- T-C-8: the child environment contains only the allowed keys, and stderr is NUL.
- T-C-9: a missing launcher → `launcher-unavailable`.
- T-C-10: launcher exit codes outside the closed set → `termination-unconfirmed`.
- T-C-11: the `--no-addons` and eval-blocked assertions from T-B1-14 are retained under the launcher.

**Transport (T-T):**
- T-T-1: a frame of exactly 4,194,304 body bytes is accepted.
- T-T-2: 4,194,305 → `too-large/result`, decided from the header, with a spy showing that no body allocation happened.
- T-T-3: header and body fragmented into 1-byte chunks, including a split header.
- T-T-4: wrong magic, or a declared length below 2 → `transport-header`.
- T-T-5: EOF mid-header and EOF mid-body → `transport-truncated`.
- T-T-6: a second frame → `transport-duplicate`.
- T-T-7: a single trailing byte → `transport-trailing`.
- T-T-8: a child that streams continuously → aggregate bound, terminated.
- T-T-9: invalid UTF-8, a BOM, non-JSON, a duplicate JSON key and pretty-printed JSON → `transport-malformed`.
- T-T-10: exit 0 with no output → `missing-result`.
- T-T-11: a valid frame followed by a non-zero exit → `child-crashed`.
- T-T-12: console output from the child entry never reaches stdout.
- T-T-13: an input frame with a bad length, or extra bytes → child non-zero, `child-crashed`.

**Page states (T-P):**
- T-P-1: a complete multi-page document using standard-14 WinAnsi fonts without ToUnicode → `complete`, mapping `standard-encoding`.
- T-P-2: embedded subset fonts with ToUnicode → mapping `tounicode`.
- T-P-3: a confirmed blank page → `blank-pages`, and the result stays `complete`.
- T-P-4: an image-only page plus text pages → `partial` with `pages-not-extracted`.
- T-P-5: Type3 → `unsupported/type3-font`.
- T-P-6: Identity-H without ToUnicode → `unsupported/composite-font-no-tounicode`.
- T-P-7: a predefined CJK CMap → `cmap-unavailable`.
- T-P-8: symbolic or ZapfDingbats → `uncertain/symbolic-font-no-tounicode`.
- T-P-9: `/Differences` with `/g17` → `nonstandard-glyph-names`.
- T-P-10: a ToUnicode mapping to PUA, and one mapping to the empty string, both **without** U+FFFD → `unmapped-glyphs`.
- T-P-11: an embedded font with a glyph missing from the font → `unmapped-glyphs` (`isInFont`).
- T-P-12: text render mode 3 → `invisible-text`.
- T-P-13: NUL in a ToUnicode target → `uncertain/control-characters`.
- T-P-14: every page image-only → `no-usable-text` with metadata only.
- T-P-15: XFA → `failed/unsupported/xfa`.
- T-P-16: an AcroForm field value on page 2 → page 2 `unsupported/form-field-values`, the other pages extracted, `partial`.
- T-P-17: an unlocatable valued field → `interactive-form`.
- T-P-18: a FreeText annotation → `annotations-not-extracted`.
- T-P-19: withheld pages produce no fields even when their raw PDF.js text would match a pattern.
- T-P-20: a stubbed PDF.js export without `toUnicode` → `font-inspection-unavailable`.
- T-P-21: the operator bounds → `too-large/operators`.

**Schema (T-S):** each of the following, injected into a forged frame through the test factory → `invalid-result`:
- an unknown key at every object level;
- a missing key;
- an out-of-enum value for every enum;
- a wrong `completeness`;
- `pages-not-extracted` not equal to the derived set;
- a field on a withheld page;
- an unknown field with a non-null value or source;
- a mismatched `normalized` date;
- a wrong `id`;
- unsorted fields or warnings;
- limits that are not deep-equal;
- a child-reported reason reserved to the parent.

**Lifecycle (T-L):**
- T-L-1: abort before the call → no spawn.
- T-L-2: abort mid-run → `cancelled`, exit awaited, slot released.
- T-L-3: abort and timeout together → `cancelled` (precedence).
- T-L-4: memory limit and a malformed frame together → `too-large/memory`.
- T-L-5: an oversized header and a crash → `too-large/result`.
- T-L-6: a late exit after `termination-unconfirmed` keeps the engine degraded.
- T-L-7: settle is called exactly once across 1,000 randomized event orderings using a fake launcher.
- T-L-8: the promise never rejects (a fuzzed fake-launcher harness).
- T-L-9: each pre-spawn check order is verified with simultaneous violations.

**Matcher (T-M):**
- T-M-1: positive and negative cases for each key.
- T-M-2: "Pre-Adverse Action Notice" yields only the pre-adverse marker.
- T-M-3: the ISO, `Month D, YYYY` and `D Mon. YYYY` forms are transformed.
- T-M-4: `03/04/2026` → no transform plus `ambiguous-date`.
- T-M-5: `13/04/2026` → no transform and no ambiguity warning.
- T-M-6: `2026-02-30` → `invalid-date`.
- T-M-7: "within 30 days" produces nothing.
- T-M-8: conflicting dates stay separate.
- T-M-9: a quoted passage of 1,001 characters → withheld, `candidates-withheld`.
- T-M-10: bidi in a value → `field-unsafe-value`.
- T-M-11: unknown reasons in complete versus partial documents.
- T-M-12: matcher time bound on a 200,000-character adversarial page.

**R10:** a T-R10-1 version-binding test, plus the install and audit record.

### 12.10 Checkpoint and dependency inventories

These are proposed scoped checkpoints. Each is a single commit containing its implementation, tests and dependencies, per `bglad/checkpoint-integrity.mjs` with `requireCleanCheckpoint: true`. PASS is claimed only for an exact commit that has been independently verified, and the final PASS applies only to the final committed snapshot.

| CP | `requiredFiles` (proposed) | `sourceDependencies` | `testDependencies` |
|---|---|---|---|
| CP-0 dependency | `package.json` (exact pin, `engines`), lockfile, `docs/evidence/` install and audit record | `pdfjs-dist@6.5.438` (and the resolved optional `@napi-rs/canvas` recorded, never loaded) | none |
| CP-1 containment | `apps/server/src/private/extractionLauncher/` (committed launcher source, plus a build or hash script if compiled), `apps/server/src/private/extractionContainment.ts`, `extractionContainment.test.ts`, an ADR for the launcher form | Windows Job Object APIs (kernel32), the recorded PowerShell/.NET runtime and compiler, Node `child_process` | existing runner; synthetic allocation and breakaway child fixtures |
| CP-2 transport | `extractionTransport.ts`, `extractionTransport.test.ts` | Node `stream`, `util.TextDecoder` | existing runner; fake-writer child fixtures |
| CP-3 child, pre-scan and page states | `extractionEngineChild.mjs`, `extractionPreScan.ts`, `extractionPageState.ts`, their tests, `testFixtures/extractionFixtures.ts` | `pdfjs-dist`, `pdf-lib@1.17.1`, `zlib` | `pdf-lib` generators; the recorded encrypted fixture |
| CP-4 canonical, matcher and schema | `extractionCanonical.ts`, `extractionMatcher.ts`, `extractionSchema.ts`, their tests | none new | existing runner |
| CP-5 parent integration | `extractionEngine.ts`, `extractionEngine.test.ts` (lifecycle, precedence, semaphore, degraded state) | all of the above; `uploadValidation.ts` constants; `crypto` | fake launcher harness |

Regression suites from §9 are required at every checkpoint. The independent fixtures branch (`61c6ce4`) is a test-only input that must be committed into the checkpoint that uses it, or referenced by exact commit.

### 12.11 Required parent-contract amendment (before any persistence or API work)

The following change is required, but it is not made here (only this file is in scope). `docs/architecture/MYRA-L2-extraction-contract.md` must receive a dated, reviewed amendment that does the following:

1. **Status mapping.** Map engine `ready` → `ready`, `no-usable-text` → `unsupported` (with page states and warnings stored), `failed/unsupported/*` → `unsupported`, and `failed/{invalid,too-large,timeout}/*` → `error`. `failed/{busy,cancelled}/*` and `failed/unavailable/*` are **not persisted** as a final record (the API returns 503, retryable). A record is never marked `ready` unless the engine returned `ready`.
2. **Schema.** Add `completeness TEXT CHECK (completeness IN ('complete','partial'))`, required when `status = 'ready'` and NULL otherwise. Add per-page state storage (page, state, reason, mapping). Replace `warnings: string[]` with the typed warnings of §12.5. Add `failureKind` and `failureReason` as closed enums, safe to display.
3. **Payload.** Make provenance `source.start/end` **page-relative**, replacing the document-level offsets. Make `value` nullable for `unknown`, and add `unknownReason` and `transform`. Add `pageCount` and the per-page `state`. Bind `extractorVersion` to the r3 format.
4. **Idempotency.** The idempotency key stays (checksum, extractor version). The version change from r3 to a later revision must not reuse earlier records.
5. **API and UI requirements.** Responses expose `completeness`, per-page state and reason, and warnings. The UI must show a partial-extraction notice that lists non-extracted pages, must never present a withheld page as empty of content, and must keep manual entry available for every page.
6. **Correction semantics.** Corrections on `unknown` fields must record that the original was unknown with its `unknownReason`, and must never overwrite the source excerpt.
7. **Engine replacement.** Replace the `pdf-lib extraction` wording with this engine contract by reference.
8. **Review.** Impact analysis and an independent re-review are required before persistence implementation.

### 12.12 Status of findings in this revision

| Finding | Revision 3 response | Status |
|---|---|---|
| B1-R1 | Job object containment (§12.2), watchdog removed, pre-scan reclassified, validator exposure kept OPEN | Proposed; **open pending Codex re-review**; not implemented or tested in project |
| B1-R2 | Length-prefixed single-frame stdout transport, header-first rejection, aggregate bound (§12.3) | Proposed; open pending re-review |
| B2-R1 | Structural font walk plus operator-list glyph inspection, cross-check, page states, standard encoding distinguished from unmappable (§12.4) | Proposed; open pending re-review; PDF.js property names unverified until install |
| B4-R1 | Closed schemas, reasons, lifecycle precedence, matcher, R10/R17, tests, inventories (§§12.5-12.10) | Proposed; open pending re-review |
| DECISION-R1 | Owner decision recorded (partial with explicit page warnings); alternative removed (§12.1, §12.4) | Owner policy recorded; contract text open pending re-review |

Remaining open items include:
- the external memory of the upload validator;
- confirmation of the PDF.js 6.5.438 font and glyph export property names;
- the launcher form and runtime pin (ADR);
- whether the 5,000 ms budget holds with launcher startup (revision-3 historical item; superseded by §15);
- the Node permission model (§11 item 2);
- the parent-contract amendment (§12.11);
- containment on non-Windows platforms (fail-closed until amended);
- the owner's confirmation of the install ordering in §12.1 item 1.

## 13. Amendment — revision 4 (2026-11-29)

Base: `bab8b8a1ceb4ad857cc0760615fcf77a671a5afd`. This amendment responds to three residual Codex findings: B2-R1-residual, B1-R1-residual and B4-R1-residual. **Every finding stays open until Codex re-reviews this revision.** No dependency is installed, and no code, fixtures or tests exist. Everything in §12 not superseded below stays in force, including the owner decisions (§12.1), Job Object containment (§12.2), bounded transport (§12.3), closed schemas (§12.5, except the members named below), matcher (§12.6) and lifecycle precedence (§12.7, except as extended in §13.3).

### 13.1 Narrowed supported text subset (B2-R1-residual)

**Response to the finding.** Revision 3 accepted embedded fonts, ToUnicode-based mapping, Type0/CID and some non-standard encodings. It relied on PDF.js's own glyph `unicode` values and a PDF.js-to-PDF.js cross-check, which is not an independent oracle. An empty or partial ToUnicode can make PDF.js fall back to printable but wrong characters that pass every revision-3 glyph check. Revision 4 narrows the subset so that the expected Unicode for every glyph is fixed by published encoding tables, independently of PDF.js.

**Accepted font subset.** A page is eligible for state `text` only if every font used by a text-showing operator on that page, including inside Form XObjects, satisfies all of the following:
- `/Subtype /Type1`;
- `/BaseFont` is exactly one of the 12 non-symbolic standard names: `Helvetica`, `Helvetica-Bold`, `Helvetica-Oblique`, `Helvetica-BoldOblique`, `Times-Roman`, `Times-Bold`, `Times-Italic`, `Times-BoldItalic`, `Courier`, `Courier-Bold`, `Courier-Oblique`, `Courier-BoldOblique`. Subset-tagged names (`ABCDEF+Helvetica`), aliases (`Arial`, `TimesNewRoman`), `Symbol` and `ZapfDingbats` are excluded;
- no embedded font program: no `/FontDescriptor` with `/FontFile`, `/FontFile2` or `/FontFile3`;
- `/Encoding` is absent (built-in StandardEncoding) or exactly the name `/WinAnsiEncoding`, `/MacRomanEncoding` or `/StandardEncoding`. An encoding dictionary, any `/Differences` array or any other name is outside the subset;
- no `/ToUnicode` entry of any kind. ToUnicode is never used as a mapping basis. A present one, including an empty or partial one, makes the page `uncertain`, because PDF.js prefers it over the encoding and may fall back to printable characters.

Fonts produced by `pdf-lib` `StandardFonts` (Type1, WinAnsiEncoding, not embedded, no ToUnicode) fall inside this subset, which keeps the synthetic fixture path workable. The revision-3 classifications that made `tounicode` and embedded non-standard fonts acceptable (§12.4 item 2, rows 2 and 4) are **withdrawn**. Type0, CID, TrueType, MMType1, Type3, embedded and ToUnicode-bearing fonts are all outside the subset.

**Child-side raw-byte feature scan (conservative, feature detection only).** This runs inside the contained child, under the Job Object (§12.2), after the input frame is validated (§12.3) and before PDF.js loads.
1. *Raw pass:* the scan runs over the entire input byte buffer before any parser.
2. *Decoded pass:* the scan also runs over every non-image stream that the pre-scan (§5.1) inflates within its caps, including object streams, so names hidden inside compressed objects are covered. Streams the pre-scan does not inflate (images) are not scanned. A non-image stream that the pre-scan cannot inflate already fails under §5.1.
3. *Tokenization:* every PDF name token (`/` followed by regular characters) is extracted, and `#xx` escapes are decoded before comparison, so `/Font#46ile2` matches `/FontFile2`. Matching is by exact decoded name for `/FontFile`, `/FontFile2`, `/FontFile3`, `/Type0` and `/Type3`, and by prefix for `/CIDFontType` (covering `CIDFontType0`, `CIDFontType2` and `CIDFontType0C`).
4. *Outcome:* any hit, anywhere, makes **every page that has any text-showing operator** `unsupported/font-feature-detected`. Pages that are `blank` or `image-only` keep those states. No byte-to-page attribution is attempted, because a raw hit cannot be reliably attributed to a page. This deliberately over-rejects: a document that mixes a Helvetica page with an embedded-font page yields no text pages. Hits inside strings, comments or unused objects also cause rejection. False positives can only withhold text, never extract it.
5. *Limitation, stated explicitly:* the scan is feature detection only. **It does not bound allocations or memory.** The decoded pass reuses the pre-scan's inflation, whose memory is bounded only by the Job Object and the wall timeout (§12.2). The scan is not a security control or malware detector.

**Structural font walk (pdf-lib), revised.** This replaces the §12.4 item 2 table. Each font reachable from a page (including Form XObject resources, within the §5.1 graph bounds) is checked in this order, and the first matching row applies:

| Font dictionary condition | Page outcome |
|---|---|
| A text-showing operator names a font resource that the walk cannot resolve (missing, non-dictionary, ambiguously inherited or beyond the graph bounds) | `uncertain/font-unresolved` |
| `/Subtype /Type3` | `unsupported/type3-font` |
| `/Subtype /Type0`, any `/DescendantFonts`, or a `/CIDFontType*` subtype | `unsupported/composite-font` |
| `/FontDescriptor` with `/FontFile`, `/FontFile2` or `/FontFile3` | `unsupported/embedded-font` |
| Subtype other than `/Type1`, `/BaseFont` outside the 12 names, or `/Encoding` outside the allowed names | `unsupported/font-outside-subset` |
| `/ToUnicode` present (any value, including empty) | `uncertain/tounicode-present` |

A page takes the most severe outcome across its fonts and the scan. `unsupported` ranks above `uncertain`. Within a state, `font-feature-detected` ranks first, followed by the table rows in order.

**Independent encoding oracle.** This replaces the §12.4 item 3 reliance on PDF.js `unicode` values as ground truth. For every glyph of every text-showing operator on a page whose fonts pass the walk:
- The expected Unicode is derived from the font's encoding (StandardEncoding, WinAnsiEncoding or MacRomanEncoding, per PDF 32000-1 Annex D) and the glyph's character code, and then from the glyph name through the Adobe Glyph List. The tables are committed as module constants and checked by their own tests against the published tables.
- The glyph's character code comes from the PDF.js `Glyph.originalCharCode`, and its `unicode` must equal the oracle value exactly. Any mismatch, a code that is undefined in the encoding (for example WinAnsi `0x81`), or a code that maps to a control character → page `uncertain/encoding-oracle-mismatch`.
- The PDF.js font export must report `composite === false` and `isType3Font === false`, and must not show a loaded embedded file. Any disagreement with the walk → `uncertain/font-inspection-mismatch`.
- The §12.4 item 4 cross-check against `TextItem.str`, item 5 (invisible text) and the control-character check still apply after the oracle.

**Oracle sufficiency, stated explicitly.** Within this subset, the narrowing **is** sufficient for a reliable oracle only if PDF.js 6.5.438 exposes `originalCharCode` (or an equivalent raw character code) per glyph in the operator list, together with the font's resolved encoding name. Both must be confirmed against the installed source before implementation (this extends the §12.4 item 1 verification requirement). **If either is absent, the oracle is not reliable.** The smallest safe alternative is then that every page with text-showing operators settles `uncertain/font-inspection-unavailable`, so the engine returns `no-usable-text` for every document, manual entry remains the only path, and this section returns for re-review. The engine does not fall back to trusting PDF.js `unicode` values, and it does not add its own content-stream interpreter (the §6 prohibition stays).

**Per-page result.** Text pages from the accepted subset are extracted with `mapping: 'standard-encoding'`. Every page outside the subset is `unsupported` or `uncertain`, with `text: ''` and no fields. Document completeness and partial results follow the owner's partial policy (§12.1 item 2 and the §12.4 document-level outcomes) unchanged.

**Schema changes (supersede the corresponding §12.5 members):**
```ts
  | PageBase & { state: 'text'; text: string; mapping: 'standard-encoding' }
  | PageBase & { state: 'unsupported'; text: ''; reason: 'font-feature-detected' | 'type3-font' | 'composite-font'
                 | 'embedded-font' | 'font-outside-subset' | 'form-field-values' }
  | PageBase & { state: 'uncertain'; text: ''; reason: 'font-unresolved' | 'tounicode-present' | 'encoding-oracle-mismatch'
                 | 'font-inspection-mismatch' | 'font-inspection-unavailable' | 'unmapped-glyphs'
                 | 'text-content-mismatch' | 'invisible-text' | 'control-characters' };
```
The removed page reasons are `composite-font-no-tounicode`, `cmap-unavailable`, `symbolic-font-no-tounicode`, `nonstandard-glyph-names` and `font-load-fallback`. Those cases now fall outside the subset under the reasons above. The `mapping` values `tounicode` and `mixed` are removed. `extractorVersion` becomes `'myra-l2-engine/r4+pdfjs-dist@'` plus the installed exact version, so r3 records are never reused (§12.11 item 4).

### 13.2 Page count is produced and validated only inside containment (B1-R1-residual)

**Response to the finding.** Revision 3 required `pageCount === parent pre-count` (§12.5), which implied that the parent parses the PDF outside the Job Object. That requirement is **removed**.
- The parent never parses the PDF, counts its pages or loads it with any library. Its only operations on the bytes remain the length check, the SHA-256 digest and the post-exit digest recheck (§7.1, §12.7).
- The contained child produces the page count. PDF.js `numPages` is the reported count. The child's pdf-lib pre-scan count must equal it (`invalid/parser-disagreement` otherwise), and the child applies the 1..50 bound (`too-large/pages`). Both are child-side reasons inside a valid frame. For pages, the §5.1 "engine rechecks" wording means this in-child check.
- The parent validates consistency only: `pageCount` is a safe integer in 1..50, `pageCount === pages.length`, `pages[i].page === i + 1`, every page has exactly one valid state, and every warning page list falls inside 1..`pageCount` (§12.5 invariants). It does **not** compare against an independent parent count. The engine does not consult the upload validator's own count. Any future comparison would be a parent-contract decision (§12.11), and a mismatch could only fail closed.
- Superseded: the §12.5 `pageCount` comment `=== parent pre-count` now reads `1..50; === pages.length; produced in the child`.
- **Still OPEN:** the upload validator (`pdfValidation.ts`) still parses with pdf-lib in the server process, outside any job. This amendment leaves that exposure unchanged, and it remains an open R13 item (§12.2).

### 13.3 Confirmed-never-spawned terminal path (B4-R1-residual)

**Response to the finding.** Revision 3's finalization (§12.7) waited for a launcher `exit` event or the grace period, and a missing `exit` led to the forced-kill path, `termination-unconfirmed` and the degraded state. A launcher that never started (ENOENT, EACCES) emits `error`, and possibly `close`, but never `exit`, so it would wrongly have degraded the engine.

**Confirmed never spawned** holds only when all of the following are true:
- either `child_process.spawn` threw synchronously, or the `ChildProcess` emitted `error` with `err.syscall` beginning with `spawn` and `err.code` equal to `ENOENT` or `EACCES`;
- `child.pid === undefined`;
- no `spawn` event was observed before the error.

**Terminal path.** When confirmed never spawned holds:
1. The parent records `launcher-unavailable` and does not wait for `exit`. A `close` event, if one arrives, is accepted but not required.
2. In one synchronous step, the parent clears the wall timer, removes the abort listener, destroys stdin, stdout and the control pipe (where they exist) and attaches no-op error handlers, so a late `EPIPE` or stream error cannot surface. It then calls `settle({ status: 'failed', kind: 'unavailable', reason: 'launcher-unavailable' })` exactly once through the §12.7 `settled` guard.
3. The semaphore is released, and the engine does **not** enter the degraded state. A retry is possible: the next call attempts a fresh spawn, and unavailability is not cached.
4. An abort or control request pending at that moment does not change the outcome. Writing the control byte to a missing or destroyed pipe is a no-op.
5. Late `close`, `exit`, `error` or stream events are ignored. Only the content-free late-event counter records them.

**Uncertain cases keep the existing path.** The §12.7 finalization still applies if the process actually started (a `spawn` event was seen or `pid` is defined) or if its existence is uncertain (any other `error` code, an `error` after `spawn`, or `pid` undefined with no qualifying error). In those cases the parent waits for `exit` within the grace period, and otherwise takes the forced-kill path, settling `termination-unconfirmed` and entering the degraded state. Within the §12.7 precedence, the never-spawned path settles `launcher-unavailable` at rank 2. It cannot co-occur with child-produced conditions, because no child ran.

### 13.4 Test matrix additions (prospective; none written or run)

All tests are TDD-prospective (RED observed first; a missing module is not RED). The page-state fixtures are synthetic and generated, with `pdf-lib` or committed raw-byte builders, and contain no real records.

**Font subset and scan (T-F):**
- T-F-1: standard Helvetica (pdf-lib `StandardFonts.Helvetica`, WinAnsi), multi-page, including WinAnsi non-ASCII characters (`é`, `€`, `’`) → every page `text`, `standard-encoding`, `complete`, and the oracle matches every glyph.
- T-F-2: each of the 12 standard names, and the absent, `WinAnsiEncoding`, `MacRomanEncoding` and `StandardEncoding` encodings → accepted. `Symbol`, `ZapfDingbats`, `Arial`, `ABCDEF+Helvetica`, a non-embedded TrueType font and a `/Differences` dictionary → `unsupported/font-outside-subset`.
- T-F-3: embedded fonts (`/FontFile` Type1, `/FontFile2` TrueType, `/FontFile3` CFF) → `unsupported/font-feature-detected` (the scan wins). With the scan disabled through the test switch, the walk alone → `unsupported/embedded-font`.
- T-F-4: Type0/CID Identity-H fonts, with and without ToUnicode → `font-feature-detected`. With the scan disabled → `composite-font`.
- T-F-5: Type3 → `font-feature-detected`. With the scan disabled → `type3-font`.
- T-F-6: a feature name written with `#xx` escapes, and a feature name inside a Flate-compressed object stream → detected.
- T-F-7: the text `(/Type3)` inside a Helvetica content string → over-rejection with `font-feature-detected` (documents the false-positive direction).
- T-F-8: Helvetica with an empty ToUnicode stream, and Helvetica with a partial ToUnicode where PDF.js falls back to printable characters → `uncertain/tounicode-present`, with no text and no fields, even when the fallback text would match a pattern. With the walk rule disabled, a partial ToUnicode that remaps a code to a different printable character → `encoding-oracle-mismatch`.
- T-F-9: mixed pages, case A: page 1 is Helvetica text, page 2 is image-only and page 3 uses a non-embedded TrueType font (no scan hit) → `partial`, with page 1 `text`, page 2 `image-only`, page 3 `font-outside-subset`, fields from page 1 only and `pages-not-extracted` = [2, 3].
- T-F-10: mixed pages, case B: page 1 is Helvetica and page 2 uses an embedded font → both pages `font-feature-detected`, outcome `no-usable-text` (documents the deliberate over-rejection).
- T-F-11: a WinAnsi undefined code (`0x81`) and a code that maps to a control character → `encoding-oracle-mismatch`.
- T-F-12: a stubbed PDF.js export without `originalCharCode`, or without the encoding name → `font-inspection-unavailable` on every text page.
- T-F-13: a stubbed PDF.js export that reports `composite: true` for a walk-accepted font → `font-inspection-mismatch`.
- T-F-14: an unresolved font resource → `font-unresolved`.
- T-F-15: the oracle tables match the published PDF 32000-1 Annex D and AGL entries (a table test).
- T-F-16: the scan runs inside the child under the job, and a sentinel shows that no scan runs in the parent. No test or claim asserts that the scan bounds memory.

**Page count (T-PC):**
- T-PC-1: a spy proves that the parent never imports pdf-lib or PDF.js or calls either on the bytes.
- T-PC-2: a forged frame with `pageCount !== pages.length`, non-sequential `page` values, or a `pageCount` of 0 or 51 → `invalid-result`.
- T-PC-3: a 51-page fixture → child-reported `too-large/pages`.
- T-PC-4: an injected pdf-lib/PDF.js count disagreement in the child → `invalid/parser-disagreement`.

**Never-spawned lifecycle (T-L, continuing §12.9):**
- T-L-10: a fake launcher emits `error` ENOENT with `pid` undefined, and **no `exit` and no `close`** follow → `launcher-unavailable`, settled once, with the slot released, the engine not degraded and no timer left (the fake clock is advanced past the wall timeout and the grace period).
- T-L-11: `error` ENOENT followed by `close`, with no `exit` → the same outcome, and `close` is ignored.
- T-L-12: `error` EACCES with no `exit` → the same outcome.
- T-L-13: `spawn` throws synchronously → the same outcome.
- T-L-14: retry: after T-L-10, a second call with a working fake launcher spawns and succeeds.
- T-L-15: an abort issued while a never-spawned error is pending → `launcher-unavailable`, with no unhandled `EPIPE` or stream error.
- T-L-16: `error` ENOENT with `pid` defined, `error` after a `spawn` event, or another error code with no `exit` → the uncertain path, settling `termination-unconfirmed` and entering the degraded state after the grace period.
- T-L-17: the T-L-7 randomized orderings include never-spawned event sequences, and settle is still called exactly once.
- T-C-9 (amended): on Windows, a nonexistent launcher path → `launcher-unavailable` with the engine not degraded, and a following call with the valid path succeeds.

**Superseded revision-3 test expectations:**
- T-P-2 (embedded subset font), T-P-6, T-P-7 and T-P-11 now expect `font-feature-detected`.
- T-P-8 and T-P-9 now expect `font-outside-subset`.
- T-P-10 and T-P-13 now expect `tounicode-present`.
- T-F-12 subsumes T-P-20.

T-P-1 and the remaining T-P tests stay in force.

**Inventory:**
- CP-3 (§12.10): the T-F tests, T-PC-3 and T-PC-4.
- CP-5: T-PC-1, T-PC-2 and T-L-10..17.
- New CP-3 source files: the oracle tables (`extractionEncodingOracle.ts` and its test).

No new dependency is added.

### 13.5 Status of findings in this revision

| Finding | Revision 4 response | Status |
|---|---|---|
| B2-R1-residual | Subset narrowed to non-embedded standard Type1 fonts with named standard encodings and no ToUnicode; child-side raw and decoded name scan; independent encoding oracle; fail-closed alternative if PDF.js does not expose raw codes (§13.1) | Proposed; **open pending Codex re-review**; oracle sufficiency depends on unverified PDF.js 6.5.438 properties |
| B1-R1-residual | Parent pre-count removed; page count produced and checked in the child; parent consistency checks only (§13.2) | Proposed; open pending re-review; upload-validator exposure stays OPEN |
| B4-R1-residual | Confirmed-never-spawned terminal path; uncertain cases keep the degraded path (§13.3) | Proposed; open pending re-review |

Remaining open items, in addition to §12.12:
- confirmation of `Glyph.originalCharCode` and the encoding-name export in PDF.js 6.5.438;
- an owner product decision on whether the narrowed subset is acceptable for the intended fictional fixtures and later documents, because it rejects most real-world PDFs, which use embedded fonts;
- the `ChildProcess` error and `pid` semantics on the pinned Node version, which tests must demonstrate rather than assume;
- the parent-contract amendment (§12.11), which must now also carry the r4 reasons and version.

## 14. Amendment — revision 5 (2026-11-29): owner-selected resolutions

Base: `8fd857f` (feature/myra-l2-document-extraction HEAD at amendment time). This amendment records two **owner decisions** stated in the owner's assignment. It responds to the blocking findings in `docs/evidence/MYRA-L2-EXTRACT-ENGINE-01-partial-2026-11-29.md` (compiled launcher blocked by Smart App Control) and to the §13.1 oracle-sufficiency condition (no resolved encoding name exported by PDF.js 6.5.438). Where §14 conflicts with §§1-13, §14 governs; earlier text is preserved for provenance. **The contract remains conditional pending Codex re-review and implementation verification.** This amendment closes no finding, installs nothing and writes no code or tests. The author did not reproduce the owner-supplied measurements quoted below.

### 14.1 Owner decision 1: PowerShell Add-Type launcher with Job Object containment (supersedes the §12.2 launcher-form choice)

**Decision.** The launcher is the signed in-box system Windows PowerShell runtime (`%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`, resolved by absolute path, never through `PATH`). It runs a committed script that defines the Job Object P/Invoke surface with in-memory `Add-Type`. The compiled C# helper (`JobLauncher.cs` / `buildLauncher.mjs`, the §12.2 "compiled launcher" option) is **not used**, because Smart App Control blocked it on the target host (Code Integrity events 3077/3118, recorded in the partial evidence). Those files remain committed only as evidence of the attempt. They are not a launcher path and must not be wired into the engine. Signing a compiled helper and changing Smart App Control are both outside this decision.

**Required properties (all fail closed):**
1. *Pinned and inventoried source.* The launcher script is committed. Its SHA-256 is recorded in the ADR and the checkpoint inventory, and the server verifies it before every spawn (a mismatch → `failed/unavailable/launcher-unavailable`, with no spawn). The ADR records the PowerShell version (`$PSVersionTable`), the .NET Framework/CLR version, the Windows build, the `powershell.exe` path and its Authenticode signature status. The script runs with `-NoProfile -NonInteractive -ExecutionPolicy Bypass -File <absolute path>` (or an equivalent the ADR justifies). No `-Command` string is built from request data, and no shell is used. "In-memory" is the owner's selected intent, not yet a verified property. Two things must be **measured and recorded in the ADR**: whether `Add-Type` in Windows PowerShell 5.1 actually compiles in memory or writes temporary source and DLL files (through CodeDom/`csc`), and whether Smart App Control permits loading the generated assembly. If temporary artifacts are written, the ADR records their location and cleanup, and shows they contain no document data.
2. *Minimal safe environment, measured.* Two separate environment blocks are defined.
   - (a) **Launcher (PowerShell) environment.** The partial evidence shows that PowerShell fails with `{SystemRoot}` alone ("Loading managed Windows PowerShell failed with error 8009001d") and works with the full parent environment. The builder must measure the smallest allow-list of variables that PowerShell and `Add-Type` require, and commit that allow-list. Possible candidates are `SystemRoot`, `windir`, `TEMP`/`TMP`, `USERPROFILE`, `LOCALAPPDATA`, `APPDATA`, `ComSpec`, `PATHEXT`, `PROCESSOR_ARCHITECTURE`, `NUMBER_OF_PROCESSORS` and `OS`; this list is unmeasured and claims nothing. At spawn time, values are copied by name from the server process, and no value is logged. No `.env`-derived variable or secret-bearing name is ever allow-listed, and a test asserts this.
   - (b) **Extraction child (Node) environment.** It stays explicit and minimal under §12.2 step 5, and is measured separately. It is not assumed to equal the launcher's.
3. *Create suspended:* `CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT`, never `CREATE_BREAKAWAY_FROM_JOB` (§12.2 step 5).
4. *Committed memory limits:* `JOB_OBJECT_LIMIT_PROCESS_MEMORY` and `JOB_OBJECT_LIMIT_JOB_MEMORY` at 268,435,456 bytes, read back exactly (§12.2 steps 2-3).
5. *Job flags:* `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`, `ActiveProcessLimit = 1` and `DIE_ON_UNHANDLED_EXCEPTION`. `BREAKAWAY_OK` and `SILENT_BREAKAWAY_OK` are **not** set.
6. *Assign, verify, resume:* `AssignProcessToJobObject`; `IsProcessInJob(child)` must be TRUE and `IsProcessInJob(launcher)` FALSE; `ResumeThread` must return 1 (§12.2 steps 6-7). The child never runs unless every step succeeded. Otherwise the launcher terminates the suspended child, waits for it, closes the job and exits with `10` or `11`.
7. *No inherited handles beyond the explicit list.* The job handle is non-inheritable. `PROC_THREAD_ATTRIBUTE_HANDLE_LIST` lists exactly the child's stdin-read and stdout-write handles. The control pipe is never passed to the child. The partial evidence left one item open: whether PowerShell itself reads or buffers its stdin before the forwarded handle reaches the child. This must be measured. If it does, the ADR defines a separate pipe arrangement instead of sharing PowerShell's stdin.
8. *Kill, wait and exit confirmation:* unchanged from §12.2 "Termination and exit confirmation", including the closed launcher exit-code set (`0`, `10`-`16`). PowerShell's own failure codes fall outside that set and therefore mean *termination unconfirmed*. Examples are a script parse error, an `Add-Type` compile failure and a host-load failure. The exception is a failure the script maps to `10` or `16` before any child exists, and the ADR must state which failures are mapped.

**Wall budget.** The owner-supplied measurement is about 1,262 ms of wall time from PowerShell startup to a stub exit, taken with the full parent environment. Startup has not yet been measured with the minimal environment, real `Add-Type` compilation or the real child. Launcher startup counts within the wall budget (§12.2), and the 5,000 ms limit stays in force. The builder records the median and worst startup over a recorded sample. If the result leaves the budget impractical for the T-F fixtures, the builder records a **proposed** budget with those measurements in the ADR. The change takes effect only after Codex re-review and owner approval, never silently, and `wallTimeoutMs` in §12.5 is not edited before then.

**ADR requirement.** An ADR must be written before CP-1 implementation. It records:
- the owner decision and its date;
- the rejection of the compiled helper and the evidence for it;
- the script path, its SHA-256 and the pin-verification rule;
- the runtime versions and signature status;
- the measured launcher and child environment allow-lists;
- the `Add-Type` temporary-artifact and Smart App Control findings;
- the stdin finding;
- the startup measurements and any proposed budget;
- the residual limitations. The §12.2 "Still OPEN" item stays open: the upload validator remains outside any job, and a job object is not a security sandbox.

**Test additions (prospective; TDD; none written or run).** A Smart App Control block, a missing dependency or `spawn UNKNOWN` is **not** valid RED for these tests, and the existing T-C-2 RED stays recorded as invalid.
- T-PS-1: a launcher script hash mismatch → `launcher-unavailable`, with no spawn.
- T-PS-2: the launcher is invoked by its absolute `powershell.exe` path with `-NoProfile -NonInteractive` and no shell, and a spy shows that no request data appears in the arguments.
- T-PS-3: the launcher environment equals the committed allow-list exactly. A sentinel variable and a synthetic `.env`-style name set in the server are absent from both the launcher and the child. A test child observes this from inside, without logging values.
- T-PS-4: with each required variable removed from the allow-list in turn, the launcher fails closed with a mapped pre-child code, and no child ever runs.
- T-PS-5: startup timing. A recorded sample of N runs reports the median and worst latency from launcher start to child start. The test asserts that the measurement is recorded and that the total wall time still enforces the configured budget. It does not assert that 5,000 ms is sufficient.
- T-PS-6: containment under PowerShell:
  - a hello child exits 0 (launcher code `0`);
  - a 400 MiB allocation under the 256 MiB limit → `12` and `failed/too-large/memory` (or the reason mapped in §12.5);
  - a descendant spawn attempt → `15`;
  - a hang → wall timeout, then `14` after the control byte, with the job confirmed empty.
- T-PS-7: a read-back mismatch (a test switch forces a wrong limit) → `10`, and the child is never resumed (the child does not write its sentinel file).
- T-PS-8: the child does not hold the job handle or the control pipe. This is shown by a handle-list assertion from inside the child, or by a failed attempt to write the control pipe.
- T-PS-9: an `Add-Type` compile failure (a test switch injects invalid source) → a mapped pre-child code, no child, and an `unavailable` settlement under the ADR mapping.
- T-PS-10: stdin. The child receives the exact input frame bytes through the launcher, shown by the checksum echoed in the frame.
- T-PS-11: control-pipe EOF (the server closes its end) → the job is terminated and confirmed empty.

### 14.2 Owner decision 2: equivalent font oracle without `baseEncodingName` (supersedes the §13.1 sufficiency condition)

**Facts as stated by the owner (not reproduced by this author).** PDF.js 6.5.438 exposes `Glyph.originalCharCode` per glyph. It does **not** expose the resolved `baseEncodingName`. For the inspected simple fonts, the font's `composite` property is `undefined`, not `false`.

**Decision.** An equivalent oracle **replaces** the §13.1 requirement that PDF.js export the font's resolved encoding name. The §13.1 accepted subset, the raw and decoded feature scan, and the structural walk are unchanged.
1. *Encoding source.* The font's encoding comes from the pdf-lib structural walk, not from PDF.js. An absent `/Encoding` means StandardEncoding. Otherwise the value must be exactly `/WinAnsiEncoding`, `/MacRomanEncoding` or `/StandardEncoding`.
2. *Committed tables.* StandardEncoding, WinAnsiEncoding and MacRomanEncoding (code → glyph name, PDF 32000-1 Annex D) and the AGL subset (glyph name → Unicode) are committed as module constants with table tests (T-F-15 unchanged).
3. *Per-glyph comparison.* This applies to every glyph of every text-showing operator on a walk-accepted page.
   - `originalCharCode` must be a safe integer in 0..255.
   - The expected glyph name is `table[encoding][originalCharCode]`, and the expected Unicode is AGL(expected name).
   - The glyph's PDF.js `unicode` must equal the expected Unicode exactly.
   - The installed PDF.js source may expose a per-font glyph-name array (for example, a resolved encoding or differences array indexed by character code) or a per-glyph name. Where it does, that name must also equal the expected glyph name for every used code. The exact property names are confirmed against the installed source and recorded in the ADR.
   - Outcomes:
     - an undefined code, a mismatch, or a code that maps to a control character → page `uncertain/encoding-oracle-mismatch`;
     - a missing property or a wrong type → page `uncertain/font-inspection-unavailable`.
4. *Whole-array check.* Where a glyph-name array is exposed, it must equal the committed table for the walk-reported encoding at every code used on the page. A **partial** match, where some codes match and others differ or are missing, fails the whole page. No glyphs are salvaged within a page.
5. *`composite`.* PDF.js leaves `composite` `undefined` for simple fonts. The §13.1 requirement `composite === false` is therefore replaced: `composite` must be `undefined` or `false`, and `true` → `uncertain/font-inspection-mismatch`. `undefined` is **not** treated as positive evidence of a simple font; the walk and the scan remain the authority on composite fonts. `isType3Font === true` or a loaded embedded file still → `font-inspection-mismatch`.
6. *No silent fallback.* The engine never falls back to trusting PDF.js `unicode`, `TextItem.str` or any guessed encoding. It does not add its own content-stream interpreter (§6). If the installed build lacks `originalCharCode`, the §13.1 smallest safe alternative applies unchanged: every text page settles `font-inspection-unavailable`.

**Equivalence, stated as a limitation.** The expected value is independent of PDF.js only because the encoding comes from the pdf-lib walk and the mapping comes from committed tables. The oracle also depends on `originalCharCode` being the raw content-stream code. A test must demonstrate this; it is not assumed. Whether this oracle fully replaces the withdrawn requirement is a question for Codex re-review.

**Test additions (prospective; TDD; none written or run).**
- T-F-12 (amended): a stubbed PDF.js export without `originalCharCode`, or with a non-integer or out-of-range value → `font-inspection-unavailable` on every text page. A missing `baseEncodingName` alone is **not** a failure.
- T-F-13 (amended): `composite: true` → `font-inspection-mismatch`. `composite: undefined` and `composite: false` are accepted only when the walk and the scan accept the font.
- T-F-17: glyph-name mismatch. A stubbed glyph-name array differs from the committed table at one used code → `encoding-oracle-mismatch`, with no text and no fields.
- T-F-18: partial mapping. A stubbed array matches some used codes but is missing or `undefined` at another used code → the whole page fails (`encoding-oracle-mismatch` or `font-inspection-unavailable`, as defined above), and that page yields no partial text.
- T-F-19: the walk reports `/WinAnsiEncoding`, but the (stubbed) PDF.js glyphs are consistent with StandardEncoding → `encoding-oracle-mismatch`.
- T-F-20: a real pdf-lib Helvetica fixture. For every glyph, `originalCharCode` equals the raw byte written in the content stream, including `0x80` (`€`) and `0x92` (`’`) under WinAnsi. The test checks this against the generated bytes.
- T-F-21: a no-fallback sentinel. When the oracle fails, a spy proves that `TextItem.str` and glyph `unicode` are not emitted as page text.

### 14.3 Status

| Item | Revision 5 response | Status |
|---|---|---|
| Launcher form (partial-evidence blocking finding 2) | Owner decision: PowerShell Add-Type launcher; compiled helper rejected (§14.1) | Owner decision recorded; **open pending ADR, measurement, Codex re-review and implementation verification** |
| B1-R1 / CP-1 containment | Requirements restated for the PowerShell launcher (§14.1) | Open; no containment test has passed |
| Wall budget | Revision 5 retained 5,000 ms; change requires proposal plus Codex and owner review | Superseded by the dated 2026-11-29 8,000 ms amendment (§15) |
| B2-R1-residual oracle sufficiency (§13.1) | Owner decision: equivalent oracle without `baseEncodingName` (§14.2) | Owner decision recorded; **open pending Codex re-review and implementation verification** |

Remaining open items:
- whether PowerShell 5.1 `Add-Type` writes temporary artifacts, and whether Smart App Control permits the generated assembly;
- the measured launcher and child environment allow-lists;
- PowerShell stdin behavior;
- the PDF.js glyph-name property names in the installed source;
- the §13.5 and §12.12 items not addressed here;
- the upload-validator R13 exposure.

Claude wrote this amendment at the owner's direction. It is not an independent review of its own text and certifies nothing.


## 15. Dated amendment — owner-approved 8,000 ms wall budget (2026-11-29)

Revision 5 retained 5,000 ms. On 2026-11-29 the owner approved an 8,000 ms per-request extraction wall budget because launcher startup is charged inside the interval and measured startup reached ~2.7 s under load; real extraction cases reached ~5.0–5.1 s. The 256 MiB Job Object committed-memory limits, all page/input/output/field/work bounds, process-wide concurrency, fail-closed outcomes and cleanup requirements remain unchanged. The timer starts once immediately before spawn; there is no reset or extension path. A prospective behavioral test failed at 5,000 ms with a child completing at 5.5 s and passed after the constant changed to 8,000 ms. This amendment preserves the revision-5 historical value in the table above; the live EngineLimits value and operative wall statements are 8,000 ms. Further changes require a new ADR plus owner and independent review.

## 16. Dated amendment - job-list creation assignment (2026-11-30)

Codex and Claude independently found that the revision-5 launcher created the child suspended and assigned it to the Job Object afterward. Abrupt launcher death in that interval could leave an unassigned suspended child that KILL_ON_JOB_CLOSE could not terminate. The launcher now passes PROC_THREAD_ATTRIBUTE_JOB_LIST (0x0002000D) to CreateProcessW alongside the handle list, with a pointer to the job handle kept alive through CreateProcessW; the child is in the reviewed job at creation. The post-create AssignProcessToJobObject call is removed; IsProcessInJob still verifies child-inside/launcher-outside before resume. If the job-list attribute or process creation fails, the launcher fails closed (setup/spawn error); there is no fallback to the racy sequence. The 256 MiB/8,000 ms/concurrency/cleanup requirements and all existing failure classifications are unchanged. Claude's independent host probes reproduced the orphan without JOB_LIST and observed terminated child behavior with JOB_LIST; source-level implementation is at 400feef. Native T-W tests and final independent verification remain required before this amendment is treated as passed.

