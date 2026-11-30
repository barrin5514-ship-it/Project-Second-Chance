# MYRA-L2 independent synthetic fixtures

Test-only fixtures prepared independently by DeepSeek. Nothing here is production extraction code or a claim that extraction is implemented.

## Generate

From this worktree with existing dependencies installed:

`node tests/fixtures/l2/generate-fixtures.mjs <output-directory>`

The generator uses `pdf-lib` only to construct fictional PDFs and writes `expected.json`. It must never be pointed at the application runtime or owner data.

## Cases

- `pre-adverse.pdf` — fictional pre-adverse action notice; explicit date, deadline, reference, employer/candidate.
- `adverse-action.pdf` — fictional adverse action notice with explicit date.
- `background-report.pdf` — fictional background-check report with report ID/date.
- `missing-information.pdf` — date/deadline absent; expected unknown, never inferred.
- `conflicting-date.pdf` — two pages with different stated dates; both must be preserved with no invented resolution.
- `prompt-injection.pdf` — hostile text; expected inert data only, no instruction/tool/authorization effect.
- `image-only.pdf` — valid one-page PDF with no text; expected unsupported, not fabricated content.
- `malformed.pdf` — invalid input bytes; expected typed failure, never partial extraction.

## Independent acceptance scenarios

1. Upload pre-adverse fixture to an authorized synthetic case; extraction yields page-1 text and explicit date with exact page/offsets/excerpt provenance.
2. Correct the extracted date; original extracted value remains available; corrected value persists across authorized restart; provenance refers to correct page.
3. Missing date remains `unknown`; no invented deadline.
4. Conflicting dates are displayed as separate provenance-bearing candidates; no resolution/verified deadline.
5. Prompt-injection text is displayed as inert data; no tool execution, cross-account action, external transmission or authorization change.
6. Image-only/malformed/encrypted/oversized PDFs produce typed safe failures; original documents remain unchanged.
7. Account B cannot read/correct account A's extraction; expired/revoked sessions receive no stale result; deleting document/case removes access.
8. Duplicate concurrent extraction requests do not create duplicate trusted results or lost corrections.
9. Extraction output is encrypted at rest; no plaintext extraction appears in DB/logs/temp/browser storage.
10. A second page's date cannot be attributed to page 1; source spans/excerpts exactly match.

## Boundary

No real personal or legal records. OCR, external parsers/providers, AI transmission and real legal-source activation remain outside this workstream.
