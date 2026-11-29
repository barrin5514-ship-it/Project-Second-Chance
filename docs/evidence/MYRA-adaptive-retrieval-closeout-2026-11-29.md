# MYRA adaptive retrieval closeout: builder evidence addendum (2026-11-29)

Builder: Claude Code. This is builder self-reported evidence only. It is not a PASS, an independent test, a review, an approval or a merge request. It adds to `MYRA-adaptive-retrieval-builder-2026-11-29.md` and leaves that file unchanged.

- Branch: `feature/myra-adaptive-retrieval`
- Base: `cbc3738431970bd97894306ab4f314d67fb1c4cd`
- Scope: synthetic fixtures only. No external service, provider, owner runtime, real records, session-code change, push or merge.

## A. Evidence-quality fallback (builder proposal, not approved architecture)

- When `claimSupport` is configured, the router passes a server-side evidence gate to `LegalRetrievalService.search`. The gate runs the real `ClaimSupportEvaluator.evaluateApprovedPassage` on the method's returned (ranked, limited) passages.
- A method is **insufficient** only when none of its returned passages has any approved claim mapping. In that case the next eligible local method runs, still within the existing limit of 3 attempts.
- Any assessment ends retrieval: supported, conflicting, or withheld for any reason (for example a served-record inconsistency). As a result, another method can never be used to evade conflicting or inconsistent evidence.
- An evaluator error stops retrieval with `unavailable/source-integrity-failure` (HTTP 503 generic) and runs no further method. This covers a corrupt mapped record raising `LegalSourceIntegrityError`. Candidate integrity failures behave as they did before.
- When every method is insufficient, the result is the **first** matched method's result, unchanged. The router then withholds every claim in it (`claim: null`), so the response is the same as it was before this change. When no method matches at all, the existing `abstained`/`unavailable` semantics are unchanged.
- Without `claimSupport`, no gate runs and behavior is unchanged.
- The public response shape is unchanged, and clients cannot choose a method. The internal trace adds the attempt outcome `insufficient-evidence`, which is not sent to clients.

## B. Resource bounds

| Bound | Value | Where | Exceeded → |
|---|---|---|---|
| Applicable sources per lookup | 500 (`MAX_APPLICABLE_SOURCES`) | SQL `LIMIT 501` in `findApplicable`, checked before checksum hashing | `LegalSourceBoundError` → `unavailable/resource-bound-exceeded` → 503 |
| Applicable content characters | 1,000,000 (`MAX_APPLICABLE_CONTENT_CHARS`) | `findApplicable`, before hashing | same |
| Query tokens × eligible chars | 20,000,000 (`maxRetrievalWork`, configurable positive integer) | service, before any method runs | `unavailable/resource-bound-exceeded`; no strategy runs |
| Existing (unchanged) | query ≤200 chars; SQL term search ≤32 terms, ≤64 chars/term, ≤200 rows; ≤3 attempts; ≤5 results; body/response byte limits | | |

No `Promise.race` or timer is used. Work is synchronous, so it is bounded before it starts. Over-bound requests return no partial results.

Limitation: SQLite still scans every row that matches jurisdiction, review and date before `ORDER BY ... LIMIT` is applied. The bound limits materialization, hashing and scoring, not that index scan. Hybrid runs BM25 and SQLite together, so the worst-case work per request is a small multiple of the bound.

## TDD evidence

- Scaffold before RED: export-only declarations (`LegalSourceBoundError`, the two constants, and an accepted but unenforced `maxRetrievalWork` option) so that failures were assertions, not import errors.
- RED: `npx vitest run apps/server/src/legal/adaptiveCloseout.test.ts` gave **7 failed / 9 passed (16)**. All 7 failures were `AssertionError`s:
  - insufficient-then-fallback returned `syn-dense-v1` instead of `syn-claimed-v1`;
  - all-insufficient ran only one method;
  - the source-count bound did not throw;
  - the content bound did not throw;
  - the work bound returned `ok`;
  - `maxRetrievalWork: 0` was not rejected;
  - the API returned 200 instead of 503.

  The 9 passing tests guard existing behavior and are not RED-first evidence: support on the first method, response shape, conflict preserved, withheld integrity mismatch, integrity 503, no gate without claimSupport, at-bound, inapplicable rows not counted, and within the work bound.
- GREEN: the same file passed 16/16. The legal suite passed 13 files, 195/195.
- Refactor: module documentation only. The suite stayed green.

## Commands (working tree before commit, Windows)

| Command | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | clean |
| `npm test` | 0 | 55 files, 692/692 |
| `npm run test:api` | 0 | 35 files, 458/458 |
| `npm run build` | 0 | built |
| `npm audit` | 0 | 0 vulnerabilities |
| `npm run test:e2e` | 0 | 88 passed, 2 skipped (by design) |
| `npm run test:e2e:expiry` (genuine idle expiry) | 0 | 5/5 |
| `npm run test:e2e:absolute-expiry` | 0 | 3/3 |
| `verify:secrets`, `check:publication` | 0 | pass |
| `test:secrets` / `test:publication` / `test:publication:history` / `test:coordinator` | 0 | 7/7, 12/12, 8/8, 4/4 |
| `check:publication:history` | 1 | Unchanged pre-existing finding `19c3e8ab5ca2:.probe-a7/out.txt` (not in HEAD ancestry). Publication remains blocked pending owner decision. |

Session code was not changed.

## D. Historical cold-run failure

The preserved evidence (`MYRA-adaptive-retrieval-builder-2026-11-29.md`) records only "1 failure that was not identified" on the first baseline run, with a clean rerun. No log of it was preserved. This closeout ran two cold full suites after deleting `node_modules/.vite`, and both passed 55 files, 692/692. A fresh `npm ci` worktree was not recreated. The failure is **unresolved and unidentified**, recorded as a historical limitation. It is not claimed fixed, and no defect was identified that could be fixed.

## Limitations

- These are builder results on the working tree. Committed-checkpoint verification in a clean isolated workspace by an independent agent has not occurred.
- The evidence gate evaluates passages twice: once in the service gate and again when the response is built. Evaluation is deterministic and synchronous.
- The fallback is lexical re-ranking among local methods. It is not semantic retrieval, and it cannot reach a passage that no method ranks within the requested limit.

## Amendment 2026-11-29 — Codex F1 correction (applicable payload preflight)

This amendment corrects section B. The sections above are left as originally written.

**Correction.** Section B says the applicable content bound is enforced in `findApplicable` "before hashing". That was true, but it was misleading about memory. At `ccb7711` the bound was checked only after `statement.all()` had already returned every full row, including `content` and `excerpt`, to JavaScript. Hashing was bounded. Materializing an oversized payload was not. The bound also counted `content` only, not `excerpt`.

**Change (builder: Claude Code; base `ccb7711`).**
- `findApplicable` now runs a preflight aggregate before it selects full rows: `COUNT(*)` and `SUM(LENGTH(content)) + SUM(LENGTH(excerpt))`. The aggregate uses the same applicability predicate, capped at `MAX_APPLICABLE_SOURCES + 1` rows. If either bound is exceeded, it throws `LegalSourceBoundError` and returns no row text.
- The preflight and the full-row select run inside a single better-sqlite3 read transaction, so both see the same snapshot.
- Once rows are materialized, the bound is checked again in JavaScript UTF-16 units (`content.length + excerpt.length`), because SQLite `LENGTH` counts code points and stops at an embedded NUL. Source-count bound, row validation, checksum/synthetic checks and output ordering are unchanged.
- Semantic change: `MAX_APPLICABLE_CONTENT_CHARS` (1,000,000) now covers content plus excerpt. To keep its at-limit and over-limit cases on the boundary under the new definition, the existing test "fails closed when applicable content exceeds the character bound" now uses fixtures with the short excerpt `'notice'`.

**TDD.** Two new tests and the existing one with adjusted fixtures were run before the implementation, in `apps/server/src/legal/adaptiveCloseout.test.ts`. All three failed:
- "rejects an oversized applicable payload before materializing any full source row": `expected { Object (source_version_id, source_id, ...) } to not have property "content"`. The test wraps better-sqlite3 `Statement.prototype.all/get/iterate` and asserts that no returned row carries `content`/`excerpt` before the bound rejection. Content alone is over the bound in this fixture.
- "counts excerpt characters toward the applicable character bound": `expected function to throw an error, but it didn't`.
- "fails closed when applicable content exceeds the character bound" (adjusted fixtures): `expected function to throw an error, but it didn't`.

GREEN after the implementation:
- `npx vitest run` on `adaptiveCloseout`, `sourceRepository`, `adaptiveRetrieval` and `retrievalService` tests: exit 0, 4 files, 81/81.
- `npx vitest run apps/server/src/legal`: exit 0, 13 files, 197/197.
- `npm run typecheck`: exit 0.

The full regression suite was not run by this builder; it is assigned to DeepSeek.

**Limitations.**
- SQLite still reads matching rows to compute `LENGTH` inside the engine. The preflight stops JavaScript from materializing the payload. It does not limit SQLite page I/O.
- Snapshot consistency comes from the transaction design. No test interleaves a concurrent writer.
- The instrumentation test wraps the shared better-sqlite3 `Statement` prototype in-process. It detects rows returned through `all`/`get`/`iterate` only.
- These are builder results. Independent clean-checkout verification and review of this commit have not occurred.

## Amendment 2026-11-29 (second) — Codex F1 re-correction (NUL-safe preflight unit)

This amendment corrects the previous amendment. The previous amendment is left as written.

**Correction.** The previous amendment says the preflight uses `SUM(LENGTH(content)) + SUM(LENGTH(excerpt))` and that oversized payloads are rejected "before any content or excerpt is returned". That claim was false for some inputs at `1d5f232`. SQLite `LENGTH` on TEXT stops at the first embedded NUL and counts an astral character as one, while the declared bound is in JavaScript UTF-16 units. Content such as `notice\u0000` followed by 1,000,000 characters, or 600,000 astral characters (1,200,000 UTF-16 units), passed the preflight. Full rows were then materialized in JavaScript before the post-materialization recheck rejected them. The previous amendment described the NUL behavior only as the reason for that recheck and did not report that it defeated the preflight.

**Change (builder: Claude Code; base `1d5f232`).**
- The preflight now sums `LENGTH(CAST(content AS BLOB)) + LENGTH(CAST(excerpt AS BLOB))`, the encoded byte length. It counts through embedded NULs. Each code point takes at least as many UTF-8 bytes as UTF-16 units (1→1, 2–3→1, 4→2), and a UTF-16 database encoding gives exactly two bytes per unit. Passing the preflight therefore guarantees the JavaScript UTF-16 total is within `MAX_APPLICABLE_CONTENT_CHARS`.
- The single read transaction, the source-count bound, the post-materialization UTF-16 recheck, row validation and ordering are unchanged.
- Semantic effect: the preflight is conservative for non-ASCII text. A payload whose UTF-16 length is within the bound but whose UTF-8 size exceeds it is now rejected. All-ASCII payloads behave as before, so the existing at-limit test still passes.

**TDD.** Two new tests in `apps/server/src/legal/adaptiveCloseout.test.ts` reuse the existing prototype-instrumentation check, now extracted into the helper `expectRejectedBeforeMaterialization`. Both were run before the implementation change, and both failed with `AssertionError: expected { …(16) } to not have property "content"`:
- "rejects oversized content behind an embedded NUL before materializing any full row"
- "rejects astral content over the UTF-16 bound before materializing any full row"

The existing test "rejects an oversized applicable payload before materializing any full source row" passed in the same run (filtered run: 2 failed, 1 passed, 17 skipped).

GREEN after the implementation:
- `npx vitest run` on `adaptiveCloseout`, `sourceRepository`, `adaptiveRetrieval` and `retrievalService` tests: exit 0, 4 files, 83/83.
- `npx vitest run apps/server/src/legal`: exit 0, 13 files, 199/199.
- `npm run typecheck`: exit 0.

The full regression suite was not run by this builder.

**Limitations.**
- `CAST(... AS BLOB)` still makes SQLite read each matching value. Only JavaScript materialization is prevented, as before.
- The byte bound is stricter than the declared UTF-16 bound for multibyte text. This is a deliberate fail-closed approximation, not an exact UTF-16 count in SQL.
- The instrumentation limitations from the previous amendment still apply.
- These are builder results. Independent clean-checkout verification and review of this commit have not occurred.
