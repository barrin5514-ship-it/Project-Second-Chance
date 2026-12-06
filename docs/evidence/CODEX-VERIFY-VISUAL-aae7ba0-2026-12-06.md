# Independent visual verification — 2026-12-06

**Verdict: CHANGES_REQUIRED.** Automated regression checks passed, and the requested three-zone desktop layout is present. The approved disclosure/consent grouping still differs: disclosure precedes the video, but consent is placed after the long, expanded provider-details section, outside the initial card view. The strict single-run instruction was also not met for the custom probe: verifier tooling errors required corrections. These are disclosed below; no application corrections were made.

Verified source checkpoint: `aae7ba063a1513ba75eb01f82bb54bfe0c13c4f1` (`aae7ba0`). Codex is the independent verifier, not the builder or Claude reviewer. Initial tracked/untracked status was clean; final tracked diff exited 0 and HEAD was unchanged. Work stayed in the supplied integration worktree, with temporary probe code in OS temp. No Git writes, server lifecycle operations, provider sessions, package/configuration edits or browser-cache changes were performed. Existing servers and their isolated no-key configuration were supplied by the owner; process ancestry/runtime configuration was not independently audited. No secret files were read.

**Executed checks**

Each of checks 1–5 ran once, sequentially, without another verifier heavyweight running alongside it.

| Check | Result | Exit |
| --- | --- | --- |
| `npm.cmd run typecheck` | Passed | 0 |
| `npx.cmd vitest run --no-cache --reporter=verbose` | 137 files; 1,880 passed; 0 failed; 496.32 seconds | 0 |
| `npm.cmd run build` | Passed; Vite 6.4.6, 150 modules; mixed static/dynamic import warning | 0 |
| `node scripts/check-publication-safety.mjs` | No prohibited current-file content found at execution time | 0 |
| `npx.cmd playwright test --config playwright.config.ts` | 73 passed, 0 failed, 3 skipped; 2.2 minutes | **Natural 0** |
| Completed independent Playwright probe | Measurements/controls/identity observations recorded below | Natural 0 |

Browser environment: `PLAYWRIGHT_BROWSERS_PATH=<worktree>/.pw-browsers`, `PSC_E2E_EXTERNAL_SERVER=1`; existing API on loopback port 3001 and web on 5173. No Playwright webServer lifecycle was used. Browser runner was not interrupted or killed. Chromium: **38 passed / 0 failed / 0 skipped**. Chromium-narrow: **35 passed / 0 failed / 3 skipped**. Narrow skips: desktop-only companion pointer case and two desktop-only back/forward cache cases. No unit timeout occurred; the conditional isolated-file rerun was therefore not needed.

Versions: Node v26.13.0, npm 11.20.0, Vitest 4.1.12, Playwright pinned 1.65.1, TypeScript pinned 5.7.2. These results do not certify production security or close historical gates.

**Measured visual differences**

Compared the saved baseline images and the owner's textual reference structure with the three new screenshots. Reference-image pixel coordinates beyond the supplied baseline are unavailable; this is structural comparison, not a pixel-perfect match claim. Coordinates are CSS pixels, measured in the completed probe; screenshots were visually inspected.

| Area | Observed result / difference |
| --- | --- |
| Zones | Baseline desktop: two zones plus floating pill. Verified desktop: **three zones**: 240 px navy sidebar, 719.20 px main content column, 388.80 px Myra card, with 28 px between main and card. |
| Card position | At 1440×900: x=1019.20, y=153.95, width=388.80, height=796.00. Its top exactly aligns with the main guidance row, **56.98 px below** the Welcome heading's top. It matches its reserved slot; it does not overlap the primary content column. |
| Viewport fit | Card bottom=949.95, **49.95 px below** the initial viewport. It scrolls with the page and has an internally scrolling body. This is a residual presentation difference, not horizontal overflow. |
| Header and controls | “Myra video companion”, “Not connected” status pill, Small/Medium/Large and Minimise all present. Sizes are a first-class row; header/body do not visually overlap. |
| Disclosure and stage | Disclosure at y=337.13, height=107.88. FaceTime-style idle video stage at y=453.80, 350.02×196.88. Clearly labelled not connected; no live video was started. |
| Provider details and consent | “What Anam receives and keeps” begins at y=688.61 and is initially expanded, height=534.38. **Consent starts at y=1231.78**, after those details, rather than forming the requested disclosure/consent panel before the stage. It requires inner scrolling or collapsing details to reach. Preserve the consent gate while correcting presentation. |
| Palette/type/nesting | Navy/cream/gold and serif display headings retained. The outer companion frame is integrated; the live panel's duplicate frame is removed. Long provider details and local guidance still require internal scrolling. |
| Horizontal overflow | Desktop document width **1440/1440**. Mobile closed and open **375/375**. No document horizontal overflow in the measured states. |
| Navigation / corner control | `/legal` after leaving: idle card becomes minimised PiP at x=1040, y=814.41, 384×69.59; right/bottom margin=16. Baseline pill was approximately 99 px tall and used stacked controls; current pill is about 70 px with a wrapped title and inline Expand. No expanded video window is expected for idle state. |
| Mobile | At 375×667, collapsed bottom bar is 375×69.59 at y=597.41; baseline bar was approximately 99 px. Open sheet is 375×333.50 at y=333.50. Both overlay the currently visible lower page area (the screenshot shows part of the hero behind the closed bar); they do not eliminate content. Existing browser cases verified page actions can scroll/focus clear on legal/account pages. No claim that a sheet never visually covers content. |

Presentation correction requested: group consent with the disclosure as in the approved structure, while preserving unchecked default/disabled Start and provider-retention details. Review the approximately 50 px initial desktop card overrun and mobile overlay as recorded differences; these are not evidence of a broken consent/security gate.

**Functional and accessibility observations**

- Initial and final consent were unchecked; Start was disabled. Consent was never checked, Start never activated, microphone/voice actions never started.
- Dashboard → `/legal` → dashboard retained the **same host, live panel and video DOM objects**. State changed expanded/docked → minimised/PiP → expanded/docked. Avatar/bootstrap/token requests during the loop: **0**; all avatar-related requests in the completed probe: **0**.
- The probe blocked every non-loopback origin before transmission. Attempted external requests: **0**; page errors: **0**. The supplied no-key suite and mocked unit sessions do not establish a real provider session.
- Pointer sizes produced widths Small=288, Medium=388.80, Large=480 px. Keyboard Enter/Space changed the same sizes and `aria-pressed=true`. Pointer and keyboard minimise/expand both worked; mobile keyboard minimise worked.
- Tab traversal reached size/header controls, Minimise, English, Español, provider disclosure summary/links and the consent checkbox. Focus-visible was true on these interactive controls with 3 px solid outlines. Tab escaped the companion and returned to page navigation; no keyboard trap was observed. Disabled Start was correctly skipped.
- Disclosure summary toggled closed with Enter and reopened with Space. The inspected button/input/summary/video controls had nonempty text, associated labels or explicit accessible labels. This is a targeted name/focus inspection, not a screen-reader or full WCAG audit.
- Spanish changed document language to `es` and displayed: “La voz del avatar en vivo de Myra está en inglés hasta que se apruebe una persona en español. La guía de texto y la lectura del navegador siguen el idioma que eligió.” Keyboard selection restored `en`.

**Inspection and dependency inventory**

Compared first parent `3bde313` with `0b7e4c2`/HEAD, inspected full changed test and application diffs, and compared `0b7e4c2` with HEAD. No existing assertion was removed or weakened. The existing media-query mock gained dock matching; two persistence cases were added, including a mocked live-session transition. Merge adds only the design note and capture helper relative to the visual branch.

Implementation inventory: dashboard component/CSS; companion host/CSS; shell component/context; English/Spanish companion jump labels. Regression inventory: `apps/web/src/shell/AppShell.test.tsx` plus unchanged maintained unit/browser suites. Dependencies: committed package manifest/lock, TypeScript/Vite/Vitest/Playwright configuration, test setup, existing application imports and existing browser installation. No tracked dependency/configuration/package/server file changed in the visual delta. `AnamMyraPanel`, token client, disclosure module, authentication and server controls are unchanged. Presentation state changes preserve the existing consent/session guard; passing tests and unchanged source are not a new security audit.

**Execution exceptions and uncertified scope**

The custom probe was attempted four times, contrary to the requested once-only procedure. First attempt: incorrectly encoded Spanish selector timed out; browser closure stalled and the verifier interrupted that probe (exit 1). First continuation: damaged character prevented the intended replacement; interrupted exit 1. Second continuation: reached the final hidden-Start inspection, where a role selector excluded the minimised body; closed its own browser and naturally exited 1. Final corrected temporary probe: natural exit 0. Original desktop/legal screenshots were preserved; mobile was added by the second continuation and preserved afterward. Initial attempts' in-memory measurements were not printed and are unavailable; only the final completed JSON is used for results. The raw third error and final JSON are retained; earlier interruptions have summaries, not complete raw transcripts. All required regression commands still ran exactly once.

PowerShell mixed encoding in captured text was normalized to readable text; embedded NUL/control bytes were removed and worktree paths redacted. Some Unicode reporter glyphs were damaged during capture; counts, command exits and final probe JSON remain available. The checks file is normalized command output with these disclosed capture limitations.

Not run/certified: real provider session, live audio/video, live-session PiP continuity (covered only by mocked unit tests), full screen-reader/WCAG evaluation, non-Chromium browsers, publication-history scan/remediation, production security review, Claude review, owner acceptance or merge. The single requested current-file publication scan preceded the later screenshots/report and did not scan the final evidence additions. No publication/staging was performed; publication test scripts/history gates remain unrun in this task. No clean-copy verification was created: owner explicitly required this already clean integration worktree and existing servers.

Evidence: [normalized checks](CODEX-VERIFY-VISUAL-aae7ba0-2026-12-06-checks.txt), [desktop](../presentation/design/2026-12-06-verify/dashboard-desktop.png), [mobile](../presentation/design/2026-12-06-verify/dashboard-mobile.png), [navigation PiP](../presentation/design/2026-12-06-verify/pip-after-navigation.png). Only these five requested evidence artifacts were added. No push, merge, deployment, migration or provider contact occurred.
