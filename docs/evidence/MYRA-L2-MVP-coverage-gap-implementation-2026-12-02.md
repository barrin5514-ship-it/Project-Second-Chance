# MVP coverage-gap implementation — court fallback, employment draft, live privacy copy (2026-12-02)

Scope: confirmed approved-MVP gaps only (FR-14/15, FR-21–26, FR-04 live privacy accuracy). No live court integration, provider, real record, RAG/Myra expansion or new product scope.

## 1. Court discovery fictional fallback (FR-21–FR-26)

- New `apps/web/src/dashboard/CourtSearch.tsx` and `CourtSearch.test.tsx`; mounted in the existing court-records view of `CourtResources.tsx`.
- The search is explicitly labelled **FICTIONAL COURT SEARCH — NOT LIVE RECORDS** and uses only in-memory synthetic fixtures. No network request, official system, identifier storage or account linkage occurs.
- Supports search without a known case number; ambiguous multiple candidate results; no-result state that explicitly says it is not proof no case exists; unavailable state; name-match-is-not-identity warning; explicit radio selection then **Select this candidate**; selected-session-only state that is not attached to the account or saved.
- The pre-existing guided official lookup (FR-26) and its two official links remain below the fictional search as the manual fallback.
- **TDD:** new component stub → all 5 new tests failed (no labels/results); implemented → 5/5 pass. `CourtResources` tests were updated for the new approved behavior (fictional search present; live search still explicitly absent).
- **Tests:** CourtSearch 5/5; CourtResources 7/7; dashboard Playwright court test covers search, ambiguous results, explicit selection and no off-origin/API network.
- **Limitations:** no server court adapter, no live official integration, no persistence of selection, no account/case linking. The approved fallback is demonstrated, but this is not evidence of live court access or completeness in either state.

## 2. Employment response draft (FR-14/FR-15)

- `EmploymentJourney.tsx` now renders `ResponseDraft` in step 5. The draft is generated **only from user-confirmed or corrected fields**; unconfirmed/unknown values are excluded, and the copy is explicitly a user-editable draft, not legal advice or a deadline calculation.
- Copy requires an explicit **“I have reviewed this draft and approve copying it.”** checkbox; the **Copy draft** button is disabled until approval; no auto-copy, send, file or submit path exists. Copy uses `navigator.clipboard` only on explicit activation; failure shows a closed message asking the user to copy manually.
- **TDD:** 3 new tests written before implementation failed (no draft label/copy control); implemented → all 9 EmploymentJourney tests pass. Tests cover confirmed-only content, editability, approval gating, copy-on-request only, no send path, and no draft without confirmed facts.
- The journey, review step and action plan now use injected live `caseId`/`documentId` in API mode instead of hardcoded synthetic IDs; synthetic preview defaults remain unchanged.
- **Limitations:** draft is copy-only (no file export), local synthetic journey only; no notice-type/date-specific plain-language explanation engine beyond the reviewed fields and existing boundary copy.

## 3. Live privacy accuracy (FR-04)

- `PrivacyControls` now takes `live`; in the live dashboard it accurately states that documents are stored encrypted on this device, points deletion to `/cases`, and does not claim backup/recovery is connected. Synthetic mode retains the existing honest preview copy.
- **TDD:** live test failed against the old “no stored documents / not connected” copy; implemented → 6/6 PrivacyControls tests pass.
- **Limitations:** account deletion, backup retention and recovery rehearsal remain unimplemented (E1-S3/R19); deletion of individual cases/documents is on the existing Cases page and is not duplicated in the dashboard.

## Verification at this worktree checkpoint

| Gate | Result |
|---|---|
| Full maintained | **1274/1274**, 78 files, one run |
| Dashboard Playwright (`npm run test:e2e:ui`) | **28/28**, Chromium, one run |
| Typecheck / build | PASS |
| Publication check / self-tests | PASS / 12/12 |
| Secret verification | PASS |

No dependencies were added. All data is synthetic; no provider, court system, real record, push, merge, deployment or owner-runtime access occurred. Owner acceptance and all security/publication/integration gates remain open. Independent verification of this new UI checkpoint is requested separately.

## Dated amendment — Codex findings F1–F3 corrected (2026-12-02)

Codex independently verified UI `8c5f1f8` (parent `74492df`): full **1274/1274**, typecheck/build/publication (12/12)/secrets, dashboard Playwright **28/28**, no scope creep or server changes; verdict **CHANGES_REQUIRED** with three P2 findings:

- **F1** Employment journey retained extraction/draft/approval when the live case/document selection changed.
- **F2** Editing the draft did not invalidate its prior copy approval.
- **F3** Live privacy mode still displayed the browser-tab-only claim alongside the encrypted-storage statement.

Prospective RED for the corrections (new tests written before implementation): employment selection-reset and approval-invalidation tests failed; live-privacy contradictory-copy test failed; court validation-error accessibility test failed. GREEN:
- `EmploymentJourney` resets step/extraction/read problem on client/case/document changes, invalidates in-flight extraction responses by generation, and invalidates draft approval on every edit.
- `PrivacyControls` makes the AI paragraph mode-aware: live mode says documents stay in encrypted local storage on this device; synthetic mode retains the browser-tab-only statement.
- `CourtSearch` links its validation alert to the query input with `aria-invalid`/`aria-describedby`.
- Full maintained **1278/1278**, dashboard Playwright **28/28**, typecheck/build/publication (12/12)/secrets PASS.

Limits unchanged: fictional UI-only court fallback, no live court integration, no account/case linking; draft copy-only; no backup/recovery; no screen-reader audit. Fresh independent Codex verification of this correction commit is requested. No gate is closed by this builder record.
## Dated amendment — verified synthetic integrated demonstration candidate (2026-12-02)

The real-browser probe was extended into an integrated synthetic demonstration candidate against the actual persistence backend; the frozen classroom fallback `e6a4316` remains untouched. The probe now verifies, in one authenticated session over the real loopback API:

1. account creation/sign-in, synthetic case and extractable PDF upload;
2. staged outdated extraction warning with deletion date, destructive acknowledgement, and clean review state;
3. local extraction review (`FICT-0001`) and manual assertion create/edit/confirm with provenance;
4. employment notice journey on the live case/document, confirmed-fact-only response draft and approval-gated Copy control (no send);
5. fictional court search with ambiguous candidates, explicit selection, and manual official links;
6. live privacy page stating encrypted local storage and pointing deletion to `/cases`, with no browser-tab-only claim;
7. separate authenticated synthetic legal RAG search showing a citation-marked `SYNTHETIC DEMONSTRATION SOURCE` passage.

Builder results on the integrated probe:

| Engine | Result | Warning | Review | Manual | Employment draft | Court search | Privacy | Legal RAG |
|---|---|---|---|---|---|---|---|---|
| Chromium | **PASS** | yes | yes | yes | yes / approval-gated | yes | yes | yes |
| Firefox 159.0 | **PASS** | yes | yes | yes | yes / approval-gated | yes | yes | yes |

No page errors, no provider/real-record/off-origin court request, temp runtime/server/Vite cleaned. This is builder evidence; independent Codex verification of the final demonstration-probe commit is requested. The candidate remains synthetic-only and is not owner acceptance/merge/publication approval.

Limitations: court search is local fictional fixtures (no server adapter/live court data, selection is session-only); employment draft is copy-only and synthetic; legal corpus is synthetic; Myra avatar/voice and conversational RAG integration remain separate/future; full accessibility/screen-reader, backup/recovery and real-source/legal review are not covered.

## Dated amendment - diagnostic redaction (2026-12-02)

Codex focused verification of the integrated rehearsal candidate (UI 3654801) passed both engines and noted one low finding: raw diagnostic JSON included transient synthetic session references and Firefox Set-Cookie headers. The probe now records only response status/body for latest/extraction diagnostics, omitting authentication headers, while retaining the same user-facing assertions. Builder rerun after redaction: Chromium PASS, all required flags true, no page errors, no headers in diagnostic output. This is a diagnostic-only change; no application behavior changed.


## Dated amendment - plain-language employment notice explanation (FR-12/FR-13, 2026-12-02)

The audit identified plain-language notice explanation as an explicitly required FR that remained partial. Added cautious explanation and date presentation in the employment summary:

- Notice type is inferred only from readable pre-adverse/adverse marker wording, not from assumptions; a single marker produces a plain-language 'may mean' explanation with the explicit 'Myra does not decide whether this notice applies to you' boundary. Both markers or no marker produce an unclear state rather than choosing one.
- Dates written in the notice are listed with their source page and explicitly labelled 'This is a date written in the notice, not a deadline calculation.' No deadline is calculated or inferred; no date found is stated as not found rather than invented.
- TDD: the new UI explanation test failed before implementation (missing heading/content); 4 additional safety tests cover pre-adverse, no-marker, both-marker and date extraction. EmploymentJourney suite **18/18**; full maintained **1283/1283**; dashboard Playwright **28/28**; typecheck/build/publication 12/12/secrets PASS.
- This closes the specific FR-12/FR-13 UI gap for the synthetic demonstration; it is not legal review or a live deadline engine. Independent Codex verification of the final commit is requested.


## Dated amendment - Codex employment-explanation findings corrected (2026-12-02)

Codex verification of the plain-language explanation commit 2a96c0d raised three correctness findings: rejected (unknown) dates could reappear in the summary; corrected dates inherited original document page attribution; and a corrected marker with unsupported wording still classified as a notice. Builder full suite for 2a96c0d was 1283/1283, but Codex's own full suite/Playwright runner stalled without totals and was recorded BLOCKED; integrated browser probes on both engines passed.

Prospective RED for the corrections (written before implementation): 3 tests failed - unknown dates still returned, corrected dates lacked separate provenance, unsupported corrected marker remained 'pre-adverse'. GREEN:

- statedNoticeDates excludes state 'unknown' and returns {value,page,source} where original evidence keeps page attribution (document) and user corrections are separate (correction, no page).
- The summary renders corrected dates as 'your correction' rather than as text written in the document.
- Marker classification requires supported pre-adverse/adverse wording; unsupported corrected text returns unclear, and extracted markers require document source provenance.
- EmploymentJourney 21/21; full maintained **1286/1286**; dashboard Playwright **28/28**; typecheck/build/publication 12/12/secrets PASS.
- Fresh independent Codex verification of this correction is requested. The earlier 2a96c0d commit is superseded by the correction commit and must not be used as the verified candidate.


## Dated amendment - second Codex correction round (2026-12-02)

Codex verification of 0494404 confirmed the prior unknown-date and correction-provenance fixes but raised two further medium findings: corrected dates were still listed under 'Dates written in the notice' while the caveat claimed document provenance; and an explicitly negated corrected marker ('No pre-adverse action notice was issued') was still classified as pre-adverse because classification used keyword presence only.

Prospective RED: a new negated-marker test failed (pre-adverse instead of unclear); the rendered section was relabelled in the same correction. GREEN:

- The section is now 'Dates in the notice and your corrections'; page-attributed dates are distinguished from 'your correction', with separate caveats: page dates are written in the notice; corrections are not text written in the notice; neither is a deadline calculation.
- Marker classification rejects negated wording ('no/not/none/never/without/neither') in addition to requiring supported marker wording and provenance; explicitly negated corrections return unclear.
- EmploymentJourney **22/22**; full maintained **1287/1287** (host-slow 920.88 s); dashboard Playwright **28/28**; typecheck/build/publication 12/12/secrets PASS.
- Fresh independent Codex verification of this correction is requested; all earlier commits are superseded for the employment explanation.


## Dated amendment - punctuation-safe negation correction (2026-12-02)

Codex verification of 09f1dfb confirmed the rendered correction-date distinction and standard negations, but found one medium bypass: negation immediately after punctuation, e.g. '(No pre-adverse action notice was issued)', bypassed the start/whitespace regex. The guard now tokenizes punctuation-separated words and rejects no/not/none/never/without/neither anywhere. Test updated to the parenthesized form. EmploymentJourney **22/22**; full maintained **1287/1287**; dashboard Playwright **28/28**; typecheck/build/publication 12/12/secrets PASS; git diff --check clean. Fresh independent Codex verification of this final correction is requested; 09f1dfb is superseded.


## Dated amendment - final independent PASS for plain-language explanation (2026-12-02)

Codex independently verified the final correction commit **4843b34** (parent 09f1dfb) in a clean isolated clone: full maintained **1287/1287**, dashboard Playwright **28/28**, typecheck/build/publication 12/12/secrets PASS; git diff --check clean; 100 targeted assertions passed (all negations, both marker types, corrected/extracted states, punctuation forms), rendered summary shows original date with page attribution and corrected date separately, parenthesized negation returns unclear; integrated Chromium+Firefox rehearsal probes both PASS with all required flags and no page errors. Verdict **PASS**, no new blocking findings.

The earlier 2a96c0d, 0494404 and 09f1dfb commits are superseded for the employment explanation. This is synthetic UI verification only; it is not legal review, owner acceptance, merge, publication or a deadline engine.

