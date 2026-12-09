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
