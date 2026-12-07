# Document Assistance, Myra conversation and review corrections (2026-12-07)

Owner authorization: 2026-12-07 approvals recorded in `docs/planning/OWNER-DECISION-REGISTER.md`.
Synthetic data only. R13 stays OPEN. No live provider session was started and no persona setting was changed
by any work recorded here. Nothing was pushed, deployed or merged into `main`.

## What changed

- **Document Assistance.** A signed-in person chooses one of three server-generated fictional documents
  (employment, court, appointment). It is stored encrypted in their account, read, corrected and used for the
  action plan. Extraction, review, manual entry and derived context accept only bytes that match the catalog.
  Court and appointment documents get no employment conclusion or reply draft. Signed out, or with reading
  switched off, the on-page sample is used.
- **Myra.** Drafting requests are handled by voice and typing, with a confirmation before anything is added.
  The greeting and language request follow the selected language (simulated tests only).
- **Saved resources.** Each saved page shows its summary and limits from the approved catalog.

## Independent verification so far

| Commit | Verdict | Findings |
|---|---|---|
| `574b89f` | CHANGES_REQUIRED | F06 (HIGH), F07 (MEDIUM) |
| `dc3b8fb` | CHANGES_REQUIRED | F08, F09, F10 (HIGH), F11 (full run: 3 of 2225 failed) |
| `9e7c28c` | CHANGES_REQUIRED | F10 residual (HIGH), Myra's drafting tool replaced draft words (HIGH) |

On `9e7c28c` Codex ran typecheck, the full maintained suite (186 files, 2307 tests passed, run alone) and the
publication check, all passing, and reported that Document Assistance and the saved-resource summaries could
merge on their own merits. F11 did not recur. The three earlier failures coincided with other test runs
started by the builder on the same machine; that is a likely explanation, not a proven one.

Builder browser run on `9e7c28c` (not independent): 130 passed, 4 skipped, 0 failed.

The draft-approval work (F06 then F08) went past two correction rounds. The coordinator was run as new tasks;
the owner was told.

## Corrections after `9e7c28c`

- **F10 residual.** A speech recognizer dropped at a sign-in change could still deliver a late result, which
  was shown and run. Each recognizer's events are now ignored unless it is the one in use. Tested with
  simulated recognition; delivery after abort by a real browser was not demonstrated.
- **Drafting tool.** The SDK proposal replaced the draft. The replacing action is removed: proposals are added
  after Confirm, and with no draft box open the app offers the page and drafts nothing. One existing journey
  test and three related tests expected replacement and were updated to require the words to be kept.

Three tests were seen failing before these two corrections. Builder result afterwards: Myra, voice and journey
tests 26 files, 274 passed; typecheck passed.

## Limits

- No live Anam check yet: greeting, Spanish replies and spoken drafting are unproven with the real persona.
- The engine reads one document at a time; a second request while one is running is refused and can be retried.
- Existing extraction write routes do not check `X-PSC-Session-Ref` (authentication, ownership, origin and
  CSRF do apply). The new open route does check it.
- The cause of the intermittent browser stall is not established. No privacy clearance is claimed.
- Manual accessibility pass and human review of the Spanish wording are not done.
