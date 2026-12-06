# Codex final i18n confirmation — 2026-12-06

**PASS for the requested final confirmation.** The previous Spanish dashboard finding is resolved on exact committed snapshot `5c5ec3fd7a97106a1a3514f9fcada68c2ed44f34` (`5c5ec3f`, integrating `3b8fbeb`). This adds fresh evidence; it does not replace the earlier CHANGES_REQUIRED report for `24f4fd7`.

The first command was `git rev-parse HEAD`, which returned the hash above. All commands used the designated verification worktree. No Git write, application/test/configuration/package/browser-binary edit, server start/restart/stop, provider request, push, merge, deployment or migration occurred. The two prior untracked evidence files were preserved. Only this report and its checks file were added as non-ignored worktree files; required build/test commands also produced their normal ignored artifacts. Temporary probe/inspection scripts were written only to OS temp.

## Required checks

Each heavyweight command ran once, sequentially. There were no maintained-suite reruns.

| Check | Command | Result | Exit |
| --- | --- | --- | ---: |
| 1 | `npm.cmd run typecheck` | PASS | 0 |
| 2 | `npx.cmd vitest run --no-cache --reporter=verbose` | **137 files, 1,878 tests passed; 0 failed**, 511.09 seconds | 0 |
| 3 | `npm.cmd run build` | PASS; Vite 6.4.6, 150 modules | 0 |
| 4 | `node scripts/check-publication-safety.mjs` | No prohibited current-file content found at scan time | 0 |
| 5 | `npx.cmd playwright test --config playwright.config.ts` | **73 passed, 0 failed, 3 skipped**, 2.3 minutes | **Natural 0** |

Browser environment: `PLAYWRIGHT_BROWSERS_PATH=<verification-worktree>/.pw-browsers`, `PSC_E2E_EXTERNAL_SERVER=1`. The existing configuration therefore disabled `webServer`; the supplied API on loopback port 3001 and web server on port 5173 remained running. The runner returned naturally without interruption, termination or server cleanup intervention.

| Browser project | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| chromium | 38 | 0 | 0 |
| chromium-narrow | 35 | 0 | 3 |
| Total | 73 | 0 | 3 |

The three skips are the narrow project's desktop-only companion check and two back/forward-cache checks that launch their own desktop Chromium. No unit test timed out, so the conditional isolated-file rerun and contention classification did not apply.

Versions observed: Node `v26.13.0`, npm `11.20.0`, Vitest `4.1.12`; installed Playwright `1.65.1`. React `act(...)`, Node localStorage and color-environment warnings remain in the output. Build reported the existing static/dynamic import chunking warning for `myraConversationClient.ts`; its exit was 0. PowerShell rendered native stderr warnings as NativeCommandError records; the separately captured native exit codes above remain authoritative.

## Previous-finding recheck and Spanish spot checks

Temporary independent Playwright probes used real local Chromium and the existing local servers. External origins and local live-token/session endpoints were intercepted and refused. Both probes recorded **zero external or live-session attempts**. Official source links were inspected without following them. One fictional account and one synthetic case were created in the supplied isolated runtime; no account or case deletion was executed by the probe.

| Requirement | Fresh evidence |
| --- | --- |
| Dashboard choice | With `html[lang=es]`, the exact question is “¿Quiere que le guíe en esto o prefiere hacerlo por su cuenta?”; both “Guíeme paso a paso” and “Exploraré por mi cuenta” are visible. The old English question is absent. |
| Guided walkthrough | All five Spanish headings, body text, step counts, action buttons, previous/explore controls and next/finish actions passed. Completion heading, restart/explore buttons and live-Myra link passed in the focused addendum. |
| Fictional cases | Spanish section heading and intro, reset action, all six status/document-count/progress labels and document-state labels passed. Selecting all six cases and resetting to Jordan passed, including the Spanish reset announcement. |
| English fixture islands | Every inspected case name/title across six cards and every document name across all six selected cases has explicit `lang=en`; selected detail titles also have `lang=en`. Source inspection confirms the same treatment for situations, next steps, task text, resources and activity. Translated controls remain outside these English islands. |
| Dashboard narrow width | At **375×667**, viewport, document scroll width and body scroll width were **375/375/375** with Spanish selected. No horizontal overflow. |
| `/account` | Spanish account/create/sign-in headings and signed-in heading passed through actual fictional account registration/sign-in. |
| Destructive confirmation | Spanish dialog title, all consequence sentences, confirmation/cancel actions and “Escriba DELETE para confirmar” passed. `ELIMINAR` produced Spanish validation with zero reauthentication/deletion requests. Literal `DELETE` advanced to exactly one intercepted reauthentication request; a simulated refusal prevented deletion, and the dialog was canceled. |
| `/cases` | Spanish private-case heading, create/save/upload/delete actions and case-deletion confirmation/cancel wording passed. Confirmation was canceled without deleting the case. |
| `/legal` | Spanish question, jurisdiction and reference-date labels and synthetic-search action passed. Three locally retrieved official-source cards showed Spanish summaries/limitations, “Fuente oficial”, “Límites:” and “Abrir página oficial”; cards carried `lang=es` and links retained `_blank`/`noopener`. Institutional names stayed as catalog proper names. |
| Consent/live voice | The focused addendum observed the unchanged Spanish disclosure that live Myra voice remains English until a Spanish persona is approved. Consent was unchecked and Start disabled. No session started. |

**Probe provenance:** The first probe returned **8 passed / 2 failed, natural exit 1**. Both failures were probe defects: it required the guided badge to be visible at the mobile width where existing CSS hides `.guided-panel-media`, and referenced nonexistent `es.myra` instead of `es.myraPage`. The focused addendum corrected only the temporary probe, used desktop width for all five guided steps, and opened the companion via its actual global expand control. It returned **3 passed / 0 failed, natural exit 0**. Initial output is retained; these corrections did not rerun a maintained heavyweight check or change an application assertion. Narrow-width certification above covers the dashboard choice/gallery state, not every guided step at mobile width.

## Inspection and checkpoint integrity

- `git diff fd017ac..5c5ec3f -- '*test*' '*spec*'` contains only the added `translatedDashboard.test.tsx`: **189 added / 0 removed lines**. No existing assertion, timeout or retry was weakened or edited in the requested range.
- Catalog parity: **501 English / 501 Spanish string leaves**, identical key sets. The only empty Spanish leaves are the two pre-existing optional account/general guide links. Programmatic comparison confirmed all 15 pre-existing top-level catalog groups are unchanged in both languages; the two new dashboard groups add 62 leaves per language.
- Application changes in this range are confined to GuidanceAssistant, DemoCases and the two catalogs. Inspection of the component diff confirms translation lookup/formatting and English fixture tags preserve the step view sequence, explicit choices, navigation and reset behavior.
- Consent/provider lifecycle code, server code, maintained browser tests, Playwright configuration and Vitest configuration have no diff in this range. Existing consent/auto-start regression tests passed in the full suite. The English-live-voice disclosure is byte-for-byte identical as a catalog value in both languages.
- Implementation inventory: `apps/web/src/dashboard/GuidanceAssistant.tsx`, `apps/web/src/dashboard/DemoCases.tsx`, `apps/web/src/i18n/messages/en.ts`, `apps/web/src/i18n/messages/es.ts`; added regression dependency `apps/web/src/i18n/translatedDashboard.test.tsx`. Source/test dependencies are the committed application, server, tests, scripts, package manifests/lockfile and compiler/test/build configurations. Existing installed dependencies/browser binaries supplied the runtime. No uncommitted implementation/test overlay contributed.
- Final read-only checks confirmed HEAD remains the exact hash above and tracked diff is empty. The only non-ignored additions are this run's two evidence files and the two preserved earlier evidence files.

## Limitations and retained gates

All eight requested check groups ran; none remains unrun or uncertified within the stated observations. This confirms the bounded i18n correction, not broader sitewide translation or production/security readiness. The supplied running servers' source hash and no-key launch provenance were provided by the owner; no independent server build-identity endpoint attestation or owner-runtime inspection was performed.

No live-provider behavior/performance, Spanish live voice, real records, production key custody, recovery/backups, production security acceptance or publication-history remediation is certified. No additional publication-test/history commands were run; the requested current-file scan does not certify history, and no staging/publication occurred. Existing production and owner approval gates remain open. This report is Codex verification, not a claim of a new Claude review or owner merge approval.

The [checks file](CODEX-VERIFY-FINAL-I18N-5c5ec3f-2026-12-06-checks.txt) preserves full command/test/probe output and read-only inspection evidence. Machine-specific worktree/temp paths were replaced with placeholders and text normalized to UTF-8 for publication safety; underlying outcomes/counts were not changed. Unredacted local captures and the temporary scripts remain in OS temp. The required current-file scan ran once before the final report was written; a separate exported-rule check of the two completed evidence files found no prohibited content (exit 0). Its initial inline helper lost quotes through PowerShell and exited 1 before evaluating the rules; the corrected OS-temp helper succeeded. Both outputs remain recorded. No maintained check was repeated because of this helper error.
