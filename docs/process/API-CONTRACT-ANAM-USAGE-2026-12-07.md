# API contract — server-side Anam usage guard — 2026-12-07

Status: **builder contract written before implementation** under the owner directive of 2026-12-07. This is not
independent verification, owner acceptance, merge approval, a spending guarantee or a production-security claim.

Scope: the local server records live Anam session usage and refuses a new token when its full session cap would
exceed a rolling allowance. It counts only sessions minted by **this application**. It does not query Anam usage,
does not control the provider account, and does not know about sessions started elsewhere.

## Storage and limits

- Ledger: `<runtime>/private/anam-usage.sqlite`, opened with the existing `better-sqlite3` dependency.
- Fields per attempt: `attempt_id`, `minted_at` (epoch milliseconds), `cap_seconds`, `ended_at` (epoch milliseconds or
  `NULL`), `charged_seconds`. No account, identity, IP, token, prompt, transcript or other personal data is stored.
- `PSC_ANAM_DAILY_SECONDS` — rolling 24-hour limit, provisional default `900`.
- `PSC_ANAM_MONTHLY_SECONDS` — rolling 31-day limit, provisional default `2700`.
- A value that is not a non-negative safe integer (including negative, fractional, empty or exponent forms) falls back
  to that limit's default. `0` disables live sessions.
- The session cap is `config.persona.maxSessionLengthSeconds` (currently clamped to 30–150 seconds).
- Limits and the session cap are read once at server startup; changing an environment variable requires a restart.
- Windows are measured from each attempt's mint time. A reserved attempt counts its full cap. A stopped attempt
  counts its final charged seconds.
- A second stop, an unknown attempt, or a stopped attempt outside the current window can never lower an existing
  charge.

## Reservation

`POST /api/anam/session-token` keeps its existing loopback Host, Origin, session cookie, CSRF, one-attempt and provider
checks. After the attempt identity is consumed and immediately before `anam.mint(...)`:

1. Open an immediate SQLite transaction.
2. Sum charged seconds for attempts minted in the last 24 hours and 31 days.
3. If either limit is `0`, or `used + cap > limit`, roll back and return `429`.
4. Otherwise insert the attempt with `charged_seconds = cap`, `ended_at = NULL`, and commit.

Two concurrent reservations serialize through SQLite, so only the reservation that fits can commit. If the ledger
cannot be opened, read or written, no provider call is made and the response is `503`. The ledger uses a one-second
SQLite busy timeout so synchronous lock contention fails closed quickly instead of stalling unrelated routes.

Usage totals are read in one SQL statement, so the daily and monthly values in one response share a snapshot. The
window comparison is exclusive at the older edge: an attempt minted exactly 24 hours (or exactly 31 days) before the
read is outside that window.

On a failed or timed-out mint, the attempt's charge is set to `0` and its end time is recorded. On any failed mint the
token is never returned to the browser. If that release write itself fails, the response is `503` and the full
reservation remains charged (conservative; the browser is told the operation failed).

## Responses

### `429 usage limit`

```json
{ "error": "usage-limit" }
```

No provider contact. `Cache-Control: no-store`.

### `503 ledger unavailable`

```json
{ "error": "unavailable" }
```

No provider contact when the ledger is unavailable. `Cache-Control: no-store`. Health, auth, private documents and
other non-Anam routes continue to operate. Provider failures keep their existing separate responses: `502`
`{"error":"provider-unavailable"}` for a rejected or failed provider call, `504` `{"error":"provider-timeout"}` for a
timeout, and `502` `{"error":"provider-unavailable"}` for a malformed provider response.

### Lifecycle stop

`POST /api/avatar/attempt-lifecycle` with `{"attemptId":"…","action":"stop"}`:

- accepted stop: charge `min(cap, ceil((stop - mint) / 1000))`, record the end time, return `204`.
- second stop or unknown attempt: existing generic `409`, charge unchanged.
- a stop for a Nuance attempt has no Anam ledger row and is a no-op; a broken Anam ledger must not block it.
- ledger write failure: `503 {"error":"unavailable"}`; the registry is not closed, so the browser can retry.
- no stop: the full cap remains charged.
- a backward server-clock correction (stop time before mint time) charges the full cap rather than zero.

### `GET /api/anam/usage`

Loopback `Host` only; the Host check runs first, so a non-loopback Host is `403` for every method. On loopback, other
methods return `405` with `Allow: GET`. No authentication is required (the directive specifies loopback Host as the
boundary). Every response sets `Cache-Control: no-store`.

`200 OK`

```json
{
  "daily": { "usedSeconds": 0, "limitSeconds": 900 },
  "monthly": { "usedSeconds": 0, "limitSeconds": 2700 },
  "sessionCapSeconds": 150,
  "scope": "this-application-only"
}
```

`usedSeconds` includes current full-cap reservations and final charges for attempts minted inside the window. A
non-loopback Host returns `403 {"error":"forbidden"}`. A ledger read failure returns `503 {"error":"unavailable"}`.

## Explicit limits

- Counts only sessions minted by this application; provider-side or other-client sessions are invisible.
- Trusts the local browser's stop report. A closed tab, crashed browser or missing stop leaves the full cap charged.
- **Early-stop/token reuse:** the provider token remains valid after the local stop, and this guard cannot revoke it.
  A client that stops early can keep using the already-issued token while the ledger records only the reported
  seconds, then mint again if the allowance permits. This is a consequence of trusting the browser stop report; the
  guard does not enforce a minimum settlement, require a `started` report first, or query the provider's usage.
- **Restart:** an open reservation is tied to the in-memory attempt registry for settlement. A server crash/restart
  between reserve and stop loses the ability to settle that row; it stays at the full cap until it leaves the rolling
  window. There is no startup reconciliation or operator settle command.
- A clock change can move an attempt in or out of a rolling window. The ledger uses the server clock; a backward
  correction at stop time is charged conservatively at the full cap.
- The ledger is not pruned. Rows contain no personal data but accumulate.
- The unauthenticated usage read is reachable by any local process. It exposes only counters and configured limits.
- This is not a provider budget, invoice reconciliation, kill switch or guarantee against overage.
- Saved-persona mode currently sends only `personaId`; the repository records no supported field for a
  provider-enforced session length in that mode. No such field was guessed or added.

## Correction — 2026-12-07, after independent review (supersedes the statements above where they differ)

The text above is kept as the record of what was first built (`671e4d2`). Codex found two defects in it; the
behavior since `1f97c97` is:

- **Lifecycle stop never lowers a charge.** An accepted stop records the end time and returns `204`; the full
  session cap stays counted. The only path that removes a charge is the server's own release when no token reached
  the browser. The "elapsed time" rule and the backward-clock rule above no longer apply.
- **`GET /api/anam/usage` requires a signed-in, active account.** Signed out is `401 {"error":"unauthenticated"}`;
  without authentication configured the route answers `503`. Loopback `Host` and `GET` are still checked first.
  The counters remain application-wide, not per account.
- **The saved-persona session length is not enforced by the provider.** The token request carries `personaId` only.
  The 150-second stop is a timer in the browser, so a modified or failed page can run longer than the ledger counts,
  up to the provider's own limit. This ledger is not a spending cap; the provider account's spend cap is.
- The "early-stop/token reuse" and "trusts the local browser's stop report" limits above are closed for refunds.
