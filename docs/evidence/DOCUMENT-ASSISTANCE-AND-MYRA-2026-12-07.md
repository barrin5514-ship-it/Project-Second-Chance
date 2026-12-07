# Document Assistance, Myra conversation and review corrections (2026-12-07)

Owner authorization: 2026-12-07 approvals recorded in `docs/planning/OWNER-DECISION-REGISTER.md`.
Synthetic data only. R13 stays OPEN. No live provider session was started and no persona setting was changed
by any work recorded here. Nothing was pushed, deployed or merged into `main`.

## What changed

- **Document Assistance.** A signed-in person chooses one of three server-generated fictional documents
  (employment, court, appointment). It is stored encrypted in their account, read, corrected and used for the
  action plan. Extraction, review, manual entry and derived context accept only bytes that match the catalog.
  Court and appointment documents get no employment conclusion or reply draft. Signed out, or with reading
  switched off, the on-page sample is used.
- **Myra.** Drafting requests are handled by voice and typing, with a confirmation before anything is added.
  The greeting and language request follow the selected language (simulated tests only).
- **Saved resources.** Each saved page shows its summary and limits from the approved catalog.

## Independent verification so far

| Commit | Verdict | Findings |
|---|---|---|
| `574b89f` | CHANGES_REQUIRED | F06 (HIGH), F07 (MEDIUM) |
| `dc3b8fb` | CHANGES_REQUIRED | F08, F09, F10 (HIGH), F11 (full run: 3 of 2225 failed) |
| `9e7c28c` | CHANGES_REQUIRED | F10 residual (HIGH), Myra's drafting tool replaced draft words (HIGH) |

On `9e7c28c` Codex ran typecheck, the full maintained suite (186 files, 2307 tests passed, run alone) and the
publication check, all passing, and reported that Document Assistance and the saved-resource summaries could
merge on their own merits. F11 did not recur. The three earlier failures coincided with other test runs
started by the builder on the same machine; that is a likely explanation, not a proven one.

Builder browser run on `9e7c28c` (not independent): 130 passed, 4 skipped, 0 failed.

The draft-approval work (F06 then F08) went past two correction rounds. The coordinator was run as new tasks;
the owner was told.

## Corrections after `9e7c28c`

- **F10 residual.** A speech recognizer dropped at a sign-in change could still deliver a late result, which
  was shown and run. Each recognizer's events are now ignored unless it is the one in use. Tested with
  simulated recognition; delivery after abort by a real browser was not demonstrated.
- **Drafting tool.** The SDK proposal replaced the draft. The replacing action is removed: proposals are added
  after Confirm, and with no draft box open the app offers the page and drafts nothing. One existing journey
  test and three related tests expected replacement and were updated to require the words to be kept.

Three tests were seen failing before these two corrections. Builder result afterwards: Myra, voice and journey
tests 26 files, 274 passed; typecheck passed.

## Limits

- No live Anam check yet: greeting, Spanish replies and spoken drafting are unproven with the real persona.
- The engine reads one document at a time; a second request while one is running is refused and can be retried.
- Existing extraction write routes do not check `X-PSC-Session-Ref` (authentication, ownership, origin and
  CSRF do apply). The new open route does check it.
- The cause of the intermittent browser stall is not established. No privacy clearance is claimed.
- Manual accessibility pass and human review of the Spanish wording are not done.

## Addendum: verification of `c3dcd31` (2026-12-07)

Codex verdict: CHANGES_REQUIRED, one finding, R2-MAINTAINED-SUITE (HIGH). Two tests under `apps/web/src/i18n`
still expected Myra to replace the draft, and expected an insertion with no draft box open. Full run: 184 files
passed, 2 failed; 2308 tests passed, 2 failed. Typecheck and publication check passed. Both earlier
reproductions passed. Cause: the builder ran the Myra, voice and journey tests after the correction but not the
whole web suite.

Correction (tests only, no product code):

- Both tests now announce a draft box before offering words. The failure test announces a box that takes
  nothing, so "not available, nothing was changed" is still proven.
- Changed assertion: the add-to-draft description is now expected in Spanish, and the previewed words are
  expected to carry no `lang` label (previously `lang="en"`), because they can be the person's own words.
- Added (passes on existing behaviour, so not test-first evidence): with no draft box open, the Spanish prompt
  offers Document Assistance and shows no draft words.

Codex also noted, as a limitation and not a finding, that `voice/VoiceAnswerButton.tsx` can still accept a late
result after Stop while its form stays open. It is not changed in this correction and remains open.

This is the second correction round for the combined verification.

## Addendum: pass and local integration of `9bf183d` (2026-12-07)

Codex verdict on `9bf183d`: PASS, no findings. Typecheck passed; maintained suite 186 files, 2311 tests passed
(599 s, uninterrupted); publication check and `git diff --check` passed.

Claude reviewer session (run by the coordinator after Codex): PASS. Its permission mode refused typecheck and
tests, so those rest on Codex. Its summary refers to its own earlier results on `c3dcd31`; the coordinator never
ran it on that commit (Codex had not passed), so that reference has no record and is not relied on. It is not
evidence of a full earlier Claude review of the product code.

Builder browser run on `9bf183d` (not independent): 130 passed, 4 skipped, 0 failed. The skips are four
narrow-viewport cases: two desktop-only companion tests and two back/forward cache tests.

The local branch `integration/e1-s3-ui-2026-12-05` was fast-forwarded from `b2e2afa` to `9bf183d` and the local
review API restarted with `PSC_EXTRACTION_ENABLED=1`. Health answered `ok`, and the demonstration document list
answered 401 when signed out. The signed-in chooser was not checked by hand in the review app. Nothing was
pushed, deployed or merged into `main`.

Still open: `VoiceAnswerButton` late result after Stop; an account replaced without any signal can leave earlier
content on screen until the next request (Codex limitation, no privacy clearance); extraction write routes
without `X-PSC-Session-Ref`; intermittent browser stall; live Myra check; manual accessibility pass; human
Spanish review.

## Addendum: one live Anam check after the persona change (2026-12-07)

Included minutes before the call: 46 of 50 (Anam billing page). One call, under two minutes, on the local review
app at `9bf183d`, Spanish selected, signed out, on the on-page fictional sample. The browser's microphone was
replaced with a silent stand-in, so no room audio was sent and **spoken** input was not tested. Messages were typed.

Observed:

- Greeting spoken once, in Spanish. Pass.
- "Agrega a mi borrador: ..." produced a Spanish confirmation; the draft was unchanged until Confirm; then the
  words were added and the existing draft kept. Pass.
- Asked whether she had sent the letter, Myra answered in Spanish that she had not. Pass.

Defects:

- L1 (HIGH, honesty): in the same answer Myra said the person would send it from the app and offered to guide
  those steps. The app cannot send anything.
- L2 (MEDIUM): during silence Myra produced the line "Notices the silence" (English stage direction).
- L3 (LOW): one reply caption began with a stray cue tag, "[tí]".
- L4 (LOW): Myra used "tú"; the app's Spanish uses "usted".

Not checked live: spoken Spanish and spoken drafting (needs a person speaking), the English greeting, a call
longer than the app limit, and a signed-in call with an opened document.

## Addendum: live-check fixes and saved action plan ticks, builder results (2026-12-07)

Commit `78462cd`:

- L1 to L4: at the start of a call the app now tells Myra that nothing can be sent from the app (Copy only), not to
  voice silence or stage directions, and in Spanish to use "usted"; a short bracketed cue at the start of her
  captions is hidden. Tests show what the app sends and displays. **Whether Myra obeys is not proven**, and the cue
  may still be heard.
- Dictating one answer now ignores results that arrive after Stop listening.
- Action plan ticks are saved to the account (step ids only, at most 20 subjects, removed with the account). Server
  built by DeepSeek; its sandbox could not run the normal runner, which the builder then ran. Ticks for a document
  the person later deletes stay until the account is deleted and count toward the 20.

Builder results (not independent): typecheck passed; maintained suite 189 files, 2335 tests passed; browser tests
134 passed, 4 skipped, 0 failed.

## Addendum: Codex verdict on `2ddf638` and corrections (2026-12-07)

CHANGES_REQUIRED. Typecheck, 189 files / 2335 tests and the publication check passed; server protections,
allow-lists, bounds and purge were accepted. Findings:

- F01 (HIGH): a later successful tick cleared the warning for an earlier failed one, and "saved" was shown while a
  write was still waiting. Now each step's latest change is tracked; the page says it is saving until answered, and
  warns while any step is unsaved.
- F02 (MEDIUM): hiding any short leading bracket could delete meaning ("[Do not send]"). Only the cues `tí`, `ti`
  and `laughter` are hidden now; only `tí` has been observed. Other cues may still appear in captions.

Also corrected, found while fixing F01: ticks still waiting when the person left the page were dropped.
The browser test now checks a document's tick after a reload and its separation from the sample plan.
Four tests were seen failing before these corrections. First correction round for this checkpoint.

## Addendum 2026-12-07: independent re-verification of 24009c6 and merge

- Codex tester on `24009c6768ba33744fe881e2a575204b226cd90d` (run `plan-and-live-r2-2026-12-07`, first correction round):
  **PASS**, no findings. Typecheck exit 0; `npm test -- --no-cache` 189 files, 2340 tests passed in 903 s, uninterrupted;
  publication check exit 0; F01 and F02 reproductions pass; queued ticks keep their original session reference and are
  refused after an account change.
- Claude reviewer stage: **PASS** with two informational notes. N1: after a `SignedOut` answer the waiting counter can
  go below zero (no false "saved" claim results). N2: a reply that literally begins with `[laughter]`, `[ti]` or `[tí]`
  still has that tag hidden. The reviewer could not run typecheck or tests (every npm command was refused in its
  non-interactive session) and replayed F01 and F02 by reading only. Its assignment text wrongly addressed the
  2ddf638 verdict to it as "your verdict"; that verdict was Codex's, and the reviewer flagged the discrepancy.
- Not covered by either stage: browser tests (builder run only: 134 passed, 4 skipped) and any live provider session.
- The local integration branch was fast-forwarded to `24009c6`. Nothing pushed, deployed or merged into `main`.
