# Myra tool inventory — December 11, 2026

22 application tools (registered by the app in the browser) and 4 built-in Anam tools. Prepared from
the code and the saved persona records; confirmation rules checked against `assist/policy.ts`.
**No tool has been tried in a live session**, so every row needs live owner testing. "Tested" means
automated tests with a stand-in for the Anam SDK. No live session was started to prepare this.

Switch = "Let Myra guide me around the site". Card = the on-screen Confirm / Cancel question.

| Tool | Purpose and actions | Confirmation | Status and tests | Known limits |
|---|---|---|---|---|
| `navigate_to_section` | Open one of 9 sections | Switch off: card | Implemented; panel and executor tests | Persona's older 7-section definition record is out of date |
| `highlight_control` | Outline a listed control | Switch off: card | Implemented; tested, incl. phone menu (new) | Control must be on the current page |
| `press_control` | Press a listed control | Switch off, or a sensitive control: card | Implemented; tested | Includes clearing the report preview (card) |
| `get_page_state` | Section, heading, visible controls | Switch off: refused | Implemented; tested | No document text |
| `select_document_type` | Open a sample (3 kinds) | Switch off: card | Implemented; tested | Only at the start of Document assistance |
| `propose_field_value` | Fill one of 4 fields, not saved | Always card; switch off: refused | Implemented; tested | Passwords, ID and card numbers refused |
| `save_field_value` | Save a reviewed correction | Always card; switch off: refused | Implemented; tested | 3 correction fields only |
| `propose_draft_response` | Add words to the draft letter | Always card | Implemented; **now screened like other fields** | Adds only; cannot rewrite |
| `propose_review_correction` | Open a field with a correction | Always card | Implemented; **now screened, 200-character limit, field named on the card** | Person still presses Save |
| `workflow_start` | Start one of 3 walkthroughs | Switch off: refused | Implemented; tested | A second walkthrough on the same page needs "back to start" first (the app says so) |
| `workflow_next` | Next walkthrough step | Pauses: card or the person's button | Implemented; tested | Reentry walkthrough has no summary pause |
| `workflow_status` | Report progress | None | Implemented; tested | |
| `workflow_stop` | Stop | None | Implemented; tested | |
| `case_review_open` | Open the made-up practice case | Card; switch off: refused | Implemented; tested | Stores a record in the account |
| `case_review_status` | Counts and short labels | Switch off: refused | Implemented; tested | Up to 40 per list |
| `case_go_to_event` | Outline a timeline event | Switch off: refused | Implemented; tested | Case page only |
| `case_highlight_evidence` | Open a source page | Switch off: refused | Implemented; tested | Case page only |
| `case_explain_event` | Open an explanation | Switch off: refused | Implemented; tested | Explanation text is not sent to Anam |
| `start_tour` | Website tour or guided demo | Switch off or card waiting: refused | Implemented; tested; **phones fixed** | |
| `tour_next` | Next stop | **Refused while a card waits (new)** | Implemented; tested | |
| `tour_stop` | End the tour | None | Implemented; tested | No pause or back by voice (buttons exist) |
| `tour_status` | Tour state | None | Implemented; tested | |
| `change_language` | Built in: conversation language | Anam | Configured; **not testable here** | Does not change the app's language |
| `end_call` | Built in: end the call | Persona asks first | Configured; **not testable here** | Was switched off by a misclick and restored before publishing |
| `pause_conversation` | Built in: timed pause | Anam | Configured; **not testable here** | A pause over 60 s of quiet ends the call (minutes guard) |
| `skip_turn` | Built in: skip one reply | Anam | Configured; **not testable here** | |

## Corrected on December 11

Tours failed on phone widths (menu links hidden); the two older draft proposals skipped the screen
for passwords and ID numbers; the correction card did not name its field; a tour could move the page
under a waiting card; a second card could appear over a waiting one; Spanish captions were marked as
English; pressing a card button did not count as activity for the 60-second quiet limit.

## Not covered

- No browser test drives these tools through a fake Anam connection; coverage is component level.
- A tour and a walkthrough can be started at the same time.
- The persona text says that with the switch off the app will ask to confirm; several tools are
  refused instead. The wording in Anam Lab should be corrected (low).
- Live voices, Spanish speech, tool choice and reply speed can only be judged live.
