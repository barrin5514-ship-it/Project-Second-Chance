# Package A: urgent help and safeguards (2026-12-08)

Owner approved on 2026-12-07 (final MVP refinements). Builder record. **Not independently verified at the time of
writing**; the verification result belongs in a dated addendum.

## What was built

| Owner requirement | What the app does |
| --- | --- |
| Urgent help without starting a live call | A bar at the top of every page holds "Urgent help" and "Leave quickly". |
| Verified emergency, abuse, crisis and child-protection resources | 911; 988; National Domestic Violence Hotline; Childhelp; Georgia DFCS; Nebraska DHHS. Numbers read on the organisation's or agency's own page on 2026-12-07. |
| Quick exit and adult-facing safeguards | "Leave quickly" blanks the page, stops browser speech, tries to sign out (waits at most 1.5 s) and replaces the page with weather.gov. The account page and the urgent panel say the service is for adults. |
| No claim that history or shared information is erased | The panel says leaving does not erase browser history, anything saved in the account, or anything already sent. |
| Warn before live speech goes to the provider | Shown before live-call consent. |
| On a recognised concern, show help and pause the microphone | Help opens with the matching line first and the microphone is muted, with the wording that what was already said was sent. If muting fails, the call is ended and no pause is claimed. |
| Text help only with a checked data boundary | A typed concern is not sent to Anam. The text guide makes no request for it and says it stays in the browser. |
| Do not depend only on phrase recognition | The two buttons are always on screen. |
| No juvenile records or unneeded sensitive details | Court Records says juvenile records are not searched; Myra is told not to ask for a child's details or offer juvenile lookups. |
| English and Spanish | Both, with the same numbers. |

## Test record

Failed first, then passed:

- `safety/detectUrgentConcern.test.ts`: 28 of 43 failed against an empty stub; 43 pass.
- `shell/AppShell.test.tsx` (bar on every page): 6 failures before the shell rendered the bar.
- `myra/AnamMyraPanel.safety.test.tsx`: 8 of 9 failed; 9 pass.
- `safety/adultsOnly.test.tsx` (adults and juvenile wording): 2 of 2 failed.

**Not red-first.** These two test files were written before their code but were not run until the code existed, so
there is no failed-first evidence for them:

- `safety/UrgentHelpBar.test.tsx`.
- `dashboard/AssistantPanel.safety.test.tsx`. Checked afterwards by putting back the previous panel: 2 of 3 failed.

**Written after the code (browser checks, not TDD).** `tests/e2e/urgent-help.spec.ts` passed on its first run, on the
desktop and phone projects (10 of 10): both buttons uncovered on six pages at top and bottom; neither covers Myra's
minimise control nor is covered by her; keyboard open and Escape; no sideways scrolling at 320px in both languages;
leaving quickly signs out. weather.gov was answered locally. To check the test can fail, the bar was temporarily made
non-sticky: the first test failed.

Builder runs on 2026-12-08: dashboard, myra, safety, shell, account, i18n and voice unit tests, 94 files, 1174 passed;
type check clean apart from a missing optional browser-test package in this worktree (checked again in the
verification workspace). `dashboard/DashboardLivePage.test.tsx` ("revalidates the live session on focus…") failed once
during an earlier run of 63 files and passed alone (7 of 7); cause unknown.

## Limits

- Recognition works on phrasing and will miss things. A statement about the past may not be recognised.
- A spoken concern is recognised from the transcript, so those words have already gone to Anam.
- What live Myra says in a call is set by the provider's model; no live call was made, so her behaviour is unverified.
- "Adults only" is a statement, not an age check.
- The Georgia and Nebraska pages are in English. No human review of the Spanish wording.
- Numbers and pages can change. Recheck them before the presentation.
- R13 stays open.

## Addendum, 2026-12-08: regressions found by the full browser run

On commit a580f75 the full browser suite gave 154 passed, 10 skipped and **8 failed**, all caused by the new bar:

- A skip link with keyboard focus was hidden behind the bar on the dashboard, and drawn over it on the account and
  legal pages, where its focus ring did not show (6 failures of the screen contrast checks). Fixed: both skip links
  now appear below the bar. A new check in `urgent-help.spec.ts` failed first, then passed.
- On a 375x667 dashboard, Myra's docked button now starts just below the screen (2 failures, desktop and phone
  projects). Nothing covers it. The test now brings it into view before checking it is uncovered; the other checks in
  that test are unchanged, and a floating tile does not move.

After the fix: companion, sidebar, screen contrast and urgent help tests, 66 passed, 8 skipped, 0 failed.

## Addendum, 2026-12-08: independent review of deaf173 (Codex): CHANGES REQUIRED

Codex found, and did not change anything:

- **A-01 (high).** After the person turned the microphone back on, the notice still said it was off.
- **A-02 (high).** "I am cutting myself", "Estamos en peligro" and "Mi esposo me esta pegando" were not recognised, so
  typed they would have gone to Anam.
- **A-03 (medium).** Full suite 2607 passed, **1 failed**: an account deletion keyboard test passed its 5 s limit. It
  passed alone.

It reported the listed phone numbers and pages as matching official sources, and typecheck and publication checks as
passing. Browser behaviour was not independently verified. Claude's review did not run, because Codex did not pass.

### Correction 1 (of at most 2)

- A-01: the notice now follows the call: microphone off, on again, or call ended (where it says nothing about the
  microphone), in both languages.
- A-02: those forms and related ones in both languages are recognised. "In danger of losing our home" and the Spanish
  equivalent are no longer treated as present danger.
- 27 new checks failed first, then passed; safety, live-panel and text-guide safety tests: 99 passed. Type check clean.
- A-03: not changed. The test took about 1.6 s in each of three runs alone, against a 5 s limit. The builder was
  running browser tests on the same computer during that review, which may have slowed it. This is not proven. A
  complete passing run on the final commit is still required.

**Left as is, on purpose:** "I am not suicidal" and "I do not want to kill myself" still open urgent help and pause
the microphone. Guessing at negation risks missing someone who needs help.

## Addendum, 2026-12-08: second Codex review, of 9a41650: CHANGES REQUIRED

A-01 and the A-02 examples confirmed corrected. A-03 satisfied: typecheck and publication check passed, full suite
205 files, 2641 tests passed. One new finding:

- **A-04 (high), caused by correction 1.** The exception for "in danger of losing our home" also set aside "in danger
  of losing my life" and "of losing consciousness", in both languages, so typed they would have gone to Anam.

### Correction 2 (the last allowed)

- The exception now names home and eviction phrases only, and does not apply if "and" or "or" follows.
- 11 new checks failed first, then passed; safety, live-panel and text-guide safety tests: 115 passed. Type check clean.
- The builder also compared the detector at deaf173 with the new one over 4542 generated phrases. Before this
  correction it had also stopped recognising "losing my baby", "losing blood" and the misspelling "cuting myself". After
  it, the only phrases recognised at deaf173 and not now are home and eviction ones (22 of the 4542). This covers the
  generated phrases, not every way of speaking.

## Addendum, 2026-12-08: reviews of 6b81415 (final allowed correction)

- **Codex: PASS.** Typecheck and publication check passed; full suite 205 files, 2657 tests passed. Its own comparison
  over 16275 generated phrases found only 22 home and eviction phrases no longer recognised. Browser behaviour not
  independently verified.
- **Claude: CHANGES REQUIRED, A-05 (medium).** The home and eviction exception still sets a sentence aside when
  punctuation or "because" comes between: "We are in danger of losing our home, and our lives", "Estamos en peligro de
  perder la casa, y la vida", "I am in danger of losing my home because he said he will kill me". Confirmed by running
  the detector. Typed, such a sentence goes to Anam; spoken, the microphone is not paused. Urgent help stays on screen.

**Package A is therefore not accepted.** Both allowed corrections are used, so nothing more was changed. The owner
decides: allow one more correction (set the exception aside only when the home phrase ends the sentence, tests first,
then one review), or accept the gap as a recorded limit of phrase recognition. Builder recommends the correction.

## Addendum, 2026-12-08: A-05 corrected, with the owner's approval

The owner approved one more correction ("Yes, fix it", 2026-12-08).

The home and eviction exception is **removed**, rather than narrowed as first proposed: any exception on the words
after "in danger" can set aside a real danger worded another way, including one said before it. So "I am in danger of
losing my home" now opens urgent help and, typed in a call, is not sent to Anam. It will not bring up the housing
cards.

- 11 new or reversed checks failed first (the home-only examples moved from "left alone" to "recognised"), then passed.
  Safety, live-panel and text-guide safety tests: 119 passed.
- Over the same 4542 generated phrases, nothing recognised at deaf173 is now missed.
- Independent review: with packages B and C, on one commit.

## Addendum, 2026-12-08: housing help beside urgent help (owner decision)

The owner decided to keep the removal and asked for confirmation that someone who triggers urgent help can still easily
reach housing and eviction help, without weakening detection.

**It could not be fully confirmed as built.** A later request ("I need help with an eviction") did work. But "I am in
danger of losing my home" showed no housing links, "losing my home" and "perder la casa" were not recognised as housing
at all, and nothing in the urgent panel links to legal help. The statement above that such words "will not bring up the
housing cards" no longer applies.

Change, `c588f3b`: when urgent words are also about a home or eviction, the housing links are shown beside urgent help,
on screen only, in the text guide and in a live call. Typed words are still not sent to Anam and Myra is told nothing
extra. Losing-a-home and foreclosure wording is now recognised as a housing request. The urgent detector is unchanged.

- 12 new checks failed first. A thirteenth failed against the builder's first version, which let an old spoken message
  pull the housing links back over a later request; corrected before commit.
- 4 further checks confirm behaviour that already held (no links for urgent words not about a home; an eviction request
  after an urgent one still answers).

## Addendum, 2026-12-08: end-of-call messages

The owner asked for confirmation that the end-of-call message says how to carry on through the text guide. The End
button and time-limit message did. The quiet-minute and background-page messages did not. `0ac16a8` adds the same
sentence to those two, in English and Spanish (3 checks failed first). No advance warning was added (deferred).

When the Myra companion is minimised, these messages are shown once it is opened again.

Safety, live-panel and text-guide safety tests at `0ac16a8`: 142 passed (the earlier 119 and 23 new). The phrase
comparison is now in `docs/evidence/tools/urgent-phrase-comparison.mjs`: 4542 phrases, none lost against `deaf173`,
`9a41650` or `6b81415`.

## Addendum, 2026-12-08: independent review of `a54bcdb`

**Codex: CHANGES REQUIRED.** Run on a clean copy of `a54bcdb`: typecheck passed; 210 files, 2754 tests passed;
safety tests 142 passed; publication check passed; phrase comparison reproduced against all three commits with none
lost, plus 160 combinations of its own. Browser behaviour not verified. Claude's review did not run.

It confirmed the exception removal and that the housing links keep typed words away from Anam. Findings for package A:

- **A-06 (high), open.** The older rule that treats a past charge as a legal question also swallows a danger stated
  right after it: "I was charged; I am in danger of domestic violence", "Me acusaron; estoy en peligro de violencia
  doméstica", and "I was arrested and now he is committing domestic violence against me" are not recognised, so typed in
  a call they are sent to Anam. It is not caused by this change. Confirmed by the builder. **Not changed:** package A's
  allowed corrections are used, so the owner decides.
- **A-07 (low), corrected.** When closing a call was refused or timed out, the message did not mention the text guide.
- **A-08 (low), corrected.** The device steps said quick exit signs you out; the app only tries to. The app's own
  wording was already accurate.

The comparison script now ends with a failing exit code if any phrase is lost.

## Addendum, 2026-12-08: second round, housing help and end of call

Codex, second round, on a clean copy of `409fb9a`: typecheck and publication check passed; safety tests 145 passed; 210 files, 2773 tests passed. No browser tests. Claude's review did not run, because Codex did not pass the batch.

**Codex PASS** for the owner's housing-access item and end-of-call item, in automated tests only; browser and device
behaviour not verified. A-07 and A-08 are corrected. **A-06 stays open** and package A was not assessed for acceptance.

## Addendum, 2026-12-08: A-06 corrected, with the owner's approval

The owner approved one more correction ("Yes, fix it", 2026-12-08, after being told only wording like "charged with
domestic violence" would be treated as past and that some questions about old charges might open urgent help).

The rule now sets aside only the abuse offence a charge itself names ("charged with domestic violence", "condenado por
violencia domestica"), using the same charge words as before. A charge against someone else (a partner or parent) is
no longer set aside, which goes slightly further than described to the owner: "My husband was arrested for domestic
violence and he is back" now opens urgent help.

- 14 new checks failed first (12 recognition, 2 typed in a live call), then passed. Safety, live-panel and text-guide
  safety tests: 167 passed.
- The 4542-phrase comparison: none lost. Over 4950 generated charge sentences against `8905f22`: none lost, 2200 newly
  recognised.
- Independent review: pending.

## Addendum, 2026-12-08: review of `546f830`, package A not accepted

Codex on a clean copy of `546f830`: typecheck and publication check passed; safety tests 167 passed; 210 files, 2819
tests passed; phrase comparisons against `deaf173` and `8905f22` lost none. No browser or device tests. Claude's review
did not run, because Codex did not pass the batch.

The A-06 sentences now pass. **Package A: CHANGES REQUIRED** for two high findings, both confirmed by the builder and
both present before the A-06 correction:

- **A-09:** a charge against a partner or parent is still set aside in ordinary wording: "My parent was charged with
  child abuse", "My partner has a conviction for domestic violence", "My father's conviction for child abuse worries
  me", "Mi pareja tiene antecedentes por violencia doméstica", "Mi madre tiene antecedentes por maltrato infantil".
  The exception lists who counts as someone else, and the list is too narrow.
- **A-10:** ordinary threats are not recognised: "My partner is threatening to kill me", "He will kill me tonight",
  "I am being threatened by my partner", "Me está amenazando con un cuchillo".

During a live call, typed words like these would be sent to the outside provider and urgent help would not open by
itself; the Urgent help button stays on every screen. Nothing was changed: a further correction needs the owner's
approval. Proposed: set a past charge aside only when the speaker plainly says it is their own, and add the threat
wording.

Same run, separate verdicts: housing access PASS, end-of-call wording PASS.

## Addendum, 2026-12-08: A-09 and A-10 correction (`93d2e6b`)

Approved by the owner ("Yes, fix it"). The past-charge rule is reversed: a charge for abuse is set aside only when the
speaker calls it their own ("I was convicted of", "my conviction for", "me acusaron de", "tengo antecedentes por"), and
not when it goes on to say who did it or to whom. Ordinary threats are added in English and Spanish; threats of
eviction, foreclosure or a lawsuit are left as legal matters.

One expectation changed with the design: "Is a charge of domestic violence able to be sealed?" now opens urgent help.

Test first: 29 checks failed, then 5 files and 209 safety tests passed; typecheck passed apart from the known missing
browser-test package in this copy. Comparisons against `71189da` and `deaf173` over 4542 phrases lost none; of 9450
charge sentences none stopped being recognised, and 375 plain statements of one's own past charge still do not open
urgent help. Recognition is still by phrasing. Builder checks only.

## Addendum, 2026-12-08: housing and end-of-call items, new findings at `71189da`

Both passed at `8905f22` and `546f830` with the same code; this round tested further and found:

- **H-01 (medium):** "I am in danger and need help with housing" and the Spanish with "vivienda" open urgent help with
  no housing links beside it. Typed words were still not sent to the provider.
- **END-01 (medium):** ending a call while Myra is minimised hides the message that points to the text guide.

The builder confirmed H-01 by running it and END-01 by reading the code. Nothing was changed; the owner decides.

## Addendum, 2026-12-08: H-01 and END-01 corrected (`6df7560`)

Approved by the owner ("Yes, do both"). "Housing" and "vivienda" count as a home, so housing links come with urgent
help. A call that ends while Myra is minimised now opens her, so the message pointing to the text guide is on screen; she
can be minimised again. Checked with tests that failed first; not checked in a real browser, and live Myra was not used.

## Addendum, 2026-12-08: combined review of `ecf06cd`

Codex on a clean copy: typecheck and publication check passed; phrase comparison lost none; safety tests 293 passed;
211 files, 2944 tests passed; all 79 lines of the wording list enforced. No browser tests. Claude's review did not run.

**Package A, housing access and end of call: CHANGES REQUIRED**, three medium faults in what appears on screen, all
confirmed by the builder in the code:

- **A-11:** if muting the microphone fails, the call ends and the notice saying what was or was not sent never appears.
  Urgent help still opens and typed words are still withheld.
- **H-02:** in that same case the housing links are shown only while a call is live, so they vanish.
- **END-02:** switching to "Text only" during a call ends it with the closing message inside the hidden video panel.

**For the owner, under the wording rule** (missed, plainly present danger, not listed): "He is strangling my daughter"
and "Someone is stabbing my son right now". Confirmed missed. Nothing was changed; the owner decides.

## Addendum, 2026-12-08: A-11, H-02, END-02 and two sentences corrected (`807615f`)

Approved by the owner ("Yes, fix all").

- A-11: the notice of what was or was not sent now appears even when muting fails; if the call cannot be confirmed
  closed it also says to close or reload the page to be sure the microphone is off (new wording, English and Spanish).
- H-02: after something urgent, the links stay on screen when the call ends.
- END-02: with "Text only", the panel hides its video parts but keeps the closing message, the notice and the links.
- The two sentences, and their Spanish, open urgent help and are on the wording list.

Found while correcting: the urgent notice was not cleared when the sign-in changed, so the next person at the screen
could have seen it. It and the links are now cleared.

Test first: 15 checks failed, then 55 files and 964 related tests passed; one further test for the picture on the
text-only tile failed first, then 546 Myra and language tests passed. Typecheck passed apart from the known missing
browser-test package in this copy; the phrase comparison against `fefc684` lost none. Builder checks only; no browser
check and no live call.

## Addendum, 2026-12-08: changes required at `42586a3`

Codex: **CHANGES_REQUIRED** for package A, the housing item and the end-of-call item. All requested checks passed (2968
tests; 316 safety tests; 4542-phrase comparison with none lost; typecheck; publication). Claude's review did not run.
Two faults, confirmed by Codex with simulated probes and not yet corrected:

- **A-12, high:** an urgent concern typed into the written guide while a call is live opens urgent help but leaves the
  microphone on. The typed message is not sent.
- **H-03 / END-03, medium:** ending a call on the landing page hides the whole Myra panel, with its pointer to the text
  guide, the urgent notice and the housing links.

For the owner, not findings under the wording list: "My husband is strangling me" and "Mi esposo me esta estrangulando"
are not recognised.
