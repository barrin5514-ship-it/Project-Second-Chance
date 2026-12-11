# Myra automation audit — December 10, 2026

Scope: code at `7056391`; the saved Anam persona read in Anam Lab (owner signed in); typed
assistant exercised with the three scenario sentences. No live session was started, so nothing here
claims that live Myra behaves a certain way. "Verified" means automated tests with a simulated
provider, not a live call.

## Two assistants

- **Live Myra** (Anam persona "Mia"): voice and face; acts only through client tools.
- **Written assistant** (the text alternative): runs on the device, pre-written replies, no provider.

## Headline findings

1. **MA-01 (high):** the app registers 22 client tools; the saved persona has 3 of them
   (`navigate_to_section`, `propose_draft_response`, `propose_review_correction`). Guidance,
   walkthroughs, form help, tour and Case Review tools are not attached.
2. **MA-02 (high):** the written assistant answers all three scenario sentences with a generic
   canned reply: no questions, no steps, no way to open the right page.
3. **MA-03 (medium):** the saved persona's instructions say to navigate only on explicit request,
   name 7 sections (no court records, no Case Review) and say nothing about guidance mode,
   walkthroughs, multi-step goals, Spanish or how to report a failed action.
4. **MA-04 (medium):** the consent text says the live avatar receives no case details; once Case
   Review tools are attached it receives short labels for the made-up practice case.

## Capability inventory (before today's changes)

| Capability | Live Myra | Written assistant |
|---|---|---|
| Open a section by request | Implemented and verified (old section list in persona) | Partial: court records only |
| Understand a goal and guide several steps | App ready; **implemented, not connected** | **Missing** |
| Named walkthroughs (court notice, employment notice, reentry) | **Implemented, not connected** | Missing |
| Point at / press a control; read page state | **Implemented, not connected** | Not applicable |
| Fill or save a review detail with confirmation | Draft and correction proposals connected; field tools **not connected** | Not applicable |
| Guided tour | **Implemented, not connected** | Implemented and verified (written guided demo) |
| Case Review: open, status, timeline, source page, explanation | **Implemented, not connected** | Missing |
| Page-aware hints | Page updates implemented, sent only with guidance on | Partial: three pages have own hints, others generic |
| Context across pages | Implemented and verified (call stays up) | **Defective:** each copy of the panel has its own chat |
| Memory after a call ends | Implemented and verified (opt-in note, 10 minutes, memory only) | Not applicable |
| Account isolation and clearing on sign-out | Implemented and verified | Implemented and verified |
| Explain a document | Partial: no document text is ever sent to the provider (by design) | Implemented and verified for sample documents |
| Original and corrected values; reason; EN/ES letter; approval before copy | Draft proposals only | Implemented and verified (employment journey) |
| Revise a draft by conversation | Partial: can only add words | Missing |
| Error reporting (tool result, limit used up, extraction failure) | Implemented and verified | Implemented and verified |
| Unsupported questions | Persona instructions only | Partial: generic reply |
| Unfinished steps, resume position, action plan | Not applicable | Implemented and verified (dashboard) |
| Deadlines and external notifications | Not offered (by design) | Not offered (by design) |
| Spanish | Transcription and tools support it; persona instructions silent | Partial (same gaps as English) |
| Urgent help, referrals, legal boundaries | Implemented and verified (urgent pause); persona boundaries present | Implemented and verified |
| Voice-only use | Needs guidance switch pressed by hand (by design) | Browser voice commands (EN/ES), navigation only |

## Plan

Fix without owner approval (connections and defects): written assistant guided goals with choices
and step buttons (MA-02, and the context defect); page hints for dashboard pages; consent wording
(MA-04); persona tools and instructions (MA-01, MA-03), previous state saved in
`docs/evidence/ANAM-PERSONA-BACKUP-2026-12-10.md`; CR-14 and CR-15.

## Proposals awaiting the owner (not built)

- **P1. Rewrite a draft by voice.** Myra cannot see the draft, so replacing it could silently lose
  text. Needs a design for showing old and new side by side.
- **P2. A real language model behind the written assistant.** New provider, data flow and cost.
- **P3. Myra reading document text aloud or reasoning over it.** Would send document contents to the
  provider; changes the privacy position.
- **P4. Reminders or notifications.** External messages are not authorised.
- **P5. 270-second limit in Anam Lab** (Advanced, Session length is empty, so Anam allows 300).

## After-state (December 10, evening; the findings above are kept as written)

| Finding | State | How it was checked |
|---|---|---|
| MA-01 tools not attached | Closed: 22 of 22 client tools on the published persona | Definitions read back and match the code; **no live call** |
| MA-02 generic written replies | Fixed for the three scenarios, English and Spanish | Unit and browser tests |
| MA-03 outdated instructions | Closed: sections added, published | Read back; **behaviour untested live** |
| MA-04 consent wording | Fixed in code; **wording needs the owner's approval** | Unit tests; independent review pending |
| Written-assistant context across pages | Fixed: one guide, kept in memory, shown on dashboard pages | Unit and browser tests |
| Page hints on dashboard pages | Added | Unit tests |
| CR-14, CR-15 | Fixed | Unit and browser tests |

Capability classes now:

- **Fully implemented and verified (simulated provider or on-device):** guided goals for the three
  scenarios; section navigation; guidance, walkthrough, tour and Case Review tools in the app;
  sample-document explanation; original/corrected values and approval before copy; urgent help;
  account isolation; written guided demo.
- **Connected but not verified live:** every client tool and the new instructions.
- **Partially implemented:** Spanish and English guidance for questions outside the three goals;
  drafting by voice (can add words, cannot rewrite).
- **Missing:** reasoning over uploaded document text; reminders. Both are proposals (P3, P4).
- **Requires owner approval:** P1 to P5, and the consent wording.

Risks for the first live session: 26 tools and a long prompt may make replies slower or tool choice
less reliable on this model; test with the three scenarios before December 17.

## Independent review outcome (December 10, night)

Codex and Claude both returned **PASS** on `00e03bbc482732a3777b877c0fca6d914800db62`
(`.bglad/runs/myra-automation-2026-12-10-r10-*`). Ten rounds; rounds 1 to 9 are CHANGES_REQUIRED and
stay on record in `task-defs/myra-automation-run*.log`.

Corrected during review: seven wording safety tests that the builder had overwritten (restored);
Spanish employment sentence not guided; page-guide step carried to the next page; privacy inventory
incomplete; two allowance gaps (see the allowance record); a third topic of places not shown;
eligibility refusal replaced by the places list (older behaviour).

**Design change.** Work trouble that speaks of a record, conviction, arrest, charges or background
now gets the steps **and** the records places. Rounds 2 to 7 tried to choose one of the two from
keywords and each round found a sentence it got wrong. This includes the Jordan sentence.

Review scope in round 10: older behaviour was to be reported as a limitation unless high severity,
privacy, safety or spending. Remaining limitation named by the reviewer: recognition in the written
assistant is keyword-based and scripted (P2 is the way past it).

Claude's review read the source and ran nothing; it did not re-check the allowance or privacy items,
which rest on Codex's probes in earlier rounds.
