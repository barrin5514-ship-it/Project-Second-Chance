# Final MVP refinement assessment (2026-12-07)

Asked for by the owner. Sections 4, 5, 6 and the avatar items in section 7. **Nothing here is approved or built.**
Estimates are working hours and are not commitments. Read from the code on `b308fd9`, the Anam billing page and Anam's
public documentation on 2026-12-07.

## Recommendation

| Refinement | Development | Independent check | Fits by December 10? | Recommendation |
| --- | --- | --- | --- | --- |
| 4. Goal-based action plans (smallest version) | 12 to 16 h | 3 to 4 h | No, not without dropping B or C | Defer |
| 5. Three explanation styles (live Myra only) | 2 to 3 h | 1 to 2 h plus a short live check | Not safely | Defer |
| 6. Optional onboarding | 4 to 5 h | 2 h | Not safely | Defer |
| 7. Call-ending warning and clearer end message | about 2 h | about 1 h, with package A | Yes | Build with package A |

## 4. Goal-based action plans

1. **Exists.** One action plan built from the opened document or the sample, with ticks saved per account. Automatic
   progress from activity in the app. Outside activity needs the person's confirmation. Verified resources for general
   legal help, records and court information.
2. **Missing.** Asking what the person wants help with; a saved list of goals; separate plans per goal; archive; verified
   resources for housing, reentry and child support (package B covers the eight added legal topics, not housing or
   reentry).
3. **Smallest useful version.** "What would you like help with?" on the dashboard, skippable, several choices from a
   fixed list. Each choice shows a few general steps and its verified resources, with its own ticks. Archive hides a
   goal and keeps its ticks. A goal with no detailed guidance says so and offers the general legal aid directories.
   Myra does not add or change goals herself.
4. **Development.** 12 to 16 hours (storage 4 to 5, screens 6 to 8, wording and Spanish 2 to 3).
5. **Independent check.** 3 to 4 hours, expecting two review rounds.
6. **Dependencies, risks, cost.** Needs package B first. No added cost. A chosen goal is itself sensitive: store fixed
   codes only, no free text, never a safety or juvenile topic. The database that would hold it is not encrypted at rest,
   like today's ticks. Myra's spoken confirmations go to "the plan on screen", so several plans need care to avoid
   ticking the wrong one.
7. **Fits?** No.
8. **Defer.** A lighter version (choose goals, see their resources, nothing saved; about 4 h plus 2 h of review) is
   possible only if B passes by midday December 9 and the owner prefers it to part of C.

**Can the backend hold several independent plans safely? Yes, with additions.** Ticks are already stored per account,
per plan and per step, so one plan cannot overwrite another. Every read and write is limited to the signed-in account,
a write is refused if the sign-in changed, and deleting the account removes them. To add: a table of chosen goals with
active or archived, new plan names and step codes in the allow-lists, and a separate limit (today 20 plans per account,
shared with documents; ticks for deleted documents still count).

## 5. Explanation styles

1. **Exists.** Plain wording throughout, step-by-step page guidance, one-detail-at-a-time entry, read aloud.
2. **Missing.** A choice of style, quick-summary wording, and an offer to explain differently.
3. **Smallest.** Three buttons in the live panel that tell Myra the style for the rest of that call, and one gentle
   offer. The text guide stays as it is. No change to her face, voice or personality.
4. **Development.** 2 to 3 hours (8 to 10 if the text guide's written answers also get three versions in two languages).
5. **Independent check.** 1 to 2 hours. Tests can only show what Myra is told, not how she answers.
6. **Dependencies, risks, cost.** A live check of about 2 included minutes. No added money.
7. **Fits?** Only by squeezing A, B or C.
8. **Defer.**

## 6. Optional onboarding

1. **Exists.** Language and text-only or voice choices, remembered in the browser; state choice on the court and legal
   pages (not remembered); "Guide me step by step" and "Explore on my own"; Settings.
2. **Missing.** One first-visit card that brings these together and can be reopened; a remembered state; an explanation
   preference (depends on section 5).
3. **Smallest.** A dismissible card on first visit that points to the existing choices, with Skip, and a way back from
   Settings. Remember only that it was seen.
4. **Development.** 4 to 5 hours.
5. **Independent check.** 2 hours.
6. **Dependencies, risks, cost.** Shared computers: do not remember goals. No added cost.
7. **Fits?** Not safely.
8. **Defer.** The existing choices are already reachable and nothing blocks a person who skips them.

## 7. Live avatar

### What was verified

- **Limits.** The app stops each call at 2:30 with a timer in the browser. The Anam Starter plan allows at most 5 minutes
  per conversation. For the saved persona the app sends Anam no limit. Anam's documentation says a saved persona can be
  given one (60 seconds or more; it can only shorten the plan's limit). The persona's current setting was not checked
  or changed.
- **Minutes (billing page).** Starter, $12 a month, marked to cancel on January 7, 2027, then Free (3-minute calls).
  Period December 7 to January 7: 5 of 50 included minutes used, **45 left**. Overage $0.16 a minute. Spend cap $20,
  $0.00 spent.
- **App limits (review app).** 30 minutes in 24 hours and 45 minutes in 31 days. Every started call counts as 2:30, so
  about 18 calls a month. The current count was not read (it needs sign-in; Settings shows it).
- **Spending risk.** The app does not see calls made outside it, and a failed browser timer could run to 5 minutes.
  Overage up to the $20 cap is therefore possible. Lowering the cap, or setting a limit on the persona, are the owner's
  account changes.
- **Context between calls.** None. A new call starts with the language and fixed facts about the app only.
- **When a call expires.** It ends; the panel says the live session ended and the text guide is available. A countdown
  shows in seconds. There is no warning and no "time ran out" wording. Nothing restarts by itself.
- **Text guide.** Works without a call. Saved plan progress is kept for a signed-in person. The spoken conversation is
  not carried over.

### Smallest refinement

1. **Exists.** Countdown, quiet-call warning and stop, end message.
2. **Missing.** An expiry warning and a clear "time is up" message.
3. **Smallest.** At 30 seconds left, a visible and announced warning. At the end, say time is up, that the saved plan is
   unchanged, and that the person can use the text guide or choose to start a new call.
4. **Development.** About 2 hours. 5. **Check.** About 1 hour, bundled with package A.
6. **Risks, cost.** None added. An optional live check uses 2.5 included minutes.
7. **Fits?** Yes. 8. **Build it with package A.**

## Facts that shape package A

- What is typed in the text guide is answered in the browser. It is not sent to the app's server or to Anam. Pressing
  Save or confirming a step sends only that item's code to the app's server.
- Voice help and spoken answers use the browser's own speech service, which may send audio to the browser's maker.
- Anam: turning off recording and transcripts, as the app asks, is not zero data retention, which needs an Enterprise
  plan. The current consent text already says this.
- So the app may say typed text-guide messages are not sent to us or to Anam. It must not say "private": browser
  history, shared devices and extensions are outside its control.

## Floating Myra: the owner's conditions

The owner accepts content scrolling under Myra on conditions. Today they rest on one-off checks, which are not enough:

- No line of page text was hidden at every scroll position at 320, 375 and 1280 pixels (six screens closed, the review
  screen open). One exception to confirm: the "Go to the Myra video companion" link, shown only on keyboard focus.
- No keyboard-focused control sat under Myra at three widths.

These will become maintained browser tests with the outdated-test updates. **Codex cannot start a browser in its
sandbox**, so "independently verified on desktop and mobile" also needs a person: proposed, a ten-minute checklist run
by the owner or someone they choose, on one phone and one computer.

## The open accessibility checker finding (items 1 to 3)

- **Objection.** In the automated colour and focus-outline test, an outline drawn by the browser itself is accepted
  without checking that it sits close to its control and is not cut off. Other outlines are checked.
- **Practical impact.** No app defect is known. A one-off check found 6 browser-drawn outlines on 13 screens at two
  widths, none far or cut. The gap is that a later styling change could cut one off and the test would still pass.
- **Correction.** Apply the same two checks to that case, with counter-examples that fail first.
- **Time.** About 30 minutes to build and 30 minutes to review. Each of four reviews found a further edge, so another
  could.
- **Consequence of waiting.** Items 4 to 6 are built on top of 1 to 3, so neither reaches the review app until this is
  passed or the owner decides otherwise.

## Schedule

Remaining before feature lock: December 8, 9 and 10. Already approved: finishing verification, updating the outdated
tests, packages A, B and C. That fills the three days.

Revised: outdated tests and package A by midday December 9; B by early December 10; **C at high risk**. If B has not
passed review by the end of December 9, C's scope comes back to the owner. D is not expected. Sections 4, 5 and 6 do not
fit.

## Addendum, same evening: smallest useful adaptive explanations

The owner kept this as the only optional new enhancement and asked for the estimate before approving.

**Smallest useful version.** One control in Myra's panel with three choices: Quick summary, Plain language (today's
wording, the default), Step by step. It changes (a) the written answers the text guide already has, with two new
versions of each in English and Spanish, and (b) what a live call is told. The new versions only shorten or number what
the current answer says: no new legal statements. The choice is kept for the visit only.

| Version | Development | Independent check | Live minutes |
| --- | --- | --- | --- |
| Text guide only | about 3 h | about 1 h | none |
| Text guide and live call (recommended if built) | about 4 to 5 h | about 2 h | about 2 |

**Risks.** Three versions of each answer must stay equal in meaning, in two languages, with no human Spanish review.
Tests show what a live call is told, not how Myra answers. **Fits?** Only after packages A and B pass; it should not
come before C unless the owner prefers it. **Recommendation:** decide on December 9, when B's result is known.
