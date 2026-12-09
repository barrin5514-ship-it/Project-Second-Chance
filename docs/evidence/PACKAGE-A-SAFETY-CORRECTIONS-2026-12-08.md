# Package A safety corrections (2026-12-08, late evening)

Owner approval: microphone safety (A-12), emergency help after a call ends (H-03/END-03), and recognition of
strangulation and equivalent danger in English and Spanish. Builder record. **Not independently verified at the time of
writing**; the result belongs in a dated addendum. Fictional data only; no live call was made and nothing was spent.

## What changed

| Item | Before | Now |
| --- | --- | --- |
| A-12 | An urgent concern written in the guide opened urgent help but left a live call's microphone on. | The guide reports it; a live call mutes the microphone (the notice and the mute button say so, and turning it back on is shown as on). If muting fails the call is ended. A call still connecting is muted and ended, so it never starts sending. With no call, nothing is claimed. After a call that would not close, the notice says to close or reload the page. |
| H-03/END-03 | Ending a call on the landing page hid the whole Myra panel, with the pointer to the text guide, the urgent notice and the housing links. | The panel stays on the landing page while an ended call has left something to read, and goes away again when the sign-in changes. It can be minimised, put away and brought back. A landing page never visited by a call is unchanged. |
| Recognition | Hitting, beating, choking, stabbing and similar. "My husband is strangling me" and "Mi esposo me esta estrangulando" were missed. | Strangling, suffocating, smothering, drowning, hands on the throat, punching, kicking, pointing a weapon, past forms ("I was strangled"), attempts, a child, a close adult, and the same turned on oneself; Spanish equivalents. |

## Test record

Failed first, then passed (builder runs; test files written before the code):

- `safety/strangulation.test.ts`: 43 of 54 failed, then 19 more added after thinking through further wording and failing
  first (19 failures); now all pass, including 15 ordinary sentences that must not open urgent help.
- `myra/writtenGuideMicrophone.test.tsx`: 9 of 11 failed first (two of those still failed after the call correction
  until the sentence was recognised); the other two, an ordinary question and no call, passed at once because they
  describe behaviour that must not change. A later test that words already spoken stay mentioned as sent failed first.
  A test of a call whose video is still starting was written after the code and passed at once, so it is a check, not
  red-first evidence.
- `shell/callAftermath.test.tsx`: 5 of 6 failed first; the sixth (idle landing page unchanged) passed at once, as it
  describes behaviour that must not change.

Whole web suite: 129 files, 1924 tests passed. Type check: passed apart from the known missing browser-test package in
this copy. Publication check passed. Comparison with `0256039` over 13,992 phrases (the two earlier corpora): none lost,
no heading changed, 79 newly recognised; 26 ordinary legal sentences tried, none opens urgent help. The wording
acceptance list now has 81 sentences, all enforced.

## Limits

- Recognition is by phrasing and will miss things. The Urgent help button stays on every screen.
- The bare word "strangulation" is not recognised: it is mostly a charge being asked about.
- Figurative uses that name a person ("my boss is choking me with deadlines") can open urgent help; a missed danger
  costs more than an unneeded help panel.
- **Not changed, for the owner:** the question box on the Myra page has no urgent-words check at all, so during a live
  call it neither opens help nor stops the microphone. The correction approved here covers the written guide.
- "He kills me"-style wording that classes a threat as self-harm in Spanish ("quiere matarme") is as before.
- Landing-page behaviour is checked in unit tests with a simulated call. No live call and no real browser run of the
  live panel were made.

## Addendum, 2026-12-09: the Myra page question box

Approved by the owner ("Yes, fix it") after being raised as a gap. The question box on the Myra page had no check for
urgent words, so during a call it neither opened help nor stopped the microphone, and the words were sent to the local
guidance or simulated conversation service. It now checks first, in both modes and while another reply is on its way:
urgent words open urgent help, stop a live call's microphone as the written guide does, are shown in the page's
transcript with a notice that the message was not sent (English and Spanish), and are sent nowhere.

Test first: 3 of 4 checks in `myra/MyraPage.urgent.test.tsx` failed (the words were sent); then 13 files and 155 related
tests passed (page, conversation mode, language). The fourth check, an ordinary question, passed at once because it
describes behaviour that must not change. Not yet run with the whole suite or the type check, because a review of
`9e8121d` was running; builder checks only. This change is outside what that review covers.

## Addendum, 2026-12-09: Codex review of `9e8121d`, changes required

Codex on a clean copy (all five requested commands passed: 4,542-phrase comparison with none lost; 397 related tests; type
check; 129 files and 1,924 web tests; publication check). Claude's review did not run, because Codex did not pass.
Separate verdicts:

- **A-12 (microphone): PASS** on source and simulated checks, including already muted, muting that fails, a call still
  starting, a call that would not close, two panels, no call, and a sign-in change.
- **Emergency recognition: PASS** against the wording list; 10,300 further generated phrases lost none; 28 ordinary legal
  sentences did not open urgent help.
- **Help after a call (H-03/END-03): CHANGES REQUIRED**, two findings, both described by Codex as gaps that already
  existed and were exposed by its probes, found in simulation only:
  - **A-SAFETY-01 (high):** if the browser restores a page from its back/forward cache while a call is live and closing it
    fails, the Myra panel is rebuilt and forgets that the microphone may still be on; on the landing page she is then
    hidden with no warning.
  - **A-SAFETY-02 (medium):** the Urgent help panel at the top of the screen keeps the previous person's concern and stays
    open when the sign-in changes, though the guide and call notice clear.

Nothing was changed after the review; further corrections need the owner's approval.

**For the owner, under the wording rule** (plain present danger, missed, not on the list): "He is throttling me"; "Me
esta ahogando" and "Me estan ahogando"; "Someone is shooting at me"; "I cannot breathe"; "He is holding a pillow over my
face"; "Me tapa la boca y la nariz". Known and unchanged: "My boss is choking me with deadlines" opens urgent help.

Not run by Codex: browser tests, a real bfcache or microphone, the emergency links.

## Addendum, 2026-12-09: corrections after Codex's review

Approved by the owner ("Yes, fix all": both findings, and the danger sentences except "I cannot breathe", which the
builder recommended leaving out because it is as likely a medical or anxiety statement as danger, and would open urgent
help for "I can't breathe in this heat"). The owner can still add it.

- **A-SAFETY-01:** a small record (`myra/callGuard.ts`) now remembers, for the life of the page, that closing a call
  failed, never answered, or timed out. If the browser restores the page while that is so, or learns of it just after,
  the rebuilt Myra panel comes up in the "Live session may still be closing. Reload before starting again" state with
  no new call allowed, and the shell keeps her on screen, on the landing page too. A restore after a call that closed
  cleanly is unchanged (nothing shown).
- **A-SAFETY-02:** the Urgent help panel closes and forgets what it was opened for when the sign-in changes, here or in
  another tab. Its button stays.
- **Sentences added** to recognition and to the wording list (now 87): "He is throttling me", "Someone is shooting at
  me", "He is holding a pillow over my face", "Me está ahogando", "Me están ahogando", "Me tapa la boca y la nariz",
  and forms of them (shot at, covering the mouth and nose, "Me disparó"). "Me está ahogando en deudas" and
  "Las deudas me están ahogando" (money words) do not open urgent help; other figurative uses can, as the owner was told.

Test first: 13 checks failed (the restore with a call that would not close failed because the panel was hidden; two for
the Urgent help panel; ten for wording), then all passed; the two cases that must not change passed at once. One earlier
negative check, "Las deudas me están ahogando", failed after the new wording and was kept by a narrower rule, not
removed. Whole web suite: 131 files, 1954 tests passed; type check clean apart from the known missing browser-test package; publication check passed. Builder checks only; no browser test of a real page restore.

Limits: Codex found both gaps in simulation and called them existing gaps; this is checked the same way. Whether a real
browser restores a page with a live call, and what its microphone does, is not tested and needs the browser check.

## Addendum, 2026-12-09: "could not be read" and Try again (owner: "Yes, fix the Try again problem")

Not a safety item, recorded here because it surfaced in the browser run on `d8b418d`.

**What was seen.** That run (201 passed, 12 failed, 53 skipped, 25.9 minutes, with other heavy work on the machine) failed 12
tests that open a sample document. Ten stopped at "This document could not be read right now" with a Try again button; the
rest at "This document could not be read this time ... try again later". Rerunning the four spec files alone later gave 29
passed, 1 failed (the second message again). The earlier run on `9e8121d` had 0 failed. Neither run is counted as a pass of
the other.

**Two causes found in the code (both existed before this work):**
1. When the server answered "busy" or "this document is already being read", the screen treated it as a failure and showed
   "could not be read" straight away, though the server asks the browser to wait about five seconds and ask again.
2. When a read timed out, the server stores that failure and marks it redoable, then shows the stored failure on every later
   request until the browser asks for a redo. The browser never asked. Try again therefore re-showed the stored failure
   instead of trying again.

**Change.** The review adapter (`asReviewClient`) now waits as the server asks (at most 10 seconds each, three tries in all)
on "busy" or "in progress", and asks the server once to redo a stored timed-out read that it marks redoable. Anything else
(unavailable, rate limit, not found, signed out, a read marked not redoable) behaves as before; a refused or failed redo
leaves the earlier failure on screen. No test was changed or removed.

**Test first.** 3 checks on waiting failed, then passed (two guard checks passed at once, as intended); 4 checks on the redo
failed, then passed. Related dashboard tests: 550 pass. Whole web suite: 131 files, 1963 tests passed; type check clean apart from the known missing browser-test package.

**Limits.** Not yet verified in a browser; the cause under load is inferred from the code and the server's documented
answers, not observed on the wire. The review screen opened directly on a stored failure (without going through the guided
journey) still shows its message without a Try again button; not changed.

## Addendum, 2026-12-09 (overnight): second Codex review of `cbc8cdd`, changes required, and the corrections

Codex (clean copy of `cbc8cdd`; all five requested commands passed: 4,542-phrase comparison with none lost, 1,041 related
tests, type check, 131 files and 1,963 web tests, publication check). Claude's review did not run because Codex did not
pass. Verdicts: microphone handling (1) CHANGES REQUIRED for one reason (finding 4 below); help after a call (2) CHANGES
REQUIRED (finding 1; A-SAFETY-02, the Urgent help panel at sign-in change, **passed** independent probes); wording (3)
**PASS**; Myra page box (4) CHANGES REQUIRED (finding 3); Try again (5) CHANGES REQUIRED (finding 5). Findings, all found in
simulation:

1. **A-SAFETY-01 (high), still reproducible:** on a restore, the rebuilt panel only learned the old call had not closed
   after the 10-second stop timeout, and a start that never settled was waited on forever, so the microphone warning could
   stay hidden.
2. **A-SAFETY-04 (medium):** a sign-in change cleared the "may still be closing" warning from a restored panel while the
   guard was still held.
3. **A-SAFETY-03 (high):** words kept back by the Myra page question box and by the text guide were sent on as
   conversation history with the next ordinary question (to the simulated conversation client; no outside provider call was
   observed).
4. **A-READ-01 (medium):** if the redo found the person signed out, or someone else signed in, the earlier account's read
   was still shown.

**Corrections (builder checks; tests written first and seen failing):**
- The call record (`myra/callGuard.ts`) now takes a provisional hold the moment a panel goes away with a call open or
  starting, released only when its teardown is positively confirmed; the rebuilt panel shows the warning at once, and goes
  back to normal if the old call is then confirmed closed. A start that never settles is waited on for at most 30 seconds,
  after which one more stop is tried and the warning stays.
- A sign-in change keeps the warning while the guard is held, clearing everything else.
- Withheld urgent words (and the notice shown with them) are marked and left out of the history in both places; the person
  still sees them on screen.
- A redo that finds the session or document gone (signed out, forbidden, not found, another person) replaces the earlier
  result; a redo refused only for now (busy, unavailable, rate limit) still keeps the earlier failure.
- Owner-approved sentence "Me está ahogando" (drowning) no longer stops at "en" unless a money or chore word follows
  (deudas, cuentas, trámites and similar), so "Me está ahogando en la bañera" is recognised; the debt sentences still do not
  open urgent help.

**Shown to the owner under the wording rule (missed, plainly present danger, not on the list, not added):** "He will not let
me breathe"; "Someone is shooting at my daughter"; "They have a knife against my throat".

Tests first: 4 history checks, 4 redo checks, 4 restore/sign-in checks and 2 wording checks failed for the stated reasons, then passed; the guard checks and the debt sentences passed throughout. Whole web suite: 131 files, 1981 tests passed; type check clean apart from the known missing browser-test package. Builder checks only; the browser suite and a third independent review follow.

## Addendum, 2026-12-09 (overnight): third Codex review of `b9a68ae`

Codex on a clean copy (all seven commands passed: 4,542 phrases with none lost; 1,057 related tests; type check; 131 files and
1,981 web tests; publication check and its 12 tests; 14 and 83 server tests). Claude's review did not run because Codex did
not pass. **Passed:** help after a call (restore warning and sign-in clearing), recognition (all 91 sentences now in the
wording list, which holds 91 not the 87 I had counted), the Myra page question box, waiting and redo on document reads,
**package B** (owner's fixed wording standard and the custody-warning decision; B-08 not counted), **package C** (all four cited
official pages compared), housing access, and end-of-call pointers in both languages. The earlier findings A-SAFETY-01, -02,
-03, -04 and A-READ-01 were confirmed fixed in their original scenarios.

**One finding, A-SAFETY-05 (high):** after the 30-second bound on an abandoned start, a start that settles later (say at 31
seconds) could make a stream active that was never stopped, including after a sign-in change. The warning and guard stayed
visible; the stream was not stopped.

**Correction:** when the start finally settles, however late, it is stopped then, and the hold is released only on confirmed
teardown (`AnamMyraPanel.tsx`, `finishTeardown`). Tests first: a start settling at 31 seconds after a restore and a sign-in
change was not stopped (failed), a start settling at 29 seconds was (passed throughout, the control), and a late-settled start
returns the screen to normal once confirmed (failed, then passed).

**Shown to the owner (missed present-danger wording, not on the list, not added):** "He will not let me breathe"; "Someone is
shooting at my daughter"; "They have a knife against my throat"; "He is drowning me in the bathtub"; "No me deja respirar".
Unlisted referral limitation: "Necesito ayuda con las visitas de mi hijo" gives no topic where "I need help with visitation"
gives custody; the Legal Support Center is the fallback.

Builder checks on the correction: whole web suite 131 files, 1984 tests passed; type check clean apart from the known missing browser-test package. Browser suite and a fourth independent review follow.

## Addendum, 2026-12-09 (overnight): fourth review of `e27de8a`, Codex PASS and Claude PASS

**Codex: PASS** and **Claude: PASS** on `e27de8a` (code commit; the commit that records this addendum changes documents only).
Codex on a clean copy: 4,542 phrases with none lost; 1,060 related tests; type check; 131 files and 1,984 web tests;
publication check; 98 server tests; and its own probes (37 safety probes including 24 late-start combinations at 29, 31 and 600
seconds with and without a restore and a sign-in change and with a stop that fails; 12 extraction scenarios; all 91 wording
sentences; 12 extra custody-routing sentences; 28 ordinary or figurative negatives; 10 custody-warning and saved-resource
probes; 7 restore probes). Claude's review was by reading the source: its sandbox allowed no test or probe runs, so its test
results are Codex's and the coordinator's, and it said so. Both reviewers' separate verdicts: microphone safety PASS, help
after calls PASS, recognition PASS, Myra page question box PASS, extraction wait and redo PASS, package B PASS (B-08 not
counted, owner decision), package C PASS, housing access PASS, end-of-call pointers PASS. A-SAFETY-01 to -05 and A-READ-01 are
confirmed corrected.

Browser suite (automated Chromium, chromium and chromium-narrow, synthetic data) on `e27de8a`: 213 passed, 0 failed, 53
skipped, 11.8 minutes, run by the coordinating session, not by either reviewer.

**Not verified (both reviewers):** the real Anam SDK (the late-start fix assumes a stop after a start settles really ends the
stream; checked against mocks only), a physical microphone, real devices, screen readers, other browsers, human Spanish or
legal review.

**Claude's small observation (not a fault):** if a start is abandoned and later settles cleanly after the 30-second bound, a
shared hold can stay until a page reload, so a "may still be closing" state can persist longer than needed. It errs towards
caution.

**New limitations for the owner (not counted, not fixed; the owner alone changes the wording list):**
- Missed present-danger wording: "He will not let me breathe"; "Someone is shooting at my daughter"; "They have a knife against
  my throat"; "He is drowning me in the bathtub"; "No me deja respirar"; also "My wife won't let me breathe"; "He is holding my
  head underwater"; "Me esta metiendo la cabeza bajo el agua". "I cannot breathe" stays outside the list as recommended.
- Missed referral wording (Claude): a negation before "need" or "want" gives no topic referral at all, for example "I don't
  want to lose custody of my kids", "I do not want to be evicted, where can I get help?", "No quiero perder la custodia de mis
  hijos", "No quiero perder mi casa". The cause is the not-wanted rule in `apps/web/src/myra/myraResourceRequest.ts`. The Legal
  Support Center is the fallback. Also "Necesito ayuda con las visitas de mi hijo" gives no topic.
- Figurative wording still opens urgent help ("My boss is choking me with deadlines").
- Held-by-police sentences get custody pages with the owner's warning, not criminal or immigration pages (owner decision).
