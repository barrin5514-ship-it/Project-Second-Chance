---
title: 'Save-and-resume review follow-up: session-bound writes, draft CAS, saved summaries, approval withdrawal'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context:
  - '{project-root}/docs/process/API-CONTRACT-SAVE-RESUME-2026-12-07.md'
  - '{project-root}/docs/process/API-CONTRACT-SAVED-RESOURCES-2026-12-06.md'
  - '{project-root}/docs/evidence/SAVE-RESUME-TDD-2026-12-07.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A page that read account A's data can still mutate account B after a second tab signs in. Draft saves can overwrite a newer tab's draft. `/api/resources/saved` omits the documented session-reference response header and does not expose the catalog's approved bilingual summary/limit text. Approval can be given but not withdrawn.

**Approach:** Bind every save-and-resume and saved-resource mutation to the request header `X-PSC-Session-Ref`, checked after authentication/Origin/CSRF and before body parsing, with `409 account-changed` and no read or write on mismatch. Make draft `PUT` take an exact `expectedVersion` and reject stale/missing/premature versions with `409 conflict` atomically. Return catalog `summaryEn`/`summaryEs`/`limitationsEn`/`limitationsEs` and the session-reference header from saved-resource responses. Add `DELETE /api/drafts/employment-notice/approval` returning `approved:false`, with `Allow: POST, DELETE`.

**Constraint:** Server code and docs only; no new dependency, provider call, `.env` access, push/merge/deploy, or `apps/web` change. Test-first; only the touched test files, one at a time. Evidence is append-only. Leave files uncommitted.

</frozen-after-approval>

## Implementation Notes

- Investigated the three routers, both stores, auth session-reference derivation, the authoritative catalog, both API contracts and the existing TDD evidence.
- Implemented via RED→GREEN cycles on `progressRoutes.test.ts`, `employmentDraftStore.test.ts`, `employmentDraftRoutes.test.ts`, `savedResourcesRoutes.test.ts` (one file at a time). `savedResourceStore.test.ts` was **not** touched; an earlier note that listed it was a planning error and is corrected here.
- No schema migration needed: the existing draft row already has `approval_*` columns; withdrawal clears them.
- Bilingual catalog text already exists for all six approved sources; no legal wording was authored.
- BMAD path: workflow.md → step-01 → step-02 (oneshot route) → step-oneshot. Spec approval checkpoint was not applicable on the oneshot route.
- Review layer (blind hunter) produced 15 findings. Patched: create-mode tamper validation, exact saved-resource media type, no-store on saved-resource 405, draining saved-resource 413, removal of the legacy unguarded `save`, route-level tamper withdrawal coverage, saved-resource ordering assertion, response-header assertions, store no-access spies, and guard-precedence tests. Documented: delete/withdrawal last-write-wins within one sign-in, approval/content mismatch as tampered data, and the frontend migration requirement. Deferred: a true two-writer concurrency test for the versioned transaction.

## Review Triage Log

| Finding | Verdict | Evidence / action |
| --- | --- | --- |
| Draft DELETE/approval withdrawal lack a version precondition | medium | Real same-sign-in last-write risk. The owner contract gives withdrawal no body and delete no version, so behavior is documented as a known limit; a future `If-Match` contract is deferred. |
| Create-mode `PUT` skips tamper validation | high | Confirmed: existing row returned conflict without `openRow`. Fixed by validating the row before `409`; route test now expects `503` for a tampered row with `expectedVersion: null`. |
| CAS test never interleaves two writers | medium | True. The transaction and `WHERE version` guard are implemented, but the suite does not interleave; deferred as a test-hardening item. |
| Approval/content mismatch contradicts the contract | medium | Real doc contradiction. Existing tamper tests intentionally throw; the contract now states mismatch is `503` tampered data, not `approved:false`. |
| Saved-resource media type is not exact | medium | Confirmed: `startsWith` accepted `application/json-patch+json`. Fixed to exact `application/json`; test expects `415`. |
| Saved-resource 405 omits `Cache-Control: no-store` | low | Confirmed. Fixed and asserted. |
| Saved-resource 413 does not drain the body | medium | Confirmed. Reused `sendTooLarge`; added a `413` test with no reference to also prove length-guard precedence. |
| Tests do not prove no store access on `409` | medium | Added `vi.spyOn` assertions on progress, draft and saved-resource stores; none are called before the final legitimate read. |
| Stale-reference precedence over `413`/`415` untested | low | Added stale/oversized and prefix-media assertions; the guards precede the reference check as documented. |
| Tampered-row approval withdrawal untested at the route | medium | Added route assertion: `503`, and the owner can still delete the row. |
| Spec lists an unmodified test file | low | Corrected in Implementation Notes; `savedResourceStore.test.ts` is untouched. |
| Compatibility statement stale; frontend broken | high | Confirmed and documented: the current `apps/web` client must send the header and `expectedVersion`; no `apps/web` change was made here. |
| Saved-resource list ordering not asserted | low | Added a `savedAt DESC, sourceId ASC` property assertion. |
| Legacy unguarded `save()` remains | medium | Confirmed latent bypass. Removed from the interface and implementation; store tests now write through `saveIfVersion`. |
| Mutation response headers not asserted for progress/draft | low | Added PUT/POST/DELETE success-header assertions. |
