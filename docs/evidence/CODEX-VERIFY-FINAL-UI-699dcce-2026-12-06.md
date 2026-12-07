# Independent UI verification — 2026-12-06

Verdict: **CHANGES_REQUIRED**. The maintained suites, build and axe audit passed. The single permitted typecheck failed before dependency restoration, and an independently reproduced reduced-motion preference-change race violates the instant-transition requirement. No application correction was made.

Verified HEAD: `699dcceeb30f27a051a39e55fd43cdb67658de3a`. Codex independently executed these checks; this is neither Claude review nor owner acceptance. Date is local America/New_York; execution extended into December 7 UTC.

## Required commands

Each required command ran once, sequentially. Exit codes are actual process results.

| Check | Exit | Observed result |
| --- | --- | --- |
| `npm.cmd run typecheck` | 1 | Seven diagnostics: missing `@axe-core/playwright` module plus six consequent implicit-any errors in the accessibility spec. Run occurred before lockfile installation. |
| `npx.cmd vitest run --no-cache --reporter=verbose` | 0 | **1,939 passed, 0 failed; 142 files passed**. Duration 572.06 s. No timeout/file rerun. |
| `npm.cmd run build` | 0 | Vite 6.4.6; 150 modules transformed. Mixed static/dynamic import and >500 kB chunk warnings. |
| `node scripts/check-publication-safety.mjs` | 0 | No prohibited content in current tracked/untracked files at execution. This preceded creation of these two reports. |
| `npx.cmd playwright test --config playwright.config.ts` | 0 | Natural exit: **79 passed, 0 failed, 3 skipped**, 3.8 min. |
| `node scripts/axe-audit.mjs` | 0 | **0 violating nodes across 12 combinations**. Each combination completed with an empty violations array. |

Browser commands used `PLAYWRIGHT_BROWSERS_PATH=<worktree>/.pw-browsers`; the suite additionally used `PSC_E2E_EXTERNAL_SERVER=1`. No supplied server was started or stopped. Browser suite skips: desktop-only companion test on chromium-narrow, and two back/forward-cache restoration tests on chromium-narrow. Their desktop counterparts passed.

## Required corrections / unresolved verification

1. **Reduced-motion dynamic-change race (medium; required correction).** On a settled dashboard with normal motion, call `page.emulateMedia({ reducedMotion: 'reduce' })` and immediately navigate in-document to `/legal`. The same host calls `Element.animate` with **duration 300 ms**, while a synchronous `matchMedia('(prefers-reduced-motion: reduce)').matches` check inside that call is already **true**. Immediately afterward the host has **one active animation**. This appeared in the completed storyboard probe and reproduced in a separate minimal follow-up. Reduced motion configured before navigation/page load, or given two animation frames to settle after emulation, yields **zero calls and zero active animations** on both outbound and return routes. The static preference path works; immediate preference changes are not fully honored. Likely cause, inferred from source: `useMediaQuery` stores the change through React state (MyraCompanionHost.tsx:40–45), while the FLIP guard reads that cached value (line 256). The 300 ms call is at lines 265–270. No fix, new regression test, or post-fix retest is certified.
2. **Typecheck remains uncertified after dependency restoration.** Its only run exited 1 because axe was absent locally. The exact lockfile was subsequently installed successfully. The requested run-once constraint was preserved; no passing post-install typecheck is claimed. This observed tooling failure is not presented as proof of an application TypeScript defect.

## Visual and behavioral evidence

The read-only browser probes used 1440 × 900 Chromium, fresh contexts and external HTTP-request blocking. They instrumented the native animation method, delegating to the original implementation, and retained a direct DOM reference to compare node identity. Navigation used a temporary same-origin anchor handled by the existing shell, since the dashboard has no direct `/legal` anchor. No source/test/config files were changed.

- Dashboard: **one `[data-myra-companion]` host**, docked/expanded; no `.dash-hero`, no “Hi, I'm Myra” heading, no “Your choice” banner and zero Small/Medium/Large buttons. There are **two portrait images within that single card**: one accessible header image and one decorative idle-video placeholder. There is no second companion or separate hero avatar. A literal requirement for only one image, rather than one companion, would remain unmet.
- Normal-motion dashboard → legal: **same DOM node**, docked → minimised corner PiP, one native transform/opacity animation of **300 ms**. Settled corner box: x=1040, y=814.40625, width=384, height=69.59375, right=1424, bottom=884.
- Legal → dashboard: **same DOM node**, restored docked card, another **300 ms** transform. Before/restored screenshots have identical SHA-256 hashes.
- Entire completed probe: **0 avatar bootstrap/token requests; 0 attempted external HTTP origins**. Consent remained unchecked, Start disabled, phase idle. Start was never pressed; no live provider operation was tested.
- Expanded PiP on `/legal`: jurisdiction, date, query textarea, search and official-source actions are clear of the companion; checked control centers receive pointer hits. The query textarea was checked separately after the initial control enumeration omitted textareas.
- Expanded PiP on `/dashboard/review`: all ten enumerated visible main controls, including review action, detail selector, page input, statement textarea and Save, have no rectangle intersection with the companion. Visual inspection confirms a separate right column.
- Dashboard language switch: `html.lang=es`, heading “Le damos la bienvenida de nuevo”, Spanish Start disabled and consent false; switching back gives `html.lang=en`, heading “Welcome back”. Synthetic case fixture prose still includes English text; complete translation of fixture content is not claimed.
- Reduced-motion initial/settled behavior passes; the immediate-change exception is recorded above rather than hidden by a delay.

Screenshots and raw observations are local generated artifacts, **ignored by Git**, in `test-results/codex-final-ui-699dcce-completed/`:

| Artifact | Purpose |
| --- | --- |
| `dashboard-before.png` | Docked card before navigation |
| `legal-pip-after.png` | Same node settled in corner PiP |
| `dashboard-restored.png` | Restored dashboard |
| `legal-expanded.png` | Expanded PiP clear of legal controls |
| `review-expanded.png` | Expanded PiP clear of review controls |
| `dashboard-spanish-settled.png` | Settled Spanish dashboard |
| `observations.json` | DOM identity, animation frames/durations, language, control rectangles, request counters |
| `reduced-motion-followup.json` | Initial, dynamic-settled and dynamic-immediate comparison |
| `contrast.json` | Previously failing meta span and contrast calculation |
| `legal-query.json` | Query textarea hit/overlap check |

`dashboard-spanish.png` in that directory was captured during a transition; use the explicitly settled screenshot for layout assessment. Earlier probe artifacts remain in `test-results/codex-final-ui-699dcce/`. These are not new tracked evidence or publication approval.

## Accessibility and assertion inspection

The audit covered `/`, `/dashboard`, `/legal`, `/account`, `/myra`, `/dashboard/privacy` at 1440 × 900 and 375 × 667, with tags wcag2a, wcag2aa, wcag21a, wcag21aa and wcag22aa. Every combination reported zero violations. The script can exit 0 despite violations without its optional failure flag; acceptance here uses the actual **zero counts**, not exit status alone.

Independently inspected previously failing node: `.demo-case-card.is-selected .demo-case-meta span:first-child`, text “3 fictional documents”. Computed foreground is `rgb(75, 90, 110)`. Selected-card background gradient endpoints are `rgb(255, 248, 232)` and `rgb(255, 253, 248)`. Standard sRGB luminance calculations give **6.64398:1** and **6.91630:1**, both above 4.5:1. This corroborates the separate axe result.

`tests/e2e/accessibility.spec.ts` imports the real `@axe-core/playwright` builder, runs tagged `.analyze()` against the loaded page, filters returned violations and asserts empty node-target arrays for landing label-content-name-mismatch and dashboard color-contrast. Both tests passed in both projects (four browser executions). They are scoped guards, not assertions that every axe rule passes everywhere.

Comparison against `f0d5e89` found no unjustified assertion weakening in the two requested tests:

- Companion: removed only the obsolete size-button interaction loop, added explicit zero size-group/button assertions, retained actual pointer-hit checks for minimise/expand and retained the header/body non-overlap assertion. The obsolete size persistence checks in AppShell were likewise replaced with absence/tampered-legacy-storage checks; consent, focus and no-network checks remain.
- Landing: accessible-name lookup now follows the visible brand instead of the removed overriding label. It still asserts the `/` destination and adds visible-brand-text validation. Existing fictional/legal boundaries, skip link and health assertions remain. The real axe label/name guard provides independent browser coverage.

## Snapshot, dependencies and boundaries

Implementation/test inventory: committed `apps/web` source, CSS, English/Spanish catalogs, the affected web unit tests including `shell/finalUiDirective.test.tsx`; `tests/e2e/accessibility.spec.ts` and `companion.spec.ts`; `scripts/axe-audit.mjs`; committed package manifest/lockfile and unchanged test/build configs. Full regression also depends on committed `apps/server`, test fixtures/setup, native containment scripts and all maintained unit/e2e files. All were taken from this HEAD, with no tracked overlay at start or final source check.

Runtime/tool versions: Node **26.13.0**, npm **11.20.0**, Vitest **4.1.12**, Playwright **1.65.1**, axe-core and @axe-core/playwright **4.14.1**. Both axe packages are `devDependencies` and have `dev: true` in the lockfile; axe's only additional dependency is axe-core. No production dependency was added by the axe change.

Dependency setup history is retained: initial `npm ci --ignore-scripts --no-audit --no-fund` exited 1 on denied default-cache access; worktree-cache attempt encountered certificate errors and was interrupted (exit 1); retry using `NODE_USE_SYSTEM_CA=1`, cache under test-results, no TLS bypass, no fetch retry, succeeded (367 packages, exit 0). `npm ci` removed the old dependency installation before these failures; the successful retry restored the committed dependency graph before unit/build/browser/axe execution. No manifest or lockfile edit occurred.

`git diff f0d5e89..699dcce -- apps/server` is empty. Auth and avatar consent/token implementation files are unchanged. Inspected UI changes concern duplicate hero/banner/size controls, guidance entry, translation, presentation and motion; no security or consent implementation change was found in the compared range. Fresh unit/browser regressions and the idle consent/network observations support this scoped conclusion; they do not certify all security behavior.

No Git writes, application/test/config edits, supplied-server lifecycle commands, provider requests, pushes, merges or deployments were performed. Existing unrelated untracked baseline reports and design artifacts were preserved. HEAD remained unchanged. The supplied worktree had no tracked overlay, but was not a newly created clean isolated checkout; unrelated untracked evidence remained. Running server provenance/environment was supplied by the owner, not independently reconstructed or inspected for secrets.

## Uncertified items and evidence limitations

- Passing post-install typecheck and correction/retest of immediate reduced-motion changes remain required.
- Three declared browser skips remain unexecuted on chromium-narrow; no full browser-engine matrix, screen-reader review, all-route/all-width overlap certification, or live avatar session is claimed.
- Strict clean-isolated-checkout certification and exact provenance of the pre-existing server processes are not established. No secret files were read to investigate them.
- Playwright output cleanup removed the earlier raw unit log and temporary npm caches. Unit totals, duration and actual exit were observed in the tool transcript; the requested checks text is a contemporaneous summary, not a fabricated full raw unit transcript. Browser/axe logs remain under test-results.
- Two preliminary ad hoc probes exited 1: absent direct `/legal` anchor; then PowerShell stdin encoding changed the Spanish selector to `Espa?ol`. The completed probe uses `button[lang=es]` and exited 0. Required suites were not rerun. A process-metadata diagnostic was denied by the sandbox; no permission bypass or process termination followed.
- Publication scan covered the working files before these new reports; history scan and publication test commands were not run. No publication/production-readiness gate is closed. EXP-05, recovery/backups/no-resurrection, key custody, provider approval and all existing production/owner/reviewer gates remain unchanged.

See the companion `CODEX-VERIFY-FINAL-UI-699dcce-2026-12-06-checks.txt` for the command/result ledger.
