# Myra UI phase 1 — consent guidance and findings corrections (2026-12-02)

Scope: owner-authorized controlled Myra integration. **No external provider activation, paid request, subscription change or spending occurred.** Local synthetic guidance only. Not owner acceptance, security certification, merge or publication approval.

## Delivered UI

- `/myra` page (`MyraPage.tsx`, `myraClient.ts`) with:
  - explicit revocable permission; actual scope described as remembered account-wide while each answer uses only the currently selected case’s confirmed details;
  - owned-case selector; text chat with synthetic claim-gated citations, uncertainty and confirmed-detail count;
  - safe unavailable/fallback text and no misleading “live AI provider” claim;
  - optional separate bounded `/mira` avatar link with text fallback; no shared transcript/voice activation;
  - no auto-send/file/eligibility/deadline/outcome decision.
- `/myra` route in `main.tsx`; dashboard assistant link.

## Codex findings and prospective RED/GREEN corrections

Independent Codex verification of the initial UI (commit `25239c9`, page `82a38b0`) confirmed full 1292/1292, Playwright 28/28 and both integrated probes, but returned CHANGES_REQUIRED with five findings. Tests were written before corrections for F1/F2/F4/F5; the F3 server bound test and client long-response test were also written before their fixes.

- **F1 pending guidance after revoke:** delayed guidance could repopulate the cleared conversation. RED test failed; fixed with session/consent generation capture; responses from an earlier consent generation are discarded. GREEN test passes.
- **F2 session change:** private conversation/case state persisted across auth-session change. RED test failed; fixed with session-change subscription, focus/safety revalidation, generation invalidation, private-state clearing and signed-out state. GREEN test passes.
- **F3 response budget mismatch:** server could produce a 3,759-character valid reply while UI rejected >3,000. Server now bounds guidance to 4,000 characters with explicit shortened-response suffix/uncertainty; client accepts up to 5,000. Boundary tests pass.
- **F4 consent scope wording:** corrected to accurately describe durable account-wide permission and selected-case use, rather than implying a one-case grant.
- **F5 fallback assurance:** changed to “could not receive or validate a response… No external AI provider received your information” rather than claiming nothing was sent/saved.
- Additional client contract tests cover long valid responses, unbounded/malformed rejection, and unavailable responses.

## Verification

- Direct Myra tests: page **9/9**, client **3/3**.
- Full maintained UI: **1299/1299**, 80 files; typecheck/build/publication 12/12/secrets PASS.
- Dashboard Playwright: **28/28**.
- Integrated synthetic probe on **Chromium and Firefox 159.0 PASS** with all flags including `myraConsentGuidanceReady` and `myraRevokeReady`; no page errors/provider/off-site calls; temp/ports cleaned.
- Server side: persistence `133b41e` — full **1133/1133**, API **899/899**, typecheck/build/audit/publication 12/12/secrets; test coverage includes consent headers, context-only confirmed data and response bound.

## Recorded deviations / limits

- Initial implementation scaffolds (server and UI) preceded their behavioral tests; this remains a recorded TDD-process deviation requiring owner disposition. It is not claimed as prospective RED evidence. The findings corrections above did use prospective RED tests.
- No external AI/provider, voice coupling/shared transcript, real legal sources, real records or provider activation; `/mira` remains a separate bounded prototype and text fallback.
- No account deletion/backup recovery, full WCAG/screen-reader, R13/R19, publication-history or owner acceptance; all gates remain OPEN.
- Fresh independent Codex verification of the corrected UI/server commits is requested. Frozen `e6a4316` and verified rehearsal candidate backend `4c60089`/UI `4843b34` are preserved.

## Dated amendment — second independent review V1-V3 (2026-12-02)

Codex verification of 2c3082a confirmed targeted Myra 12/12 and both integrated probes, and confirmed the original F1/F2/F3/F4/F5 fixes, but returned CHANGES_REQUIRED for three remaining UI issues and two trailing blank lines. Prospective RED tests were added for V1-V3 before the fixes:

- **V1** Discarding a reply after revoke returned before clearing `busy`, so Send stayed disabled. Fixed by clearing busy before stale-response checks; test types a new question after revoke + deferred reply and asserts Send enabled.
- **V2** Same-account replacement session kept the old transcript because only user id was compared. Added a Myra session-reference read (`X-PSC-Session-Ref` via `/api/auth/me`); focus/session revalidation now compares session reference, clears messages/busy, drops account-bound permission locally, and shows a session-changed notice. Test changes only the session reference while keeping the same user and asserts the transcript is cleared/permission off.
- **V3** Session-check error screen still falsely assured the user that nothing was sent or saved. Replaced with truthful copy: conversation cleared, no external AI provider received information. Test forces a post-success session-check failure and asserts the old assurance is absent, canary is cleared, and no provider received data.
- Removed trailing EOF blank lines; `git diff --check` clean.

Correction validation: Myra page **11/11**, client **3/3**; full **1301/1301**, 80 files, Playwright **28/28**, typecheck/build/publication 12/12/secrets PASS; integrated Chromium and Firefox probes PASS including Myra consent/revoke. Remaining independently noted gaps: cross-tab revoke, initial-loading races, delayed session-validation races; not claimed as verified. Fresh independent verification of this correction commit requested; original TDD scaffold deviation remains owner disposition.

## Dated amendment — third independent review V4-V5 (2026-12-02)

Codex verification of `1e91d5f` confirmed V1-V3, targeted Myra 14/14, server Myra 15/15 and Chromium integrated probe PASS, but returned CHANGES_REQUIRED for two null/cleanup edge cases and independently could not run Firefox because its verifier-local `firefox-1572` executable was absent:

- **V4** A null initial session reference disabled replacement-session detection permanently. Fixed fail-closed: a missing session reference forces document permission OFF, disables grant, and any revalidation while unverified clears messages/draft and keeps permission off; a later non-null reference becomes the new baseline, after which the user can grant again. RED test added with canary reply and null→recovered reference; transcript is cleared and permission remains off until explicit re-grant.
- **V5** Session replacement cleared transcript but left an unsent private draft. Fixed by clearing the query input on every unverified/changed-session cleanup. RED test asserts empty textarea after replacement.
- Added `sessionVerified` state; no account-bound document context is attached while session identity is unverified.
- Firefox verification blocker was verifier-environment only (builder Firefox 159.0 probes had passed): final independent verification must point to the existing builder Playwright browser cache; no browser installation occurred.

Correction validation: Myra page **13/13**, client **3/3**; full **1303/1303**, Playwright **28/28**, typecheck/build/publication 12/12/secrets PASS; integrated Chromium and Firefox 159.0 probes PASS including Myra consent/revoke. No provider activation/spend; all gates remain OPEN.

## Dated amendment — fourth independent review V6 (2026-12-02)

Codex verification of `ef67061` confirmed V4/V5 with targeted Myra 16/16, server 15/15, typecheck, and **both Chromium 159.0 and Firefox 159.0 integrated probes PASS**, but returned CHANGES_REQUIRED for one interleaving:

- **V6** A pending consent grant could resolve after session verification was lost and set permission ON while `sessionVerified` was false, allowing a later request to carry `caseId`. Fixed by capturing the session generation/verified state before grant, rejecting stale grant completions (with a re-grant message), adding a `sessionVerified` ref guard, and requiring `sessionVerified` before attaching `caseId` to any guidance request. Prospective RED test: verified session → pending grant → null session reference/focus fail-closed → grant resolves true → permission remains OFF → guidance call contains no case.

Validation after V6: Myra page **14/14**, client **3/3**; full **1304/1304**, 80 files, Playwright **28/28**, typecheck/build/publication 12/12/secrets PASS; integrated Chromium and Firefox 159.0 probes PASS. Remaining unverified interleavings: cross-tab revocation, initial-loading races and other delayed-validation races; full suites and browser results are builder-run for this last correction. Final independent verification of this correction commit is requested; no provider activation/spend; all gates remain OPEN.

## Final independent verification — Codex PASS (2026-12-02)

Codex independently verified exact UI commit **`b1309ca21f36c95d9737318d5f5a300e9e7529de`** (parent `ef67061`) against exact server **`133b41e0449bc3968735e10bf6f2dcb812d56a99`**:

- UI provenance clean; diff `ef67061..b1309ca` (MyraPage/test/evidence only); diff-check clean.
- Committed Myra suite **17/17**; independent V6/positive-control/replacement-session tests **3/3**; the independent V6 test correctly **failed on the parent** and passed on `b1309ca` (regression sensitivity).
- Verified: pending grant resolving after null-session fail-closed leaves permission OFF; subsequent guidance omits `caseId`; normal verified explicit grant attaches `caseId`; pending grant after non-null replacement is rejected.
- Exact server snapshot Myra suite **15/15**; typecheck PASS.
- Integrated probes: **Chromium 159.0.8154.6 PASS** and **Firefox 159.0 PASS**; Myra consent/revoke flags true, no page errors, ports 3001/5173 free.
- **No confirmed high/medium safety findings in reviewed scope.** Not independently rerun: full 1304 suite, Playwright 28/28, build, publication/history and secrets — those remain builder-reported. Missing coverage: cross-tab revoke/in-flight responses, session changes during initial multi-request loading, overlapping/out-of-order session revalidation. Parent-source failure establishes regression-test sensitivity, not historical builder TDD chronology.
- Verdict: **PASS for this correction/integration scope, not owner acceptance, merge, security certification or publication approval.** No Claude review claimed; no provider/real records/installs/push/merge/deployment. The original scaffold TDD deviation remains a separate owner-disposition item.
