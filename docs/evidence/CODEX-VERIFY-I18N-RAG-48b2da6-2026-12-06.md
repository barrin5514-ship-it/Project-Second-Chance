# Final independent verification: multilingual + authoritative retrieval

**Verdict: PASS for the bounded local candidate.** Independently executed by Codex on December 6, 2026 against detached commit **48b2da69ebfed2303a52aa9740f07a0f018a941d**. This is verification evidence, not owner acceptance, Claude review, publication permission, production certification or merge approval.

Raw output, command headers, test-diff inventory, dependency inventory and executable probe sources: [checks](CODEX-VERIFY-I18N-RAG-48b2da6-2026-12-06-checks.txt).

## Checkpoint and execution boundaries

The first command was `git rev-parse HEAD`; it returned the exact requested full commit. Initial `git status --short` was empty and `git branch --show-current` was empty (detached). Repository ownership was inspected; no trust settings changed. Final HEAD is unchanged and tracked diff is empty. The only added non-ignored files are this report and its checks file. No Git write, application/test/config/package edit, browser installation, provider request, push, merge, deployment or migration was performed.

All heavyweight commands ran sequentially, once each. The existing API on `http://127.0.0.1:3001` and web server on `http://127.0.0.1:5173` were used without starting, restarting or stopping either coordinator server. Browser execution set `PSC_E2E_EXTERNAL_SERVER=1`, which makes `playwright.config.ts` omit `webServer`, and `PLAYWRIGHT_BROWSERS_PATH=<verification-worktree>/.pw-browsers`. No synthetic API intercepts were used by the independent probes. Browser links were inspected without following them; the probes blocked external browser requests. No real environment file or owner runtime records were read. Maintained tests used their existing disposable fixtures; normal ignored build/test artifacts were produced by the requested commands.

Runtime: Node **v26.13.0**, npm **11.20.0**, Vitest **4.1.12**, Vite **6.4.6**; committed Playwright dependency **1.65.1**, TypeScript **5.7.2**. No installation or dependency change occurred. The server isolation/no-key startup is coordinator-supplied; this task did not independently attest the originating integration worktree or inspect its environment. Browser results therefore attest the supplied running services, while source/unit/build results attest the exact detached checkpoint.

Required committed dependencies include the authoritative corpus/service/router and their tests; synthetic legal repository/retrieval/router; server auth/session/boundary/rate-limit wiring; web i18n catalogs/store/selector and translated surfaces; official client/panel and LegalPage; dashboard, foundation, account, companion and speech dependencies; `tests/setup.ts`, `tests/e2e/`, package manifest/lock, TypeScript/Vite/Vitest/Playwright configuration and the publication scanner. The raw inventory lists tracked `apps/`, `tests/` and configuration/package files. No uncommitted implementation or test overlay contributed.

## Executed results

| Check | Actual result | Exit |
| --- | --- | --- |
| `npm.cmd run typecheck` | Passed | 0 |
| `npx.cmd vitest run --no-cache --reporter=verbose` | **1,853 passed, 0 failed; 135 files passed**; 687.59 s | 0 |
| `npm.cmd run build` | Passed; 149 modules transformed | 0 |
| `node scripts/check-publication-safety.mjs` | No prohibited current-file content found | 0 |
| `npx.cmd playwright test --config playwright.config.ts` | **73 passed, 0 failed, 3 skipped**, 76 scheduled; 3.8 min | **Natural 0** |
| Original temporary browser probe | 6 checks passed; stopped on a verifier assertion defect described below | **1** |
| Temporary continuation probe | **14 checks passed, 0 failed**, including repeated synthetic-account setup | 0 |
| Temporary catalog probe via `node --import tsx` | 6 sources, 6 covered scenarios, bilingual summaries and 6 scenario searches passed | 0 |

No unit test timed out or failed; no isolated-file rerun or contention classification was needed. Browser retries remained zero. Playwright and its command returned naturally without termination, interruption, server shutdown or other intervention.

| Browser project | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| chromium | 38 | 0 | 0 |
| chromium-narrow | 35 | 0 | 3 |
| Total | **73** | **0** | **3** |

The three existing conditional narrow skips are the desktop picture-in-picture control test and the two back/forward-cache tests that launch their own desktop Chromium; all three ran and passed in the desktop project. These are skipped narrow combinations, not additional verified narrow coverage.

Warnings retained in raw output: React updates outside `act(...)`, Node's experimental local-storage warning, a color-environment warning, and Vite's static/dynamic import overlap for `myraConversationClient.ts`. None produced a failed maintained test or nonzero build exit.

### Verifier harness incidents, preserved

Windows PowerShell 5.1 blocked an unsigned temporary logging helper before it could launch the build. The build subsequently ran once as a direct command; execution policy and sandbox settings were not changed. A supplemental log append attempted while the unit command held the file open was refused; the inspection inventory was appended after the unit run. Neither event was an application failure or a second execution of a required check. Mixed Windows text encodings were normalized to UTF-8 and absolute user/worktree prefixes redacted; assertions, warnings, counts and exit codes remain in the checks file.

The original browser probe's seventh check used `doesNotMatch(/official source|fuente oficial/i)` against the entire `.legal-results` container. That matched the correct negative sentence **“This is not an official source”** and the separately labelled official panel nested in that container. The probe exited **1**, closed its browser naturally, and did not execute its remaining security assertions. This was a probe defect, not evidence that a synthetic result claimed authority.

The continuation omitted the six completed landing/official checks, repeated only fictional-account setup, and finished the remaining checks. It scoped synthetic assertions to `.legal-match`, required the synthetic badge, retained the explicit negative authority sentence, required zero links and zero official badges within synthetic cards, and checked the real API's synthetic flags. It then completed the local security matrix. Its **14/14, exit 0** does not erase the original **6 successful checks followed by exit 1**. There were 19 distinct completed probe check groups, plus one repeated setup group; there was no full-suite rerun.

## Per-area evidence

### Language and keyboard access

On `/`, Tab moved from English to Español and Enter selected Spanish. `html[lang]` became `es`; the main heading and navigation showed Spanish, including “Iniciar sesión” and “Privacidad”; the selector group became “Idioma” and reported `aria-pressed=true`. Reload retained Spanish and `psc.language=es`. Space selected English, and another reload retained `html[lang=en]` and `psc.language=en`.

On `/legal`, the labelled Spanish selector and official-search button worked through keyboard focus/Enter. The query control retained its accessible name. Spanish official headings, summaries, button and external-link accessible names were verified in the actual browser. The full unit run also covered browser-language detection/fallback, cross-tab store synchronization, translated navigation/guidance/consent/deletion surfaces, language persistence, browser read-aloud language selection and honest English-voice disclosure. These checks establish the tested keyboard/name behavior, not a complete screen-reader or WCAG audit.

### Official retrieval and synthetic separation

A unique synthetic `@example.test` account registered and signed in through the real UI/API. In Spanish, `desalojo` followed by **“Buscar fuentes oficiales”** returned HTTP 200 and rendered the HUD rental-assistance card. The real response had `origin=authoritative`, `syntheticOnly=false`, `language=es`, and each match had `synthetic=false`. The rendered Spanish summary matched the API summary; the panel/card used “Fuentes oficiales” / “Fuente oficial”, with no synthetic label in that panel. Its link was HTTPS on the catalog's HUD domain, had `target=_blank` and `rel` containing `noopener`, and had a Spanish accessible name. No example/invalid URL appeared among official cards.

A separate `notice copy` search returned a synthetic passage with `syntheticOnly=true`, `synthetic=true` and `officialUrlTrusted=false`. Its card displayed **SYNTHETIC DEMONSTRATION SOURCE**, synthetic authority/version text and the statement that it is not an official source. Its example URL remained non-clickable text. No official badge or link existed inside the synthetic card. The neighbouring official panel remains a separately identified section.

Source inspection: `legalRoutes.ts` validates `syntheticOnly===true` and `passage.synthetic===true`; `retrievalService.ts` refuses non-synthetic eligible sources, and the repository rejects non-synthetic stored sources. The full suite passed the corresponding adversarial/repository negative tests. `main.ts` constructs the official service from its independent curated catalog, never the synthetic repository/E2E fixtures. The official route's strict field allowlist refuses client fixture flags, and its payload labels every normal catalog match authoritative. This certifies the committed normal wiring; it is not a claim about arbitrary replacement services supplied through test dependency injection.

This is **local keyword retrieval of curated summaries**, with abstention on no match. It is not full-text/embedding RAG, independent legal claim validation, eligibility determination or verified legal advice.

### Official-route security

Inspection of `app.ts`, `auth.ts`, `sessionGuard.ts`, `authoritativeRoutes.ts`, `rateLimiter.ts` and `main.ts` confirmed: no-store; loopback Host; authenticated session; exact allowlisted Origin; maintained synchronizer-token CSRF; per-account rate limit; content type/declared length; strict JSON parser; strict request schema; retrieval. The global parser exempts official and synthetic legal routes, including case/trailing-slash variants, so their local security chain precedes body parsing. The declared-length precheck is 2 KiB, while the JSON parser imposes the tighter actual 1,024-byte limit. Query length is at most 200; result limit is 1–5. Production limiter defaults are 20 requests/minute/account and 1,000 tracked accounts, refusing capacity closed.

In addition to all seven authoritative route tests passing in the full suite (those tests use injected fake auth), the continuation exercised the existing real isolated API with genuine synthetic session/CSRF state:

| Negative path | Actual HTTP status |
| --- | ---: |
| Foreign Host | 403 |
| Anonymous request | 401 |
| Foreign / missing Origin | 403 / 403 |
| Missing CSRF | 403 |
| Non-JSON content type | 415 |
| Oversized body / tighter parser limit | 413 / 413 |
| Extra `synthetic` field / malformed JSON | 400 / 400 |
| Per-account budget exhausted | 429, with Retry-After |

The rate-limit loop accepted 15 requests before 429; earlier parser/schema checks had already consumed five slots on that fresh account. No response is claimed to prove broader production security.

### Catalog and translation scope

The catalog probe executed the committed catalog guard and independently checked every URL against the expected hosts, HTTPS, absence of placeholder markers, and nonempty distinct English/Spanish summaries. All six representative queries returned authoritative matches. No external page was fetched.

| Scenario | Catalog coverage |
| --- | --- |
| Employment | dol.georgia.gov |
| Court notices | georgiacourts.gov |
| Expungement | supremecourt.nebraska.gov |
| Reentry | dcs.georgia.gov |
| Housing | www.hud.gov; dca.ga.gov |
| Probation | dcs.georgia.gov |

English remains in the recorded intro audio/video, captions and transcript; live avatar voice/captions; legal query/jurisdiction/date labels and synthetic search/results metadata, passages and errors; registration/sign-in and case/document forms; and substantial dashboard bodies such as document review, employment/action-plan, court-record guidance, privacy details and assistant content. Official source titles/agency names remain their proper English names. The deletion confirmation keyword remains `DELETE`. Spanish explanatory notes disclose the English intro/live voice and the absence of translated synthetic summaries. This is an initial English/Spanish interface layer, not complete translation or multilingual live-voice certification.

## Assertion-diff inspection

Reviewed test diffs for all requested commits, including the merge against both parents:

- `4e6c21c`: two new server test files (62 and 133 added lines); no existing test assertion removed.
- `577922f`: six new i18n/client test or utility files; zero deletions in test diffs.
- `6c61c78`: against its first parent, imports those new i18n tests unchanged; against its second parent, adds the two official server test files. No merge-specific removal of existing assertions.
- `f229113`: adds official client/panel tests. The sole existing test assertion edit changes `screen.getByText(/not legal advice/i)` to `screen.getAllByText(/not legal advice/i).length > 0`.

That last query is **page-wide, not scoped to the original disclaimer**. Literally, it relaxes uniqueness and by itself can succeed on an official-panel occurrence rather than the original page boundary. It is therefore inaccurate to say every assertion is textually unchanged or equally selective. It does not remove net disclaimer-presence behavior from this candidate: `translatedSurfaces.test.tsx` separately asserts the exact English and Spanish `legal.disclaimer`, and the original test still asserts the synthetic boundary. Those tests all passed. No existing authentication, synthetic-only, citation-integrity, authority, consent or negative-path safety assertion was removed or weakened in these four diffs. The lost duplicate-match rejection is the identified selectivity reduction; it is appropriate for the intentionally added second disclaimer and is not a blocker for this bounded candidate.

## Unrun and uncertified gates

All requested check areas were completed, with the verifier-probe exception and continuation explicitly recorded above. The three narrow conditional combinations remain skipped. No additional full suite, unit isolation retry or provider smoke test ran.

Live URL reachability, current legal accuracy/translation expertise, authoritative claim-to-source entailment, live avatar/voice/provider behavior, non-Chromium browsers, a full Spanish visual/screen-reader audit, and production security are **uncertified**. Builder historical RED/GREEN ordering was not independently re-created by this verification. No claim is made that this task performed Claude review or verified BGLAD execution.

`test:publication`, publication-history scan/tests and unrelated production/readiness suites were not separately run; no staging or publication occurred. The required current-file publication scan passed at its execution point; final evidence files also received a focused exported-rule text/path check. Existing publication-history, EXP-05/key-custody, backup/recovery and other owner/production gates remain in force. This scoped PASS closes none of those gates.
