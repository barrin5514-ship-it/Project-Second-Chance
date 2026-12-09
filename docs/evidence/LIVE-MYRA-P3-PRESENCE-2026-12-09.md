# Live Myra phase 3: introduction and presence, 2026-12-09

Recorded by the builder session (Claude) on branch `feature/live-myra-p3-presence-2026-12-09`, based on
`ce7dce9`. This is a builder record. It is not independent testing, not a review, not owner acceptance and
not merge approval. Nothing was pushed, merged or deployed. No Anam or other network call was made; no
live session was started; the owner's `.env` was not read.

## What was added

1. **First-visit Myra introduction** (`apps/web/src/onboarding/`). After sign-in or registration the person
   lands on `/dashboard` (and `/dashboard/live`). If the signed-in account has not yet chosen, the dashboard
   is replaced by an introduction page (not a modal, so there is nothing to trap focus in): a warm
   introduction in English and Spanish, "the live avatar is optional", the existing Anam disclosure
   (`live.disclosure`, `live.detailsSummary`, `live.detailsItems` and the Privacy Policy, Terms of Service
   and Data Processing Addendum links, all reused), and two choices: **Meet Myra** and **Skip for now and use
   the written guide**. Escape means skip. Neither choice is a consent: the page has no checkbox, ticks
   nothing, and says the real consent box and Start press are still required every time. Choosing records
   only the choice. "Meet Myra" opens the existing companion panel (expanded, consent unticked, Start
   disabled) and starts nothing.
2. **Persistence.** Per-account browser preference `psc.myra.intro.account.<account id>` holding `meet` or
   `skip` and nothing else. See "Persistence choice" below.
3. **Seeing it again.** The companion's expanded panel has a link "Show the Myra introduction again"
   (`/dashboard?welcome=1`), which shows the page even to an account that has chosen, and removes the
   query value after the next choice.
4. **Presence audit.** The shell's companion was already mounted on every route and hidden only on the
   landing page. A presence test now covers `/account`, `/cases`, `/legal`, `/myra`, `/dashboard` and every
   dashboard view (review, employment notice, action plan, court records, legal support, privacy, assistant,
   settings) and `/dashboard/live`: present, visible and exactly one. The introduction state is covered by
   the integration test. New rule: the **sign-in page** (`/account`) offers no live session while the
   server confirms nobody is signed in (it was previously shown there). It is never hidden while a call is
   open or an ended call left something to read, and a failed check does not hide it.
5. **Idle presence.** `apps/web/src/myra/myraIdle.css`: a slow 8 s "breathing" scale of at most 1.2 percent
   and a soft glow on Myra's still portrait while the live panel is idle, stopped or in error (also on the
   introduction portrait). CSS only, transform and opacity only, no layout change, no script timer.
   Declared only inside `(prefers-reduced-motion: no-preference)`, so reduced motion gets the still image.
   `myraPresence.ts` sets `data-psc-page-hidden` on the document element from a `visibilitychange` listener
   (event driven; no timer) and the stylesheet pauses the animation while it is set. When the live video is
   on, the live panel removes the still portrait (and its glow), so the idle animation ends.

## Persistence choice

Local, per-account browser preference, the same pattern as the dashboard navigation width
(`sidebarPreference.ts`) and the companion's text-only mode. There is no per-account server preference store
(searched `apps/server`; none exists) and the value is not a consent or a protected record, so a new server
table was not justified. Consequences, stated plainly: a different browser or device, or cleared site data,
shows the introduction once again (harmless); nothing about the introduction is known to the server.

Isolation: the key contains the account id from the server's `/api/auth/me` read, so another account on the
same browser has a different key and still meets Myra; signing out removes nothing that another account could
read; a signed-out visitor never gets or records an entry. The choice is written only for the account
confirmed again at the moment of choosing; if the signed-in account changed while the page was open, nothing
is written for either and the page is re-evaluated. If the answer cannot be had, the page does not block
(the dashboard shows) and nothing is written. Account deletion removes that account's entry (other accounts'
entries are left alone). Tests: `myraIntroPreference.test.ts`, `MyraIntroGate.test.tsx` ("the acknowledgement
belongs to one account"), `AccountDeletion.introForget.test.tsx`.

## Still image

Existing assets are in `apps/web/public/`: `myra-avatar.png` (the owner-selected still, already used by the
panel placeholder, the dashboard and the companion) and `myra-intro-poster.jpg`. No image was created,
downloaded or altered. A separate eyes-closed or alternate frame was not available, so the idle treatment is
breathing plus glow only (no blink overlay). If the owner wants a blink or a head movement, a second still
frame (eyes closed) is needed from the owner.

## Zero billable activity

Tests assert, for the introduction (render and both choices), the companion expanded, the idle panel and
following the replay link: no request to `/api/anam/session-token` or `/api/avatar/bootstrap`, no Anam SDK
client created, no `navigator.mediaDevices.getUserMedia` call. The only request made by the shell on the
sign-in page is the existing passive `GET /api/auth/me` (it carries the passive-activity header and does not
extend the sign-in).

## TDD record (honest)

Behaviour tests were written first with a stub, run to an assertion failure, then implemented, for:
the preference store (4 of 6 failed on assertions first), the introduction component (8 of 9), the gate
(14 of 17), the integration flow (4 of 5), the page-visibility marker (2 of 7 failed on assertions; a third failure was a bug in my own test, fixed), the sign-in presence rule
(3 of 5), the replay link, the page-hidden marker and the deletion clean-up (4 of 22).
Characterisation, not RED: the presence audit across routes already passed (the companion was already on
every route), and the idle stylesheet was written before its structural tests. The stylesheet tests were
checked by mutation (animation moved outside the media query; a live phase added to the selector): each
mutation failed the intended test, and the restored file passes.

## Existing tests changed deliberately (and why)

- `shell/AppShell.test.tsx`: the network double now answers `/api/auth/me` as a signed-in person and that
  person has already met Myra (these tests use `/account` as a signed-in page). The "starts minimised and
  never auto-starts ... or contacts the network" test used to assert that `fetch` was never called; it now
  asserts that every request is the passive `/api/auth/me` read and that bootstrap and token requests are
  zero, because the shell now makes that one read on the sign-in page.
- `dashboard/sidebarCollapse.test.tsx`: the signed-in test account has already met Myra (those tests are
  about the navigation width, not onboarding).
- `shell/demoNotice.test.tsx`: two tests waited for the loading placeholder's `<main>` or a control that
  appears before the page content; they now wait for the content they assert, because the introduction check
  adds one asynchronous step before the dashboard draws. Assertions on content are unchanged.

## Results

See the "Verification" section appended below (full-suite, type check and build results).

## Limits and not done

- No browser (Playwright) run was permitted; the 320 px layout, focus order and the animation were reasoned
  from the CSS and DOM and checked only in jsdom. They need a visual check by a person or the browser suite.
- jsdom does not apply the stylesheets: the idle animation is checked by structural assertions on the CSS
  text, and by DOM assertions that the animated element exists only in the idle, stopped and error phases.
- A signed-out visitor on `/cases`, `/legal` or the dashboard preview still sees the companion (only the
  landing and sign-in pages are covered by the rule). The live-session token route authorises the browser
  session (loopback bootstrap, Origin, CSRF) but this phase did not examine whether it also requires a
  signed-in account; if it should, that is a server rule for a separate story.
- The `welcome=1` replay link always goes to `/dashboard`, so replaying from another page leaves that page.
- Typecheck reports only the pre-existing missing `@axe-core/playwright` errors in
  `tests/e2e/accessibility.spec.ts`.

## Verification (appended 2026-12-09, builder run on commit `e0a6e14`, working tree otherwise clean)

| Check | Result |
| --- | --- |
| `npx vitest run --project web` (final run) | exit 0: 139 files, **2055 of 2055 passed** |
| `npx vitest run --project server --project server-native` | exit 0: 86 files, **1175 of 1175 passed** (no server changes in this branch) |
| `npm run typecheck` | exit 2 from 10 pre-existing errors, all in `tests/e2e/accessibility.spec.ts` (module `@axe-core/playwright` not installed in the shared `node_modules`); no error in any file touched here |
| `npm run build` | exit 0 |
| `npm run check:publication` | exit 0, no prohibited content |

An earlier full web run on the first implementation failed 12 tests in three files
(`sidebarCollapse.test.tsx`, `AppShell.test.tsx`, `demoNotice.test.tsx`); those are the deliberate test updates
listed above, each re-run and passing before the final full run. Other agents were running suites on the same
machine during these runs. The server and native-extraction projects have no changes in this branch and passed on a separate run. Playwright was not run, as instructed.
