# MYRA-L1 R1 — builder record: account and session identity isolation

Date: November 28, 2026. Builder: Claude (Claude Code, Claude Sonnet 5.5), assigned by the owner for R1 only. Base checkpoint: `67a1bd2573315bfd96e0f3964dfcf99b057fee03`.

**Status: builder-verified, awaiting independent testing (DeepSeek) and independent review (Codex). This is not a PASS, owner approval or MYRA-L1 completion.** A4, R2 and A7 were not started and their findings remain open.

## Finding addressed

`R1-identity` (independent review of `67a1bd2`): the page did not establish a comparison identity before displaying results, so the first lifecycle check after an account switch left account A's result visible, and did not abort a pending retrieval. The assignment also requires isolation from a **later session**, which `/api/auth/me` could not express: it returned only the account.

## Correction

- **Server.** `auth.sessionReference(req)` returns SHA-256 over a version label, the account id and the session id, base64url. Sign-in regenerates the session id, so the value changes with every sign-in. It is sent as `X-PSC-Session-Ref` on successful `/api/auth/me` and legal retrieval responses. It is not stored and does not authenticate. A retrieval whose session cannot be named returns the generic 503. Response bodies are unchanged.
- **Client.** An identity is account id plus session reference. `/me` without a valid reference is unverifiable. A retrieval is rejected unless the response itself names the session established before it; this covers a session that changes and changes back between the two `/me` checks.
- **Page.** The session is bound **before** the retrieval can be answered. A later check that sees another session, a later sign-in or no session aborts and clears, and clears the earlier search phrase. An older check may end a session but only the newest may establish trust or reveal a result. Answers that predate a binding change are discarded and re-asked. Results are withheld while the tab is hidden and during focus, visibility and page-restore checks. `pageshow` and `pagehide` are new.
- **Recovery.** After a detected change the binding is dropped, so the next search works. A failed check clears the result but remembers whose content the page held.

Compatibility: bodies, routes, CSRF, Origin, Host, rate limit and `no-store` behavior are unchanged. The header is additive. `requestLegalRetrieval` gained an optional fourth argument. `AuthDependencies` gained a required method. The legal page now requires the header, so a new page against an older server fails closed.

## Dependency inventory (committed together)

- Implementation (`requiredFiles`): `apps/server/src/auth/auth.ts`, `apps/server/src/legal/legalRoutes.ts`, `apps/web/src/legal/legalClient.ts`, `apps/web/src/legal/LegalPage.tsx`.
- New tests: `apps/web/src/legal/LegalPage.identity.test.tsx` (22), `apps/server/src/legal/legalSessionProvenance.test.ts` (6).
- Changed test fakes: `apps/server/src/legal/legalRoutes.test.ts` (the fake auth gains `sessionReference`), `apps/web/src/legal/LegalPage.test.tsx` (fake responses gain the header). **No existing assertion was changed, removed or skipped.**
- `sourceDependencies`: existing `createAuth`, `createApp`, session store, synthetic corpus and claim mappings, all committed at the base. `testDependencies`: no new package; lockfile unchanged.

## TDD evidence

- Baseline at the clean base checkpoint: `npm test` 495/495, 42 files.
- **RED**, new tests against unchanged source: 23 tests, **18 failed on behavior assertions, 5 passed** (the controls). No import, compile or setup failure. "Lets the new account search after a change is detected at submit time" failed at the message assertion and did not reach its recovery step; the mutation "binding kept after a 409" shows it protects that step.
- **GREEN**: after the change, the new tests passed. The 10 failures at that point were existing tests whose fakes lacked the new method or header; only the fakes were changed.
- **Not RED-first:** five tests were written after the implementation, to cover guards added while implementing: the already-in-flight signed-out answer, a focus check overlapping the start of a search, an older matching answer during a pending newer check, an older change report with a stalled newer check, and the server refusing an unnamed result. Each was observed failing with its guard removed.
- **Targeted mutation**, one control removed at a time against the legal and auth tests: first run 18 removals, **17 detected, 1 survived** ("older checks may establish trust"). A test was added for that ordering. Rerun against the final tests: **18/18 detected**, source restored byte for byte.

Removed controls: binding at request time; session reference in comparison; response provenance check; refusal of `/me` without a reference; client expected-session check; session id in the hash; header on `/me`; header on retrieval; refusal of an unnamed result; `pageshow` check; withholding; hidden-tab withholding; stale-binding guard; re-check after a stale answer; newest-only trust; older-check invalidation; search-phrase clearing; binding drop after 409.

## Builder checks on the final tree

Windows, Node 26.13.0, npm 11.20.0, fictional data only.

| Check | Result |
| --- | --- |
| `npm test` | 523 passed / 44 files |
| `npm run test:api` | 318 passed / 27 files |
| `npm run test:e2e` (existing suite) | 56 passed |
| `npm run typecheck`, `npm run build`, `git diff --check` | exit 0 |
| `npm audit`, `npm audit --omit=dev` | 0 vulnerabilities each |
| `verify:secrets`, `test:secrets`, `check:publication`, `test:publication`, `test:coordinator` | exit 0 |
| HTTP smoke through the real Vite proxy and `main.ts`, disposable runtime | header reaches the client; matches between `/me` and retrieval; differs after the same account signs in again |

The publication **history** checks were not run. Verification of the committed hash is reported separately, because a commit cannot contain its own hash.

## Limitations and residual exposure

1. **A window that stays visible but unfocused** keeps its result until the next focus or visibility event or the 30-second check, if another window changes the session. The page listens for `storage`, but I found nothing in the account page or client that writes browser storage or sends a cross-tab signal. Immediate invalidation would need such a signal (for example `BroadcastChannel`); that is a design decision outside this correction. Session expiry is likewise noticed only at the next check.
2. The tests drive lifecycle events in JSDOM. **No real-browser account switch, page-history restore or multi-window timing was executed**; the legal browser workflow belongs to A7.
3. Browsers can paint a previous frame before event handlers run. Withholding on hide reduces this; it is not proven in a real browser.
4. Checks have no timeout. A stalled focus check keeps the result hidden. During stalled interval checks a result stays visible.
5. Inspection only, predates R1: the 30-second `/me` check on a visible page counts as session activity under `rolling: true`, so an open legal page can postpone the idle timeout up to the absolute limit. A7 expiry testing should examine this.
6. Only the legal page changed. This record makes no claim about other pages.

## For the independent tester and reviewer

Verify the exact commit in a clean isolated copy with no uncommitted overlay. Suggested challenges: ordering between checks and retrieval (including A to B to A), the `bind` and version rules in `LegalPage.tsx`, limitation 1, and whether exposing a hash of the session id is acceptable.
