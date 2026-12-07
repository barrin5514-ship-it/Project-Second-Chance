
- source_spec: `_bmad-output/implementation-artifacts/spec-saved-legal-resources-screen.md`
  summary: Saved-resource responses should carry X-PSC-Session-Ref and the client should bind list and writes to it.
  evidence: The API contract says the header is set; `apps/server/src/resources/savedResourcesRoutes.ts` never sets it.
- source_spec: `_bmad-output/implementation-artifacts/spec-saved-legal-resources-screen.md`
  summary: The saved list should show each source's bilingual summary and limits.
  evidence: `GET /api/resources/saved` returns neither, so the screen shows only title, authority and place.

- source_spec: `_bmad-output/implementation-artifacts/spec-save-resume-review-followup-2026-12-07.md`
  summary: Decide whether draft DELETE and approval DELETE need a version/If-Match precondition.
  evidence: The blind-hunter review found that a same-sign-in stale tab can delete a newer draft or clear approval granted on a newer version. The owner contract gives withdrawal no body and delete no version, so this follow-up documents last-write-wins rather than changing the contract.

- source_spec: `_bmad-output/implementation-artifacts/spec-save-resume-review-followup-2026-12-07.md`
  summary: Add a true two-writer concurrency test for the versioned draft save.
  evidence: The implementation uses one SQLite transaction plus `WHERE version = expectedVersion`, but the current tests do not interleave two connections. A mutation that removes the SQL version guard would still pass because the in-transaction pre-check catches the stale version.

- 2026-12-07 note (integration): the two saved-resource items above were addressed in `67eaa20`
  (session reference on saved-resource responses; summaries and limits returned). Showing them on the
  saved list is still open.
