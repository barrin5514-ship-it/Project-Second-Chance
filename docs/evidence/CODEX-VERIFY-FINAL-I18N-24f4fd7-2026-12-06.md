# Codex final i18n confirmation — 2026-12-06

**CHANGES_REQUIRED.** The maintained checks pass, but required check **6c fails**: the Spanish dashboard still displays English headings and primary controls. No application correction was made.

Verified detached snapshot: `24f4fd786e7b8a79173361da9ba4131ccf68eb7c` (`24f4fd7`, merging `fd017ac`). The first command confirmed this exact HEAD. Initial tracked/untracked status was clean. All work stayed in the designated verification worktree; no Git write, provider request, server lifecycle operation, package/configuration/test/application edit, push, merge or deployment occurred.

## Blocking findings

1. **Dashboard onboarding remains English (check 6c).** With Español selected and `html[lang="es"]`, `/dashboard` displays “Would you like me to guide you through this, or would you prefer to do it yourself?”, “Guide me step by step” and “I’ll explore on my own”. The focused probe observed these elements inheriting `lang="es"`. Source: [GuidanceAssistant.tsx](../../apps/web/src/dashboard/GuidanceAssistant.tsx#L98), particularly lines 98–109. These are primary choices, not server-provided legal passages.
2. **Dashboard fictional-case gallery remains English (check 6c).** The same page displays “Six synthetic cases for rehearsals”, “Reset demo view”, English case/action labels, statuses and document/task labels, all inheriting `lang="es"`. Source: [DemoCases.tsx](../../apps/web/src/dashboard/DemoCases.tsx#L18), [demoCaseData.ts](../../apps/web/src/dashboard/demoCaseData.ts#L24); embedded by [DashboardApp.tsx](../../apps/web/src/dashboard/DashboardApp.tsx#L346). The focused no-English assertions both failed, receiving one English heading where zero was required.

These components predate this merge; their presence still prevents confirmation of the requested Spanish dashboard coverage. Translate their user-facing controls/content and independently reverify the resulting committed snapshot. Do not remove or relax existing English assertions.

## Required command results

Each heavyweight command ran once, sequentially. No maintained suite was repeated.

| Check | Exact command | Result | Exit |
| --- | --- | --- | --- |
| 1 | `npm.cmd run typecheck` | PASS | 0 |
| 2 | `npx.cmd vitest run --no-cache --reporter=verbose` | **136 files / 1,870 tests passed**, 0 failed; 811.74 s | 0 |
| 3 | `npm.cmd run build` | PASS; Vite 6.4.6, 150 modules | 0 |
| 4 | `node scripts/check-publication-safety.mjs` | No prohibited current-file content at scan time | 0 |
| 5 | `npx.cmd playwright test --config playwright.config.ts` | **73 passed / 0 failed / 3 skipped**, about 4 minutes | **Natural 0**, signal null |

Browser environment: `PLAYWRIGHT_BROWSERS_PATH=<verification-worktree>/.pw-browsers`, `PSC_E2E_EXTERNAL_SERVER=1`. The existing API/web servers were used; Playwright's `webServer` was disabled by the existing configuration. No server was started, restarted or stopped; no runner was killed to obtain an exit.

| Browser project | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| chromium | 38 | 0 | 0 |
| chromium-narrow | 35 | 0 | 3 |
| Total | 73 | 0 | 3 |

The skips are the narrow project's desktop companion case and two back/forward-cache cases that launch their own desktop Chromium. There was no unit timeout, so the conditional isolated-file rerun/contention classification was not needed. React `act(...)`, Node localStorage experimental and color-environment warnings remain visible in the raw log. Build emitted a static/dynamic import chunking warning for `myraConversationClient.ts`; build still exited 0.

Versions observed: Node `v26.13.0`, npm `11.20.0`, Vitest `4.1.12`, installed Playwright package `1.65.1`.

## Targeted Spanish browser evidence

Temporary Playwright scripts lived only in OS temp. They used fresh synthetic `@example.test` accounts, real local servers and Chromium. External browser requests and local avatar token/session requests were intercepted and refused; **zero such requests were attempted**. Official catalog links were inspected without following them.

| Requirement | Evidence / outcome |
| --- | --- |
| 6a | PASS: Español sets document `lang=es`; Spanish landing heading and Comenzar action visible; Spanish persists after reload; switching back sets `lang=en`. |
| 6b form/errors/status | PASS after correcting the probe's URL matcher: Spanish query/jurisdiction/date labels, submit action, empty-query validation, abstention and simulated 503 unavailable message. Spanish retrieval uses `/api/legal/retrieve?lang=es`. |
| 6b synthetic results | PASS: Spanish result headings/metadata labels and `FUENTE SINTÉTICA DE DEMOSTRACIÓN`; response `syntheticOnly:true`. English source title, authority and passage carry `lang=en`. The page truthfully discloses that a Spanish summary is unavailable for the fixture. |
| 6b official cards | PASS: Spanish summaries, limitations, badge and open action; `language:es`, `origin:authoritative`, `syntheticOnly:false`. Verified HTTPS catalog links for `dol.georgia.gov`, `georgiacourts.gov`, `supremecourt.nebraska.gov`, `dcs.georgia.gov`, `www.hud.gov/topics/rental_assistance` and `dca.ga.gov`; every inspected link has `target=_blank` and `rel` containing `noopener` (also noreferrer). Institutional proper names remain as catalog names. |
| 6c account/cases/Myra | PASS for the observed normal primary surfaces: Spanish account creation/sign-in/signed-in actions; Casos privados / Crear caso; Orientación de Myra / permission controls / Su pregunta / Enviar. |
| 6c dashboard | **FAIL**: translated hero/navigation/actions coexist with the two English primary surfaces listed above. English-free coverage cannot be certified. |
| 6d | PASS: Spanish confirmation label still requires literal `DELETE`. With a synthetic password and acknowledgment, `ELIMINAR` produced Spanish validation and zero reauthentication/deletion requests; `DELETE` advanced to exactly one intercepted reauthentication request. The probe mocked refusal there, so it executed no account deletion. Existing full-suite destructive-gate tests also passed. |
| 6e | PASS: at 375×667, landing and legal page document/body scroll widths were both 375. A further check with Spanish legal results displayed also measured 375/375. |
| 7c browser | PASS: opening the companion showed the Spanish disclosure that the live avatar voice remains English until a Spanish persona is approved; consent remained unchecked and Start disabled. No live session began. |

**Probe provenance:** The original probe recorded **16 passed / 2 failed, natural exit 1**. Its two legal checks used an incorrect matcher omitting `?lang=es`; these were probe defects, not established application failures. Its initial dashboard PASS also used an incomplete English denylist and is **invalid for the no-English-leak requirement**. Raw output is preserved unchanged except path redaction/encoding normalization. A focused addendum corrected only the temporary probe: **4 passed / 2 failed, natural exit 1**. Corrected legal checks passed; the two explicit dashboard English-leak checks failed. These are not full-suite reruns or a unit contention classification.

## Inspection and checkpoint integrity

- **7a:** `git diff HEAD^1 HEAD -- '*test*' '*spec*'` shows only the new `translatedPages.test.tsx`: **461 added / 0 removed lines**. Existing assertions removed or relaxed: **none**. The application/test snapshot also matches merge parent `fd017ac`; the diff against that parent contains only two documentation files.
- **7b:** Programmatic catalog inspection found **439 English / 439 Spanish leaves**, equal key sets, including **259 new leaves with no empty Spanish string**. Two pre-existing empty optional guide links (`guidance.guides.account.link`, `guidance.guides.general.link`) are not new translation values. Synthetic retrieval remains `syntheticOnly:true`; official retrieval remains `syntheticOnly:false`, `origin:authoritative`, using its separate authoritative catalog. No synthetic corpus is imported by the authoritative retrieval service.
- **7c:** The merge leaves provider panels, companion lifecycle, voice-control implementation, language persistence and server routes unchanged. Myra permission/lifecycle changes were inspected as translated copy/state-message keys; consent checks and explicit action requirements remain. Existing consent/auto-start tests passed. No Spanish live voice, live provider performance or live provider teardown is certified.
- Implementation inventory: the nine merge-changed files are AccountPage, CasesPage, DashboardApp, WithEmail, English/Spanish catalogs, translatedPages tests, LegalPage and MyraPage. Source/test dependencies are the committed `apps/`, `tests/`, `scripts/`, package manifests/lockfile and TypeScript/Vite/Vitest/Playwright configuration. Installed dependencies and existing browser binaries supplied the runtime. No uncommitted overlay contributed implementation or tests. Final Git checks are appended to the raw output.

## Limits and retained gates

All requested command groups and inspections ran. **Overall PASS is withheld solely because the requested dashboard Spanish coverage fails.** The two original probe harness failures and its superseded dashboard claim remain disclosed above.

This is verification of local fictional behavior, not production/security acceptance or owner merge approval. Browser tests exercised the owner-supplied already-running integration servers; their loaded source hash/no-key launch provenance was supplied by the owner, not independently attested through a server build-identity endpoint. Static checks and unit tests used the exact detached commit.

No live provider, real records, vendor contact, official-page network fetch, production key/runtime inspection, new TDD implementation or history-publication check was performed. Current-file publication scanning does not certify Git history. No staging/publication occurred, so publication test/history gates and all previously open production gates remain open. Broader sitewide English-free coverage is also not certified: the landing capture includes existing English voice-help/service copy. This does not negate the demonstrated landing language-switch behavior.

The raw output file retains full command/test output; only machine-specific paths are redacted and the initial mixed PowerShell encoding was normalized to UTF-8. An unredacted local capture remains in OS temp. The inspection output's first append hit a log-sharing error; its successful read-only rerun is identified in the log. No maintained test command was rerun because of that logging issue.
