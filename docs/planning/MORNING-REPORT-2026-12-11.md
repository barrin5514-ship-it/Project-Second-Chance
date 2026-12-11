# Morning report — Friday, December 11, 2026 (sent about 10:50 AM, after the 9:30 deadline)

**Why late:** the computer restarted at 4:00 AM. That stopped the independent review and the
preview, and nothing resumed until you wrote "continue" at about 10:40.

## 1. Overall status

The corrections are made, committed and pass the builder's tests. They have **not** been
independently reviewed yet, so the preview has not been moved to them. The preview is not running
since the restart.

## 2. Completed work

- Keyboard focus now shows on the docked Myra buttons.
- The header link's accessible name includes its visible words.
- Jordan's follow-up question appears above the list of places.
- Written tours reach the last stop on phone widths (they stopped before).
- Two older draft-proposal tools now refuse passwords and ID numbers; the card names the field.
- A tour waits while a confirmation card is open; a second card cannot appear over the first.
- Spanish captions are marked as Spanish. Pressing a card button counts as activity.
- Four outdated interface tests now expect your approved "Find Legal Help" heading.
- New test: every main page holds at 320 px and keeps still with reduced motion, English and Spanish.
- Outstanding-items register, tool inventory and privacy wording document written.
- Draft window movement and drafting with original and corrected values were fixed and reviewed
  December 10; their browser tests pass again. The production build passes.
- Document reading under load: the app already re-reads once and offers "Try again". The 8-second
  safety limit was not changed.

## 3. Remaining defects and gaps

| Severity | Item |
|---|---|
| High (before real users only, deferred) | PDF reading containment |
| Medium | Sample document reading can time out on a heavily loaded computer |
| Medium | No screen to view correction history (the server keeps it) |
| Low | A Myra pause over 60 seconds of quiet ends the call |
| Low | A tour and a walkthrough can run at once |
| Low | A second walkthrough on the same page needs "back to start" first |
| Low | The reentry walkthrough has no summary pause |
| Low | Persona text says some tools ask to confirm when the app refuses them |
| Low | An occasional account-page stall in browser tests, cause unknown |

Not built (needs approval): conversational draft rewriting by Myra, AI-written drafting, adaptive
explanations, Spanish intro video captions.

## 4. Automation capability

22 app tools and 4 built-in Anam tools. **None has been tried in a live session.** Full table:
`MYRA-TOOL-INVENTORY-2026-12-11.md`.

- Moving and pointing (5): open a section, highlight, press, read page state, open a sample.
- Forms and drafts (4): fill, save, add to the draft, propose a correction. All show a card.
- Walkthroughs (4) and tours (4): start, next, status, stop.
- Case Review (5): open the practice case, status, go to an event, show evidence, explain.
- Built into Anam (4): change language, end call, pause, skip a turn. Not testable without live use.

## 5. Tests (builder)

| Check | Result |
|---|---|
| Main browser suite (code at `e6362fd`) | 265 passed, 0 failed, 53 skipped (screen-size specific) |
| Interface browser suite (`e6362fd`) | 79 passed |
| Myra and dashboard component tests (`d7cc087`) | 1,890 passed |
| Anam server tests (`1617310`) | 98 passed |
| Type check and production build (`1617310`) | pass |
| Full unit suite | not run by the builder tonight; part of the review |

Failures met and resolved: 4 outdated heading tests; new tests failed before each fix. The
browser-test copy silently ran older code for two early runs; all figures above are reruns.

## 6. Independent verification

Nothing after `00e03bb` has independent review. The first run died with the restart during the
Codex stage. A second run on `1617310` started about 10:45 and takes roughly 45–60 minutes.

## 7. Commits and branches

Branch `fix/anam-temporary-allowance-2026-12-10`, not pushed or merged. Since `00e03bb`:
`4da8e4a`, `feb0dd0`, `0fc1152`, `1cac86d`, `3dfddbe`, `75a999f`, `d7cc087`, `64892da`,
`e08c086`, `e6362fd`, `1617310`, plus this report. Your 5173 baseline was not changed.

## 8. Preview

`http://localhost:5273` — **not running** since the restart. It still holds `00e03bb` (last
reviewed). That version lacks tonight's fixes: tours stop on phones, the two draft tools do not
screen ID numbers, two cards can overlap, and two accessibility faults remain.

## 9. Your decisions

1. Approve the privacy wording (item 10).
2. Set the Anam spend cap to $0 (item 12).
3. After the review passes: move the preview to the new version.
4. Whether Myra may rewrite drafts, or AI drafting, or adaptive explanations.
5. Correct the persona text and set the 270-second limit in Anam Lab.
6. Push or merge (nothing has been).

## 10. Privacy wording

`PRIVACY-WORDING-FOR-APPROVAL-2026-12-11.md`, English and Spanish.

## 11. Limitations

Live Myra is untested for all tools and all three scenarios. The written assistant understands by
keywords. DeepSeek was not used, to avoid possible cost. Seven-day deletion has not been watched
over real days.

## 12. Anam allowance

Starter plan. Billing page read December 10: 12 of 50 minutes used, 38 left. 37 minutes entered,
10 held for December 17. Each start counts 300 seconds; calls end at 270. That allows 5 starts
before the 17th. The cap showed $0.00 of $20, so use outside this app could bill up to $20.

## 13. Testing instructions

1. Start the preview. Add `-ConfirmNoOutsideUse` only if nothing else used Anam minutes since
   December 10; without it live calls are refused.
2. Open `http://localhost:5273`, sign in with your local test account, open Myra, consent, Start,
   and turn on "Let Myra guide me around the site".
3. Jordan: "Myra, I'm having trouble finding employment because of my background. Can you help me?"
4. Sofia (choose Español): "Myra, necesito ayuda para entender este documento."
5. Marcus: "Myra, I have several court documents and I don't understand how everything fits together."
6. End the call after each; you have 5 starts before the 17th.

## 14. Estimated time left

About 1–2 hours to finish the review and preview. Then 4–8 hours, depending on what the live test
and the review find. Recording the fallback video and rehearsing is separate.

## 15. Readiness

Feature lock (December 13): ready to lock — nothing new is needed for the demo. MVP (December 14):
not yet; it needs the review to pass, one live test and your privacy approval.

## Addendum — preview restarted (about 10:55 AM)

Item 8 above is out of date: `http://localhost:5273` is running again (web and API answered) on
`00e03bb`. Live calls are refused until you start it with `-ConfirmNoOutsideUse` (item 13).

## Addendum — review passed, preview updated (about 12:25 PM)

- **Independent review:** the run on `1617310` required two changes (medium): OVN-01, a tour stop
  already opening still ran after a card appeared; OVN-02, one caption test still expected English,
  so my earlier test figures had missed a failing folder. Both were corrected in `1373781`.
  **Codex PASS and Claude PASS on `1373781`**, no findings. Claude read the code only; it could not
  run tests.
- **Tests on `1373781`:** Codex full suite 4,280 passed; builder web tests 3,015 passed; type check
  pass; browser tour tests 12 passed. The full 265 + 79 browser run was on `e6362fd`, before the
  correction.
- **Preview:** `http://localhost:5273` now runs `1373781` and answers. Landing page loads with no
  console errors. This replaces the warning in item 8 about the older version.
- **Privacy wording:** you approved it (decision register).
- **Items 14 and 15:** the review and preview are done. Remaining before MVP: your live test and
  whatever it finds (about 4–8 hours of fixes at most), and the Anam spend cap decision.
