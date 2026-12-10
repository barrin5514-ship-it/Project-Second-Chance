# Owner testing guide: Myra Case Review (December 10, 2026)

Status: draft written overnight under the December 10 feature lock. It describes what to try once the owner preview at
port 5273 has been moved to the verified Case Review commit. Until the morning report says that has happened, port 5273
still serves the earlier verified build (`5a702cb`) which does not contain Case Review.

Everything here uses fictional data. No real records. No live Myra session is needed for steps 1 to 8.

## Before you start

1. Open the preview address given in the morning report (normally http://127.0.0.1:5273).
2. Sign in with a fictional `@example.test` account, or create one on the Account page.
3. Use English first, then switch the language to Spanish and repeat anything you care about.

## What to try

1. **Open Case Review.** From the dashboard open Case Review (address `/dashboard/case-review`), or follow the link from
   Document assistance. Expect: a short plain-language introduction and a notice that this is not legal advice.
2. **Documents collected.** Expect seven fictional papers in a table. One is an exact duplicate and is labelled so. At a
   narrow window the table scrolls sideways; press Tab to reach it and use the arrow keys.
3. **Timeline.** Expect fourteen events, each naming the paper and page it came from, with a label such as Allegation,
   Court determination, Confirmed or Uncertain. It also says these events come from a reviewed fictional index, not from
   automatic reading of the papers.
4. **Concerns.** Open one concern (for example the two different hearing dates). Expect it worded as a question for an
   attorney, never a finding, with the evidence shown. A citation appears only where the app has a reviewed official source.
5. **Correct an event.** Change an event's date, label or note and save. Expect the saved change to be read back. Reload
   the page: the correction should still be there. Remove it: the original returns.
6. **Things that should be refused.** Try typing a number that looks like an ID or card number (for example 123-45-6789,
   123.45.6789 or 4111 1111 1111 1111), or a single word longer than 40 characters. Expect a plain message and nothing saved.
7. **Report for an attorney.** Ask for the preview. Expect the full text on screen with the disclaimer. Approve it, then
   download. Expect a PDF whose words match what you approved. Change a correction afterwards: the approval should be
   cleared and you must preview and approve again. Nothing is ever sent anywhere.
8. **Other account.** Sign in as a second fictional account. Expect none of the first account's corrections or approvals.
9. **Myra (live, only if you choose to).** Only after you have attached the five Case Review tools in Anam Lab (see the
   persona owner-steps document). A session starts a paid-plan clock: the app ends it at 270 seconds. Try: "Open my case
   review", "What happened first?", "Show me the hearing date concern". Myra only opens pages and reads what is on screen; she
   cannot approve or download a report for you.

## Please write down

- Anything confusing, wrongly worded, cut off, or hard to reach by keyboard.
- Anything in Spanish that reads awkwardly.
- Whether the report text is something you would be comfortable handing to an attorney.

## Known limits (stated honestly)

- The timeline uses a reviewed fictional event index, not automatic extraction from documents (decision OD-65).
- Concerns and the report are questions for an attorney, not legal conclusions; no eligibility, guilt or outcome statements.
- The provider-side 270 second limit on the persona is an owner decision (F01 / OD-68) that has not been verified in a live
  session; the app timer is what enforces 270 seconds today.
- Two dates typed next to each other with no words between them can look like a card number and be refused.
