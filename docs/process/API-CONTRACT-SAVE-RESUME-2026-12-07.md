# API contract — account save-and-resume and the employment-notice draft — 2026-12-07

Status: **frontend contract written before implementation** under the owner direction of 2026-12-07 (approved
scope: account-based save-and-resume, accurate progress completion states, and a drafting editor whose work
survives a reload). This document is a contract, not owner acceptance, independent verification, merge approval or
a production-readiness claim. Backend implementation is on `feature/backend-save-resume-2026-12-07`.

**Later amendment (same day):** the statement below that "the server never derives a step state … from activity"
is superseded for activity-derived completion by
`API-CONTRACT-PROGRESS-ACTIVITY-2026-12-07.md`. Explicit stored states still win; activity is derived only at read
time and never writes progress. The earlier document remains as the historical save/resume contract.

Scope: a signed-in synthetic demonstration account may persist (a) the state of the five dashboard path steps and
one employment-notice walkthrough resume position, and (b) one employment-notice response draft, encrypted at rest.
All data is keyed by the server-derived session owner. The client never supplies an account identifier. There is no
send, file, export or external-provider action in this API.

Non-goals: arbitrary or free-text step names, states, walkthrough names or document identifiers; multiple drafts;
draft sharing; server-side send/file/export; browser storage as the source of truth; provider or AI requests;
analytics; notifications; real personal data.

## Fixed enums

These are the only accepted values. Anything else is `400 invalid-request`.

| Name | Values |
| --- | --- |
| `stepId` | `get-started`, `review-documents`, `build-plan`, `address-records`, `next-steps` |
| `state` | `not-started`, `in-progress`, `completed` |
| `walkthrough` | `employment-notice` |
| `documentId` (resume) | `fictional-notice-001` |
| resume `step` | integer `1`–`5` inclusive |

The five steps are always returned in the order shown above. `fictional-notice-001` is the existing synthetic
pre-adverse-action notice used by the walkthrough (`apps/web/src/dashboard/extractionClient.ts`); this contract
introduces no new document identity.

## Security model (all routes)

Processing order:

1. `Cache-Control: no-store` on every response, including failures.
2. Loopback `Host` (`127.0.0.1`, `localhost`, `[::1]` with any port); otherwise `403 forbidden`.
3. Authenticated account session; otherwise `401 unauthenticated`.
4. Exact local `Origin` for every mutation; otherwise `403 forbidden`.
5. CSRF header `x-csrf-token` for every mutation; otherwise `403 forbidden`.
6. `Content-Type: application/json` for mutations; otherwise `415 unsupported-media-type`.
7. Body limit before parsing; otherwise `413 request-too-large`.
8. Strict body shape (exact keys, fixed enums, bounded text); otherwise `400 invalid-request`.
9. Per-account store query keyed by the server-derived `req.user.id`. No owner/account identifier is accepted from
   the client.
10. Store failure or integrity/tamper failure: `503 unavailable`; no plaintext is returned or written.

The router is mounted after the existing global account-lifecycle guard. A `deleting` or `deleted` account, and a
disabled account, receive `401 unauthenticated`. Account purge removes the account's progress, resume position and
draft row before the account row is deleted.

Successful responses set `X-PSC-Session-Ref` to the existing one-way session label when the auth layer can derive
it, so a page can discard a response from an older sign-in. The header is not an authenticator.

No request body, draft text, digest or key is logged. Draft plaintext exists only in memory while handling a
request; SQLite stores only an authenticated-encryption envelope and non-plaintext metadata.

## GET `/api/progress`

Authentication: required. CSRF: not needed.

`200 OK`

```json
{
  "progress": {
    "steps": [
      { "stepId": "get-started", "state": "not-started" },
      { "stepId": "review-documents", "state": "in-progress" },
      { "stepId": "build-plan", "state": "not-started" },
      { "stepId": "address-records", "state": "completed" },
      { "stepId": "next-steps", "state": "not-started" }
    ],
    "resume": {
      "walkthrough": "employment-notice",
      "step": 3,
      "documentId": "fictional-notice-001"
    }
  }
}
```

- A new account returns all five steps as `not-started` and `resume: null`.
- `resume` is `null` until the client explicitly saves a position.
- The server never derives a step state from another step, from the resume position or from activity. Only an
  explicit `PUT` changes a step. Reading progress never changes it.
- `401 { "error": "unauthenticated" }` when not signed in, disabled, deleting or deleted.
- Any stored value outside the fixed enums is treated as tampered data: `503 { "error": "unavailable" }`. The
  server does not silently coerce it to `not-started`.

## PUT `/api/progress`

Authentication, exact origin and CSRF required. `Content-Type: application/json`. Body limit 1 KiB. This is a
partial update: exactly one operation per request. The body is exactly one of the two shapes below; mixing them,
extra keys, arrays, `null` or an empty body is `400 invalid-request`.

### Shape A — update one step

```json
{ "stepId": "review-documents", "state": "completed" }
```

- Exactly the keys `stepId` and `state`.
- Updates only that step for this account. Every other step and the resume position are unchanged.
- Repeating the same state is idempotent and returns `200`.
- The server never marks any other step, and never marks this step as completed as a side effect. `completed` is
  stored only when the client sends `completed` explicitly.
- Any of the three states may be sent in any order; the server does not infer or enforce a linear transition.

### Shape B — save the resume position

```json
{
  "resume": {
    "walkthrough": "employment-notice",
    "step": 3,
    "documentId": "fictional-notice-001"
  }
}
```

- Exactly the key `resume`. The nested object has exactly `walkthrough`, `step` and `documentId`.
- `step` is a JSON integer from `1` to `5` (the five walkthrough steps shown by the UI). Strings, booleans,
  fractions, `null` and out-of-range values are rejected.
- Updates only the resume position. No step state changes.
- Repeating the same position is idempotent and returns `200`.
- There is no free-text step name, note, timestamp or document name. There is no separate clear operation in this
  contract; a later request replaces the position.

### Response

`200 OK` with the full snapshot in the same shape as `GET /api/progress`, reflecting the write.

### Failures

| Status | Body | Condition |
| --- | --- | --- |
| `400` | `{ "error": "invalid-request" }` | unknown/missing/extra key, wrong type, unknown enum, control characters, out-of-range resume step, mixed step/resume shapes |
| `401` | `{ "error": "unauthenticated" }` | no/expired/revoked session, disabled or deleting/deleted account |
| `403` | `{ "error": "forbidden" }` | foreign/missing Origin, missing/invalid CSRF token, non-loopback Host |
| `413` | `{ "error": "request-too-large" }` | body over 1 KiB |
| `415` | `{ "error": "unsupported-media-type" }` | not `application/json` |
| `503` | `{ "error": "unavailable" }` | store failure or tampered stored data; nothing written |

`405 { "error": "method-not-allowed" }` with `Allow: GET, PUT` for other methods on `/api/progress`.

## Draft model

One employment-notice response draft per account. The draft text is sensitive user content:

- It is encrypted at rest with the project's existing authenticated-encryption envelope
  (`apps/server/src/private/crypto.ts`, AES-256-GCM under the established private master key), using a draft-specific
  AAD bound to the owner and the stored version. No new cryptographic primitive or dependency is introduced.
- SQLite stores the ciphertext envelope plus non-plaintext metadata: version, keyed content binding, approval
  metadata and timestamps. It never stores the plaintext, a plaintext-derived reversible value or a draft file.
- Text limits: **1–8000 JavaScript characters** and **at most 16384 UTF-8 bytes**. The PUT body limit is 64 KiB
  (enough to carry the bounded text even after JSON escaping);
  the approval body limit is 1 KiB. Empty text is rejected; use `DELETE` to remove the draft.
- Approval is bound to the exact saved content, not merely to a label. The server stores a keyed SHA-256 content
  binding of the exact text. A successful save of different text clears approval atomically. A stale approval
  request is rejected. Re-saving byte-identical text does not by itself revoke approval.
- The draft object exposed to the client always reports server-computed approval, so a row whose stored approval no
  longer matches its content is reported as `approved: false`.

## GET `/api/drafts/employment-notice`

Authentication: required. CSRF: not needed.

`200 OK` — no draft saved:

```json
{ "draft": null }
```

`200 OK` — draft saved:

```json
{
  "draft": {
    "text": "Dear Example Widgets Co. (fictional), I am writing about the notice I received…",
    "version": 2,
    "updatedAt": "2026-12-07T18:04:11.000Z",
    "approval": {
      "approved": false,
      "approvedAt": null
    }
  }
}
```

- `version` is a positive integer that increases on each successful save.
- `updatedAt` and `approvedAt` are ISO-8601 UTC instants; `approvedAt` is `null` unless `approved` is `true`.
- `approval.approved` is computed by the server from the exact current content. It is never taken from the client.
- `401` when not signed in, disabled, deleting or deleted. `503 { "error": "unavailable" }` when ciphertext or
  binding integrity fails; no plaintext is returned.

## PUT `/api/drafts/employment-notice`

Authentication, exact origin and CSRF required. `Content-Type: application/json`. Body limit 64 KiB.

Request body — exactly one key:

```json
{ "text": "Dear Example Widgets Co. (fictional), …" }
```

`200 OK` with `{ "draft": { …same shape as GET… } }`.

- Creates the draft on first save, replaces it afterward, and increases `version`.
- If the exact text is unchanged from the stored content, approval (if any) remains bound and valid; the version
  still increases. If the text differs, any previous approval is cleared in the same write.
- The server validates the text before writing. Unknown keys, non-string text, control characters other than
  `\n`, `\r` and `\t`, empty text, over 8000 characters, over 16384 UTF-8 bytes or a non-JSON media type are
  rejected. Nothing is written on a rejected request.
- A tampered existing draft is not silently overwritten: the server validates the current envelope/content binding
  first and returns `503`.
- There is no `approved` field in this body. Approval is a separate, explicit action.

## POST `/api/drafts/employment-notice/approval`

Authentication, exact origin and CSRF required. `Content-Type: application/json`. Body limit 1 KiB.

Request body — exactly one key:

```json
{ "version": 2 }
```

`200 OK` with `{ "draft": { …same shape as GET, approval.approved true… } }`.

- `version` must be the current stored version the user saw. The server reads the stored ciphertext and binds
  approval to the exact content.
- If the draft does not exist: `404 { "error": "not-found" }`.
- If `version` is stale or fractional: `409 { "error": "conflict" }` for a stale integer; `400 invalid-request`
  for a non-integer or extra keys. A stale approval never approves newer text.
- Approval is not a send, file or export. It only records that the user reviewed this exact content; copying is a
  client-side action.

## DELETE `/api/drafts/employment-notice`

Authentication, exact origin and CSRF required. No body.

- `204 No Content` — the draft and its approval metadata are removed for this account. A repeat delete returns `404`.
- `404 { "error": "not-found" }` — this account has no draft. Another account's draft is never affected and is
  indistinguishable from “no draft” for the caller.
- Deletion does not decrypt the envelope. It removes the account's own row, so a tampered row can be discarded
  safely; a later `GET` returns `{ "draft": null }`.

## No send, file or export

There is no `POST`/`PUT` send, file, export or transmission route. Requests to paths such as
`/api/drafts/employment-notice/send` fall through to the application's generic `404 { "error": "not-found" }`.
`GET /api/drafts/employment-notice` and `PUT /api/drafts/employment-notice` have no side effect beyond the account
row. Copying the approved draft is performed by the browser; the server cannot send or file it.

## Unsupported methods

| Path | Allow | Other methods |
| --- | --- | --- |
| `/api/progress` | `GET, PUT` | `405 { "error": "method-not-allowed" }` |
| `/api/drafts/employment-notice` | `GET, PUT, DELETE` | `405 { "error": "method-not-allowed" }` |
| `/api/drafts/employment-notice/approval` | `POST` | `405 { "error": "method-not-allowed" }` |

## Client notes

- Treat the server as the source of truth after a reload: call `GET /api/progress` and
  `GET /api/drafts/employment-notice` on load.
- A step is shown as completed only when the server returns `completed` for that step. Do not derive completion
  from visiting a page, completing the walkthrough or saving a resume position.
- Send an explicit step state when the user confirms it. The server never infers completion.
- Autosave the draft text with `PUT`; read the returned `version` and `approval`. When the user edits text, the
  returned `approval.approved` becomes `false`; do not enable copy until the user re-approves the new version.
- Approve with the current `version`; handle `409` by re-reading the draft and asking the user to review again.
- Clear the draft with `DELETE` rather than saving an empty string.
- Use the returned `X-PSC-Session-Ref` to discard responses belonging to an older sign-in.
- The resume position is a bookmark only. It is not evidence that any step is complete and it does not assert that
  the notice applies to the user.
- The UI must preserve the existing “legal information, not legal advice”, uncertainty and “nothing was sent or
  filed” disclosures.

## Compatibility

Additive only: new `/api/progress` and `/api/drafts/employment-notice` routes. Existing `/api/auth/*`,
`/api/legal/*`, `/api/myra/*`, private/case, extraction, saved-resource and avatar routes are unchanged. No new
dependency, no browser storage, no provider request and no change to `apps/web`.

## Dated amendment — 2026-12-07 review follow-up

Branch: `feature/backend-save-resume-2026-12-07`. This amendment records the reviewed fixes and supersedes the draft
`PUT` request body, the approval method list and the mutation ordering stated above. It is a contract update, not
independent verification, owner acceptance, merge approval or a production-security claim.

### Session-bound mutations

Every mutation below requires the request header `X-PSC-Session-Ref`, and its value must equal the current
`auth.sessionReference(req)` derived from the authenticated session:

| Path | Mutating methods |
| --- | --- |
| `/api/progress` | `PUT` |
| `/api/drafts/employment-notice` | `PUT`, `DELETE` |
| `/api/drafts/employment-notice/approval` | `POST`, `DELETE` |

Missing or different header: `409 { "error": "account-changed" }`. Nothing is read from or written to the store.
The check runs after loopback `Host`, authentication, exact `Origin` and CSRF. For JSON mutations it also runs after
the `415` media-type and declared-length `413` guards and immediately before the body parser. A page left open under
account A therefore cannot write A's draft, progress or approval into account B after another tab signs in to B.
Reads do not require the header.

### `PUT /api/drafts/employment-notice` — exact body and version check

Request body is exactly:

```json
{ "text": "Dear Example Widgets Co. (fictional), …", "expectedVersion": 2 }
```

`expectedVersion` is either `null` or a JSON integer `>= 1`.

- `null` means “create; no draft exists yet”. If a draft already exists: `409 { "error": "conflict" }`.
- An integer means “update only the stored draft at exactly this version”. If no draft exists, or the stored version
  differs: `409 { "error": "conflict" }`.
- Missing `expectedVersion`, `0`, a negative number, a fraction, a string, a boolean, or any extra/missing key:
  `400 { "error": "invalid-request" }`.
- On any conflict nothing is written; the stored text, version and approval are unchanged.
- A successful save returns `200` and increments `version` by exactly one.
- The existence/version check and the write run in one SQLite transaction, and the update itself is guarded by
  `WHERE owner_id = ? AND version = <expectedVersion>`. A stale tab cannot overwrite a newer draft.
- The earlier `{ "text": string }` body in this document is superseded. Text validation, approval clearing on changed
  text and approval preservation on byte-identical text are unchanged.

### `DELETE /api/drafts/employment-notice/approval` — withdraw approval

Same authentication, exact `Origin`, CSRF and session-reference checks as the other mutations. No body.

- `200 OK` with `{ "draft": { …same shape as GET, approval.approved false, approval.approvedAt null… } }`.
  The draft text and `version` are unchanged.
- `404 { "error": "not-found" }` when this account has no draft.
- Idempotent: withdrawing approval from an already-unapproved draft returns `200` and still reports `approved: false`.
- A tampered stored row fails closed with `503 { "error": "unavailable" }`.
- This records the user un-ticking “I approve”; a reload then shows the unapproved state.

### Updated unsupported methods

| Path | Allow | Other methods |
| --- | --- | --- |
| `/api/progress` | `GET, PUT` | `405 { "error": "method-not-allowed" }` |
| `/api/drafts/employment-notice` | `GET, PUT, DELETE` | `405 { "error": "method-not-allowed" }` |
| `/api/drafts/employment-notice/approval` | `POST, DELETE` | `405 { "error": "method-not-allowed" }` |

### Client notes added by this amendment

- Include the `X-PSC-Session-Ref` received from the current sign-in or a current read on every mutation. On
  `409 account-changed`, stop writing, re-read the signed-in account and ask the user to continue there.
- Send `expectedVersion: null` for the first save and the `version` returned by the latest read for later saves.
- On `409 conflict`, do not retry blindly: re-read the draft, show the newer text and let the user choose.
- Un-tick approval with `DELETE /api/drafts/employment-notice/approval`, not by saving empty or changed text.
- Handle `409 conflict` on approval as before: re-read and ask the user to review the current version again.

### Compatibility and known limits added by the review

- **Breaking for the current browser client.** `apps/web` does not yet send `X-PSC-Session-Ref` or
  `expectedVersion`; no `apps/web` change was made in this backend follow-up. Its current save/resume/draft
  mutations will receive `409 account-changed` or `409 conflict` until the frontend follows this amendment. The
  earlier “no change to `apps/web`” compatibility sentence describes the original implementation, not the client
  work this amendment requires.
- **Delete and approval-withdrawal are not version-preconditioned.** They are explicit destructive actions, not
  autosave, and the owner contract gives them no body. Within one sign-in, a stale tab can still remove the current
  draft or clear approval granted on a newer version; the session reference prevents cross-account writes, not
  same-account last-write. A future contract could add `If-Match`/`expectedVersion`; it is not part of this one.
- **Approval/content mismatch is tampered data.** If the stored approval binding no longer matches the current
  content binding, the server fails closed with `503 unavailable` and never reports that stale approval as valid.
  This supersedes the earlier sentence saying such a row is reported as `approved: false`.
- **Guard order.** `415 unsupported-media-type` and `413 request-too-large` are decided before the session-reference
  comparison; a missing or stale reference with a malformed media type or declared oversized body therefore receives
  `415`/`413`, not `409`. No body is parsed and no store is touched in either case.

## Amendment — 2026-12-07: approval revision (Codex finding F06)

- Every draft payload carries `approval.revision` (integer).
- `POST …/approval` body is exactly `{ "version", "revision" }`; either one differing from the stored value is
  `409 conflict` with nothing written.
- `DELETE …/approval` always advances the revision, also when the draft is not approved; the content version is
  unchanged.
- The client reads the revision immediately before approving. A withdrawal sent after an approval therefore wins
  in either arrival order. If a withdrawal never reaches the server (lost request and closed page), the server
  cannot know it was intended.
- A recreated draft starts above any revision an earlier draft of the same owner used.

## Plan progress — 2026-12-07

Status: backend contract implemented on `feature/plan-progress-2026-12-07`. This is a contract note, not owner
acceptance, independent verification or a production-readiness claim.

The action plan's "Mark as done" ticks are stored for the signed-in account, separately for each subject. A subject is
the literal `sample` (the in-page synthetic preview) or a document id matching `^doc_[A-Za-z0-9_-]{22}$` (the live
review's document). Anything else is a uniform `404 { "error": "not-found" }`; the endpoint does not distinguish an
unknown subject from a malformed one.

### GET `/api/progress/plan/:subject`

Authentication required; CSRF not needed. Same loopback/Host, active-account and `no-store` rules as
`GET /api/progress`. Successful responses set `X-PSC-Session-Ref` when the auth layer can derive it.

```json
{ "done": ["keep-original"] }
```

A new account or a subject with no ticks returns `{ "done": [] }`. The array is returned in the fixed allow-list order
below. Naming another account's document id returns an empty array, never that account's ticks.

### PUT `/api/progress/plan/:subject`

Authentication, exact local `Origin`, CSRF and a matching `X-PSC-Session-Ref` required. `Content-Type` must be exactly
`application/json`; the declared body limit is 1 KiB. The body is exactly:

```json
{ "stepId": "keep-original", "done": true }
```

Exactly the keys `stepId` and `done`; `done` must be a JSON boolean. A valid write returns `200` with the full
`{ "done": [...] }` array for that subject. `done: false` removes only that step. Repeating a write is idempotent.
Unknown, missing or extra keys, non-boolean `done` or a step id outside the allow-list return
`400 { "error": "invalid-request" }` and write nothing.

The body is parsed only after loopback Host, authentication, exact Origin, CSRF, media type, declared length and the
session-reference check. Missing/stale session reference returns `409 { "error": "account-changed" }` before parsing.
Other failures keep the existing progress route shapes (`401`, `403`, `413 request-too-large`,
`415 unsupported-media-type`, `405 method-not-allowed` with `Allow: GET, PUT`, `503 unavailable` for store or
tampered-data failure). Unsupported methods on the plan path return the same `405`.

### Fixed step-id allow-list

This list is exactly the set of ids `apps/web/src/dashboard/planSteps.ts` can produce. It is fixed on the server;
`find-*` is not open-ended.

| Group | Step ids |
| --- | --- |
| General | `keep-original`, `court-records`, `qualified-help` |
| Review findings | `check-details`, `read-pages`, `compare-dates` |
| Fields not found | `find-document-type`, `find-pre-adverse-notice-marker`, `find-adverse-notice-marker`, `find-case-number`, `find-court-name`, `find-organization-name`, `find-stated-date`, `find-quoted-passage` |
| Review state | `start-review`, `rerun-review`, `read-yourself`, `manual-entry`, `review-unavailable` |

### Storage bound and purge

Rows are keyed by the server-derived owner id plus the subject. At most **20 subjects per account** are stored. A
write that would add a twenty-first subject is refused with `400 { "error": "limit-reached" }` and nothing is written;
an existing subject may still gain steps, and `done: false` never creates a subject. Only step ids, the subject id and
the server-side row timestamp are stored — no titles, document text, notes or dates typed by the person.

Account deletion/purge removes every plan row for the owner through the existing progress purge hook. `main.ts`
constructs the progress store outside the private-storage startup block, so the same purge is wired on the normal and
extraction-degraded startup paths; when private storage fails entirely, account deletion is not mounted rather than
partially deleting an account.
