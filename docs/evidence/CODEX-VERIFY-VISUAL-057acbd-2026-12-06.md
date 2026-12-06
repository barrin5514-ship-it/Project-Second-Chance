# Final conference visual verification — 2026-12-06

**Verdict: CHANGES_REQUIRED.** The three visual findings are corrected in the measured states. Overall acceptance remains blocked by the required publication scan failure in pre-existing evidence and an uncertified old-panel mutation check. The custom probe also returned exit 1; its classification is retained below.

Verified HEAD: **057acbd8c7e2b4cab6b3e0572a03070c2009757e**. The first command was git rev-parse HEAD and matched. Codex performed independent verification, not implementation or Claude review. The supplied integration worktree had no tracked working-tree/index overlay at start or finish; earlier untracked evidence was already present.

## Fresh commands

Checks 1–5 each ran **once**, sequentially, with one verifier heavyweight at a time. No runner was interrupted or killed.

| Check | Result | Exit |
| --- | --- | --- |
| npm.cmd run typecheck | Passed | 0 |
| npx.cmd vitest run --no-cache --reporter=verbose | **137 files; 1,881 passed; 0 failed; 0 skipped**, 575.49 seconds | 0 |
| npm.cmd run build | Vite 6.4.6; 150 modules; existing mixed static/dynamic-import warning | 0 |
| node scripts/check-publication-safety.mjs | Failed: absolute Windows and POSIX user-path categories in pre-existing docs/evidence/CODEX-VERIFY-VISUAL-aae7ba0-2026-12-06-checks.txt | **1** |
| npx.cmd playwright test --config playwright.config.ts | **73 passed / 0 failed / 3 skipped**, 2.7 minutes | **Natural 0** |
| Temporary Playwright probe, once | **36/37 aggregate checks passed**; broad control aggregate includes two intentionally offscreen unfocused skip links; all **28/28 primary controls** passed | **Natural 1** |
| New consent-order test with temporary old-panel load hook, once | Sandbox denied directory access during temporary config loading; **no test executed** | **1, startup failure** |

No unit timeout occurred; the conditional file rerun was not needed and did not run. Chromium: **38/0/0**; chromium-narrow: **35/0/3**. Narrow skips are the desktop pointer case and two desktop-only back/forward-cache cases.

Browser environment: PLAYWRIGHT_BROWSERS_PATH points to the existing worktree .pw-browsers directory; PSC_E2E_EXTERNAL_SERVER=1. Existing API/web loopback ports: 3001/5173. No webServer lifecycle was invoked. Versions: Node **v26.13.0**, npm **11.20.0**, Vitest **4.1.12**, pinned Playwright **1.65.1**, pinned TypeScript **5.7.2**.

The publication failure is not attributed to this visual delta. The earlier log was preserved; this assignment does not authorize rewriting it. The required scan was not rerun.

## Three findings: before and after

CSS pixels. Before measurements come from the preserved [aae7ba0 report](CODEX-VERIFY-VISUAL-aae7ba0-2026-12-06.md), not a fresh old-build browser run.

| Finding | Before: aae7ba0 | After: 057acbd |
| --- | --- | --- |
| Consent/disclosure/Start visible together | Disclosure top **337.13**; expanded details top **688.61**; consent block top **1231.78**, outside initial view | Disclosure **337.125–445.000**; consent block **453.797–598.734**, checkbox **465.188–483.578**; Start **607.531–651.922**. All within body **273.938–882.953**, scrollTop **0**. Provider details remain open. |
| Docked card fits 1440×900 | Top **153.953**, bottom **949.953**; overrun **49.953** | Top **153.953**, bottom **883.953**, height **730**; clearance **16.047**. Same x=1019.203 and width=388.797. |
| Mobile page controls reach above sheet | Width **375** open/closed; sheet top **333.5**; initial content visually covered. Prior report did not record exhaustive control clearance, so no numeric before clearance is invented. | Width exactly **375** open/closed. Sheet top/height **333.5**; body bottom padding and HTML scroll padding both **349.5**. **28/28 primary controls** across dashboard/legal/account scrolled above sheet with center-point hits. Maximum measured primary-control bottom **230.484**: clearance **103.016**. |

At maximum page scroll, main-content bottom / sheet top:
- Dashboard **317.875 / 333.5**.
- Legal **317.063 / 333.5**.
- Account **317.156 / 333.5**.

The fixed sheet still overlays the initial viewport; sufficient page scrolling now makes lower controls reachable. Closed bar: top=597.406, bottom=667, width=375, height=69.594.

The probe aggregate failed because it included unfocused “Skip to main content” links on legal and account. Their vertical bounds were 0–51.172, above the sheet, but pointer hits were false. Source inspection at apps/web/src/styles.css:326–343 confirms .psc-skip-link uses left=-9999px until focus. These are focus-only aids, not covered primary controls. Focused skip-link behavior was not measured in this custom probe. The original exit, failed aggregate and both observations remain in the checks file; no probe rerun occurred.

## Visual comparison and spot checks

All four new screenshots were visually inspected. Compared with the approved structure in docs/presentation/design/DESIGN-DELTA-2026-12-06.md, desktop retains three zones: navy sidebar, main guidance column and integrated right-hand Myra card. The card has avatar/title header, “Not connected” status, Small/Medium/Large/Minimise row, disclosure/consent gate, idle video stage and open provider details in its scrolling body. Long details require inner scrolling. Navy/cream/gold, serif headings and main/card separation remain. This is structural comparison; the original attached reference is unavailable for pixel-perfect certification.

- Dashboard → /dashboard/legal-support → dashboard retained the **same host, panel and video DOM objects**. Leaving idle dashboard folded to minimised PiP; returning restored docking. PiP x=1040, top=814.406, bottom=884, width=384, height=69.594.
- Consent initially unchecked; Start disabled. Ticking enabled Start; unticking disabled it again. **Start was never activated.** No session auto-started.
- Small/Large/Medium selected states and aria-pressed changed with pointer and keyboard; minimise/expand worked by both, including Enter/Space. Numeric size widths were accidentally overwritten by document-width objects in probe JSON; exact per-size widths are not certified from that output.
- EN/ES changed document language. Spanish displayed the truthful English-live-voice note; English was restored.
- Targeted button/input/summary/video name inspection found nonempty names or labels. Keyboard focus was visible on size, minimise/expand, English and consent; sampled outlines were **3px solid**. Mobile keyboard minimise worked.
- Document widths: **1440/1440** desktop/navigation/size states; **375/375** mobile dashboard open/closed, legal and account. No horizontal overflow measured.
- Custom probe: **0 avatar/bootstrap/token attempts, 0 external-origin attempts, 0 page errors**. Non-loopback HTTP/WebSocket traffic was blocked before transmission. No live provider/audio/video session was initiated. Unit SDK/token behavior is mocked; isolated no-key server configuration was supplied by the owner.

## Inspection and dependency inventory

The 3be72f6 parent diff adds exactly **17 test lines**; no existing assertion was removed or weakened. The new grouping test **passed in the full current unit suite**.

In the 0b7e4c2 panel, disclosure is directly under the outer section, and consent/Start follow details. The disclosure parent therefore contains details, contradicting the new gate-not-containing-details assertion; the consent/Start following-order checks also contradict the old markup. Current markup supplies a separate gate before stage/details. This establishes expected old-panel failure by source inspection, **not an executed mutation failure**.

A temporary Vite load hook attempted to serve the old panel to the unchanged test. Sandbox “Access is denied” stopped config loading before any assertion. No bypass or second attempt occurred. The earlier log label “expected assertion failure” records the intended outcome; it was not achieved. This regression test was written after implementation, as the commit records; no TDD RED claim is made.

Implementation inventory: apps/web/src/myra/AnamMyraPanel.tsx, MyraCompanionHost.tsx, anamTheme.css, myraCompanion.css. Regression inventory: committed AnamMyraPanel.test.tsx, maintained unit suite and tests/e2e. Dependencies: existing shell/dashboard/i18n/voice/session/client/disclosure modules, committed manifest/lock, test setup/configuration and existing browser installation. No source/test dependency came from an uncommitted overlay.

No apps/server changes exist in 3be72f6 or between 0b7e4c2 and HEAD. Packages/configuration are unchanged by the fix. Panel pre-render lifecycle code is identical after line-ending normalization; consent predicates, handlers, session guards and provider text were moved intact. This is preserved-behavior evidence, not comprehensive security certification.

## Evidence and limitations

New captures:
- [Desktop](../presentation/design/2026-12-06-verify/dashboard-desktop.png)
- [Mobile collapsed](../presentation/design/2026-12-06-verify/dashboard-mobile.png)
- [Mobile sheet](../presentation/design/2026-12-06-verify/dashboard-mobile-sheet.png)
- [PiP after navigation](../presentation/design/2026-12-06-verify/pip-after-navigation.png)

Earlier screenshot bytes were copied unchanged into docs/presentation/design/2026-12-06-verify/aae7ba0-preserved/ before refreshing the requested filenames. Their SHA-256 hashes and earlier report/log hashes are in the [checks output](CODEX-VERIFY-VISUAL-057acbd-2026-12-06-checks.txt). Older report links to shared filenames now resolve to new captures; use the preserved subdirectory for old bytes. Earlier report/log content was not edited.

Checks output retains complete captured commands and probe JSON with machine paths redacted. PowerShell adds NativeCommandError formatting around stderr; some Unicode reporter glyphs were substituted during capture. Counts/exits remain intact. One shell call preparing the probe was rejected before execution; filesystem API preparation succeeded. The probe itself ran once.

**Not run or uncertified:** executed old-panel mutation assertion; custom focused skip-link behavior; exact per-size numeric widths; exhaustive all-page/hidden-state accessibility, screen-reader/full WCAG audit; non-Chromium browsers; live provider/audio/video and real-session continuity; process ancestry/no-key runtime audit beyond supplied setup; production security; publication-history scan/remediation; publication test scripts; final whole-worktree scan after new evidence; Claude follow-up review and owner acceptance. The required current-file scan ran once before later evidence. No isolated copy was created because the owner required this worktree and running servers; clean tracked committed source was verified here, but the separate clean-copy gate is not certified.

No Git writes, application/test/config/package edits, browser-installation edits, server start/restart/stop, push, merge, deployment, migration, real records, secret-file reads or provider contact occurred. Build/test tools produced normal ignored artifacts. Historical/production-readiness gates remain open.
