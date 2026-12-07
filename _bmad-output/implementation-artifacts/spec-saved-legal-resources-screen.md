---
title: 'Saved legal resources on screen'
type: 'feature'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/docs/process/API-CONTRACT-SAVED-RESOURCES-2026-12-06.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Owner decision OD-4 approved secure account-based saved resources. The server routes exist, but no screen lets a signed-in user save, see or remove a resource.

**Approach:** Add a save/remove control to each official-source result and a "Saved resources" section in the Legal Support Center, using only the server contract; English and Spanish, no browser storage, no claim of advice or eligibility.

</frozen-after-approval>

## Implementation Notes

- Only the server's approved catalog entries can be saved. The six national directories listed on the Legal Support page are not in that catalog; making them saveable is part of the separate, still-open Legal Resource Navigator work.
- Risks (listed after coding started, not before, which AGENTS.md requires): R05 (another account's data on screen), R20 (accessible failure states), R22 (provenance of official links). Negative-path tests: signed out, session ended in another tab or on refocus, back/forward cache, 401 on write, non-https payload, refused write, load failure and retry.
- Dependencies: `savedResourcesClient.ts`, `savedResourcesCopy.ts`, `savedResources.css`, `SavedResources.tsx`, `OfficialSources.tsx`, `LegalSupportCenter.tsx`, `PrivacyControls.tsx`, the `privacy.savedResources` catalog key, and the server routes at `2e9c537`.
- Test-first record: 10 of 10 first tests failed before implementation, then passed. 11 of 13 review tests failed before the fixes; two (401 on removal, non-https payload) already passed and are regression guards. The "session changed elsewhere" case was added to the first set after its RED run, so it has no recorded RED.
- GREEN: `npx vitest run apps/web/src/legal apps/web/src/dashboard/LegalSupportCenter.test.tsx apps/web/src/dashboard/PrivacyControls.test.tsx apps/web/src/i18n`: 21 files, 216 tests.

## Review Triage Log

BMAD one-shot review layer run: Blind Hunter, one subagent, read-only, no tests run by it.

- medium, patched: session expiry, revocation and back/forward restore left the list on screen. Now re-checked on focus, visibility and pageshow, cleared on pagehide.
- medium, deferred to backend: nothing binds the shown list to later writes; the routes do not set `X-PSC-Session-Ref` although the contract says they do.
- medium, patched: save and failure state survived a new search.
- medium, patched: one busy slot for concurrent actions.
- medium, patched: no time limit, no retry, silent hiding of Save, assertive alert on passive load.
- low, patched: heading outline filed the six directories under "Saved resources".
- low, patched: empty state named a page without linking it.
- low, patched: focus, announcements, new-tab text and busy styling.
- medium, partly patched: place codes now read as names. Per-source summaries and limits need a server field: deferred.
- medium, patched: the Privacy page did not mention saved resources.
- low, patched: missing negative-path tests; no test yet for a late response after a switch to a different signed-in account.
- low, patched: this record lacked risks, dependencies and test evidence.
