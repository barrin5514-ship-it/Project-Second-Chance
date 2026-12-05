# Six-account isolation verification — 2026-12-04

## Result

Six synthetic accounts were authenticated normally and each account’s own case document endpoint returned HTTP 200. Every attempted cross-account case document read was denied with HTTP 403 or 404.

| Check | Result |
|---|---|
| Accounts authenticated | 6/6 |
| Own case document reads | 6/6 HTTP 200 |
| Cross-account pair checks | 30/30 denied |
| Total account/case checks | 36 |
| Cross-account data returned | None observed |

## Method

- Logged in through the ordinary `/api/auth/login` route with each synthetic account.
- Read `/api/cases` for each account to obtain its first case ID.
- Called `/api/cases/{caseId}/documents` for the account’s own case and for every other account’s case.
- Expected own = 200; expected cross-account = 403 or 404.
- The script printed only status codes/case IDs, not credentials, cookies or document contents.

## Boundaries

- This is a focused cross-account case-document check, not an exhaustive authorization audit of every API route.
- It used synthetic fictional data and the local loopback demo only.
- No provider, live session, external sharing or real record was involved.
- It does not close EXP-05, deletion/recovery, production-security or independent-browser gates.
- No claim of production-ready authorization is made.
