# MYRA-L2 extraction tool evaluation and contract gate (2026-11-29)

Status: evaluation/evidence only. No extraction dependency installed; no production extraction code written; no L2 acceptance claimed.

## Established tools evaluated

| Tool | Evidence | Verdict |
|---|---|---|
| PDF.js / `pdfjs-dist` | Apache-2.0; Node-compatible; proposed 6.5.438 is outside three reviewed advisory ranges (GHSA-hq66-cqwq-w95j affected >=5.6.83 <6.2.108; GHSA-wgrm-67xf-hhpq <=4.1.392; GHSA-7jg2-jgv3-fmr4 old). Requires Node >=22.13.0; package engines/integrity not confirmed until install/audit. | Preferred Node-native candidate, but dependency and process-memory containment require owner approval |
| Poppler | Not installed; GPL-family redistribution implications; no Windows binary established in project | Not selected |
| PyMuPDF | Not installed; AGPL-3.0 or commercial Artifex license; server deployment implications | Not selected |
| pypdf | Existing local Python package 6.16.1; extracted a disposable synthetic two-page PDF accurately (page-level text, 57 ms, ~266 KB tracked Python peak). Adds a Python runtime boundary to a Node/Express project; no process-memory containment established. | Feasibility evidence only; not selected for production |
| Custom parser over pdf-lib | `pdf-lib` does not provide page-text extraction; custom decoding would duplicate maintained parsing and increase risk | Rejected |

No dependency was installed. No repository dependency or lockfile changed.

## Contract gate

Engine contract revision at `885e3fb` was independently re-reviewed and remains **CHANGES_REQUIRED**:

- **B1-R1:** pre-scan cannot guarantee decoded-byte limits before parser inflation; a same-event-loop RSS watchdog is not a hard external-memory ceiling. Need an OS/process-level limit or explicitly narrowed/owner-accepted exposure.
- **B1-R2:** Node advanced IPC buffers/deserializes before parent code can reject a 4 MiB message; need a byte-counted bounded transport with oversized/incomplete message tests.
- **B2-R1:** PDF.js font fallback may substitute raw codes or omit glyphs without U+FFFD; returned-code-point inspection cannot prove complete supported text. Need observable font/encoding detection or a narrower fail-closed supported subset; standard encodings vs missing ToUnicode must be distinguished.
- **B4-R1:** outcome/schema/test contract incomplete (spawn failure, cancellation, missing/duplicate result, warnings/limits, unknown fields, matcher formats, lifecycle precedence, R10/R17 mappings).
- **DECISION-R1:** mixed text/empty-page behavior is both prescribed ready and left open; owner/reviewer policy must settle warning-vs-fail-closed.

No dependent implementation is authorized while these remain unresolved.

## Independent fixtures prepared

Separate worktree/branch `feature/myra-l2-independent-fixtures` commit `61c6ce4` contains synthetic generators/scenarios for pre-adverse notice, adverse notice, background-check report, missing data, conflicting dates, prompt injection, image-only and malformed PDFs, with expected provenance/safety outcomes. Test-only; no production imports or real records.

## Owner decisions required

1. Approve PDF.js dependency (`pdfjs-dist@6.5.438`) and the Node engine-floor change, or select another approved engine.
2. Decide how to obtain enforceable process-memory containment on Windows/Node (e.g., an approved OS-level child-process limit) or explicitly accept a documented residual external-memory risk for synthetic-only local use.
3. Decide mixed text/empty-page policy: ready with warning vs fail closed.
4. Confirm whether Python/pypdf is acceptable as a local-only fallback; otherwise it remains evaluation-only.
