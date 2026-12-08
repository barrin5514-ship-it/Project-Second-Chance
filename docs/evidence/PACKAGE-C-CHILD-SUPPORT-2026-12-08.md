# Package C: child support notes for Georgia and Nebraska (2026-12-08)

Owner approved on 2026-12-07. Builder record; independent verification pending.

## What was built

Under the child support topic, in conversation and on the legal support page: short notes on **changing an order**,
**past-due support** and **trouble paying**, each marked Georgia or Nebraska and linked to the page it comes from, in
English and Spanish. Live Myra is told not to add to them, work out amounts or say what will happen.

## Sources (read 2026-12-08)

| Page | Used for |
| --- | --- |
| childsupport.georgia.gov, Review and Modification of Support Order | review, fee and exemptions, timing, past-due not modified, 36 months |
| childsupport.georgia.gov, Fatherhood program (page marked revised 3/2026) | help when behind, license suspension and hearing, parents in prison, phone |
| dhhs.ne.gov, Review and Modification | right to review, applying, guidelines, timing, phone |
| dhhs.ne.gov, Parents Who Pay Child Support | past-due support, no time limit, informing the agency, whom it represents |

## Test record (failed first, then passed)

- `legal/childSupportFacts.test.ts`: 3 failed (2 passed against the empty stub), then 5 passed.
- `legal/ChildSupportNotes.test.tsx`: 3 of 3 failed, then passed.
- Placement tests (cards and support page): 2 failed, then passed.
- Live Myra instruction test: failed, then passed.

One Package B card test was adjusted: it now counts only cards, because the notes below them are also a list.

## Limits

- Notes are a restatement, not advice, and no lawyer has reviewed them. No human has reviewed the Spanish.
- Fees, rules and phone numbers change; the notes carry the date they were read. Recheck before the presentation.
- Only Georgia and Nebraska. Cases involving two states are mentioned only as possibly slower.
- Paternity and legitimation are named but not explained.

## Addendum, 2026-12-08: independent review of `a54bcdb` and correction

**Codex: CHANGES REQUIRED, C-01 (medium).** The Nebraska note put the telephone number for a paper application next
to the review explanation. The cited page (read again 2026-12-08) gives two different paper applications: for review
and modification, a written request to Child Support Enforcement, R&M Unit, PO Box 94728, Lincoln, NE 68509-4728; for
child support services, 877-631-9973, option 2. No other numeric mismatch was found.

Corrected in both languages, test first. The page gives no way to return a completed paper form, so none is stated.

## Addendum, 2026-12-08: second round

Codex, second round, on a clean copy of `409fb9a`: typecheck and publication check passed; safety tests 145 passed; 210 files, 2773 tests passed. No browser tests. Claude's review did not run, because Codex did not pass the batch.

**Package C: Codex PASS.** The notes were checked against their four cited official pages; C-01 is corrected. Claude's
review is still to come.

## Addendum, 2026-12-08: Codex pass at `546f830`

Package C: PASS. Codex reports all 15 notes checked against their cited Georgia and Nebraska pages, with no unsupported
fact and no amount or deadline worked out. Claude's review is still outstanding; Spanish has had no human review.

## Addendum, 2026-12-08: separate review of `71189da`; Claude could not finish

Codex: PASS (typecheck and publication check passed; 210 files, 2794 tests passed; all 15 notes supported by their cited
pages). **Claude: BLOCKED, not a pass.** It read the source and found no defect, but its session may not run commands or
open web pages, and the task's criteria read as if it had to. It could not itself confirm the facts against the pages.
It noted two small things: the disclaimer did not use the words "legal advice", now added (`4577165`, test first, 187
related tests passed), and slight English and Spanish wording differences left for human translation review.

Package C is reviewed again together with A and B, with the reviewer told that running checks and opening pages is the
tester's part and that it must say what it did not do itself. In that arrangement only Codex confirms the facts against
the official pages.

## Addendum, 2026-12-08: Codex pass at `ecf06cd`

Package C: PASS in the combined review; Codex reports opening all four cited pages and comparing all 15 notes in both
languages. Claude's review has not run, because other items in that review failed.

## Addendum, 2026-12-08: blocked by a timing test at `fefc684`

Codex found no fault in package C and reports opening all four cited pages for all 15 notes. Verdict BLOCKED: the
maintained suite had 2943 passes and 1 failure (`extractionContainment.test.ts`, T-PS-5: 8273 ms against a limit under
8000 ms), a server timing test outside package C. Claude's review did not run. The builder was running browser checks
and screenshots on the same computer during part of that run, which may have slowed it; that is not proven. The test and
its limit are unchanged, and the review is rerun with nothing else running.

## Addendum, 2026-12-08: independently accepted at `fefc684`

Codex **PASS** and Claude **PASS** on the same commit. Codex: 2944 tests passed, including the server timing test that
failed in the run before, with nothing else using the computer; typecheck and publication passed; all 15 notes checked
against the cited pages. This is not owner acceptance.

Non-blocking notes from Claude: the notes and the extra live-Myra instruction appear only when child support is the
first subject detected (C-R1); two Spanish phrasings differ slightly in strength and need human review (C-R2).
