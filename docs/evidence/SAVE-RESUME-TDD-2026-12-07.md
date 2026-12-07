# Save-and-resume and encrypted employment draft — TDD evidence — 2026-12-07

Branch: `feature/backend-save-resume-2026-12-07`, HEAD at start `fa30de94ff733aa5ef3594640b1229a4d7225c62`.
Owner direction: 2026-12-07 (approved account-based save-and-resume, accurate progress completion states, and a
drafting editor whose work survives a reload). This is **builder evidence**, not independent verification, owner
acceptance, merge approval, legal review or a production-security claim.

## Scope

Account-scoped read/update of the five dashboard path steps and the employment-notice resume bookmark; account-scoped
save/read/delete of one employment-notice response draft encrypted with the project's existing private AEAD; approval
bound to the exact saved content; no send/file/export. Per-account isolation, account-lifecycle rejection and account
purge. Full contract: `docs/process/API-CONTRACT-SAVE-RESUME-2026-12-07.md`. Decision record:
`docs/adr/0008-save-and-resume.md`.

The API contract was written first, before any implementation, as the frontend contract.

## BMAD invocation and failure (reported exactly)

The installed skill's render command was run **exactly once**:

```
uv run --no-cache "{project-root}/_bmad/scripts/render_skill.py" --project-root "{project-root}" --skill "{skill-root}"
```

`{project-root}` resolved to this worktree and `{skill-root}` to `.agents/skills/bmad-build` (absolute paths redacted
for publication safety). Result: **exit 1**, no rendered workflow. Output:

```
HALT: [Errno 13] Permission denied: '{project-root}\_bmad\render\bmad-build\projectsecondchance-e94a64da7001\.staging-yj3azpgn\compile-epic-context.md'
```

`uv 0.12.17`, Node `v26.13.0`, npm `11.20.0`.

Per the owner instruction for this session, the build continued with TDD and is **labelled not BMAD**. The workflow
source was not executed. BMAD steps skipped and why:

| Step | Status |
| --- | --- |
| `step-01-clarify-and-route.md` | Not executed: the render command failed, and `SKILL.md` directs a HALT on failure. Owner instruction directed TDD continuation as not BMAD. |
| `step-02-plan.md` | Not executed for the same reason. Planning was recorded in the API contract and this evidence instead. |
| `step-03-implement.md` | Not executed for the same reason. Implementation followed the project's mandatory TDD process. |
| `step-04-review.md` | Not executed. No BMAD review is claimed; independent review/testing remains a separate gate. |
| `step-05-present.md` | Not executed. This report is not a BMAD presentation artifact. |
| BMAD spec/state frontmatter and `_bmad-output` artifact | Not produced. No BMAD artifact is claimed. |

## Test-runner environment limitation (reported honestly)

The project's normal Vitest CLI could not start in this sandbox. The first attempt was:

```
npx vitest run apps/server/src/progress/progressStore.test.ts --no-cache --maxWorkers=1
```

Result: **exit 1, no test executed**. Vite's config bundle step failed with `Error: spawn EPERM`
(`ChildProcess.spawn` at `ensureServiceIsRunning`, loading `vitest.config.ts`). The sandbox forbids the esbuild child
process. This is a harness failure, not a product assertion.

To obtain real behavioral RED/GREEN without weakening anything, the repository's existing **ignored sandbox harness**
(`.setup/tdd-run/`, not product source, not committed) compiles the same server/test TypeScript with `tsc` and runs
the **same Vitest test files/assertions** from compiled JavaScript with worker threads and a patch for Vite's
`net use` probe:

```
npx tsc -p .setup/tdd-run/tsconfig.json
node --require .\.setup\tdd-run\patch.cjs node_modules\vitest\vitest.mjs run <compiled-file> \
  --config .setup\tdd-run\vitest.config.mjs --no-cache --maxWorkers=1 --configLoader native --pool=threads
```

The patch only short-circuits Vite's `net use` probe. It does not touch product code. These are **not** Vitest CLI
results; the committed TypeScript tests remain the verification target. Independent verification must re-run them with
the project's normal Vitest command in an unrestricted environment.

## RED → GREEN cycles (observed before the behavior existed)

| # | Behavior | RED result | GREEN result |
| --- | --- | --- | --- |
| 1 | Progress store defaults, explicit persistence, isolation, purge, tamper failure | Stub returned defaults without persistence: **5 failed / 1 passed (6)**. Failures included `expected null to deeply equal {resume…}`, `expected 'not-started' to be 'completed'`, and `no such table: dashboard_progress` / `dashboard_resume_position`. | `progressStore.test.ts`: **6 passed, exit 0** |
| 2 | Progress routes: auth, read, explicit step/resume update, validation, CSRF/Origin, isolation, lifecycle, tamper, methods | Stub had no auth and no writes: **10 failed (10)**. First failure `expected 200 to be 401`; then `expected undefined to be 'no-store'`, `expected 404 to be 200` for step/resume writes, `404 to 400` for invalid bodies, `404 to 403` for CSRF, `404 to 405` for methods. | `progressRoutes.test.ts`: **10 passed, exit 0** |
| 3 | Draft store: encryption at rest, versions, approval binding, bounds, tamper, purge | Stub had no persistence/encryption: **7 failed / 1 passed (8)**. Failures included `expected {…} to match object {…}`, `expected {kind:'not-found'} to match object {kind:'approved'}`, `expected function to throw`, `no such table: employment_notice_drafts`, `expected false to be true`. | `employmentDraftStore.test.ts`: **8 passed, exit 0** |
| 4 | Draft routes: auth, save/reload, approval, delete, bounds, CSRF/Origin, lifecycle, tamper, no logs, no send, methods | Stub had no auth and no writes: **10 failed / 1 passed (11)**. The no-send check passed (global 404); the rest failed with `expected 200 to be 401`, `404 to 200` for save/approve/log reads, `404 to 400`, `404 to 403`, `200 to 401`, `200 to 503` for tamper, `404 to 405`. | `employmentDraftRoutes.test.ts`: **11 passed, exit 0** |
| 5 | Account purge calls progress and draft purge, and aborts on purge failure | `accountPurge.test.ts`: **2 failed / 5 passed (7)**. Failures: `expected "vi.fn()" to be called with arguments: ['usr_synthetic']` and `expected [Function] to throw an error`. | `accountPurge.test.ts`: **7 passed, exit 0** |

Each cycle was run before the corresponding behavior existed. The failures above are behavioral assertion failures,
not compile/import errors, except the stub's missing-table failures, which are the stub's deliberate lack of
persistence. No safety assertion was weakened. The negative-path/isolation/lifecycle/tamper assertions beyond the
first minimal behavior were added incrementally; where an assertion passed on its first run, **no RED is claimed for
that individual assertion**.

## Negative-path coverage

| Required path | Test | Result |
| --- | --- | --- |
| Signed out | `rejects an unauthenticated read and update`; `rejects unauthenticated read, save, approval and delete` | `401` for reads and mutations |
| Cross-account | `keeps progress isolated between accounts`; `deletes only the signed-in account draft…`; store isolation/purge tests | A cannot read or delete B; B cannot read or delete A |
| Disabled / deleting / deleted account | `rejects disabled, deleting and already-deleted accounts` (both route files) | `401` in every state; lifecycle guard runs before the routers |
| Bad CSRF / Origin / Host | `requires exact Origin and CSRF…`; `enforces exact Origin, CSRF, media type and body limits` | Missing CSRF on PUT/approval/DELETE `403`; foreign Origin/Host `403` |
| Oversized body | progress update > 1 KiB; draft PUT > 64 KiB; approval > 1 KiB | `413 {error:'request-too-large'}`; no row written |
| Unknown fields / enums | progress invalid-shape loop; draft invalid PUT/approval bodies | `400 {error:'invalid-request'}`; no row written |
| Fixed enums only | progress step/state/resume loops; unknown walkthrough/document/out-of-range step | `400`; stored rows unchanged |
| Tampered stored data | progress state tamper; draft ciphertext/version/binding/approval tamper; copied envelope | `503 {error:'unavailable'}`; tampered draft is not overwritten; owner DELETE can discard it |
| Approval invalidation | `binds approval to the exact saved content…` (store and route) | Changed text clears approval; stale version `409`; current version approves |
| Plaintext at rest | draft store file/row canary scan | Canary absent from the SQLite row, envelope and database file |
| Plaintext in logs | `never writes the plaintext draft to logs` | No console call contains the canary |
| No send/file/export | `has no send, file or export route`; method `405` tests | `/send`, `/file`, `/export` are generic `404`; known paths have exact `Allow` |
| Account purge | `accountPurge.test.ts` added assertions and failure test; store purge tests | Progress, resume and draft purge called before the account row; purge failure blocks deletion |

## Refactor and HTTP-boundary correction (recorded honestly)

The first final sequential run had `drafts/employmentDraftRoutes.test.js` **exit 1** with `Error: read ECONNRESET` on
the 40 KB oversized-body request. This was not a failed product assertion: the content-length pre-check answered
while the client was still writing. It was fixed in product code by draining the rejected body before sending `413`,
with a bounded 1-second timer. The helper is shared in `apps/server/src/security/bodyLimit.ts` and used by both
routers. The draft route file was then run **3 consecutive times: 11/11 passed each time, exit 0**. The final
5-file run below also passed.

A second exactness refactor made the media-type check accept only `application/json` (not a prefix such as
`application/json-patch+json`) and map parser `415`s to `unsupported-media-type`. Both route files passed after it.

A review-driven regression assertion for unpaired UTF-16 surrogates (which would not round-trip through UTF-8 and
would break the keyed content binding) was added after the main cycles. It passed on first run, so **no RED is
claimed for that individual assertion**.

## Final scoped test runs

Compiled harness, one file at a time, after all changes:

| File | Result | Exit |
| --- | --- | --- |
| `progress/progressStore.test.ts` | 6 passed / 6 | 0 |
| `progress/progressRoutes.test.ts` | 10 passed / 10 | 0 |
| `drafts/employmentDraftStore.test.ts` | 8 passed / 8 | 0 |
| `drafts/employmentDraftRoutes.test.ts` | 11 passed / 11 | 0 |
| `account/accountPurge.test.ts` | 7 passed / 7 | 0 |

Total: **5 files, 42 tests passed, exit 0 each**. `npx tsc -p .setup/tdd-run/tsconfig.json` → exit 0.
`npm run typecheck` (whole project) → **exit 0**.

## Publication-safety check (scripts blocked, manual scan only)

The project requires `npm run check:publication` and `npm run test:publication` before staging documentation or
evidence. Both were attempted:

- `npm run check:publication` → **exit 1, no scan performed**. The script failed with `spawnSync git EPERM` while
  running `git ls-files`; the sandbox forbids that child process.
- `npm run test:publication` → **exit 1, no test executed**. Node's test runner failed with `Error: spawn EPERM`.

This is a sandbox limitation, not a finding. As a fallback only, the exact files staged for this change were scanned
manually against the script's content rules (absolute Windows/POSIX user path, private-key marker, AWS/GitHub/generic
secret token, session-cookie value) and the prohibited-name rules (`.env`, database, key, `.psc`, runtime/keys
directories). **No match was found.** This is a manual check, not a passing publication script, and the scripts must
be re-run in an unrestricted environment before publication.

## Version-control status

A scoped local commit was attempted after the checks. `git add` of only the files listed below failed **before
staging** with:

```
fatal: Unable to create '<git-worktree-index>.lock': Permission denied
```

The worktree's Git metadata is outside the sandbox's writable workspace. No index write, commit, push, merge or
deploy occurred. The files remain uncommitted in the worktree and are listed in the handoff. Do not treat this
working tree as a verified committed checkpoint; independent verification must commit the scoped files in an
environment that can write the Git metadata.

## Files

Implementation: `apps/server/src/progress/progressStore.ts`,
`apps/server/src/progress/progressRoutes.ts`, `apps/server/src/drafts/employmentDraftStore.ts`,
`apps/server/src/drafts/employmentDraftRoutes.ts`, `apps/server/src/security/bodyLimit.ts`,
`apps/server/src/private/crypto.ts` (keyed draft binding), `apps/server/src/app.ts` (dependency/mount and local
parser paths), `apps/server/src/account/accountPurge.ts` (purge hooks), `apps/server/src/main.ts` (wiring and
unavailable/degraded purge).

Tests: `apps/server/src/progress/progressStore.test.ts`,
`apps/server/src/progress/progressRoutes.test.ts`,
`apps/server/src/drafts/employmentDraftStore.test.ts`,
`apps/server/src/drafts/employmentDraftRoutes.test.ts`, `apps/server/src/account/accountPurge.test.ts` (added
assertions and a failure test).

Docs: `docs/process/API-CONTRACT-SAVE-RESUME-2026-12-07.md`, `docs/adr/0008-save-and-resume.md`, this file.

## Not run / limitations

- **No full suite, no browser/Playwright test, no build, no dev-server run.** The owner restricted this session to
  the test files written or touched, one at a time, because another heavy test run is in progress on this machine.
- **No Vitest CLI result.** The CLI could not start (`spawn EPERM`); the results above come from the ignored compiled
  harness running the same test sources. Independent verification must use the normal Vitest command in an
  unrestricted environment.
- **No independent verification, owner acceptance, legal review, push/merge/deploy or publication approval.**
  The local commit attempt failed before staging because the worktree Git metadata is outside the writable sandbox;
  see “Version-control status”. The files remain uncommitted.
- **Publication scripts did not run** (`spawn EPERM`); the manual scan described above is not a substitute for
  `npm run check:publication` / `npm run test:publication`.
- **No rate limiting** on these endpoints (small per-account SQLite operations, no provider cost); recorded as an
  open question in ADR 0008.
- **No multiple drafts, no automatic resume clearing, no server send/file/export.** These are outside the approved
  scope; ADR 0008 records them as open owner questions.
- The ignored `.setup/tdd-run` harness is not committed; the committed TypeScript tests are the verification target.
- Existing production/security/publication gates remain unchanged and open.

## 2026-12-07 review follow-up — session binding, draft CAS, saved summaries, approval withdrawal

Branch: `feature/backend-save-resume-2026-12-07`, starting HEAD `7ee60c8ab9b32bef61b5a6113886f36e42e2a518` (the
reviewed and committed save-and-resume work; the fixes below are **uncommitted**). This section is builder evidence and a contract amendment, not independent
verification, Codex/Claude review, owner acceptance, merge approval, legal review or a production-security claim.

### BMAD path actually followed

The rendered workflow was read at
`_bmad/render/bmad-build/projectsecondchance-e94a64da7001/32f63c374c7775027256/workflow.md`.

| Step | What was followed |
| --- | --- |
| `workflow.md` | Read fully; routed to step 01. |
| `step-01-clarify-and-route.md` | Read fully. Treated the review-follow-up prompt as freeform starting intent; listed `_bmad-output` planning/implementation artifacts; checked the clean worktree and branch; resolved the single-goal scope (one review follow-up on one feature) and selected the spec path. |
| `step-02-plan.md` | Read fully. Investigated the routers, stores, auth helper, catalog and contracts; found no intent gaps, no irreversible action and a bounded one-feature change, so took the `oneshot` route. Wrote `_bmad-output/implementation-artifacts/spec-save-resume-review-followup-2026-12-07.md` with `route: 'oneshot'`, `status: 'in-progress'`. |
| `step-oneshot.md` | Read fully. Implemented from the spec, ran the review layer described below, classified its findings, updated the spec, and skipped the commit step because the owner directed that files stay uncommitted. |

The oneshot route has no spec-approval checkpoint, so no checkpoint was bypassed. The `step-03-implement.md`,
`step-04-review.md` and `step-05-present.md` files are not part of the oneshot route and were not read or executed.
No sprint-status sync ran because no epic story key was resolved. Independent review/testing remains a separate gate.

### Test-runner environment (unchanged sandbox limitation)

The normal Vitest CLI still cannot start in this sandbox:

```
npx vitest run apps/server/src/progress/progressRoutes.test.ts --no-cache --maxWorkers=1
```

Result: **exit 1, no test executed**; Vite config bundling failed with `Error: spawn EPERM`
(`ensureServiceIsRunning`, esbuild child process). This is a harness limitation, not a product assertion.

All results below use the repository's existing ignored sandbox harness (`.setup/tdd-run/`), which compiles the same
TypeScript test sources with `tsc` and runs the same Vitest files from compiled JavaScript:

```
npx tsc -p .setup/tdd-run/tsconfig.json
node --require .\.setup\tdd-run\patch.cjs node_modules\vitest\vitest.mjs run <compiled-test-file> \
  --config .setup/tdd-run/vitest.config.mjs --no-cache --maxWorkers=1 --configLoader native --pool=threads
```

`npx tsc -p .setup/tdd-run/tsconfig.json`: **exit 0** before each run. The harness patch only short-circuits Vite's
`net use` probe and does not touch product code. Independent verification must re-run the committed TypeScript tests
with the normal Vitest command in an unrestricted environment.

### RED → GREEN cycles (touched files, one at a time)

| # | Behavior | RED | GREEN |
| --- | --- | --- | --- |
| 1 | Progress mutations require the current `X-PSC-Session-Ref`; missing/stale gives `409 account-changed` before body parsing | `progressRoutes.test.ts`: **1 failed / 10 passed (11), exit 1**. The new request with no reference returned **200**, expected **409** (`expected 200 to be 409`). Existing assertions still passed because the test helper now sends the reference. | `progressRoutes.test.ts`: **11 passed, exit 0** |
| 2 | Draft save, approval and draft delete require the same reference | `employmentDraftRoutes.test.ts`: **1 failed / 11 passed (12), exit 1**. The no-reference save returned **200**, expected **409**. | `employmentDraftRoutes.test.ts`: **12 passed, exit 0** |
| 3 | Draft `PUT` takes exactly `{text, expectedVersion}`; null creates-only; an integer updates-only; stale/missing draft or version is `409 conflict` | `employmentDraftRoutes.test.ts`: **1 failed / 12 passed (13), exit 1**. A valid `{text, expectedVersion: null}` create returned **400** under the old `{text}` body, expected **200**. | `employmentDraftRoutes.test.ts`: **13 passed, exit 0** |
| 4 | `DELETE /api/drafts/employment-notice/approval` withdraws approval; `Allow` is `POST, DELETE` | `employmentDraftRoutes.test.ts`: **3 failed / 11 passed (14), exit 1**. The new route returned **405**, expected **409** (missing reference) or **404/200**; missing CSRF on that path returned **405**, expected **403**; `Allow` was `POST`, expected `POST, DELETE`. | `employmentDraftRoutes.test.ts`: **14 passed, exit 0** |
| 5 | Saved-resource responses set `X-PSC-Session-Ref` and return the catalog's approved bilingual summary/limits | `savedResourcesRoutes.test.ts`: **3 failed / 6 passed (9), exit 1**. POST and DELETE success responses had no `x-psc-session-ref`; the POST/list item lacked `summaryEn`, `summaryEs`, `limitationsEn`, `limitationsEs`. | `savedResourcesRoutes.test.ts`: **9 passed, exit 0** |
| 6 | Saved-resource save/delete require the current reference | Test added, then the already-written guard was temporarily disabled to prove the test catches the defect: **1 failed / 9 passed (10), exit 1**, a no-reference save returned **201**, expected **409**. Guard restored: **10 passed, exit 0**. | `savedResourcesRoutes.test.ts`: **10 passed, exit 0** |
| 7 | Store-level versioned transaction and approval withdrawal regression coverage | Added after the route behavior existed; **no RED is claimed** for these individual store assertions. | `employmentDraftStore.test.ts`: **9 passed, exit 0** |

The final scoped runs were:

| File | Result | Exit |
| --- | --- | --- |
| `progress/progressRoutes.test.ts` | 11 passed / 11 | 0 |
| `drafts/employmentDraftRoutes.test.ts` | 14 passed / 14 | 0 |
| `drafts/employmentDraftStore.test.ts` | 9 passed / 9 | 0 |
| `resources/savedResourcesRoutes.test.ts` | 10 passed / 10 | 0 |

Total: **4 files, 44 tests passed, exit 0 each**. These are not a full suite; only the touched files were run.

### Refactor correction observed during GREEN

The first draft of the guard ran before the `415` media-type and `413` declared-length checks. That made an existing
test fail (`wrongMedia` returned `409` instead of the asserted `415`). The guard was moved to run after those
pre-parse checks and immediately before the JSON parser. This preserves every existing assertion while still checking
the session binding before any body is parsed; no assertion was weakened.

### Negative-path coverage added

| Required path | Test | Result |
| --- | --- | --- |
| Missing session reference | progress, draft save/approval/delete, saved-resource save/delete, withdrawal | `409 account-changed`; no store read or write |
| Stale reference after another account signs in | progress, draft, saved resources (same cookie jar, re-login) | `409 account-changed`; the new account's data is untouched |
| Body parsing after the check | malformed JSON with a stale reference | `409 account-changed`, not `400` |
| Stale/missing/premature draft version | draft save | `409 conflict`; text and version unchanged |
| Version match | draft save | `200`, version increments by one |
| Approval withdrawal | draft approval delete | `200 approved:false`; reload stays false; repeat is idempotent; no draft is `404`; tampered row is `503` |
| Bilingual summary/limits | all six catalog sources, save and list | returned verbatim from `AUTHORITATIVE_LEGAL_SOURCES`; no new legal wording authored |
| Saved-resource response header | POST 201, GET 200, DELETE 204 | `X-PSC-Session-Ref` equals the current sign-in |
| Existing CSRF/Origin/media/length | existing route tests | unchanged and still passing |

### Files changed in this follow-up (uncommitted)

Server: `apps/server/src/auth/sessionBinding.ts` (new guard),
`apps/server/src/progress/progressRoutes.ts`, `apps/server/src/drafts/employmentDraftRoutes.ts`,
`apps/server/src/drafts/employmentDraftStore.ts`, `apps/server/src/resources/savedResourcesRoutes.ts`,
`apps/server/src/main.ts` (unavailable-store interface).

Tests: `apps/server/src/progress/progressRoutes.test.ts`,
`apps/server/src/drafts/employmentDraftRoutes.test.ts`,
`apps/server/src/drafts/employmentDraftStore.test.ts`,
`apps/server/src/resources/savedResourcesRoutes.test.ts`.

Docs: `docs/process/API-CONTRACT-SAVE-RESUME-2026-12-07.md`,
`docs/process/API-CONTRACT-SAVED-RESOURCES-2026-12-06.md`, `docs/adr/0008-save-and-resume.md`, this section, and the
BMAD spec `_bmad-output/implementation-artifacts/spec-save-resume-review-followup-2026-12-07.md`.

### Not done / limitations

- **No full suite, no browser/Playwright, no build and no dev-server run.** Only the four touched test files were run,
  one at a time, per the session instruction.
- **No normal Vitest CLI result.** The CLI still fails with `spawn EPERM`; the compiled harness ran the same test
  sources. Independent verification must use the normal command in an unrestricted environment.
- **No commit, push, merge, deploy or publication.** The owner directed that the files remain uncommitted. The
  publication-safety scripts were not run because no staging or publication occurred; the earlier documented sandbox
  block and all publication gates remain in force.
- **No provider call, no `.env` access, no new dependency and no `apps/web` change.** The existing browser client
  has **not** been updated (explicitly out of scope), so it does not yet send `X-PSC-Session-Ref` or
  `expectedVersion`. Until the frontend follows the amended contracts, its save/resume/draft mutations will be
  refused with `409 account-changed` or `409 conflict`. This is a required frontend follow-up, not a claim that the
  browser flow already works.
- **No independent verification, owner acceptance or legal review.** The BMAD review layer is builder-side review,
  not Codex/Claude independent testing.

### Blind-hunter review, triage and post-review corrections

The `step-oneshot` review layer ran one context-free blind-hunter subagent against the changed files. It reported
**15 findings** (its own floor calculation: 94.5 kB changed, N = min(floor(sqrt(94.5) + 1), 10) = 10). Every finding
was checked against the code and recorded with a verdict in the BMAD spec's `## Review Triage Log`
(`_bmad-output/implementation-artifacts/spec-save-resume-review-followup-2026-12-07.md`).

Patched in this follow-up:

- **Create-mode tamper validation (high).** With `expectedVersion: null`, an existing tampered row now runs
  `openRow` before returning conflict, so it fails closed with `503` instead of `409`. The route tamper test now
  covers that path and the withdrawal route's tampered-row `503`.
- **Exact saved-resource media type (medium).** Replaced the `startsWith('application/json')` check with the exact
  media-type check; `application/json-patch+json` now returns `415`, with a test.
- **Saved-resource `405` no-store (low).** Added `Cache-Control: no-store`; asserted on `PUT`/`PATCH` 405s.
- **Saved-resource `413` drain (medium).** Reused the shared `sendTooLarge` helper; added an oversized-body test
  that also proves the length guard precedes the session-reference comparison.
- **Legacy unguarded `save` (medium).** Removed `save` from `EmploymentDraftStore` and its unavailable-store
  implementation. The store tests now write through `saveIfVersion` with the current version; the route already did.
- **No-access proof (medium).** Added `vi.spyOn` assertions in the progress, draft and saved-resource stale-session
  tests: none of the store's read/write methods are called on the `409` paths.
- **Guard precedence (low).** Added stale/oversized and prefix-media assertions.
- **Header and ordering coverage (low).** Added success-header assertions for progress/draft mutations and a
  `savedAt DESC, sourceId ASC` property assertion for the saved list.
- **Docs (medium/high).** Corrected the approval/content-mismatch statement to `503` tampered data; documented that
  draft delete and approval withdrawal are same-sign-in last-write-wins (not version-preconditioned); and recorded
  that the current `apps/web` client is not updated and must send the reference and `expectedVersion`.

Deferred, with entries in `_bmad-output/implementation-artifacts/deferred-work.md`:

- A true two-writer concurrency test for the versioned save. The transaction and `WHERE version = ?` guard are
  implemented, but the suite does not interleave two connections; a mutation removing the SQL guard would still pass
  because the in-transaction pre-check catches stale versions.
- Whether draft `DELETE` and approval `DELETE` should gain an `If-Match`/`expectedVersion` precondition. The owner
  contract gives withdrawal no body and delete no version, so this follow-up documents the limit instead of changing
  the API.

These review-driven assertions were added **after** the finding and passed on their first run after the fix, so **no
RED is claimed** for those individual assertions. The RED→GREEN table above remains the record of the original
behavior cycles.

Post-review final scoped runs (same compiled harness, one file at a time):

| File | Result | Exit |
| --- | --- | --- |
| `progress/progressRoutes.test.ts` | 11 passed / 11 | 0 |
| `drafts/employmentDraftRoutes.test.ts` | 14 passed / 14 | 0 |
| `drafts/employmentDraftStore.test.ts` | 9 passed / 9 | 0 |
| `resources/savedResourcesRoutes.test.ts` | 10 passed / 10 | 0 |

Total after review: **4 files, 44 tests passed, exit 0 each**. `npx tsc -p .setup/tdd-run/tsconfig.json` → exit 0.
`npm run typecheck` (whole project) → **exit 0** after the review patches.

### Updated file inventory after review

Added/changed beyond the earlier list: `_bmad-output/implementation-artifacts/deferred-work.md` (deferred items) and
the spec's `## Review Triage Log`. The legacy `save` removal changed
`apps/server/src/drafts/employmentDraftStore.ts`, `apps/server/src/main.ts` and
`apps/server/src/drafts/employmentDraftStore.test.ts`; the other post-review changes are covered by the files
already listed.
