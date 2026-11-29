# MYRA-L1 A7 — builder handoff (Claude Code), 2026-11-28

**Status: BUILDER EVIDENCE ONLY. Not independently tested, not reviewed, not accepted.**
Codex (independent reviewer) and DeepSeek (independent tester/coordinator) must
verify the final commit in a clean workspace. This document does not certify the work.

- Branch: `wip/a7-claude-unverified` (local only; not pushed, not merged)
- Last verified checkpoint (R2): `91eebc60e6cf1b3903809841c74653261617f412`
- Preserved WIP reused: `19c3e8ab5ca20747b3f4b53a671a9213b3da1e06` (tag `a7-claude-unverified-2026-11-28`)
- Commits added in this session, in order:
  1. `27fc88d` chore: remove builder scratch probes (`.probe-a7/`)
  2. `e84ce24` test: real back/forward-cache restoration (browser)
  3. `5c12f22` fix: only the newest stalled session check may clear a result
  4. `3968656` test: E2E fixture gate + mutation harness
  5. `6343e9d` test: close mutation survivors C2, C7, W8, W13
  6. this evidence document (the commit that adds it)
- Gate runs below were made on `6343e9d`; commit 6 only adds documentation.

## TDD honesty

The A7 WIP (`19c3e8a`) was written with its tests and implementation together. No
RED evidence was recorded before that implementation, so it is **not** test-driven.
This session produced **retroactive RED** instead: R2 production code (`91eebc6`)
in an isolated temporary worktree, overlaid with the A7 test files only. Non-behavioral
test dependencies were also added: `sessionSignal.ts` (the transport module, not wired
into the page or client), a stub exporting only the `SESSION_ACTIVITY_HEADER` name from
`auth.ts`, plus `e2eLegalFixtures.ts`, the fixture wiring in `main.ts` and
`playwright.config.ts` for the browser run. All failures were assertion failures. There
were no import, compile or setup failures.

Only one production change in this session was test-first (commit 3).

| Evidence | Result |
|---|---|
| A7 unit tests vs R2 code | 65 tests: **23 failed** (behavioral assertions), 42 passed |
| A7 browser spec vs R2 code (chromium) | 15 tests: **7 failed**, 8 passed |
| New bfcache browser tests vs R2 code | **2/2 failed**: restored phrase was `"notice copy"`, expected `""` |
| New bfcache browser tests vs WIP code | 2/2 passed |
| Commit 3: superseded-stall test before fix | **failed** at the post-timeout assertion (result cleared) |
| Commit 3: after the one-line guard | passed; web legal suites 54/54 |

All 18 tests in `legalAdversarial.a7.test.ts` passed against R2. They characterize
protections that already existed (auth, expiry, CSRF/Origin/Host, forged identity, size
limits, rate limiting, fail-closed, synthetic-only). They are regression tests, not RED.

Of the 8 browser tests that passed at R2, the previous history test is one. It never
observed a real back/forward-cache restore, because Playwright's default Chromium
disables that cache. Commit 2 adds tests that launch Chromium (new headless,
`--disable-back-forward-cache` removed). They require `pageshow.persisted === true` and
read the DOM synchronously before the page's own listeners run.

## Criteria

1. **Real-browser legal workflow: implemented (builder-verified).** Covered: login/search;
   supported claim with citation and source metadata; unsupported, conflicting and untrusted
   withholding; abstention and unavailable; logout with a pending or displayed result; two
   fictional accounts; same-account re-login (A→B→A); simultaneous tabs/windows plus an
   independent context; real background/foreground through CDP focus; real bfcache
   back/forward restoration; revoked session (cookie copy signs out); lost cookie; stale
   in-flight response; no external origin. All run against the isolated runtime with the
   no-key API.
   *Limitation:* idle or absolute **expiry** is verified at the API level
   (`legalAdversarial.a7`, `passiveSessionCheck`), not in a browser. The E2E server has no
   short-TTL setting, and I did not add one.
2. **Session security: implemented.**
   - Cross-window invalidation uses BroadcastChannel, not polling only. The message carries
     no identity, and receivers re-ask the server.
   - Visible-but-unfocused tabs are cleared without focus.
   - Session checks and retrieval are bounded (10 s / 20 s). Commit 3 stops a superseded
     stalled check from clearing a result that a newer check confirmed.
   - Background checks send `X-PSC-Session-Activity: passive`. The server skips the
     rolling touch for passive GETs, so idle polling cannot extend the session; real
     activity still does.
   - The stale phrase and pending result are cleared on a signal and on `pagehide`.
3. **Legal evidence integrity: implemented.** Covered:
   - contradictions outside the retrieval limits, including the same text under another
     claim id;
   - mapped sources the request did not retrieve, checked against the served repository
     (missing / different / corrupt);
   - applicability of the cited source;
   - multiple approved claims in one passage;
   - wrong jurisdiction and effective dates;
   - malformed supported states (withheld as `insufficient`);
   - the claim must be stated by its excerpt (server and client);
   - an unrelated untrusted source can no longer relabel a no-match abstention.

   Synthetic fixtures only. **No general prompt-injection claim**: the instruction filter is
   a fixed pattern list.
4. **Adversarial security: verified as regression of existing R2 controls.** No new
   provider, no external AI, synthetic-only.
5. **Verification:** see the gates below. M8/M14: see the dedicated section.

## Targeted mutations (unit suites only; harness `docs/evidence/MYRA-L1-A7-mutation-harness.mjs`)

The first full run made 33 mutations: **24 detected, 9 survived**. The source was restored
byte for byte after each mutation, and the tree was clean afterwards. Tests were then added
for the four real gaps. A rerun of those four mutations detected all of them. Final count:
**28/33 detected**.

| Survivor | Disposition |
|---|---|
| C2 cited-source applicability | Shadowed on the route by the served-record check. **Killed** with a direct-evaluator test. |
| C7 record jurisdiction compare | Shadowed by C2. **Killed** with a jurisdiction-only mismatch test. |
| W8 signal keeps old binding | **Killed**: the new account can search before the stalled re-check answers. |
| W13 unknown sign-in not announced | **Killed** with a network-failure test. |
| C4 / C5 checksum vs content compare | Mutually redundant. The repository and registry tie the checksum to the content, so one cannot differ without the other. Not killed. |
| R3 1000-char claim bound | Shadowed by R1: the claim must be in an excerpt capped at 400 chars by default. Not killed. |
| R6 request jurisdiction to evaluator | Shadowed: retrieval already filters by jurisdiction, and the served-record check applies. Not killed. |
| W15 listener ignores message filter | Benign: any message only makes the page re-check (fail-closed). Not killed. |

Browser tests were not run per mutation.

## M8 / M14

Neither the repository (docs, evidence, history) nor the local notes define M8 or M14. I
cannot say which mutations they denote, so I make **no claim** about them. The local
mutation IDs above (A1…W15) are my own, not M8/M14. If M8/M14 come from an earlier
reviewer report, that report is needed to assess them. **BLOCKED for lack of a definition.**

## Gates on `6343e9d` (Node v26.13.0, Windows 11)

| Command | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | clean |
| `npx vitest run` | 0 | 53 files, **625 passed** |
| `npm run test:api` | 0 | 33 files, 391 passed |
| `npm run build` | 0 | built |
| `npm audit --audit-level=low` | 0 | 0 vulnerabilities |
| `npm run verify:secrets` / `test:secrets` | 0 / 0 | no leak patterns; 7/7 |
| `npm run check:publication` / `test:publication` | 0 / 0 | clean; 6/6 |
| `npm run check:publication:history` / `test:publication:history` | 0 / 0 | clean; 2/2 |
| `npm run test:coordinator` | 0 | 4/4 |
| `git fsck --full` | 0 | clean |
| `npm run test:e2e` (all specs, both projects) | 0 | **88 passed, 2 skipped** (bfcache tests run in `chromium` only, by design) |

Teardown after the browser run: no listener on 3001/5173, and 0 Playwright browser
processes. The temporary RED worktree and probe directories were removed; unrelated
worktrees were untouched.

## Limitations and observations

- **Intermittent environment stall:** 2 of 6 isolated bfcache-only runs timed out because
  the proxied API did not answer `/api/auth/csrf` within 60 s. This could not be
  reproduced in later runs, which passed in 3–6 s, or in the full suite. Cause not
  identified.
- When a same-browser tab sends a cross-tab message, Chromium **evicts** the cached page
  instead of restoring it. The second bfcache test therefore changes account by cookie
  injection.
- WIP commit `19c3e8a` contains `.probe-a7/out.txt`, which holds a session cookie value
  from an isolated, synthetic, already-expired E2E runtime. Commit 1 deletes it, but the
  history still contains it. The history publication scanner does not detect session
  cookies, and it passed. **This branch must not be published without an owner decision
  about that commit** (a history rewrite needs separate authorization).
- Browser idle/absolute expiry is not tested in a browser (see criterion 1).
- Bounds 10 s / 20 s are builder choices, not approved architecture decisions.

## WIP disposition

The WIP is reused, not discarded. One defect was corrected (commit 3). The branch remains
**unverified** pending independent Codex review and DeepSeek testing of the final commit.
No push, merge, deployment, owner runtime, real records, external AI or MYRA-L2 work was
done.
