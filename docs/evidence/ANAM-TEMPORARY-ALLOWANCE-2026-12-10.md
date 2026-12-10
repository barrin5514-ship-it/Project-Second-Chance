# Temporary owner testing allowance — December 10, 2026

Built by Claude Code under the owner's written approval (decision register TA-1 to TA-6).
No live session was started and no provider setting was changed. Not yet independently reviewed.

## Findings before the change

- Limits are application-wide: 270 s reserved per start, 600 s in 24 h and 1,200 s in 31 days
  (set by the preview start script). A start is charged the full cap even if it lasted seconds.
- Preview ledger on December 10: sessions of 45 s and 94 s today were each charged 270 s
  (540 of 600), so the next start would be refused. Another local ledger (accepted baseline,
  port 5173) holds 711 s of December 7 starts. No record was changed.
- Remaining included minutes: not verified. Anam documents no usage endpoint; the billing page
  needs the owner's sign-in. Anam's public pricing page (read December 10) lists 50 included
  minutes on Starter and bills extra minutes at $0.16 unless a spend cap is set.
- A read-only call to list sessions returned HTTP 403: the API key has no session read
  permission.

## Release determination

A browser's "ended" report alone is not proof, so it never releases time. Release is safe when
Anam lists the finished session: each token allows one session (`maxSessions: 1`), expires after
300 s, and the plan ends a session at 300 s. Until the key can read sessions, every start counts
300 s and nothing is released.

## What was built

`anamTemporaryAllowance.ts`, `anamSessionHistory.ts`, one guarded reservation in the ledger.
On only when the server is given the owner's account email, the verified remaining seconds and
the time they were checked. Owner: 1,800 s per 24 h. Everyone: no start that could pass the
verified remainder, less 600 s before December 17. Other accounts also keep the standard limits.
Ends after December 17. After that the standard 31-day limit counts the testing sessions too, so
live Myra may be refused for up to 31 days.

## Tests

Observed failing against empty stand-ins, then passing: allowance (10 behaviours and 2 settings),
session reader (7), routes (2). "Refuse" cases already passed against the stand-ins. One rule was
changed test-first after the 403: an unreadable history now counts starts in full instead of
refusing them. Server suite 1,248 passed and typecheck clean before that last change; the Anam
tests (81) and typecheck were rerun after it.

## Limits

- Sessions started outside this app (Anam Lab, another deployment's key use) are seen only when
  the key can read sessions. A spend cap in Anam is the only protection against extra billing
  from those.
- The remaining-minutes figure is typed by the owner; the app cannot check it with Anam.

## Addendum — activation (December 10)

- Billing page, read with the owner signed in: Starter plan, period December 7 to January 7,
  12 of 50 minutes used, 38 left. 37 min (2,220 s) entered. Spend cap shown as $0.00 of $20, so
  extra billing up to $20 is possible outside this app's limits; the setting was not changed.
- Activated on the preview (code `7bfdc76`) for the owner's local app account. Server log:
  saved persona; "Temporary owner allowance: on until the end of December 17".
- Simulated on a copy of the ledger (4 real records unchanged): owner may start now, 4 more starts
  in the current 24 hours, 5 before December 17, and 2 more on December 17 if all 5 are used.
  Another account is refused by the standard limit.
- No live session was started; a real start under the allowance is still untested.

## Addendum — independent review round 1 and correction (December 10)

Codex at `8f582d8`: CHANGES_REQUIRED, three HIGH findings reproduced with synthetic probes. TA-01:
an incomplete history let unconfirmed starts drop out of the count after 660 s. TA-02: an unrelated
finished session could release a start. TA-03: an invalid end time counted as finished. Claude's
review did not run in that round.

This supersedes the release determination above: **unused reserved time cannot be safely
released.** Anam's session list does not identify which token or start a session came from, so a
termination cannot be matched to a reservation. All release logic was removed. Every start counts
300 s; the history, when readable, can only raise the total (sessions started elsewhere). Enabling
session read permission therefore gives no extra sessions. The history reader now treats a session
without a believable end as unfinished.

Exposure before the correction: none on the running preview, whose key cannot read sessions (that
path already counted every start in full). New tests failed first, then passed; server suite 1,256
passed and typecheck clean.

Remaining limit: if the history is both incomplete and contains outside sessions, outside use can
be under-counted.

## Addendum — independent review round 2 and correction (December 10)

Codex at `7056391`: TA-01 to TA-03 confirmed closed; two new HIGH findings. TA-04: taking the
larger of app starts and provider history let outside use hide an open token. TA-05: a start made
just before the minutes were verified was not counted. Corrected: the two figures are added, and
starts from 660 s before verification count. Tests failed first, then passed.

Consequence: if the key could read sessions, app starts would be counted twice (fewer starts, never
more). It cannot today, so the owner's numbers are unchanged. Do not enable that permission to gain
sessions. Enter the minutes figure soon after reading it from the billing page.

## Addendum — independent review round 3 and correction (December 10)

Codex at `678763a`: two HIGH findings on the allowance. ALLOWANCE-01: with the session list
unreadable, use outside this app was invisible and a start could reach the December 17 reserve.
ALLOWANCE-02: after December 17 the verified ceiling was dropped.

Corrected, tests failing first:

- When the session list cannot be read, every start is refused unless the server was started with
  `PSC_ANAM_TEMP_NO_OUTSIDE_USE=yes`, the owner's statement that nothing outside this app has used
  minutes since the billing page was read. The current key cannot read the list, so this applies now.
- The verified minutes cap new sessions after December 17 too, including after a restart. The extra
  daily owner minutes still end with December 17.

**Owner decision needed (TA-7).** Making that statement is the owner's call; it has not been made.
Until it is, live starts are refused while the allowance is configured. The statement covers use up
to server start only: sessions started elsewhere afterwards are still invisible. The refusal shows
the ordinary usage-limit message; the reason is in the server log.
