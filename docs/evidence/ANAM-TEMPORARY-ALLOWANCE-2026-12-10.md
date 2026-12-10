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
