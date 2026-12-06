# MYRA-L2 dashboard UI — API-mode extraction-review client (2026-11-30)

Builder: Claude Code (UI implementer). Branch `feature/myra-l2-dashboard-ui`, base `9aeccc80c4d3c0181319f82a91906649069909a6`. This is builder evidence only. It is not independent testing, not a review, and not end-to-end evidence.

## Scope

UI-only. Adds `apps/web/src/dashboard/extractionApiClient.ts` and its tests. **No server routes exist on this branch**; every test uses an injected `fetch` double with fictional payloads. Nothing here proves server behavior or integration. The dashboard still uses the synthetic client; the API client is not wired into `DashboardApp`.

Contract source (read-only, not modified): `docs/architecture/MYRA-L2-persistence-api-contract.md` at `4d8f9df` on `feature/myra-l2-persistence-contract` (§4.2, §6.1–§6.8, §7.2, §17 F-08, §18 F-07/F-09/F-11).

## Behavior

- `credentials: 'same-origin'`, `cache: 'no-store'` on every request; a fresh `x-csrf-token` per mutation (POST extract, PATCH review, notice actions); no mutation is sent without a token; GET carries no CSRF header.
- Exact bodies: extract `{}` or `{"retry":true}`; PATCH `{expectedDataVersion, action: confirm|correct|mark-unknown|revert[, value]}` on the document-scoped route (§6.6).
- Closed failure union (`ExtractionApiFailure`) carrying only a code and, where defined, a validated integer (`retryAfterSeconds`, `dataVersion`). Server text, paths, ids, stacks and values are never copied into a failure.
- Mapping: 401 `unauthenticated`; 403 `forbidden`; 404 `not-found` (deleted/foreign/unknown); 409 `in-progress` (+Retry-After) / `version-conflict` (+dataVersion) / other `conflict`; 400/413/415/422 `invalid-request`; 429 `rate-limited` (+Retry-After); 503 `inactive` / `busy` (+Retry-After) / `unavailable`; other statuses, network errors, timeouts, non-JSON or over-2 MiB bodies `unavailable`. `Retry-After` accepted only as whole seconds ≤ 86,400.
- 200 `extraction:null` → `none` (`inProgress` preserved).
- Malformed case/document/extraction/field ids (contract §6.1 shapes) and non-positive `expectedDataVersion` are refused before any request.
- §7.2 discard: a 2xx response is discarded as `stale-session` unless `X-PSC-Session-Ref` equals the session at request start, the session is unchanged at response time, `accountId` matches, and body/extraction `caseId`/`documentId` (and, for PATCH, extraction id) match the request. Signed out → `unauthenticated` with no request.
- Synthetic-only boundary: any extraction without `synthetic: true` is refused.
- Upgrade-invalidation notice (F-08/OD-3): `upgradeNotice` on a read/action response yields `upgrade-invalidated` and suppresses any accompanying values. `acknowledge` and `dismiss` POST `{}` to `…/extractions/upgrade-notice/{acknowledge|dismiss}`. **These route paths and the `upgradeNotice` field are a proposal**: the contract requires a persisted notice until the user acknowledges or re-extracts but fixes no route or body.
- Manual assertions (F-09): approved, routes arrive with server CP-P9. `manualAssertionStatus = 'pending-server-cp-p9'`; `createManualAssertion` returns `pending-server` and sends nothing.
- `asReviewClient(api)` adapts to the existing `ExtractionReviewClient` (`mode: 'api'`). It collapses unauthenticated/forbidden/stale-session/inactive/rate-limited/in-progress into the screen's `unavailable`, and only updates extractions it has loaded.

## TDD record (RED → GREEN), focused file `apps/web/src/dashboard/extractionApiClient.test.ts`

A skeleton module with types and stubs returning `unavailable` existed before each RED, so failures are assertion/behavior failures, not import errors.

| Cycle | RED | GREEN |
|---|---|---|
| 1 latest read + mapping | 3 failed / 3. One failed as `TypeError` reading `fetch.mock.calls[0]` because the stub never called fetch (behavior missing, reported as a harness-level error rather than an assertion) | 3/3 |
| 2 status mapping, Retry-After, no echo, synthetic, malformed ids | 17 failed, 5 passed immediately (503 unavailable, 500, non-JSON body, network failure, non-synthetic refusal) because the stub's blanket `unavailable` already satisfied them. Those 5 are **not** RED evidence | 25/25 |
| 3 session provenance | 5 failed | 30/30 |
| 4 mutations / CSRF / no retry | 10 failed | 40/40 |
| 5 upgrade notice + manual pending | 5 failed | 45/45 |
| 6 review-screen adapter (stub adapter first) | 4 failed | 49/49 |

Refactor: none beyond the GREEN implementation; suite stayed green.

## Commands (exit codes)

- `npx vitest run apps/web/src/dashboard/extractionApiClient.test.ts` → 0, 49 passed.
- `npx vitest run --project web` → 0, 27 files, 348 tests passed.
- `npm run typecheck` → 0.
- `npm run build` → 0 (existing chunk-size warning only).
- `npm run check:publication` → 0 ("no prohibited content found in tracked/untracked working files").
- `npm run test:publication` → 0, 12 tests, 12 passed.
- History publication checks (`check:publication:history`, `test:publication:history`) were not run; nothing is pushed.

## Limitations

- No server implementation; no integrated or end-to-end claim. Contract conformance is asserted only against fictional doubles.
- Notice acknowledge/dismiss routes and the `upgradeNotice` field are proposals pending contract/server confirmation.
- Manual assertions are not implemented client-side beyond the pending marker (CP-P9).
- The adapter cannot express sign-in-required, rate-limit wait or in-progress to the current screen; they show as `unavailable`.
- The screen's `MAX_CORRECTION_CHARS = 200` (parent contract) differs from the amended contract's 1..1,000 bound; the client does not pre-validate values and leaves rules to the server. Not changed here.
- The API does not return document names or checksums; the client uses a fixed synthetic label and an empty checksum.
- No browser-suite run for this change (no UI wiring changed). No independent Codex verification or actual Claude review has occurred.
