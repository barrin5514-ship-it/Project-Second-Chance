# CP-P2/P3 security corrections — Codex findings P1–P5

Date: 2026-11-30. Branch `feature/myra-l2-persistence`, base CP-P3 `4e0fe15`.

## Fixes

- **P1/P2:** review writes/reads now resolve field IDs against the authenticated extraction payload through `extractionStore.readLatest`; invented fields and confirmation of extractor-unknown fields are rejected. Review operations fail closed when the extraction no longer authenticates.
- **P3:** review history continuity is checked (`2..dataVersion`, no gaps); a missing revision invalidates reads/writes.
- **P4:** closed runtime action validation; correction values reject Unicode whitespace, bidi, PUA/U+FFFD and all C0/C1 controls including LF; invented actions rejected.
- **P5:** an explicit `retry:true` claim replaces a persisted retryable timeout; an ordinary claim replays it.

## Verification

- Store + review targeted: **15/15** pass.
- Typecheck PASS.
- Full exact re-verification pending after commit.
- Review field tests use the actual extracted pre-adverse-notice field; unknown-action tests use the authenticated `u-document-type` field.

## Limits

- API/router integration remains absent (CP-P4/P5).
- CP-P2/P3 independent exact acceptance pending.
- UI uncommitted Claude work preserved separately; Claude provider limit in effect until 14:50.
- R13/publication/process-census remain open; synthetic-only.
