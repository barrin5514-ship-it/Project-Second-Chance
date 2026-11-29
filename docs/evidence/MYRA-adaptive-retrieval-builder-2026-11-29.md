# MYRA adaptive retrieval — builder evidence (2026-11-29)

Builder: Claude Code. Independent testing (DeepSeek) and review (Codex) have **not** occurred.
This is builder self-reported evidence only; it is not a PASS, approval or merge request.

- Branch: `feature/myra-adaptive-retrieval`
- Base: `68944b26b52ffb8154b38cecf27d8dc32cfe0094` (A7 clean candidate)
- Scope: synthetic fixtures only; no external service, AI provider, owner runtime, real records or client-chosen SQL/method.

## Implementation choices (builder proposal, not approved architecture)

| Choice | Detail |
|---|---|
| Methods | `bm25` (Okapi BM25, k1=1.2, b=0.75, Lucene IDF, over the eligible set); `sqlite-term` (repository-owned fixed SQL, terms bound as one JSON parameter through `json_each`, `LIKE ... ESCAPE`, token-boundary re-verification, bounded to 32 terms / 200 candidates, overflow throws); `hybrid` (reciprocal rank fusion, k=60, competition ranks, dedupe by `sourceVersionId`). |
| Selection | 1 term → `sqlite-term, bm25, hybrid`; 2–3 → `hybrid, bm25, sqlite-term`; 4+ → `bm25, hybrid, sqlite-term`; >32 terms → `bm25` only. At most 3 attempts. |
| Eligibility gate | `findApplicable` (checksum/synthetic validation) runs first; failure → `unavailable/repository-unavailable` before any method runs. Jurisdiction, review and effective-date filters are applied again in the service. |
| Candidate integrity | Each candidate must be in the eligible set with an identical checksum and content, `synthetic: true`, and a finite score > 0. Otherwise → `unavailable/source-integrity-failure` with no further fallback. A `LegalSourceIntegrityError` raised by a method also stops retrieval. Passages are built from the validated eligible record. |
| Fallback | A thrown error or no usable passage → next method. Every attempt completes with no match → `abstained` (reason priority unchanged: untrusted > excerpt-too-small > insufficient-evidence). Any attempt failed and none matched → `unavailable/retrieval-unavailable`. |
| Contract | Internal `LegalRetrievalResult.retrieval` trace `{method, attempts}`. The HTTP response shape is unchanged; the route still rejects unknown body keys. `claimSupport` remains `not-evaluated`; A4 evaluation is untouched. |
| Test seam | `LegalRetrievalOptions.strategies` is a server-constructor override used by tests only. It is not reachable from clients, and its output still passes the integrity gate. |

## TDD evidence

- RED: `npx vitest run apps/server/src/legal/adaptiveRetrieval.test.ts` against a compile-only scaffold (strategies returned `[]`, repository term search returned `[]`, no selection) → exit 1, **24 failed / 5 passed (29)**. All 24 were `AssertionError`s; none were import or type errors. The 5 that passed are regression guards on behavior that already existed: hostile query inertness, infrastructure fail-closed, untrusted, excerpt-too-small and non-synthetic.
- GREEN: same file plus the legal suite → 12 files, 173/173 passed. One refactor followed (hybrid rank lookup changed from O(n²) to a map), and the suite stayed green.
- The added route test (`legalRoutes.test.ts`) characterizes the existing allowlist and response shape. It was written after the behavior existed, so it is not RED-first.

## Commands (working tree before commit, Windows, Node via npm ci)

| Command | Exit | Result |
|---|---|---|
| `npm ci` | 0 | 0 vulnerabilities (worktree had no node_modules) |
| baseline `vitest run` (before changes) | 0 | 641/641. The first cold run reported 1 failure that was not identified; the rerun was clean. Recorded as a flake. |
| `npm run typecheck` | 0 | clean |
| `npm test` | 0 | 54 files, 671/671 |
| `npm run test:api` | 0 | 34 files, 437/437 |
| `npm run build` | 0 | chunk-size warning only |
| `npm audit` | 0 | 0 vulnerabilities |
| `npm run test:e2e` | 0 | 88 passed, 2 skipped (by design: one viewport project only) |
| `verify:secrets`, `test:secrets`, `check:publication`, `test:publication`, `test:publication:history`, `test:coordinator` | 0 | pass |
| `check:publication:history` | 1 | Pre-existing, documented finding `19c3e8a:.probe-a7/out.txt` on the preserved `wip/a7-claude-unverified` ref. It is not in HEAD ancestry. Publication remains blocked pending owner decision. |

## Limitations

- BM25 corpus statistics cover only the applicable, eligible set for the request, not a global index. Excerpts still use the A3 anchoring rule, not a BM25-best window.
- There is no FTS5 index (a schema migration was avoided). The SQL method is a parameterized substring prefilter followed by token verification.
- Hybrid fusion is rank-based, so its `score` is not comparable across methods. Scores are internal only.
- The committed-checkpoint verification in a clean isolated workspace has not been run by an independent agent.
