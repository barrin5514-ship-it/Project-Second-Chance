# Guided manual information entry — 2026-12-04

## Feature

When a document has no usable text, the manual-entry area now offers **Guide me through one detail** in addition to the normal form.

The guided flow asks one question at a time:

1. Which detail do you want to add? (closed list)
2. Which page is it on? (1–50)
3. What exactly does the document say? (bounded text)
4. Review before saving — read-back of detail, page and entered text.

Nothing is saved until the visitor presses **Save as unconfirmed** on the review step. The saved detail remains unconfirmed and unused until the visitor separately confirms it in the existing controls. Cancel and Previous question are available throughout.

## Safeguards preserved

- Typed details remain the visitor’s own statements, not extracted facts.
- No legal fact, eligibility, deadline or outcome is inferred.
- No provider, microphone or automatic filing is involved.
- Page/value validation remains before any save.
- Existing normal form, edit, discard, confirm and revoke flows remain available.

## Evidence

- Screenshot: `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/GUIDED-MANUAL-ENTRY-2026-12-04.png`
- Unit test: `apps/web/src/dashboard/ManualEntry.test.tsx` covers the full four-step flow, heading focus, read-back and pending confirmation.
- This is a local accessibility/assisted-entry feature; it is not a live voice-guided journey and does not bypass the saved-persona-tools dependency.

## Verification

See the current status/evidence log for the final suite counts after this change.

## Guided manual entry verification — 2026-12-04 20:25

- Full builder suites after the guided-entry change: **1412/1412 unit**, **58/58 browser**.
- The guided flow asks one question at a time, reads back the detail/page/value, validates before saving, and saves only after the explicit **Save as unconfirmed** action.
- No provider, microphone or automatic filing; the detail remains unconfirmed until the visitor confirms it separately.
- Screenshot: `docs/presentation/design/APP-WIDE-VISUAL-2026-12-04/GUIDED-MANUAL-ENTRY-2026-12-04.png`.
- Owner acceptance remains pending.

## Guided manual entry clean-checkout verification — 2026-12-04 20:31

- Exact checkpoint UI `bc1d1e1a4d81ccb6d1eb60aa5f08e429cbcbd252` in the clean verifier worktree.
- Browser suite: **58/58 passed**.
- Unit suite: one failure in the pre-existing Windows native-containment test (`extractionNativeIndependent`: launcher-death handle observation, assertion expected 0 got 1). That file passed when rerun alone: **18/18**. This is recorded as a native process-environment flake, not suppressed and not caused by the guided-entry change.
- All guided-entry-specific tests passed; full unit suite passes on the main working tree (1412/1412).
- Owner visual/voice acceptance and live saved-persona voice journey remain pending.

## Guided manual entry browser verification — 2026-12-04 20:34

- Added browser coverage for the one-question-at-a-time manual-entry flow: detail → page → text → read-back → Save as unconfirmed, with no provider/microphone request.
- Full browser suite: **59/59**; unit suite remains **1412/1412**.
- Typecheck/publication pass.
- Owner acceptance remains pending.

## Guided manual entry clean-checkout verification — 2026-12-04 20:40

- Exact checkpoint UI `ef65f3240df47eef99186bcb826781b48d1a4c88` in the clean verifier worktree.
- **1412/1412 unit tests** and **59/59 browser tests**, exit 0.
- Guided manual entry verified in a real browser through detail → page → text → read-back → Save as unconfirmed; no provider/microphone request.
- Owner acceptance remains pending.

## Guided question read-aloud — 2026-12-04

- The guided manual-entry flow now has **Read this question aloud** for each step, using local browser speech synthesis. The review step reads back the detail, page and value.
- Stop/cancel behavior follows the local browser speech APIs; no microphone or provider is used.
- Full suites after the change: **1413/1413 unit**, **59/59 browser**.
- Owner acceptance remains pending.

## Guided question read-aloud clean-checkout verification — 2026-12-04 20:53

- Exact checkpoint UI `542ff0e37b6dc7b2e3ab3b6f856225c8194bdbf2` in the clean verifier worktree.
- Browser suite: **59/59 passed**.
- Unit suite: **1412/1413 passed** with the same pre-existing Windows native-containment flake (`extractionNativeIndependent`, handle observation expected 0 got 1). That file passed alone **18/18**; main working-tree unit suite passes **1413/1413**.
- Guided read-aloud tests pass; no provider/microphone request.
- Flake recorded honestly; owner acceptance remains pending.
