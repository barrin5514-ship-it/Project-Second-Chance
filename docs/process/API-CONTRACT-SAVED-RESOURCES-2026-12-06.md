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

## Dated amendment — 2026-12-07 review follow-up

Branch: `feature/backend-save-resume-2026-12-07`. This amendment records the reviewed fixes and supersedes the saved
resource item shape, the mutation requirements and the session-reference response statement above. It is a contract
update, not independent verification, owner acceptance, merge approval or a production-security claim.

### Session-bound mutations

`POST /api/resources/saved` and `DELETE /api/resources/saved/:sourceId` now require the request header
`X-PSC-Session-Ref`, and its value must equal the current `auth.sessionReference(req)`. Missing or different:
`409 { "error": "account-changed" }`, and nothing is read from or written to the store. The check runs after loopback
`Host`, authentication, exact `Origin` and CSRF; for `POST` it runs after the `415` media-type and `413`
declared-length guards and immediately before the JSON body parser. Reads do not require the header. This prevents a
stale page that read account A from adding or removing a saved resource for account B after another tab signs in.

### Response header

`GET`, `POST` and `DELETE` responses set `X-PSC-Session-Ref` to the current one-way session label when the auth layer
can derive it. A page can use it to discard a response belonging to an older sign-in. The value is not an
authenticator and cannot be used to authenticate.

### Approved bilingual summary and limits

Every resource item returned by `GET /api/resources/saved` and by `POST /api/resources/saved` now also includes the
approved English and Spanish text already held by the server catalog
(`apps/server/src/legal/authoritativeCorpus.ts`):

| Field | Source |
| --- | --- |
| `summaryEn` | `AUTHORITATIVE_LEGAL_SOURCES[].summaryEn` |
| `summaryEs` | `AUTHORITATIVE_LEGAL_SOURCES[].summaryEs` |
| `limitationsEn` | `AUTHORITATIVE_LEGAL_SOURCES[].limitationsEn` |
| `limitationsEs` | `AUTHORITATIVE_LEGAL_SOURCES[].limitationsEs` |

The API authoring change introduced no new legal wording. All six current catalog entries already hold all four
strings, and the server returns them verbatim, so the list can show what each source does and does not cover in
English and Spanish without re-deriving or paraphrasing it. A catalog entry that later loses any of these strings is
an approved-catalog problem to fix at the catalog, not text for this API to invent.

Updated `200 OK` item:

```json
{
  "sourceId": "off-ga-dol",
  "authority": "Georgia Department of Labor",
  "title": "Georgia Department of Labor",
  "officialUrl": "https://dol.georgia.gov/",
  "jurisdiction": "GA",
  "scenarios": ["employment"],
  "summaryEn": "The Georgia Department of Labor publishes unemployment-insurance and employment-service information…",
  "summaryEs": "El Departamento de Trabajo de Georgia publica información sobre el seguro de desempleo…",
  "limitationsEn": "This is a short description of an official page, not legal advice. Rules, forms and eligibility change…",
  "limitationsEs": "Esta es una descripción breve de una página oficial, no asesoría legal. Las reglas, formularios y requisitos cambian…",
  "savedAt": "2026-12-06T18:04:11.000Z",
  "origin": "authoritative",
  "synthetic": false
}
```

### Updated failures

| Status | Body | Condition |
| --- | --- | --- |
| `409` | `{ "error": "account-changed" }` | Missing or different `X-PSC-Session-Ref` on `POST` or `DELETE`; nothing read or written |

The `400`, `401`, `403`, `413`, `415` and `503` rows above are unchanged.

### Review corrections

- The media-type check is exact: only `application/json` (with optional parameters such as `; charset=utf-8`) is
  accepted. `application/json-patch+json` and other prefixes now receive `415 unsupported-media-type`, not `400`.
- The declared-length `413` path drains the rejected request body using the shared bounded helper before responding;
  a `413` still writes nothing. An oversized request with a missing or stale session reference receives `413`
  because the length guard precedes the reference comparison.
- `405` responses on these paths now include `Cache-Control: no-store`, matching the contract's requirement that
  every response carries it.
- The list order is `savedAt` descending, then `sourceId` ascending; the tests now assert that property directly.

## Dated amendment — 2026-12-07 Legal Support Center directory entries

Branch: `feature/saveable-directory-2026-12-07`. This amendment extends the valid `sourceId` set; it is a
contract update, not independent verification, owner acceptance, merge approval or a production-security claim.

### Second catalog

A signed-in account may now save an entry from the Legal Support Center directory as well as from the retrieval
corpus. The directory catalog is `apps/server/src/legal/supportDirectory.ts`; its wording and URLs are copied from
`apps/web/src/dashboard/legalSupportCopy.ts`. Valid directory ids, in the web file's order, are:

`dir-lsc`, `dir-lawhelp`, `dir-usagov`, `dir-fla`, `dir-referral`, `dir-nlada`, `dir-ftc`, `dir-eeoc`,
`dir-cfpb`, `dir-cleanslate`.

The directory catalog is **not** part of `AUTHORITATIVE_LEGAL_SOURCES`. The legal retrieval corpus and its
retrieval behavior are unchanged.

### Directory response fields

An item whose id resolves to the directory carries the existing common fields plus:

| Field | Directory source |
| --- | --- |
| `bestForEn` | English `bestFor` |
| `bestForEs` | Spanish `bestFor` |
| `titleEs` | Spanish `title` |
| `officialUrlEs` | Spanish `url`, only where it differs from the English URL |

`origin` remains `"authoritative"` and `synthetic` remains `false`. Directory items do not carry `scenarios`.
The request body is still exactly `{ "sourceId": "..." }`; no directory wording, URL or other metadata is accepted
from the client. Authentication, exact Origin, CSRF, the session-reference check, per-account isolation, body
limits, fail-closed storage errors and purge behavior are unchanged.

### Drift guard

`apps/server/src/legal/supportDirectory.test.ts` compares every directory field against the English and Spanish
Legal Support Center copy, including the conditional Spanish URL, and asserts that no directory id entered the
retrieval corpus. The web copy remains the source of truth for wording.
