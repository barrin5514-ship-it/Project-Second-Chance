# Owner refinements of 2026-12-07: builder evidence

Builder evidence by Claude. Not independent verification, owner acceptance or merge approval.

## Item 1: dashboard introduction (05d5f01, fd911f7)

The owner's sentence and smaller disclosure replace the old paragraph. Two older tests asserted the old wording
("an AI guide, not a person ... do not make decisions") and now assert the new sentence, the new disclosure and the
unchanged dashboard line "No legal advice, eligibility decisions or deadlines". 05d5f01 was committed with one of
those two tests still failing; fd911f7 fixed it.

## Item 2: readability on hover, focus and press (56fbd0e)

- Cause: shared `button:hover` rules (dashboard, account, private cases, base) outranked component styles and put a
  dark fill behind dark text. Lowest measured: 1.39:1 on the dashboard case cards.
- RED: `tests/e2e/state-contrast.spec.ts` failed on the six case cards, "Start voice help", the Legal support read
  button, the Spanish language chip in Settings (all hover and press) and the skip link on Private cases (focus).
  Two earlier versions of the test also reported text that is readable on screen; both were faults in how it measured
  layered and soft gradients and were corrected before any product change.
- GREEN: 4 cases passed (desktop and narrow widths), no findings.
- Limits: text over pictures or video is not measured; open menus and error states are only covered where the listed
  screens show them; this is not a WCAG conformance claim.
- Before and after screenshots of the case cards are kept locally under `test-results/screenshots-2026-12-07/`.

## Item 3: demonstration wording

- One notice on every page: "Demonstration mode — all case information is fictional." (Spanish equivalent).
- RED: `apps/web/src/shell/demoNotice.test.tsx`, 12 of 12 failed before the change.
- Owner-directed test changes: expected strings in the existing web and browser tests were updated one-for-one from
  the old labels to the new ones. Assertions removed outright: the sample-case gallery eyebrow in
  `translatedDashboard.test.tsx` (the eyebrow itself was removed). Replaced with a different sentence on the same
  element: the legal page boundary check, and the "synthetic data only" checks on the live review page (now the
  no-advice, no-filing sentence).
- Kept on purpose: the landing page disclosures, the upload limit ("Real documents cannot be added here"), the
  made-up-email instruction and no-password-recovery text on Account, the Anam consent text, "simulated" on the
  court search and conversation preview, "sample record" on every case and court result, and
  "SAMPLE SOURCE — NOT REAL LAW" on every invented legal source.
