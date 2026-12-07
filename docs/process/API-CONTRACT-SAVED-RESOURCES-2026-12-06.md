# API contract — account saved legal resources — 2026-12-06

Status: **proposed frontend contract**, written before implementation under owner decision **OD-4** (saved
resources). Backend implementation is on `feature/backend-resources-2026-12-06`. This document is a contract, not
owner acceptance, independent verification, merge approval or a production-readiness claim.

Scope: a signed-in synthetic demonstration account may **save, list and remove a reference** to an entry in the
existing approved authoritative catalog (`apps/server/src/legal/authoritativeCorpus.ts`). The account never supplies
URLs, titles, notes, contacts or free text. The catalog is the only source of truth for resource identity and
metadata, and the server re-resolves metadata on every read.

Non-goals: arbitrary links/bookmarks, saved cases or documents here, file upload, sharing, cross-account visibility,
provider calls, analytics, notifications, offline/browser-only storage, real personal data.

## Catalog binding

Valid `sourceId` values are exactly the current `AUTHORITATIVE_LEGAL_SOURCES[].sourceId` values:

`off-ga-dol`, `off-ga-courts`, `off-ne-courts`, `off-ga-dcs`, `off-hud-rental`, `off-ga-dca`.

If the catalog later drops an id, stored rows for it are not returned in lists and cannot be created again; the row
is inert. Metadata is never copied into the store from the request.

## Security model (all routes)

Order: loopback `Host` → authenticated session → exact local `Origin` → CSRF (mutations) → strict JSON body
(mutations) → catalog lookup → per-account store query. Every query is keyed by the server-derived
`req.user.id`; no owner/account identifier is accepted from the client. The router depends on the existing global
account-lifecycle guard: a `deleting`/`deleted` account and a disabled account receive `401 unauthenticated`.
Responses set `Cache-Control: no-store` and `X-PSC-Session-Ref` when available. Account purge removes all saved rows
for that account before the account row is deleted.

## GET `/api/resources/saved`

Authentication: required. CSRF: not needed.

`200 OK`

```json
{
  "resources": [
    {
      "sourceId": "off-ga-dol",
      "authority": "Georgia Department of Labor",
      "title": "Georgia Department of Labor",
      "officialUrl": "https://dol.georgia.gov/",
      "jurisdiction": "GA",
      "scenarios": ["employment"],
      "savedAt": "2026-12-06T18:04:11.000Z",
      "origin": "authoritative",
      "synthetic": false
    }
  ],
  "count": 1
}
```

- `resources` is ordered by `savedAt` descending, then `sourceId` ascending.
- `savedAt` is an ISO-8601 UTC instant.
- `origin` is always `"authoritative"` and `synthetic` is always `false`; these resources are real public
  official/authoritative pages, not synthetic fixtures. Account data remains synthetic-only.
- An empty account returns `{ "resources": [], "count": 0 }`.
- `401 { "error": "unauthenticated" }` when not signed in, disabled or deleting/deleted.

## POST `/api/resources/saved`

Authentication, exact origin and CSRF required. `Content-Type: application/json`. Body limit 1 KiB.

Request body — exactly one key:

```json
{ "sourceId": "off-ga-dol" }
```

`201 Created` — new reference:

```json
{ "resource": { "...same fields as list item..." }, "created": true }
```

`200 OK` — already saved. Idempotent: no duplicate row, the original `savedAt` is returned, `created` is `false`.
This makes retries safe.

Failures:

| Status | Body | Condition |
| --- | --- | --- |
| `400` | `{ "error": "invalid-request" }` | malformed/extra/missing keys, non-string, control characters, URL, free text, unknown `sourceId` |
| `401` | `{ "error": "unauthenticated" }` | no/expired/revoked session, disabled or deleting/deleted account |
| `403` | `{ "error": "forbidden" }` | foreign/missing Origin or missing/invalid CSRF token |
| `413` | `{ "error": "request-too-large" }` | body over 1 KiB |
| `415` | `{ "error": "unsupported-media-type" }` | not `application/json` |
| `503` | `{ "error": "unavailable" }` | store failure (fail closed, nothing written) |

## DELETE `/api/resources/saved/:sourceId`

Authentication, exact origin and CSRF required. No body.

- `204 No Content` — reference removed for this account. A repeat delete returns `404`.
- `404 { "error": "not-found" }` — valid catalog id, but this account has no saved reference. Another account's
  reference is never affected and is indistinguishable from “not saved” for the caller.
- `400 { "error": "invalid-request" }` — path value is not a current catalog `sourceId` (including URL/free text).
- `401` / `403` / `503` as above.

## Client notes

- Always render `authority`, `title`, `officialUrl`, `jurisdiction` and the bilingual summaries from the server
  catalog response used elsewhere; do not cache resource metadata as user data.
- A toggle should treat `created: false` as success and keep the returned `savedAt`.
- The UI must not claim a saved resource is legal advice, eligibility, a deadline or an outcome. Link out to the
  official page and preserve the existing “legal information, not legal advice” disclosure.
- No Spanish-specific server behavior is required for this API; metadata is resolved server-side.

## Compatibility

Additive only: new routes. Existing `/api/auth/*`, `/api/legal/*`, `/api/myra/*`, private/case and avatar routes are
unchanged. No new dependency, no browser storage and no provider request are involved.
