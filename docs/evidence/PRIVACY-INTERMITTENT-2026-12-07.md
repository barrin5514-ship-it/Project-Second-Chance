# Intermittent cross-account browser test — investigation and isolation review

**Date:** 2026-12-07
**Worktree:** `feature/backend-save-resume-2026-12-07` at `fab378d`
**Author:** DeepSeek (builder). Independent verification has **not** happened.
**Status:** investigation complete enough to state a boundary; root cause **not established** for the
intermittent environment failures. One separate product privacy defect was found and corrected.
**This is not a privacy clearance, a security certification or a merge approval.**

The browser test and the legal-page privacy code are unchanged between the evidence commit `d074656`
and `fab378d`; `git diff --stat d074656..fab378d -- tests/e2e/legal.spec.ts apps/web/src/legal
apps/web/src/auth apps/server/src/auth apps/server/src/legal` produced no output (exit 0). The saved
evidence below therefore describes the same test and legal flow that are in this worktree.

---

## 1. Plain answer

The failure is **not evidence that one account saw another account's data**. It is two different
**setup failures before the cross-account assertion is reached**:

1. **2 of 60 repeats:** the browser did not restore the page from the back/forward cache. The test's
   `__restored` probe stayed `null` and the test failed at `restoredSnapshot` (the precondition), not at
   `expectCleared` (the privacy assertion). A normal reload is privacy-safe by construction, but the
   bfcache scenario was not exercised in those two runs.
2. **5 of 60 repeats:** the freshly launched browser sent `/api/auth/csrf` and `/api/auth/me`, the API
   answered in 1–4 ms, and the browser still received no response before its own 10 s request budget
   expired. The account page rendered “Account service unavailable”; the test never reached the
   cross-account assertion. The 10 s is the product client's budget (`ACCOUNT_REQUEST_BUDGET_MS`), not a
   server timeout.

In the other **53 repeats the whole cross-account assertion passed**, including the restored-page
snapshot, the cleared state and the final `/api/auth/me` check naming account B. **No run showed A's
data to B.**

The intermittent failure itself is **not fixed**. I could not reproduce it in this sandbox (browser and
Vitest are blocked); no code change below claims to fix it. What changed is a separate, real product
defect in account switching found during the review (section 5).

---

## 2. Method and what this environment could verify

### 2.1 BMAD workflow

I invoked the project's `bmad-build` entry point exactly once, as its `SKILL.md` requires:

```text
uv run --no-cache "<project-root>/_bmad/scripts/render_skill.py" \
  --project-root "<project-root>" --skill "<project-root>/.agents/skills/bmad-build"
```

Result: **exit 1**, `HALT: corrupt existing generation ...` — permission denied on
`_bmad/render/bmad-build/.../manifest.json`. The existing render cache directory is ACL-locked; it could
not be read or renamed. The skill says to halt on a render failure, so **I did not use the rendered
workflow**. I did not run any workflow source directly.

Files read for the workflow:

- `.agents/skills/bmad-build/SKILL.md`
- `.agents/skills/bmad-build/customize.toml`
- `docs/process/BMAD_STABLE_TDD.md`
- `AGENTS.md` (workspace instructions)
- `docs/product/BMAD_Architecture_Spine.md` (AD-06, AD-09 references)
- `docs/product/Project_Second_Chance_PRD.md` (FR-02/FR-05, NFR-02 references)
- `docs/planning/RISK_REGISTER.md` (R05, R11 references)

I followed the project's documented TDD sequence manually: test first, then the smallest correction.
Because the sandbox cannot run the test runner, the RED/GREEN evidence is **missing and is reported as
missing**, not reconstructed.

### 2.2 Sandbox limits

This worktree's sandbox blocks named pipes. Chromium needs a Mojo named pipe and Playwright launches it
with `--remote-debugging-pipe`. Vitest/Vite need the esbuild service pipe. Attempts and exact results:

| Attempt | Result | Exit |
| --- | --- | --- |
| `npx playwright test -c playwright.diag.config.ts` (temporary diagnostic config, ports 5273/3101) | `Error: spawn EPERM` | 1 |
| `node -e "require('@playwright/test').chromium.launch()..."` | `browserType.launch: spawn EPERM` (`--remote-debugging-pipe`) | 2 |
| Direct `chromium.exe --headless=new` | `mojo ... platform_channel.cc: Check failed: Access is denied (0x5)`; crashpad `OpenProcess: Access is denied` | 1 / `-36863` |
| `npx vitest run apps/web/src/cases/CasesPage.test.tsx --reporter=dot` | failed loading `vitest.config.ts`: `spawn EPERM` in esbuild's service start | 1 |
| `npx tsc --noEmit -p tsconfig.json` | passed | **0** |

So: **no fresh browser reproduction and no browser/Vitest test execution in this session.** The
analysis below uses the owner-approved, read-only saved evidence plus the current source and the
typecheck. Claude/Codex must run the browser and Vitest commands in section 6.2.

---

## 3. Saved evidence: what actually failed

Evidence folder: the read-only `../evidence-privacy/` directory **outside the repository** (relative to
the repository root). It is not modified.

### 3.1 Full run on `d074656`

`final-d074656-e2e.log`:

- The log reports `113 passed`, `1 failed`, `4 skipped` (the saved log does not record the process exit
  code).
- The only failure is `tests/e2e/legal.spec.ts:531`, “a page restored after the browser changed to
  another account shows nothing from the earlier account”.
- Error: `expect(received).not.toBeNull()` — `Received: null` at `restoredSnapshot`
  (`tests/e2e/legal.spec.ts:500-505`). The privacy assertions after it (`expectCleared`, the B
  `/api/auth/me` check) never ran.

### 3.2 60 repeats with temporary logging

`bfstall-e2e.log`: `53 passed`, `7 failed`, one worker. The failures split cleanly:

| Repeats | Duration | Where it stopped | Meaning |
| --- | --- | --- | --- |
| 1, 2 | 9.9 s, 8.4 s | `restoredSnapshot` — `__restored` was `null` | No persisted `pageshow`; bfcache was not used |
| 11, 21, 31, 45, 58 | 30.1–30.4 s | Account page never became fillable | The two `/api/auth/*` requests had no reply for the client's 10 s budget |

The two null cases are the same failure as the `d074656` full run. The five 30 s cases are the stall.

### 3.3 Instrumenting the stall at each boundary

The temporary logging named three boundaries: Vite incoming/proxy (`DIAG web`, `DIAG proxy`), Express
(`DIAG api`), and the browser trace. All timestamps below are from `bfstall-e2e.log` unless named
otherwise.

**Sample A — Vite answered promptly, the browser still got nothing (repeat 11).**

- Browser trace `fail-stall/r10/1-trace.network`: `GET /api/auth/csrf` and `GET /api/auth/me` both
  start at `11:35:21.941`/`.942`, both have `status: -1` and `time: 10000` ms. Chromium never recorded a
  response status. This is the browser's own abort, not a Playwright timeout.
- Server log: `api in` at `...321950`/`...321953`, `api out ... 200/401 finished=true` after **1–3 ms**,
  `proxy answered` at `...321961`/`...321963`. Vite's side had a complete answer ~18 ms after the
  request. It did not reach Chromium.
- The account page then rendered its load error; Playwright waited for `#create-email` until the 30 s
  test timeout (`fail-stall/r10/1-trace.trace`, and the screenshot in
  `fail-bfcache-repeat8/attachments/...`).

**Sample B — Vite itself held the answer for 10 s, and the second request waited too (repeats 21, 31,
45, 58).**

- Repeat 21: `api out GET /api/auth/csrf 200 finished=true 2ms` at `...415731`; `proxy answered
  /api/auth/csrf 200` at `...425741` — **10,010 ms later**. The second request was only delivered to
  Express at `...425746` (`api in GET /api/auth/me`), after the first was answered.
- Repeat 31: `/api/auth/me` answered at `...508180`; `/api/auth/csrf` answered at `...518179` —
  **10,001 ms later**; the next request arrived 21.6 s later, after the test timeout.
- Repeat 45: `api out csrf` `...643547`, `proxy answered csrf` `...653552` — **10,005 ms**.
- The next test repeat starts only after the 30.4 s failure, so this is not cross-test interference.

**What this proves**

- Express and authentication logic are **not** the stall: they received the requests and produced the
  correct `200`/`401` in 1–4 ms with `finished=true`.
- The browser was **not** frozen: it rendered the account-error UI and its own 10 s abort ran. It
  sent both requests.
- The missing step is the reply on the **Vite → Chromium** side. In sample A Vite had already written
  the reply; in sample B Vite also failed to process the API reply and the next upstream request for
  ~10 s. The common boundary is the Vite dev-server process / its proxy-to-browser path, not the API
  or the privacy code.
- The exact 10 s is the client's `ACCOUNT_REQUEST_BUDGET_MS = 10_000` (`accountClient.ts:22,40-59`).
  It is the abort that ends the wait, not a server timeout.

**Ruled out or not supported**

- **Express reply path:** ruled out by `api out ... finished=true 1–4 ms`.
- **Authentication/session checks:** ruled out; the responses were the expected `401` for signed-out
  `/me`, `200` for `/csrf`, and `200` for signed-in `/me` in passing requests.
- **CSRF/session rotation:** not the cause of the stall; the final `/me` check names B in every passing
  repeat, and `auth.routes.test.ts:293`/`:496` cover rotation.
- **IPv4/IPv6 resolution:** the whole path is `127.0.0.1` (Vite host `127.0.0.1`, proxy target
  `127.0.0.1`; the checked-in config uses 3001 and the moved-port evidence run used 3101; trace
  `serverIPAddress: 127.0.0.1`).
- **CORS:** Vite sets `cors: false` (`vite.config.ts:19`) and the API has no CORS middleware
  (`app.ts:163`). The requests are same-origin.
- **Upstream keep-alive reuse:** Vite 6.4.6's bundled `http-proxy` sets `agent = options.agent ||
  false` and `Connection: close` when no agent is configured (inspected in the installed
  `node_modules/vite/dist/node/chunks/dep-Cohbwjf9.js` around line 33381). The browser trace also shows
  `connection: close` on `/api/auth/csrf`. Each API request uses a fresh upstream connection, so a
  stale keep-alive socket is not the explanation for the stall.
- **Playwright retry/skip:** `retries: 0`, `forbidOnly: true`, one worker
  (`playwright.config.ts:20-24`). The failures are real, not retried away.

**What remains unknown**

Why the reply is not delivered. The two sub-modes are compatible with either (a) a transient pause of
the Vite process (event loop / GC / host resource starvation) with the browser's 10 s abort happening
while it is paused, or (b) a Chromium network-service / Windows loopback / endpoint-security hold that
also back-pressures Vite's writes. The saved run has no CPU, memory, process-pause, TCP-state or
Windows-filter telemetry, and the sandbox cannot reproduce it, so **the root cause is not established**.
The machine was reported as low on free memory with other agents running tests; that is a plausible
contributing condition, not proof. A change that merely makes this rarer (for example a proxy timeout
or keep-alive tweak) would not be a fix and is not made here.

### 3.4 The bfcache miss

`fail-bfcache-d074656/error-context.md` and `fail-bfcache-d074656/t/test.trace`:

- `Go back` completed in 27 ms; the probe then polled for 3 s and never saw `__restored`.
- The test's init script sets `__restored` only inside `pageshow` when `event.persisted === true`
  (`tests/e2e/legal.spec.ts:483-498`). `null` therefore proves that **no persisted `pageshow` reached
  the page**. It does not prove what was on screen, because the failure screenshot saved with that run
  is from account B's helper context, not the restored page (the main context's trace chunk is empty).
- A normal reload would fire `pageshow` with `persisted === false`; a fresh `LegalPage` has no result
  and no query. A bfcache restore with the current code clears synchronously on `pagehide` and withholds
  on `pageshow`. Both paths are privacy-safe; only the restore path is the test's target.
- Why Chromium missed the cache is **not established**. The page has a Vite HMR WebSocket, may have had
  in-flight session checks, and the host was under memory pressure. The saved traces do not contain
  `PerformanceNavigationTiming.notRestoredReasons` or CDP `Page.lifecycleEvent` data. The test fails
  closed: a bfcache miss makes it fail rather than pass without exercising the assertion.
- The harness conflates “the browser reloaded” with “the privacy assertion failed”. It should record
  `pagehide.persisted` and fail with a distinct setup message; it must still **fail**, never skip or
  retry. That diagnostic change was not made here because it would not alter the result and could not be
  verified in this sandbox.

---

## 4. Account-isolation review

Scope: the legal flow and account switching generally, as requested. File:line references are to this
worktree at `fab378d` plus the changes in section 5.

### 4.1 Authentication, session rotation and cookies

- Login uses Passport's `req.login`, which regenerates the session id (fixation guard), then records
  the absolute lifetime, issues a fresh CSRF token and saves before replying: `auth.ts:403-421`.
  Covered by `auth.routes.test.ts:293` (“regenerates the session id on login and rejects the pre-login
  cookie”) and `:496` (CSRF rotation).
- Logout calls `req.logout`, destroys the stored session and clears the cookie: `auth.ts:437-466`.
  Revoked/expired/disabled sessions are rejected: `auth.ts:290-306`, `:238-257`; tests
  `auth.routes.test.ts:327-416`, `:783`.
- The session cookie is `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Secure` on loopback
  (`auth.ts:157-163`); the cookie-flag test is `auth.routes.test.ts:708`.
- Passwords are Argon2id through `@node-rs/argon2` (`password.ts:1,43-58`), not hand-rolled.
- `/api/auth/me` returns a one-way session label (`X-PSC-Session-Ref`) and never the session id:
  `auth.ts:283-288`, `:426-435`; `legalSessionProvenance.test.ts:79-144`.

### 4.2 Cache-Control on authenticated responses

- All `/api/auth/*` responses pass through `noStore`: `auth.ts:87-90`, mounted at `:343`.
- Legal retrieval sets `no-store` before every check and again on the result: `legalRoutes.ts:43-46`,
  `:246-247`, `:270`, `:319`, `:325`; authoritative route: `authoritativeRoutes.ts:39-40`, `:103`.
- Private case and document routes: `privateRoutes.ts:234-237` (all `/api/cases`), plus `:400`;
  extraction: `extractionRoutes.ts:256-260`; saved resources: `savedResourcesRoutes.ts:21`;
  progress: `progressRoutes.ts:85`; drafts: `employmentDraftRoutes.ts:95`; account:
  `accountRoutes.ts:38-39`; Myra: `myraRoutes.ts:27-28`; generic 404/error: `app.ts:424-461`.
- There is no server-rendered authenticated page. `apps/web/index.html` is a static shell with no user
  data; user data is fetched from the no-store API into memory. The bfcache can therefore retain the
  in-memory page, which is exactly what the shell guard in section 5 handles.

### 4.3 Session-reference headers on writes

- `requireSessionReference` compares the page's `X-PSC-Session-Ref` with the current sign-in and
  returns `409 account-changed` before reading a body: `auth/sessionBinding.ts:1-22`.
- Applied to saved-resource POST/DELETE (`savedResourcesRoutes.ts:110,113`), progress PUT
  (`progressRoutes.ts:120`) and employment-draft PUT/DELETE/approval (`employmentDraftRoutes.ts:135,138`).
  Tests cover delayed writes after a re-login: `progressRoutes.test.ts:373`,
  `savedResourcesRoutes.test.ts:367`, `employmentDraftRoutes.test.ts:399`.
- Private case mutations (`privateRoutes.ts:250-292`, upload/delete below) do **not** require that
  header; they rely on authenticated ownership plus the session-bound CSRF token. The CSRF token is
  rotated on login (`auth.ts:413`), so a page prepared under A cannot satisfy B's session. This is a
  defense-in-depth gap, not a demonstrated cross-account write; it remains an open review item.
- Legal retrieval is a read, but the client refuses a result whose response label is not the session
  it checked: `legalClient.ts:363-371`.

### 4.4 In-flight responses after an account change (legal flow)

- `LegalPage` holds the session that any result belongs to (`boundSession`, `bindingVersion`,
  `requestSequence`, `controller`): `LegalPage.tsx:62-67`.
- A retrieval checks `/me` before, sends CSRF, checks the response's session label and checks `/me`
  after; any mismatch is `409 account-changed`: `legalClient.ts:321-371`.
- The page aborts the previous request and ignores a stale response (`requestSequence`/`signal`):
  `LegalPage.tsx:224-278`.
- On `pagehide` it clears the result and phrase synchronously (`flushSync`) so the frozen DOM has
  neither: `LegalPage.tsx:164-172`. On `pageshow` it withholds the result until a fresh `/me` confirms
  the session: `:153-156`, `:189-194`. Focus, visibility and a 30 s interval also re-check: `:181-197`.
- Unit coverage: `LegalPage.identity.test.tsx:203-219`, `LegalPage.a7.test.tsx:293-299`.

### 4.5 Account switching generally — defect found

The legal page is hardened, but the shell was not. `CasesPage` loads once and has no `pagehide`,
`pageshow`, focus or session-change handling (`CasesPage.tsx:115-149`; no such listeners anywhere in
the file). `AccountPage` and `DashboardApp` likewise hold account data with no restore guard
(`AccountPage.tsx:113-157`; `DashboardApp.tsx` holds review/progress/draft state). On a bfcache restore
after another account replaced the cookie, the frozen DOM/React state of A would be shown to B. This is
a real cross-account display defect for private case metadata, the account email and dashboard data,
even though the server would reject A's later API calls.

The shell fix (section 5) hides the frozen document on `pagehide`, then remounts the page and the Myra
companion on a persisted `pageshow` **and** on any cross-tab `session-change` signal. Remounting discards
the old tree, so the fresh page loads under the current cookie. `LegalPage` keeps its own stronger
synchronous clear; the two protections compose.

### 4.6 Residual isolation risks (not claimed fixed)

- **External cookie replacement with no signal and no bfcache:** if another browser/profile replaces
  the cookie while a tab stays live, only a page with its own re-check notices. Legal has focus,
  visibility and a 30 s interval; cases/account/dashboard do not poll. A result fetched under A can stay
  displayed until the next request or the shell signal. The shell guard does not cover this.
- **Private case writes without `X-PSC-Session-Ref`:** see 4.3. Session-bound CSRF is the current
  control; explicit reference checking would be stronger.
- **The companion:** the new key remounts it on restore/session change. Its own session-change handler
  already stops a live session (`AnamMyraPanel.tsx:282-287`); the remount also discards its transcript.
- **No full security assessment:** this review covers the named flows, not every route, browser, OS or
  threat model.

---

## 5. Changes made

The failing test was written **first** (`apps/web/src/shell/AppShell.test.tsx:196`, “hides a frozen page
and remounts it when the browser restores it from bfcache”). Before the correction it fails at
`expect(document.body).toHaveAttribute('data-session-suspended', 'true')`; that RED run could **not** be
executed here (section 2.2). This is not valid RED/GREEN evidence; it is an unrun test and is reported as
such.

| File | Change | Reason |
| --- | --- | --- |
| `apps/web/src/shell/AppShell.tsx:116-150` | On `pagehide`, mark the document suspended. On persisted `pageshow` and on `subscribeSessionChange`, hide, then `flushSync` bump a `restoreEpoch` that keys the page slot and companion, reset `companionActive`/`dockSlot`, and unhide. | Throw away frozen A-account DOM/React state before it can be painted under B's cookie; cover all authenticated pages in one place. |
| `apps/web/src/shell/AppShell.tsx:226,233` | Key the page slot and `MyraCompanionHost` with `restoreEpoch`. | Force a real unmount/remount, not a prop update. |
| `apps/web/src/styles.css:15-23` | `body[data-session-suspended="true"] #root { visibility: hidden; }` | The frozen frame must not be painted while the remount is happening; `visibility` also removes it from the accessibility tree. |
| `apps/web/src/shell/AppShell.test.tsx:196-220` | New shell test: `pagehide` must set the suspend marker; persisted `pageshow` must produce a new page DOM node and clear the marker. | Failing test for the defect, written before the fix. |

No change was made to `tests/e2e/legal.spec.ts`, its assertions, `LegalPage`, `legalClient`,
`auth.ts`, the session store or the API. The privacy assertion was not weakened, skipped, retried or
lengthened. The fix does not make the intermittent stall or the bfcache miss rarer; it is independent.

Trade-off: a bfcache-restored page is remounted, so in-page state (a search result, an open case, a form
draft) is discarded. That is deliberate for a document restored under a possibly different account.
A same-account restore re-fetches, which is a small cost.

---

## 6. Tests, commands and exit codes

### 6.1 Run in this session

| Command | Result | Exit |
| --- | --- | --- |
| `npx tsc --noEmit -p tsconfig.json` (after the changes, run twice) | no output; typecheck passed | **0** |
| `git diff --stat d074656..fab378d -- tests/e2e/legal.spec.ts apps/web/src/legal apps/web/src/auth apps/server/src/auth apps/server/src/legal` | empty; legal test/flow unchanged | **0** |
| `uv run --no-cache "<project-root>/_bmad/scripts/render_skill.py" ...` | `HALT: corrupt existing generation ... manifest.json Permission denied` | **1** |
| `npx playwright test -c playwright.diag.config.ts` (temporary, ports 5273/3101) | `Error: spawn EPERM` before any test | **1** |
| `node -e "chromium.launch()..."` | `browserType.launch: spawn EPERM` (`--remote-debugging-pipe`) | **2** |
| Direct `chromium.exe --headless=new ...` | Mojo `platform_channel` access denied; crashpad `OpenProcess` denied | **1** |
| `npx vitest run apps/web/src/cases/CasesPage.test.tsx --reporter=dot` | Vite config load: `spawn EPERM` (esbuild service) | **1** |
| `npm run check:publication` | `spawnSync git EPERM` inside the scanner — the sandbox blocks the child process, so the scan did not run (not a content finding) | **1** |
| `npm run test:publication` | Node test runner child: `spawn EPERM` | **1** |
| Manual application of the scanner's content rules to this report | no matches | **0** |

Temporary diagnostic files (`playwright.diag.config.ts`, `vite.diag.config.ts`,
`tests/e2e/__diag-privacy.spec.ts`, `test-results/diag-*`) were removed after the attempts. No process
or file belonging to the owner's 5173/3001 review app was touched. No listener was left on 5273/3101.

### 6.2 Commands for Claude / an unrestricted runner

Run the new unit test first (this is the RED/GREEN check for the correction):

```text
npx vitest run apps/web/src/shell/AppShell.test.tsx --reporter=dot
```

Expected: pass. To confirm the test is real, temporarily revert the `AppShell.tsx` change and re-run; it
must fail at the `data-session-suspended` assertion. Restore the change.

Run the typecheck and the single legal browser test. Because the owner's review app owns 5173/3001,
move the run to 5273/3101 first:

1. Temporarily set `BASE = 'http://127.0.0.1:5273'` in `tests/e2e/legal.spec.ts`.
2. Temporarily set `server.port = 5273` and the proxy target to `http://127.0.0.1:3101` in
   `vite.config.ts`.
3. Temporarily set `baseURL` to `http://127.0.0.1:5273`, the two webServer URLs to 5273/3101 and
   `PORT: '3101'` in `playwright.config.ts`.
4. Run, one worker, a few repeats:

```text
npx playwright test tests/e2e/legal.spec.ts --project=chromium -g "changed to another account" --workers=1 --repeat-each=5
```

5. Restore the three files (or use a temporary copy). Do not commit the port changes.

For the next stall investigation, add `PerformanceNavigationTiming.notRestoredReasons`, CDP
`Network.*`/`Page.lifecycleEvent`, and host CPU/memory/process telemetry; run on a quiet machine and
compare a direct API request (3101) with the proxied one (5273). A direct-API pass with a proxied
stall would localize the problem to Vite/Chromium rather than Express.

---

## 7. Remaining unknowns and next steps

1. **Stall root cause:** unknown between a transient Vite-process pause and a Chromium/Windows loopback
   hold. No fix claimed. The API, auth, session rotation and privacy logic are not implicated.
2. **Bfcache miss:** unknown; capture `pagehide.persisted` and `notRestoredReasons` on the next run.
   The test must keep failing closed; do not skip, retry or lengthen the privacy assertion.
3. **Harness diagnostic:** record `pagehide.persisted` before creating account B and fail with a
   distinct “bfcache not used” setup message. Still a failure, but an honest one.
4. **Independent verification:** Codex must run the new `AppShell` test and the single browser test in a
   clean isolated workspace; Claude must review the shell guard and this report. Builder evidence is not
   independent verification.
5. **Residual isolation items:** private case writes without `X-PSC-Session-Ref`; external cookie
   replacement on a live page with no signal/poll; full cross-browser and screen-reader review.
6. **Publication:** run `npm run check:publication` and `npm run test:publication` before staging this
   document. Do not push, merge or declare privacy clearance.

No privacy clearance is declared. 53/60 passing runs and the negative evidence do **not** close the
intermittent failure, the unverified shell fix, or any production-readiness gate.

---

## Addendum — 2026-12-07, Claude (coordinator). The text above is DeepSeek's and is unchanged.

**DeepSeek's shell test, run where Vitest works:** with `AppShell.tsx` as at `fab378d` it failed (1 failed,
20 passed); with the correction, 21 passed.

**Problem found in the correction as first written.** It also remounted the page on every session-change message,
including the ones the same tab sends when it signs in, signs out or deletes the account, which would wipe those
confirmations. It also remounted the legal page, which has its own browser-verified restore handling.

**Narrowed (three new tests failed first, then passed):**
- A restored page is remounted, except the legal page; the Myra companion is always remounted on restore.
- A change announced by **another** tab reloads only the account, cases and live-document pages, which have no check
  of their own. This tab's own announcements are ignored (`sessionSignal.ts` now marks each document's messages
  with a random value that identifies no person).

**Results:** shell, legal and account unit tests 190 passed; typecheck exit 0; all browser tests on moved ports
**114 passed, 4 skipped, 0 failed**, including the cross-account restore test once on this run.

**Unchanged:** the intermittent stall and cache miss have no established cause and no fix. One passing run does not
show they are gone. No privacy clearance. Independent verification is still pending.

## Addendum 2 — 2026-12-07, Claude: reproduced, and the stall narrowed

- **Repeated the cross-account test 30 times** (committed code `d7f70fe`, no temporary logging): **24 passed,
  6 failed**, all six the same stall; no cache-miss failures this time. So DeepSeek's logging did not cause it.
- In all six traces it is the **first page of a freshly launched test browser**: `/api/auth/csrf` and
  `/api/auth/me` get no answer for 10 s and the page shows the service-unavailable state. The run never reaches
  signing in, so no cross-account assertion is evaluated.
- Fresh-browser experiment (temporary spec, removed afterwards): full Chromium, as this test launches it, stalled
  **1 of 25**; the default headless shell **0 of 25**. Too few to say the browser build matters.
- Chromium network log of the stalled visit: both requests were written to already-open loopback connections
  within 9 ms; **no bytes arrived for 10,062 ms**; the replies then arrived and the page's own 10 s limit cancelled
  the requests. With DeepSeek's timings (API replied in 1–4 ms), the delay is in delivery between the local dev
  server (Vite proxy) and the browser.

**Still not established:** why delivery is held (dev-server process or Windows loopback filtering are the open
candidates). Not fixed. No run showed one account's data to another; that is not privacy clearance, because failed
runs did not reach the assertion. A person who hits this sees "service unavailable" and can reload.

## Addendum 2026-12-07 (Claude): Codex findings F09 and F10 on `dc3b8fb`

Codex returned CHANGES_REQUIRED on `dc3b8fb`. The earlier statements in this file are unchanged and are
incomplete in this respect: two kinds of state still survived an account change.

- **F09 (HIGH):** another tab's account change did not reload the dashboard, so typed manual details and
  corrections stayed on screen. The Myra page also kept its cases and messages while its own check ran.
  Change: the shell now reloads `dashboard` and `myra` pages for another tab's change. A reloaded dashboard
  takes its view from the address bar, not from the route that first mounted it.
- **F10 (HIGH):** the persistent voice control kept typed words, the last heard phrase, text available to
  "repeat", listening and read-aloud. Change: it clears and stops all of these on any session change. The live
  Anam panel keeps its own teardown, unchanged.

TDD record: five tests were seen failing before the change (two shell reload cases, two voice cases, and the
view-preservation case). The view-preservation case first failed for a wrong link name in the test; it was
shown to fail for the intended reason by restoring the unfixed route file temporarily, after implementation.

Not closed: same-tab residuals listed earlier, the intermittent browser stall (cause not established) and any
privacy clearance.
