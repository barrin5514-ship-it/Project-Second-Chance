# Myra Case Review backend: builder evidence (2026-12-09)

Status: builder evidence only. Independent testing, independent review and owner
merge approval have not happened. This branch is uncommitted (see "Honest
limitations").

- Worktree: `ProjectSecondChance` (current directory)
- Branch: `feature/case-review-2026-12-09`, cut from integration commit `3e75b6b`
- Specification: [`docs/planning/CASE-REVIEW-SPEC-2026-12-09.md`](../planning/CASE-REVIEW-SPEC-2026-12-09.md)
- Scope built: server only, module `apps/server/src/caseReview/`
- Data: synthetic and fictional only. No real `.env`, key, database, upload or
  owner runtime data was read, printed or stored.

## Environment

| Item | Value |
| --- | --- |
| OS | Windows (DSH `workspace-write` sandbox) |
| Node.js | v26.13.0 |
| npm | 11.20.0 |
| Vitest | 4.1.12 |
| TypeScript | 5.7.2 |
| pdf-lib | 1.17.1 |
| pdfjs-dist (used by the existing test extractor) | 6.5.438 |

## What was added or changed

New module `apps/server/src/caseReview/`:

- `pack.ts`: one fictional case, "State v. Casey Ortiz (fictional)", with seven
  deterministic ASCII PDFs built by the existing
  `demoDocuments/demoDocumentPdf.ts` writer, plus a 14-event reviewed index.
  Document 7 is an exact byte copy of document 1. The pack intentionally contains
  a second hearing date, a transposed case-number digit, two absent records and a
  document dated before the record it relies on.
- `rules.ts`: deterministic `date-conflict`, `case-number-mismatch`,
  `duplicate-document`, `missing-record` and `sequence-anomaly` rules, a static
  rule-to-catalog-source map, and a clean-control path.
- `corrections.ts`: bounded correction validation and a per-account encrypted
  correction store using the existing private-store AEAD envelope
  (`buildAad`/`sealEnvelope`/`openEnvelope`).
- `report.ts`: report sections (title, overview, inventory, timeline, concerns,
  missing information, attorney questions, limitations) and a `pdf-lib` Helvetica
  PDF with a localized fictional banner, disclaimer, evidence and page footer on
  every page. The SHA-256 digest binds the exact localized section content.
- `store.ts`: idempotent pack open as an ordinary encrypted private case,
  account-scoped view assembly, correction application, report approval and
  digest-bound PDF download. No report PDF is persisted.
- `routes.ts`: the API contract routes, sign-in, exact Origin, CSRF, page session
  reference, `no-store`, bounded local JSON parsing and generic errors.
- `copy.ts`: all English and Spanish API/report user-visible strings.

Wiring:

- `apps/server/src/app.ts`: `caseReview` router mounted after the active-account
  guard; Case Review paths parse bodies locally after auth/Origin/CSRF.
- `apps/server/src/main.ts`: store/router construction, extraction reader for the
  inventory, account-purge hook.
- `apps/server/src/account/accountPurge.ts`: optional Case Review purge before
  private cases are deleted.
- `apps/server/src/demoDocuments/demoDocumentCatalog.ts`: the six unique Case
  Review pack SHA-256 values are added to the existing fictional extraction
  allow-list; no other hash is added.

## Test command blocker and workaround

The requested command starts Vite. In this sandbox the worktree `node_modules` is
a junction and Vite's Windows safe-realpath probe plus the esbuild service spawn
child processes with piped stdio, which the sandbox rejects:

```
npx vitest run apps/server/src/caseReview
```

Result: exit code 1 during startup, `Error: spawn EPERM` (Vite config load /
esbuild service). This is a harness startup failure, not a test result.

To execute the same test files without child-process stdio, a temporary local
config and preload (not part of the deliverable) disabled the esbuild transform,
used in-process TypeScript transpilation, and used the `threads` pool:

```
$env:NODE_OPTIONS='--import ./vitest-sandbox-preload.mjs'
npx vitest run --config vitest.sandbox.config.mjs --configLoader runner --pool threads apps/server/src/caseReview
```

Result: exit code 0, 4 test files, 23 tests passed.

The temporary files `vitest.sandbox.config.mjs`, `vitest-sandbox-preload.mjs`
and the log files were removed before handoff. No assertion, timeout or product
bound was changed by the workaround. The standard command should be used in a
normal (non-sandboxed) environment.

## RED/GREEN evidence

### 1. Fictional pack, event index and allow-list

Test: `apps/server/src/caseReview/pack.test.ts` (3 tests)

- RED: exit 1, 3 failed. Assertion evidence:
  `expected [] to have a length of 7 but got +0`; `expected 0 to be greater than
  or equal to 10`; `expected undefined to be defined` for the duplicate document.
- GREEN: exit 0, 3 passed.

Covers: seven documents, one to three pages, ASCII, deterministic bytes,
fictional banner and footer on every page, duplicate bytes, every event excerpt
verbatim on its PDF page, and exactly the pack hashes added to the extraction
allow-list.

### 2. Deterministic rules

Test: `apps/server/src/caseReview/rules.test.ts` (6 tests)

- RED (honest chronology note: the first implementation was authored with this
  test, so RED was replayed by temporarily neutralizing `evaluateIssues`; it is
  not presented as original test-first RED): exit 1, 3 failed / 2 passed.
  Assertion evidence: `expected [] to have a length of 6 but got +0`; `expected 0
  to be greater than 0`; `Cannot read properties of undefined (reading
  'citations')`.
- GREEN after restoring the evaluator: exit 0, 5 passed.
- Additional duplicate-pair edge case (true RED before the fix): a third
  same-byte document with different key fields must not suppress a genuine
  duplicate pair. RED: exit 1, `expected [] to have a length of 1 but got +0`.
  GREEN after grouping by hash plus key fields: exit 0, 6 passed.

Covers: each planted defect found by exactly its rule, six issues total (one
date conflict, one case-number mismatch, one duplicate, two missing records, one
sequence anomaly), no issue from hash equality alone, a clean control case with
zero issues, page-verbatim evidence, only catalog citation ids, the exact
"no verified source" sentence for the duplicate rule, and the forbidden-language
scan over all copy strings and pack PDF text.

### 3. Correction validation and encrypted store

Test: `apps/server/src/caseReview/corrections.test.ts` (4 tests)

- RED: exit 1, 2 failed / 2 passed. Assertion evidence:
  `expected { ok: false } to deeply equal { ok: true, value: ... }` and the store
  stub throwing `case-review-correction-store-stub`.
- GREEN: exit 0, 4 passed.

Covers: bounded date/label/note, trimming, rejection of malformed bodies,
unknown keys, impossible dates, control characters, bidi characters, SSN-like
and card-like numbers, encrypted payload (the plaintext note/label/date does not
appear in the stored bytes), per-account reads, revision increments, restore and
owner purge.

### 4. Routes: auth, CSRF, idempotent open, isolation

Test: `apps/server/src/caseReview/routes.test.ts`, first four tests

- RED: exit 1, 4 failed. Assertion evidence: `expected 404 to be 401` for the
  anonymous pack read; `expected 404 to be 200` for pack/open.
- GREEN: exit 0, 4 passed.

Covers: sign-in, exact Origin, CSRF and page session reference; pack metadata;
idempotent open (created once, seven private documents, same case id on replay);
seven inventory items, 14 events, six issues, two missing records, one duplicate;
another account and unknown case id return the uniform private 404.

### 5. Routes: corrections

Test: `apps/server/src/caseReview/routes.test.ts`, next two tests

- RED: exit 1, 2 failed / 4 passed. Assertion evidence:
  `expected 404 to be 200` for the explicit correction; `expected 404 to be 400`
  for the malformed bodies.
- GREEN: exit 0, 6 passed.

Covers: explicit correction returning the corrected event, the overlay marked
`correctedByYou`, account isolation on write/delete, restore to the indexed value,
404 on a missing correction, rejection of unbounded/control/bidi/SSN/card/date
values before storage, 415 for a non-JSON body and 404 for an unknown event.

### 6. Routes: report digest, PDF and no stored copy

Test: `apps/server/src/caseReview/routes.test.ts`, report and purge tests

- RED: exit 1, 2 failed / 7 passed. Assertion evidence:
  `expected 404 to be 200` for preview and for the digest-binding scenario.
- GREEN after one test-only correction (assert the concerns section title instead
  of looking for the title inside the section lines; this strengthened the title
  assertion and changed no product bound): exit 0, 9 passed.
- Final full Case Review module run: 4 files, 23 tests passed, exit 0.

Covers: English and Spanish preview digests and sections; invalid language 400;
download before approval 409; mismatched approval 409; approval then 200 PDF with
`Content-Disposition: attachment`; wrong language 409; changed label and
note-only changes invalidate the old digest 409 and require approval of the new
digest; report preview/approve/download are account-scoped; the generated PDF is
parsed by the existing hardened extractor, is multi-page, and has the fictional
banner and disclaimer on every page; report text has no forbidden language in
English or Spanish; private document count, approval count and table set are
unchanged by the download; and a private-case deletion purges corrections,
mappings and the approval row.

## Requirement mapping (server requirements)

| Specification requirement | Evidence |
| --- | --- |
| Fictional pack: 7 documents, 1–3 pages, banner/footer, duplicate, transposed digit, missing records, sequence anomaly | `pack.test.ts` 1–3; `rules.test.ts` 1 |
| Per-account isolation; second account 404 | `routes.test.ts` "never reveals another account case", correction-isolation and report-isolation tests |
| Sign-in and CSRF | `routes.test.ts` first test |
| Idempotent open | `routes.test.ts` "opens the case idempotently" |
| Every event excerpt verbatim on its PDF page | `pack.test.ts` second test |
| Each defect found by exactly its rule; no false positive on a clean control | `rules.test.ts` first two tests |
| No issue without evidence | `rules.test.ts` evidence test |
| Every citation id exists in the catalog | `rules.test.ts` citation test |
| Forbidden-language scan over en/es strings and PDF text | `rules.test.ts` forbidden-language test; `routes.test.ts` report PDF en/es scans |
| Digest binding; changed content gives 409 | `routes.test.ts` report digest tests (label change and note-only change) |
| PDF valid; disclaimer and fictional banner on every page; nothing stored | `routes.test.ts` report test |
| Bounded and sanitized corrections | `corrections.test.ts`; `routes.test.ts` correction tests |
| Pack SHA-256 values added to the extraction allow-list and nothing else | `pack.test.ts` third test |

## Regression and full-suite attempts

### Typecheck

```
npm run typecheck
```

Exit code 0. (No known baseline `tests/e2e/accessibility.spec.ts` errors appeared
in this run.)

### Full server suite

The requested command was attempted with the sandbox workaround:

```
npx vitest run --config vitest.sandbox.config.mjs --configLoader runner --pool threads apps/server
```

The `server-native` group (three extraction child-process test files) failed 39
tests with sandbox `spawn EPERM` / launcher errors and the run did not finish; it
was stopped. Those tests exercise the native extraction launcher and require
child processes that this sandbox blocks. They are not Case Review tests.

The regular `server` project (which excludes those three files) was run in chunks
with `--project server`:

| Chunk | Files | Tests | Passed | Failed | Exit |
| --- | --- | --- | --- | --- | --- |
| `account` | 7 | 56 | 56 | 0 | 0 |
| `auth` + `health` + `config.test.ts` | 9 | 83 | 82 | 1 | 1 |
| `avatar` + `anam` | 6 | 113 | 113 | 0 | 0 |
| `legal` | 17 | 221 | 221 | 0 | 0 |
| `myra` | 4 | 28 | 28 | 0 | 0 |
| `progress` + `drafts` + `resources` + `demoDocuments` + `caseReview` (final tree) | 16 | 145 | 145 | 0 | 0 |
| `private` (non-native project) | 26 | 458 | 452 | 6 | 1 |
| `routes.test.ts` + `shutdown.test.ts` | 2 | 23 | 20 | 3 | 1 |
| **Total** | **87** | **1127** | **1117** | **10** | — |

All ten regular-project failures are environment-caused and outside Case Review:

- 1 × `config.test.ts`: `process.chdir() is not supported in workers` (the
  `threads` pool workaround; not a product assertion).
- 6 × `private`: directory-junction behaviour, three spawned-server startup
  failures, the production extraction-engine integration (child process), and
  the two-process lock contention test; `spawn EPERM` / sandbox junction limits.
- 3 × `shutdown.test.ts`: spawned server child processes, `spawn EPERM`.

No Case Review, demo-document, legal, auth, avatar/Anam, Myra, progress, draft or
resource test failed.

### Publication safety

```
npm run check:publication
```

Exit code 1, not a content finding: the script cannot spawn `git`
(`spawnSync git EPERM`) under the sandbox.

```
npm run test:publication
```

Exit code 1, `spawn EPERM` from `node --test`'s child runner.

A local equivalent was run by listing files with the git CLI directly and passing
that list to the check module's own `prohibitedPath`/`scanText` functions:

```
node scripts/publication-scan-local.mjs
```

Exit code 0: "no prohibited content found in tracked/untracked working files."
The temporary scanner and file list were removed before handoff. This is a
current-file check only; it is not the history scan and does not replace the
project's publication gate.

## Honest limitations

1. **No commit exists.** The required commits could not be created: this
   worktree's Git metadata is outside the workspace and the sandbox denies
   `index.lock` creation (`Permission denied`, followed by the sandbox
   workspace-write denial). No `git add`, commit or push succeeded. There is no
   commit hash for committed-checkpoint verification, and independent testing
   must treat the current working tree as uncommitted builder work. This is a
   hard process blocker, not a product result.
2. **Standard test command blocked.** The exact requested `npx vitest run
   apps/server/src/caseReview` exits 1 during Vite startup in this sandbox. The
   workaround above changed no assertion; the temporary runner files were
   removed. A normal environment should run the standard command.
3. **Full server suite incomplete.** The native extraction child-process group
   could not run in this sandbox (39 failures, then a hang). The regular project
   was chunked: 1117/1127 passed, with 10 environment-only failures. This is not
   a clean full-suite result.
4. **Publication gates blocked.** `check:publication` and `test:publication`
   could not run normally because the sandbox blocks their `git`/child-process
   spawns. The local equivalent found no current-file issue, but the official
   command results are exit 1.
5. **Extractor inventory reuse is read-only.** Case Review attaches extracted
   fields only from the latest stored extraction; it does not itself start an
   extraction when the case is opened. The pack hashes are allow-listed and
   unit-tested, but no route-level end-to-end extraction of a Case Review pack
   document was run in this slice.
6. **One approved digest per case at a time.** Because the digest binds the exact
   localized content, approving the English report and then downloading Spanish
   without re-approval returns 409. Switching language requires a new preview and
   approval. This is intentional content binding, but it is a user-flow
   limitation to state for the interface work.
7. **Fictional document bodies are English-only.** The seven synthetic records
   are ASCII English documents. Their titles/summaries, all event/issue labels,
   both API string sets and both report PDFs are English and Spanish. Translating
   the document bodies themselves was not done.
8. **No independent testing or review.** Builder tests are not a substitute for
   Codex independent testing, Claude review or owner merge approval. No live
   provider, network call, deployment, merge or push occurred.
9. **TDD chronology exception.** The pack was true test-first RED/GREEN. The
   rules test and first implementation were authored together and RED was
   replayed by neutralizing the evaluator; this is disclosed rather than
   presented as original test-first evidence. Corrections, routes and report
   behavior were tested before their implementations in this session. The extra
   `purgeCase` regression test was added after that hook existed; no RED is
   claimed for it.
10. **No web, browser or end-to-end work.** `apps/web`, Playwright, Myra panel,
    web i18n and the Myra Anam Lab tool attachment are outside this scope and
    were not touched or verified.

## Verification commands run (summary)

```
npx vitest run apps/server/src/caseReview                                              # exit 1, startup spawn EPERM
... sandbox workaround ... apps/server/src/caseReview                                   # exit 0, 4 files / 23 tests
... sandbox workaround ... apps/server/src/demoDocuments                               # exit 0, 4 files / 24 tests
... sandbox workaround ... --project server apps/server/src/account                    # exit 0, 7 / 56
... sandbox workaround ... --project server apps/server/src/auth apps/server/src/health apps/server/src/config.test.ts  # exit 1, 9 / 83, 1 env failure
... sandbox workaround ... --project server apps/server/src/avatar apps/server/src/anam # exit 0, 6 / 113
... sandbox workaround ... --project server apps/server/src/legal                      # exit 0, 17 / 221
... sandbox workaround ... --project server apps/server/src/myra                       # exit 0, 4 / 28
... sandbox workaround ... --project server apps/server/src/progress apps/server/src/drafts apps/server/src/resources apps/server/src/demoDocuments apps/server/src/caseReview  # exit 0, 16 / 145
... sandbox workaround ... --project server apps/server/src/private                    # exit 1, 26 / 458, 6 env failures
... sandbox workaround ... --project server apps/server/src/routes.test.ts apps/server/src/shutdown.test.ts  # exit 1, 2 / 23, 3 env failures
npm run typecheck                                                                      # exit 0
npm run check:publication                                                              # exit 1, spawnSync git EPERM
npm run test:publication                                                               # exit 1, spawn EPERM
node scripts/publication-scan-local.mjs                                                # exit 0, clean (temporary local equivalent)
```
