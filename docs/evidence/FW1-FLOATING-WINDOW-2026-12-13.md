# FW-1 — compact FaceTime-style floating call window

**Story:** `docs/stories/MYRA-FLOATING-WINDOW-2026-12-13.md`
**Owner directive:** 2026-12-13, W1–W10 approved and W11 added.
**Branch:** `feature/fw1-floating-window`
**Status:** implementation complete for W1–W11 as described below. Browser layout
numbers and the production build could not be executed in this sandbox; see
“Verification limits”. Independent verification is still required.

No Anam or other provider was called. Every automated test uses a local SDK
double or (for the attempted browser harness) an untracked local stand-in.

## What changed

- `MyraCompanionHost.tsx` now draws the live call as a fixed bottom-right
  window: a 32 px header with a green dot, “Myra · Live”, Minimise and
  Expand/Collapse; a 320 px compact width (480 px expanded); a pill state;
  pointer dragging and keyboard corner movement; the session’s corner; and the
  existing panel is never unmounted.
- `AnamMyraPanel.tsx` keeps all start/stop/teardown, timer, token, sign-in and
  SDK event logic unchanged. Its live **render** is a compact window with a
  fixed 180 px video row, one-line caption overlay, 48 px control bar
  (microphone, End call, Tour, Conversation), attached Conversation and Tour
  popovers, a focus-trapped confirmation popover and notices above the window.
  The dashboard pre-call card (W11) is rendered in the same panel.
- `myraCompanion.css` holds the call window, pill, popover, pre-call card and
  reduced-motion styles. The old 304 px/3:2 corner-tile rules were removed;
  they were superseded by FW-1.
- `floatingWindowPosition.ts` holds the corner cycle, session storage, clamping
  below the header and the 3:2 fallback / stream-ratio helper.
- English and Spanish copy were added for every new control and the pre-call
  card.

## Requirement-to-test map

| Requirement | Evidence |
| --- | --- |
| W1 position, 16 px corner, clamp below header | `MyraFloatingWindow.test.tsx` “cycles the corners…”, `floatingWindowPosition.ts`; Playwright spec `floating-window.spec.ts` (not run here) |
| W2 whole face, stream ratio, no crop | `videoAspectRatio()` and `onLoadedMetadata` in `AnamMyraPanel.tsx`; browser assertion in `floating-window.spec.ts` (not run here) |
| W3 compact 320 px, header + video + one control bar | `myraPanelBounded.test.ts` (320 px, 180 px video, 48 px controls); `MyraFloatingWindow.test.tsx` “shows exactly the header, the video and one control bar” |
| W4 header and four controls, state words, English/Spanish | `MyraFloatingWindow.test.tsx` controls test; `en.ts`/`es.ts`; existing Spanish alert/final tests updated |
| W5 captions, attached conversation, remembered choice | `MyraFloatingWindow.test.tsx` caption/popover tests; `AnamMyraPanel.test.tsx` “keeps one clipped caption…”; session storage in `AnamMyraPanel.tsx` |
| W6 Tour menu, guidance switch, confirmation focus | `MyraFloatingWindow.test.tsx` Tour/guidance/confirmation tests; existing `AnamMyraPanel.tour.test.tsx`, `AnamMyraPanel.assist.test.tsx` still green |
| W7 notices above the window | `.myra-call-notices` render path; transient notice animation for voice/outside notices; no separate browser assertion |
| W8 minimise/expand/move, no remount, session position | `MyraFloatingWindow.test.tsx` minimise/expand/Move tests; `data-call-state` and same video node |
| W9 navigation keeps call/video/microphone | Existing `myraStoryboard.test.tsx` and `AppShell.test.tsx` navigation tests, updated only for the new controls |
| W10 keyboard/focus/contrast/reduced motion | Confirmation focus trap and Escape tests; focus-visible styles; `prefers-reduced-motion` rules; existing accessibility tests |
| W11 dashboard pre-call card | `PreCallCard.test.tsx` (6 tests); updated `approvedDashboard.test.tsx`, `AppShell.test.tsx`, `myraStoryboard.test.tsx`; Playwright idle geometry in `floating-window.spec.ts` (not run here) |

## TDD evidence

**RED** — new behaviour tests written before the render changes:

```
node ./node_modules/vitest/vitest.mjs run --no-cache --configLoader native \
  --config ./.fw1-vitest.config.mjs --pool=threads \
  apps/web/src/myra/MyraFloatingWindow.test.tsx \
  apps/web/src/myra/PreCallCard.test.tsx
```

Exit code 1; `Test Files 2 failed (2)`, `Tests 15 failed (15)`.
Saved locally as `.fw1-red-1.txt` (untracked).

The failures were the intended missing behaviours: no call header/control bar,
no pill, no connected Tour/Conversation popovers, no confirmation focus, and the
old dashboard hero labels/content.

**GREEN** — after the implementation, the same command:

Exit code 0; `Test Files 2 passed (2)`, `Tests 15 passed (15)`.
Saved locally as `.fw1-green-final.txt` (untracked).

## Verification results

| Command | Exit | Result |
| --- | --- | --- |
| `npx vitest run --no-cache --configLoader runner apps/web` | 1 | Could not start in the DSH Windows sandbox: Vite config load failed with `spawn EPERM`. Log `.fw1-baseline-web.txt`. |
| Harness: `node ./node_modules/vitest/vitest.mjs run --no-cache --configLoader native --config ./.fw1-vitest.config.mjs --pool=threads apps/web` | 1 | `Test Files 1 failed | 200 passed (201)`, `Tests 1 failed | 3112 passed (3113)`. The single failure was `AppShell.test.tsx` lazy-dashboard timeout (5 s) under full-suite load. |
| `node … apps/web/src/shell/AppShell.test.tsx` rerun | 0 | `Test Files 1 passed (1)`, `Tests 33 passed (33)`. The timeout did not reproduce. |
| `npm run typecheck` | 0 | `tsc --noEmit` clean. |
| `npm run build` | 1 | Could not start in the sandbox: Vite/esbuild `spawn EPERM` while loading the config. No production build was produced. |
| `npx playwright test` | 1 | Could not start: Playwright forks its worker with piped stdio, `spawn EPERM`. A library/CDP attempt also failed because Chromium’s own Mojo IPC is denied. No browser layout assertion was executed. |
| `npm run check:publication` | 1 (exact) / 0 (with local git shim) | Exact command fails on `spawnSync git` EPERM. With a local shim that redirects `git` output to a temporary file: “no prohibited content found in tracked/untracked working files.” |

The Vitest harness used `ts.transpileModule` because native esbuild cannot spawn
under this sandbox. It runs the same test files and assertions; it does not
weaken any check.

The Playwright spec `tests/e2e/floating-window.spec.ts` is committed but the
live-state tests are guarded by `PSC_FW1_STANDIN=1`. Without that local harness
they skip rather than contact the provider. The W11 idle-card checks do not need
the stand-in.

## Changed selectors and layout numbers in existing tests

Deliberate changes, all updated in the same commit:

- `End live conversation` → `End call` (`en.live.end`, `es.live.end`), including
  the Spanish literal in `translatedAlerts.test.tsx` and
  `translatedFinal.test.tsx`.
- `Mute microphone` / `Unmute microphone` → the state names `Microphone on` /
  `Microphone off` (`en.live.callMicrophoneOn` / `callMicrophoneOff`), and their
  Spanish equivalents.
- `Show conversation` / `Hide conversation` → `Conversation`.
- The old `Type` control is gone; the conversation opens the text box. Tests
  that typed to Myra now open `Conversation` first.
- Dashboard `Talk with Myra` → `Start conversation`; `Type a message` →
  `Type instead`. A first `Start conversation` reveals consent in place; the
  panel stays `data-state="minimised"`.
- `myraPanelBounded.test.ts`: 304 px / `min(19rem, calc(100vw - 2rem))` and
  `aspect-ratio: 3 / 2` replaced by 320 px / `min(92vw, 320px)`, a 180 px video
  row, a 48 px control bar and `max-height: calc(100vh - 32px)`.
- `AnamMyraPanel.test.tsx` no longer expects `Listen` inside the live call
  window; it is a pre-call control. The live call is the header, video and
  control bar.
- `finalUiDirective.test.tsx` now expects “Hi, I’m Myra.” as the pre-call card
  heading and the W11 welcome line; the pre-call card does not expand.

## Limitations and remaining work

- **Browser layout is unverified.** W1 position/height, W2 rendered video ratio,
  W3 320/260 px and W11 hero geometry need a normal Playwright environment. The
  spec is written; this sandbox cannot launch Chromium or fork Playwright’s
  worker.
- **Production build is unverified** for the same sandbox reason. `typecheck` is
  clean.
- **Signed-out W11 state is placed but not supplied.** `AnamMyraPanel` accepts
  `signedOut` and renders the sign-in/Type instead card; the AUTH-1 logic task
  must pass the real state. The host does not detect it here.
- **Full-suite flake:** one 5 s lazy-dashboard timeout in 3,113 tests; it passes
  alone. This is a 5 s test budget under a 42-minute full run, not an assertion
  failure in the changed code.
- W7 short notices use a CSS fade under motion; under `prefers-reduced-motion`
  they stay until the next event. They never add a row to the call window.
- The stand-in SDK, Vite/Vitest harness configs and RED/GREEN logs are untracked
  local verification files and are not part of this commit.

## FW-1b addendum — 2026-12-13: one call window on every page

**Branch:** `fix/fw1b-call-window` (base `2e11431`)
**Scope:** call-mode only. The pre-call hero card and `.myra-precall*` styles were
not changed.

The coordinator's headless Chromium 1400x860 measurements through the local
stand-in SDK showed the live call frame still leaking the dashboard and tile
rules:

- the dashboard `.myra-call-header` was a second grid cell outside the 320 px
  window at x=1384, and the docked body kept a 19.5 rem minimum height, leaving
  the cream/gold band below the controls;
- the compact video was 270x180 inside a wider window, with side bars;
- every other page inherited the 12 rem tile: 192x234, a stacked header whose
  dot/title overflowed above the window, and only the window buttons visible.

### What changed

- `MyraCompanionHost.tsx`: the live header is now only `.myra-call-header` (it no
  longer also carries the pre-call `.myra-companion-bar` class). The pre-call
  branch and its markup are untouched.
- `myraCompanion.css`: a final, call-mode-only block pins
  `.myra-companion-call` to a 320 px flex column (480 px expanded), makes the
  header an in-flow full-width 32 px top bar, removes the body's docked minimum
  height/grid placement, gives the video a full-width 3:2 stage
  (`--myra-video-ratio`, default `3 / 2`), and puts the 48 px control bar last.
  Pill mode keeps its own compact rules.
- `AnamMyraPanel.tsx`: in call mode only, the stage also receives the stream's
  ratio as an inline `aspect-ratio`; pre-call portrait markup is unchanged.
- `MyraFloatingWindow.test.tsx`: five new behaviour tests (two layouts x header,
  two layouts x rows, one cross-layout identity/size test).
- `myraPanelBounded.test.ts`: the old 180 px fixed-row assertion is replaced by
  the 320 px / full-width 3:2 / 32 px header / 48 px controls contract.
- `tests/e2e/floating-window.spec.ts`: geometry now checks the header is inside
  and full width, the video fills the width at the stream's own ratio, the
  control bar ends the window, and the frame is identical on every page. The
  old hard-coded 260 px height and 16:9 assertion were specific to the 640x360
  stand-in and would fail the owner's 576x384 (3:2) stream.

### TDD evidence

**RED** — the new tests were run before the implementation:

```
node ./node_modules/vitest/vitest.mjs run --no-cache --configLoader native \
  --config ./.fw1b-vitest.config.mjs --pool=threads \
  apps/web/src/myra/MyraFloatingWindow.test.tsx -t "FW-1b"
```

Exit 1; `Test Files 1 failed (1)`, `Tests 5 failed | 9 skipped (14)`. The
failures were the intended ones: the non-dashboard header computed
`position:absolute` and `flex-direction:column`, the dashboard window computed
`display:grid`, the stage stayed `height:180px`, and the window width was
`min(92vw, 320px)` rather than 320 px.

**GREEN** — after the call-mode changes:

```
node ./node_modules/vitest/vitest.mjs run --no-cache --configLoader native \
  --config ./.fw1b-vitest.config.mjs --pool=threads \
  apps/web/src/myra/MyraFloatingWindow.test.tsx \
  apps/web/src/myra/myraPanelBounded.test.ts
```

Exit 0; `Test Files 2 passed (2)`, `Tests 16 passed (16)`.

### Verification results

| Command | Exit | Result |
| --- | --- | --- |
| Vitest over `apps/web/src/myra` and `apps/web/src/shell` (sandbox harness: `ts.transpileModule`, native config loader, threads pool) | 0 | `Test Files 81 passed (81)`, `Tests 1458 passed (1458)`; 346.81 s. |
| `npm run typecheck` | 0 | `tsc --noEmit` clean. |
| `npm run check:publication` (exact) | 1 | Sandbox only: `spawnSync git EPERM` before the scan. No content finding. |
| `npm run check:publication` with the local git-output replay preload | 0 | `publication-safety: no prohibited content found in tracked/untracked working files.` The scan read the exact `git ls-files --cached --others --exclude-standard` list produced by the real git. |
| `npx playwright test tests/e2e/floating-window.spec.ts` | 1 | `spawn EPERM`; Chromium cannot be launched in this sandbox. No browser assertion ran. The updated spec is ready for the coordinator. |
| `npm run test:publication` | 1 | `node --test` cannot spawn its test child (`spawn EPERM`). Unrun, not passed. |

The known pre-existing lazy-chunk timing failures
(`demoNotice.test.tsx`, `approvedDashboard.test.tsx`) did **not** reproduce in
this run; both passed. They remain known pre-existing under full-suite load and
were not changed.

### Limitations

- **Browser layout remains unverified in this sandbox.** The CSS specificity and
  jsdom structural checks are evidence for the intended cascade, not a real
  layout measurement. The coordinator's Playwright run on the 576x384 stream is
  the visual gate.
- The local Vitest harness and git replay preload are untracked verification
  files; they are not part of the checkpoint.
- No provider was called. No consent, privacy, safety, accessibility or existing
  assertion was weakened.

This addendum is part of the FW-1b checkpoint committed with the message
`fix(myra): call window identical on every page, header inside, no empty space
(FW-1b, owner directive 2026-12-13)`. The final commit hash is reported in the
handoff and is not rewritten into this file.

---

## Addendum 2026-12-13 (later) — W11 hero correction and W12 pre-call cleanup

**Owner directive:** the capstone is tomorrow and the commercial is recorded
tonight. Do exactly two parts: restore the approved dashboard hero that FW-1
replaced, and implement W12 (a)–(g). No provider was called; every test uses a
local SDK double or the untracked local stand-in. No push, merge or branch was
performed.

### Part 1 — the approved hero is back

The W11 card introduced in `2e11431` had become a 906 px stacked stage: a
640 px full-width video portrait, "Hi, I'm Myra." and the small buttons beneath
it, and `content: "?"` pseudo-icons. That is not the approved dashboard card.

`AnamMyraPanel.tsx` now renders the pre-call card as the approved structure:

- an `<img class="myra-precall-portrait">` of Myra on the left, masked into the
  panel;
- a `.myra-precall-panel` on the right with the approved navy gradient
  (`#173454` → `#0f2440` → `#0b1c31`) and the rounded left edge
  (`border-radius: 2.5rem 0 0 2.5rem / 50% 0 0 50%`);
- the serif "Hi, I'm Myra." heading, the W11 short welcome line and the
  "AI guide · Legal information, not legal advice." line;
- a full-width gold primary button ("Start conversation") and a full-width
  outline second button ("Type instead"), with no `?` pseudo-element;
- the R5 microphone status line with an icon; and
- the link row: Listen, Privacy and details, Voice help.

The card's `min-height` is 25 rem (400 px) on desktop. At 1400×860 it sits in the
dashboard dock slot, so its position and size come from the approved layout
rather than a fixed or stacked stage. The portrait is the picture; the live
video element is kept in a hidden first-child stage only so navigation never
remounts it, and no video stage is drawn before a call. On narrow screens the
portrait is 10 rem and the panel stacks, never a 640 px stage.

After "Start conversation" the consent, urgent-help line and microphone step
appear in the panel in place of the original action stack. The final Start press
connects. The card grows by less than 120 px.

The W11 contents are now the only contents of the right panel. The previous
language selector, "How Myra helps" fieldset, long companion note, replay link
outside the details, the large VoiceControl box and the AssistantPanel stack are
gone from the default view.

### Part 2 — W12 (a)–(g)

| W12 | What changed |
| --- | --- |
| (a) language selector | Removed from the companion. The header remains the one language control. |
| (b) "How Myra helps" | Removed. "Type instead" is the second action. The low-data choice is a checkbox inside Privacy and details (`Use less data: no video`), with the same effect as the old text-only mode. The live Tour menu also carries the same checkbox so a person can stop a live call's video immediately; it is not in the default view. |
| (c) VoiceControl box | Replaced by a small `Voice help` button with a microphone-with-question icon, `aria-expanded`, and a compact popover holding the unchanged `VoiceControl` functions and browser-voice note. Escape closes it and returns focus to the opener. |
| (d) local text guide | `AssistantPanel` is absent until Type instead; then it appears inside the companion (bounded, internal scroll) with its notice visible. It is also one click away in the live Tour menu as a written guide. |
| (e) PageGuidance / LocalGuideDriver | Removed from the default view. They render in the Type instead view (and the guide-only view after a call). The live Tour menu keeps its existing tour controls rather than adding a second local tour. |
| (f) replay link | Moved inside Privacy and details. |
| (g) repeated/outdated text | Removed the "This page ends each session after 4:30..." sentence and the old `detailsSession` "Each live conversation lasts up to 4 minutes 30 seconds" sentence from both locales. Call-time strings remain untouched (the logic task owns them). |

The same default view is used by the dashboard hero, the sitewide "Ask Myra"
dock, the dashboard Ask Myra dock and the direct Myra page panel. The approved
dashboard body below the hero is unchanged.

### TDD evidence

RED (untracked `.w12-red-1.txt`): the new PreCallCard structure check and the
six W12 behaviour checks failed before implementation:

`Exit 1; Test Files 2 failed (2); Tests 7 failed | 6 passed (13)`.

The intended failures were the missing `.myra-precall-panel`/portrait hero, the
old language/mode/VoiceControl/AssistantPanel stack, the absent Voice help,
low-data and Type-instead behaviours, and the 4:30 locale text.

GREEN: the same files after implementation:

`Exit 0; Test Files 3 passed (3); Tests 15 passed (15)` (including
`liveDisclosure.test.ts`).

### Deliberately changed tests and selectors

- `PreCallCard.test.tsx`: added the approved-structure check; the hidden video
  anchor is asserted hidden and without `.myra-precall-portrait`.
- New `PreCallW12.test.tsx`: default view, low-data, Voice help, Type instead and
  no-4:30 checks.
- `companionModes.test.tsx`: the old radio/`How Myra helps` flows are now the
  low-data checkbox and the W12 card.
- `MyraFloatingWindow`, `AppShell`, `callAftermath`, `myraCompanionPresence`,
  `writtenGuideMicrophone` and `introFlow`: the first "Start conversation" now
  reveals consent, so the checkbox is clicked after that first press.
- `MyraSitewideDock.test.tsx`: the local guide opens from Type instead.
- `liveDisclosure.test.ts`: the old 4:30 `detailsSession` assertion is replaced
  by the W12 no-4:30/pre-call disclosure check.
- `translatedSurfaces`, `DashboardApp.test`, `AnamMyraPanel.test`,
  `myraStoryboard`: assert the W12 card and the location of the guide/AI
  identity instead of the removed duplicate selector/stack.
- `tests/e2e/floating-window.spec.ts`: hero geometry (400 px ±, portrait left of
  the panel, hidden video), the W12 ≤560 px/≤400 px page goal, and Voice help
  keyboard open/Escape close.

### Verification

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Vitest over apps/web (harness) | `node --require ./.fw1-node-shim.cjs ./node_modules/vitest/vitest.mjs run --no-cache --configLoader native --config ./.fw1-vitest.config.mjs --pool=threads apps/web` | 0 | `Test Files 202 passed (202)`, `Tests 3120 passed (3120)`, 843.82 s. |
| Vitest exact command | `npx vitest run apps/web` | 1 | Cannot start in this sandbox: Vite config load `spawn EPERM`. The harness above runs the same files and assertions with `ts.transpileModule` instead of native esbuild. |
| Typecheck | `npm run typecheck` | 0 | `tsc --noEmit -p tsconfig.json`, clean. |
| Build, exact | `npm run build -- --configLoader runner` | 1 | Sandbox `spawn EPERM` while Vite loads its config. No exact production build produced here. |
| Build, local harness | Vite `build --config <local mirror> --configLoader runner` with the node/esbuild-wasm shims, `target: esnext`, minify off | 0 | 256 modules transformed, 7 chunks, 7.15 s. This verifies bundling/resolution, not production minification/target. |
| Publication check, exact | `npm run check:publication` | 1 | `spawnSync git` `EPERM` in this sandbox. |
| Publication check, git shim | `NODE_OPTIONS=--require ./.fw1-git-shim.cjs npm run check:publication` | 0 | `publication-safety: no prohibited content found in tracked/untracked working files.` |
| Publication script tests | `npm run test:publication` | 1 | `node --test` forks a child with piped stdio; sandbox `spawn EPERM`. Not changed here. |

The first full web run after the initial implementation reported
`3118 passed | 2 failed`, both in tests this change had to update for the moved
guide (the low-data minimised assertion and the local-guide entry point). They
were corrected and the final run above is clean. The known pre-existing lazy
route timing tests (`demoNotice.test.tsx`, `approvedDashboard.test.tsx`) did not
fail in the final run; they were not modified.

Browser layout could not be executed in the DSH Windows sandbox (Chromium's IPC
and Playwright's worker pipes are denied), so the 1400×860 geometry is covered
by the Playwright spec and is not claimed as independently verified here.

### Limitations

- The production build and the real-browser 1400×860 check still need a normal
  environment. The sandbox denies native esbuild child processes and Chromium
  IPC; the Vitest harness uses `ts.transpileModule` and does not weaken any
  assertion.
- The pre-existing lazy-route timing tests (`demoNotice.test.tsx`,
  `approvedDashboard.test.tsx`) can exceed the 1000 ms `findBy` limit under the
  full suite; they are the coordinator's separate fix and were not changed.
- The local full-suite logs and harness files are untracked verification
  artefacts, not product code.
