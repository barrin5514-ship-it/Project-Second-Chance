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
