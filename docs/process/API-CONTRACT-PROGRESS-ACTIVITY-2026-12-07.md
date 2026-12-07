# API contract — activity-derived action-plan and dashboard progress — 2026-12-07

Status: **backend contract for the owner requirement of 2026-12-07** ("the action plan should function as a
living progress tracker"). This document is a contract, not owner acceptance, independent verification, merge
approval or a production-readiness claim. It extends the additive save-and-resume contract in
`API-CONTRACT-SAVE-RESUME-2026-12-07.md`.

Scope: a signed-in synthetic demonstration account may persist the five dashboard path steps, one resume position,
personalized action-plan ticks/corrections and one employment-notice draft as before. This change adds
**read-time derivation** of completion from data the server already holds. It writes nothing when an activity
happens and adds no route that reads document bytes or plaintext.

Non-goals: sending, filing, court search, legal eligibility, deadlines, provider/AI calls, a new activity journal, a
new document-byte read path, account identifiers supplied by the client, free-text step names, or automatic
completion of activities that happen outside the application.

## Security model

All existing protections on `/api/progress*` are unchanged:

1. `Cache-Control: no-store` on every response, including failures.
2. Loopback `Host`; otherwise `403 forbidden`.
3. Authenticated account session; disabled, deleting and deleted accounts are rejected before progress data is
   touched.
4. Exact local `Origin` and CSRF for every mutation; otherwise `403 forbidden`.
5. `Content-Type: application/json`, bounded body, exact body keys and fixed enums.
6. Every store query is keyed by the server-derived `req.user.id`; the client never supplies an owner id.
7. `X-PSC-Session-Ref` is set on successful responses when the auth layer can derive it.
8. Stored explicit progress/plan data outside the fixed enums is tampered data and returns `503 unavailable`.

Activity facts are also account-scoped. A fact that depends on a store that is absent, disabled or throws is
**false**, and the read still succeeds. An unavailable activity store does not turn a `GET` into `503` and does not
block the person's explicit state.

## Plan step allow-list

The action-plan ids remain the existing list plus four new ids:

| Added id | Kind | May appear in `activity`? |
| --- | --- | --- |
| `prepare-reply` | in-application draft preparation | yes, when the current draft approval is valid and the subject is `sample` or the account's opened employment demonstration document |
| `save-resource` | in-application saved resource | yes, when the account has at least one saved resource |
| `send-reply` | outside the application | **never**; only the person may mark it |
| `attend-court` | outside the application | **never**; only the person may mark it |

`check-details` is also activity-capable (see below). `activity` may contain only `check-details`,
`prepare-reply` and `save-resource`. Preparing a draft or saving a resource is never treated as sending a reply,
attending court or completing "next steps".

## GET `/api/progress/plan/:subject`

Authentication: required. CSRF: not needed. Valid subjects are `sample` or `doc_` followed by exactly 22
`[A-Za-z0-9_-]` characters. Invalid subjects return the existing uniform
`404 { "error": "not-found" }`.

Successful `200 OK`:

```json
{
  "done": ["keep-original"],
  "notDone": ["save-resource"],
  "activity": ["check-details", "prepare-reply"]
}
```

- `done` — explicit stored ticks (`done: true`) for this account and subject, in fixed step order.
- `notDone` — explicit stored corrections (`done: false`) for this account and subject, in fixed step order.
- `activity` — step ids the server verified from current data, in fixed step order. It is derived at read time and
  never written.
- A step is never in both `done` and `notDone` (one stored row per subject/step).
- If a step is in `notDone`, it is **omitted from `activity`** so the person's correction always beats a derived
  completion. `notDone` is authoritative for that step.
- `activity` rules:

| Step | Appears when |
| --- | --- |
| `check-details` | `reviewComplete(subject)`; never for `sample` |
| `prepare-reply` | `draftApproved` **and** (`subject` is `sample` **or** the subject is this account's opened employment demonstration document) |
| `save-resource` | the account has at least one saved resource |

- The route has no side effects. Repeated reads return the same result and cannot create duplicate progress rows.
- `401 { "error": "unauthenticated" }` for no session, disabled, deleting or deleted account.
- `503 { "error": "unavailable" }` only when the explicit plan store itself fails or is tampered. A missing,
  disabled or failing activity source is not an error; its step is simply not in `activity`.
- `405 { "error": "method-not-allowed" }` with `Allow: GET, PUT` for other methods.

## PUT `/api/progress/plan/:subject`

Authentication, exact Origin, CSRF, `application/json`, the 1 KiB bound and the session reference are required,
exactly as before.

Request body (unchanged shape; exactly two keys):

```json
{ "stepId": "save-resource", "done": false }
```

- `stepId` must be one of the action-plan allow-list values; `done` must be a JSON boolean.
- `done: true` stores an explicit tick.
- `done: false` stores an explicit **not-done** row. It does not delete the row. This is what allows a correction to
  remain authoritative after a later read and to beat derived activity.
- The response is the same three-list object as `GET`, reflecting the write.
- The 20-subject limit still holds per account. A subject with any stored row — including only explicit not-done
  rows — counts toward it. A write that would create the twenty-first subject returns
  `400 { "error": "limit-reached" }` and writes nothing, whether `done` is `true` or `false`.
- `400 { "error": "invalid-request" }` for an unknown step, non-boolean `done`, mixed/extra keys or an invalid
  subject shape.
- `503 { "error": "unavailable" }` when the plan store fails or stored rows are tampered.

## GET `/api/progress` and the PUT response

The existing envelope is unchanged. Each step gains one field, `source`:

```json
{
  "progress": {
    "steps": [
      { "stepId": "get-started", "state": "completed", "source": "activity" },
      { "stepId": "review-documents", "state": "in-progress", "source": null },
      { "stepId": "build-plan", "state": "completed", "source": "you" },
      { "stepId": "address-records", "state": "not-started", "source": null },
      { "stepId": "next-steps", "state": "not-started", "source": null }
    ],
    "resume": null
  }
}
```

`source` is exactly `"you"`, `"activity"` or `null`.

Effective state, in order:

1. If the person explicitly stored `completed` or `not-started` with the existing dashboard PUT, that state wins and
   `source` is `"you"`. This includes an explicit `not-started` that overrides verified activity.
2. Else, if activity verifies the step, the state is `completed` and `source` is `"activity"`.
3. Else, the stored state (`in-progress` or `not-started`) is returned with `source: null`.

An app-written `in-progress` does not block rule 2. Activity map:

| Dashboard step | Derived from |
| --- | --- |
| `get-started` | the account has opened at least one demonstration document |
| `review-documents` | `reviewComplete` is true for any of the account's opened documents |
| `build-plan` | the account has at least one explicit plan tick (`done: true`) on any subject, **or** the employment-notice draft is currently approved |
| `address-records` | never derived; court assistance is not implemented |
| `next-steps` | never derived; preparing a document is not sending it, and one saved resource is not "next steps done" |

The dashboard GET/PUT never writes activity-derived state. A read for an account with only derived activity leaves
`dashboard_progress` and `dashboard_plan_progress` unchanged.

## How each activity fact is computed

All facts are evaluated at read time, for the signed-in account only.

- **`documentOpened`** — the account has at least one row in the demonstration-document open metadata
  (`demo_document_opens`) whose catalog id still resolves to a server catalog demonstration document. The
  metadata contains only `demoId`, `caseId` and `documentId`; no document bytes are read.
- **`reviewComplete(documentId)`** —
  1. the document id is one of this account's opened catalog demonstration documents;
  2. the latest extraction for that document is `ready` and its outcome is `ready`;
  3. at least one field was found (`state: "extracted"`);
  4. every found field has a latest review by this account whose action is `confirm` or `correct`. A latest
     `revert` is unreviewed; `mark-unknown` does not satisfy a found field. Unknown fields were not found, so
     reviewing them is not required for this fact;
  5. any integrity, extraction-not-ready, missing-history or ownership failure makes the fact false.
- **`draftApproved`** — the employment-notice draft exists and the draft store reports `approval.approved: true`.
  The store validates that the stored approval binding still matches the current encrypted text. Withdrawing
  approval, saving different text, or tampering the row makes the fact false.
- **`resourceSaved`** — the account has at least one saved-resource row.
- **`planTickDone`** — the account has at least one explicit plan row with `done = 1`. An explicit not-done row does
  not count. A tampered row makes the fact false.
- **`openedEmploymentDocument(documentId)`** — the document id is this account's opened catalog document whose
  catalog kind is `employment-notice`. A court-notice or appointment-notice document does not qualify.

## Persistence and migration

`dashboard_plan_progress` gains a `done INTEGER NOT NULL DEFAULT 1` column.

- New databases create the column directly.
- An existing database without the column is migrated with `ALTER TABLE ... ADD COLUMN ... DEFAULT 1`. Existing
  rows were ticks, so they become explicit done rows; their subject count and explicit progress are preserved.
- The migration is idempotent and runs when the progress store is opened.
- `purgeOwner` still removes every plan row for exactly that account, including explicit not-done rows.
- No new table, journal, queue or background job is introduced. Activity has no write path, so duplicate updates
  and activity-recovery state cannot occur.

## R13 note

This change adds **no new way to read document bytes**. The only new demonstration-document operation
(`listOpened`) reads server-owned mapping metadata. Progress activity uses extraction/review status and metadata
through the existing authenticated stores; it never opens, decrypts or returns document bytes or draft plaintext.
