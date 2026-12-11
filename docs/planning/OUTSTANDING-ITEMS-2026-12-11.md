# Outstanding items register — December 11, 2026

All owner instructions, reports and deferred defects found in the transcripts, decision register,
evidence and logs. Older sessions (November 25 to December 3) and the PRD's numbered requirements
were not reconciled line by line. Statuses are as of the morning of December 11; the morning report
holds the final verification results.

## Defects found and corrected on December 11 (verification in the morning report)

| Item | Commit |
|---|---|
| Docked Myra buttons had no visible keyboard focus | `feb0dd0` |
| Next guided question appeared below the list of places | `feb0dd0` |
| Both written tours stopped on phone widths; header link name omitted visible words | `0fc1152` |
| Older draft proposals accepted passwords and ID numbers; correction limit and card wording | `1cac86d` |
| A tour could move the page under a confirmation card | `3dfddbe` |
| Two confirmation cards could appear; Spanish captions marked as English | `75a999f` |
| Pressing a card button did not count against the 60-second quiet limit | `d7cc087` |

## Awaiting owner testing

- Live Myra: all 26 tools; Jordan, Sofia (spoken Spanish) and Marcus.
- Draft response: steadiness while typing, and the quality of the letter with original and corrected
  values and reasons, English and Spanish.
- Landing page and dashboard restoration (the December 10 mockup was not found in Git history, so the
  dashboard is a rebuild on existing functions).
- Case Review walkthrough, sidebar collapse, refinements 1–3, Android walkthrough.
- Myra's warmer expression (stills) with an outside viewer.
- Fallback recording and rehearsal for December 17.

## Awaiting owner approval

- New privacy and consent wording.
- The "nothing else used Anam minutes" statement at each live start (TA-7).
- 270-second session length inside Anam Lab (currently empty, so Anam allows 300).
- Conversational rewriting of the draft by Myra (requested in the draft brief; needs a design that
  shows old and new text and sends the draft to Anam, which changes the privacy position).
- AI-written, situation-specific drafting (today: fixed sentences chosen by the person's answers).
- Proposals P1–P5 (voice rewrite, language model for the typed assistant, Myra reading documents,
  reminders, session length).
- Mockup extras: notification bell, account menu, video controls, Exit, sidebar labels.
- Eight danger sentences, negation wording, Spanish case-card text (December 9 register rows).
- Merge, push, publication-history marker `19c3e8a`, final classroom acceptance.

## Incomplete

- Adaptive explanations (written guide and summaries): approved on condition that packages A–C passed
  by midday December 9. They passed that morning; nothing was built before the December 10 feature
  freeze. Needs an owner decision.
- Screen for viewing a document's correction history. The server keeps every revision (tested); there
  is no page listing them.
- Spanish introduction video, captions and transcript (the app says the video is English).
- Questions outside the three scenarios, proactive help and follow-ups: partial.

## Known limitations, not corrected

- Reading a sample document can time out on a heavily loaded computer. The app re-reads once by
  itself and offers "Try again". The 8-second safety limit is unchanged.
- An intermittent account-page stall in repeated browser runs; cause not established. No run showed
  one account's data to another (`PRIVACY-INTERMITTENT-2026-12-07.md`).
- Typed assistant recognition is keyword based.
- Six demonstration cases with 18 documents; the approval mentions 15–20 (unclear whether per case).
- Seven-day deletion has not been observed over a real seven days.

## Intentionally deferred

Google Sign-In; multiple plans; live court retrieval; demo scenario D; multi-document extraction;
reminders; reasoning over documents; before any real users: R13, PDF containment (rated high),
EXP-05, encrypted backups, full WCAG and screen-reader audit.

**Update, December 11 (about 12:25 PM).** The December 11 corrections passed independent review
(Codex and Claude) at `1373781`, and the 5273 preview runs it. Live Myra is still untested.
