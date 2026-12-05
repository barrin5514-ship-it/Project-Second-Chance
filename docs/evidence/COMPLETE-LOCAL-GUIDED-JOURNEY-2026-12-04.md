# Complete local guided journey — browser verification (2026-12-04)

## What was verified

A single browser test now follows one complete synthetic journey:

1. Dashboard starts in **guided** mode from the onboarding preference.
2. Open document review.
3. Run the fictional synthetic review.
4. Use **Read this review aloud**; the browser speech stub receives field labels and the not-legal-advice boundary.
5. Advance through the guided steps.
6. Open the action plan and confirm the “possible steps, not legal advice” boundary.
7. Open the Legal Support Center from the human-support step.
8. Advance to the privacy step and open Privacy and your data.
9. Finish the guided tour; the completion heading receives focus.

The test records and rejects any request to Anam or `/api/myra/(conversation|guidance)` and asserts the list is empty. No microphone permission is requested by the test.

## Evidence

- Test: `tests/e2e-ui/complete-local-journey.spec.ts`
- Full browser suite after adding the test: **58/58 passed**
- Typecheck and publication check pass
- No live Myra, microphone, provider call or automatic filing is involved.

## Honest boundary

This is a **complete local guided journey using browser speech** plus the existing reviewed document workflow. It is not the owner-requested **live saved-persona voice-guided action journey**: that remains blocked on adding the three client tools to the saved persona. It also is not full hands-free use and does not close the live journey acceptance gate.

## Remaining live-journey dependency

Owner action: add the three client tools to saved persona `e2e06a71-3bef-40c6-abe3-629c212c01e8` using the documented Lab/API steps, preserving Mia avatar, Dana voice and prompt. After that, a bounded live verification can test voice navigation, read-back, confirmation and correction through the permitted actions.

## Complete local guided journey clean-checkout verification — 2026-12-04 20:15

- Exact checkpoint UI `bcf338f865eceed8eb67c7b10a0a6e3ffe907042` in the clean verifier worktree.
- **1411/1411 unit tests** and **58/58 browser tests**, exit 0.
- The journey test itself passed in the full suite; no Anam or `/api/myra` request was observed.
- This is local browser-speech guidance, not the blocked live saved-persona voice journey. Owner acceptance remains pending.
