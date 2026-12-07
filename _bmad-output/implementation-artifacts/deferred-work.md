- source_spec: `_bmad-output/implementation-artifacts/spec-save-resume-review-followup-2026-12-07.md`
  summary: Decide whether draft DELETE and approval DELETE need a version/If-Match precondition.
  evidence: The blind-hunter review found that a same-sign-in stale tab can delete a newer draft or clear approval granted on a newer version. The owner contract gives withdrawal no body and delete no version, so this follow-up documents last-write-wins rather than changing the contract.

- source_spec: `_bmad-output/implementation-artifacts/spec-save-resume-review-followup-2026-12-07.md`
  summary: Add a true two-writer concurrency test for the versioned draft save.
  evidence: The implementation uses one SQLite transaction plus `WHERE version = expectedVersion`, but the current tests do not interleave two connections. A mutation that removes the SQL version guard would still pass because the in-transaction pre-check catches the stale version.
