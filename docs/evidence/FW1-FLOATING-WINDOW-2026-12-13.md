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
