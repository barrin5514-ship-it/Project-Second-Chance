# Live Myra Phase 1 - session reliability (2026-12-09)

Branch `feature/live-myra-p1-session-2026-12-09`, based on `ce7dce9`. Builder
verification only: this is not independent testing (Codex) or review (Claude),
and not owner approval. Synthetic data only. No live Anam or network provider
call was made; every test uses the existing mocked SDK or fetch. No push,
merge, deployment or billing change.

## Facts this work is built on

- Anam's Starter plan ends any conversation at 5 minutes (300 s), gives no
  "ending soon" signal and has no resume API. A dropped session is a new
  billable session.
- In saved-persona mode only `personaId` is sent to Anam, so the app's own timer
  is what ends the call.

## What changed

1. **Cap 150 s to 270 s (4:30), server is the single source of truth.**
   - Server: `ANAM_MAX_SESSION_SECONDS = 270` is both the default and the
     ceiling; floor 30; the env variable `ANAM_MAX_SESSION_SECONDS` may only
     lower it. The same config value feeds the usage ledger
     (`sessionCapSeconds`) and the token grant.
   - Token grant now returns `{ token, attemptId, maxSessionSeconds }`. The
     browser (`requestAnamToken`) reads it, bounds it to 30-270 and falls back to
     270 when absent or unusable.
2. **Warning at 4:00.** One polite notice (`role="status"`, `aria-live="polite"`,
   EN and ES) saying about 30 seconds remain, that the conversation ends by
   itself at 4:30 and that "Continue with Myra" carries on. The notice text is
   static, so a screen reader hears it once. The time left is shown in a separate
   `role="timer"` element (not announced as it changes); the old status line no
   longer carries a per-second countdown. The end at 4:30 uses the existing stop
   path (confirmed teardown, stop report, microphone released, call guard
   released) and sets a new "time limit" ending message. For a lowered server cap
   the warning lead is `min(30, floor(cap / 3))`.
3. **Continue with Myra (person-started).** After any ended conversation (time
   limit, quiet, hidden page or the person's End) a "Continue with Myra" button
   is offered, but not after something urgent and not while the call could not be
   confirmed closed. It starts nothing: the consent checkbox is still required
   and Start must be pressed. No auto-start, auto-reconnect or retry.
4. **Optional continuity note.** App-written, in memory only (React state/refs,
   never localStorage/sessionStorage/server). Contents: the page the person is on
   (from the address and the app's section list), whether the draft box is open,
   and how the last conversation ended. Optionally (checkbox, off by default) the
   person's last up-to-three own captions. The exact note is shown first (English,
   as Myra receives it); "Send this note to Myra" must be ticked; the copy says
   Anam receives it. It is sent once, through `client.sendUserMessage`, only after
   the new session reports `SESSION_READY`, in place of the scripted greeting
   (the note itself asks Myra to welcome the person back and say she is an AI
   guide). Dropped on: any urgent concern, sign-in change, page hide, 10 minutes,
   Cancel, a failed or ended new session. It never contains text the urgent
   detector matches (such lines are skipped; a note that would match is not built).
5. **Server restart rule.** The registry already freed the browser session's slot
   once an attempt was closed by a confirmed stop (`attempt-lifecycle` `stop`).
   What was missing, and added: an optional `restartCooldownMs` (production 3000)
   after a confirmed stop, so a double click cannot start twice. Unconfirmed
   stops still keep the slot (a running conversation holds it regardless of the
   token deadline); the ledger still applies to every start.
6. **Copy "2:30" to "4:30".** The live disclosure (EN/ES) now derives the clock
   from `DEFAULT_SESSION_SECONDS` via `formatClock`. The Settings page already
   shows the server-supplied cap.

## What the new per-start reservation means (owner decision needed)

The usage ledger reserves the full cap for every start, and refunds nothing for a
conversation ended early. **Allowances were not changed**: the defaults stay
`PSC_ANAM_DAILY_SECONDS` 900 and `PSC_ANAM_MONTHLY_SECONDS` 2700. Consequences of
270 s per start:

| Allowance | Starts that fit (270 s each) |
|---|---|
| daily 900 (default) | 3 starts per rolling 24 h (810 s reserved), was 6 at 150 s |
| daily 600 | 2 starts per rolling 24 h |
| monthly 2700 (default) | 10 starts per rolling 31 days, was 18 at 150 s |

Raising any allowance, or making the ledger charge actual time, needs owner
approval; neither was done. Each Continue is a new start and reserves another 270 s.

## RED / GREEN notes (honest)

- Server config: tests for default 270 / env lowering / ceiling written first;
  4 real assertion failures (received 150), then GREEN after the config change.
- Server routes: harness and new tests written first; RED was 3 genuine failures
  (grant lacked `maxSessionSeconds`; restart cooldown absent; key-list
  assertion), then GREEN. The other new route tests (409 while open, restart
  after confirmed stop, never freed without a confirmed stop, one token for two
  simultaneous starts, 429 when the ledger is exhausted) passed immediately: they
  characterise behaviour that already existed and are regression guards, not RED.
- Ledger 270 s test (2 starts at 600, 3 at 900): characterisation, passes at once
  (the ledger already reserves whatever cap it is given).
- Client grant test: file first imported a missing module (an import error is not
  RED); once `sessionLimit.ts` existed, the 2 grant tests failed on assertions
  (`maxSessionSeconds` undefined), then GREEN after `anamClient.ts` changed.
- `continuityNote` unit tests and module were written in one step (the module did
  not exist, so there was no valid RED). One real failure (a too-long note
  returned null) changed the design to drop the oldest shared words first.
- Panel tests (`AnamMyraPanel.sessionLimit.test.tsx`): 22 tests written first
  against the old panel: 16 failed (warning absent, no Continue, no timer
  element...), 6 passed (negative paths such as "no auto-restart" that were
  already true). Some failures were role lookups against not-yet-existing i18n
  keys; they fail for the missing behaviour and are accepted as RED. GREEN after
  the panel, hook, component and strings were added (22 of 22).
- Mutation check: removing the explicit `discardContinuity()` call from the
  sign-in handler did NOT fail the two sign-in tests, because the phase change
  also drops the note (belt and braces). The explicit call is kept; the tests
  prove the outcome (nothing is shown or sent), not that specific call.

## Existing tests changed, and why

| File | Change | Why |
|---|---|---|
| `apps/server/src/anam/anamGateway.test.ts` | default expectation 150 to 270; clamp test now uses 400 and expects 270; new test that env 180 lowers it, 5 floors to 30, junk gives 270; the env-file test's `ANAM_MAX_SESSION_SECONDS=180` now expects 180 (was 150) | the cap moved from 150 to 270 and env may lower it |
| `apps/server/src/anam/anamRoutes.test.ts` | harness gained `capSeconds` (default 150 for the ledger-mechanics tests that hard-code 150), `restartCooldownMs` (3000) and `maxSessionSeconds`; first test passes `capSeconds: 270` and its key list now includes `maxSessionSeconds` | the grant shape changed; the ledger-mechanics tests do not depend on the cap value |
| `apps/web/src/myra/AnamMyraPanel.test.tsx` | "ends the live session at the 150-second cap" now 270: 9 x 29 s + 10 s | cap moved |
| `apps/web/src/myra/AnamMyraPanel.safety.test.tsx` | "every end of a call points to the text guide > after the time limit": loop up to 8 steps of 40 s (was 4) | with typing each step, 160 s no longer reaches the limit; the assertion itself is unchanged |
| `apps/web/src/myra/liveDisclosure.test.ts` | "2:30" to "4:30" (EN and ES) | copy follows the limit |
| `apps/web/src/dashboard/sidebar.mockup.test.tsx` | fixture `sessionCapSeconds` 270 and expectation "counts as 4:30" | the server supplies the cap; fixture matches the new value |

No assertion was weakened to obtain GREEN; no test was deleted.

## Files

Server: `anam/anamConfig.ts`, `app.ts`, `main.ts`, `avatar/attemptRegistry.ts`
and their tests. Web: `myra/sessionLimit.ts` (new), `myra/continuityNote.ts`
(new), `myra/useContinuity.ts` (new), `myra/ContinueWithMyra.tsx` (new),
`myra/anamClient.ts`, `myra/AnamMyraPanel.tsx` (localised: timer, limit and
Continue wiring), `myra/anamTheme.css`, `i18n/messages/en.ts`, `es.ts`, plus the
new test files `anamClient.grant.test.ts`, `continuityNote.test.ts`,
`AnamMyraPanel.sessionLimit.test.tsx`.

## Limitations and open items

- If the browser's `stop` report never reaches the server (network failure), the
  server keeps that browser session's slot, so Continue answers a generic
  "did not start" until the page is reloaded (the old behaviour; the client does
  not retry the stop report). Deliberately not loosened: an unconfirmed stop must
  not free the slot.
- The 3-second cooldown answers 409 (the same generic response); the person sees
  the generic "did not start" message if they press Start within 3 s of a stop.
- The note goes to Anam as a user message, so it appears as a caption echo ("You:
  App note...") in the transcript; it is marked handled so it cannot trigger a
  page offer.
- Historical planning and evidence documents that mention 150 s (for example
  `docs/process/API-CONTRACT-ANAM-USAGE-2026-12-07.md`) were not rewritten
  (append-only evidence). The usage API field `sessionCapSeconds` now reports 270.
- `npm run typecheck` reports 10 errors, all in `tests/e2e/accessibility.spec.ts`
  (module `@axe-core/playwright` missing from the shared node_modules junction).
  These are not from this work; no other typecheck errors.
- Playwright/e2e was not run (the lead runs it). No live provider session was
  started, so the real 4:30 behaviour against Anam, and Anam's actual response to
  the note, are unverified.

## Verification

Run on the committed tree (vitest 4.1.12, Node 26.13.0, Windows):

| Command | Result |
|---|---|
| `npx vitest run` (full unit suite) | exit 0: 220 files passed, 3202 tests passed, 0 failed |
| `npm run typecheck` | exit 2: 10 lines of errors, all in `tests/e2e/accessibility.spec.ts` (`@axe-core/playwright` not resolvable in the shared node_modules junction); none in changed files |
| `npm run build` (vite build) | exit 0 (existing large-chunk warning only) |
| `npm run check:publication` | exit 0: no prohibited content found |

A first full run (before the last fix) had 1 failed file of 220 (3194 tests
passed): `apps/web/src/avatar/startFlow.integration.test.ts` could not load
because `app.ts` imported the cap constant from `anamConfig.ts`, which pulls
Node-only config into that jsdom test. The constant moved to a leaf module
`anam/anamLimits.ts`; the re-run above is green. Before that, a focused web run
found the safety test "after the time limit" failing (it assumed 150 s); updated
as listed above.

Commits on this branch: `5f9c195` (server), `af7bd84` (client), then the leaf-module
fix and this evidence document.
