# ADR 0007 — account-scoped saved legal resources

- Date: 2026-12-06
- Status: implementation choice, awaiting independent verification and owner merge approval
- Scope: owner decision OD-4 (saved resources), synthetic classroom accounts
- Related: `docs/process/API-CONTRACT-SAVED-RESOURCES-2026-12-06.md`,
  `docs/evidence/SAVED-RESOURCES-TDD-2026-12-06.md`

## Context

The dashboard's “saved resources” were static demonstration fixtures with no server persistence. OD-4 asks for
account-based saved resources. The approved authoritative catalog already exists in
`apps/server/src/legal/authoritativeCorpus.ts` (six curated GA/NE/US public legal-aid or official pages). The
project already has SQLite metadata, Argon2id accounts, server sessions, account lifecycle/deletion and purge,
loopback/Origin/CSRF middleware, and a strict “synthetic account data only” boundary for the classroom MVP.

Constraints: no new dependency, no browser-only storage, no arbitrary URLs/free text (personal-data and invented
organization risk), per-account isolation, purge on account deletion, and rejection of disabled/deleting accounts.

## Decision

1. Persist only `(owner_id, source_id, saved_at)` in a new SQLite table
   `saved_legal_resources` with primary key `(owner_id, source_id)` and an owner/date index. `source_id` is a
   catalog identifier, never a URL, title or note.
2. Resolve metadata from the authoritative catalog on every response. The store never caches titles, URLs or
   summaries, so a catalog change or removal cannot serve stale or invented metadata; rows for removed ids are
   filtered from lists and cannot be re-created.
3. Key every query by the server-derived session owner (`req.user.id`). No owner/account parameter is accepted from
   the client.
4. API surface: `GET /api/resources/saved`, `POST /api/resources/saved` (`{sourceId}`),
   `DELETE /api/resources/saved/:sourceId`, mounted after the existing account-lifecycle active guard and behind the
   existing session/Origin/CSRF middleware. Mutations parse a 1 KiB strict JSON body locally after authentication.
5. Duplicate save is idempotent: `INSERT OR IGNORE`, the original `savedAt` is returned and `created: false`.
6. Account purge: `createAccountPurge` calls `savedResources.purgeOwner(ownerId)` before the account row is deleted.
   A purge failure aborts the account deletion rather than orphaning rows.
7. Disabled accounts fail authentication; `deleting`/`deleted` accounts are rejected by the existing
   `accountLifecycle.activeGuard` before this router runs.

## Schema

```sql
CREATE TABLE IF NOT EXISTS saved_legal_resources (
  owner_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  PRIMARY KEY (owner_id, source_id)
);
CREATE INDEX IF NOT EXISTS idx_saved_legal_resources_owner
  ON saved_legal_resources (owner_id, saved_at DESC, source_id ASC);
```

## Alternatives rejected

- **Browser localStorage/IndexedDB**: explicitly excluded; no account isolation and no purge integration.
- **Store title/URL/notes with the save**: accepts free text and duplicates catalog metadata; stale/invented
  organizations and personal data could persist.
- **Client-supplied URL with server allowlist at save time only**: still invites arbitrary input handling and
  metadata drift; catalog id lookup is simpler and stricter.
- **Foreign key from `saved_legal_resources` to `users` with cascade only**: the project uses explicit ordered purge
  for other account data and needs purge failures to block account deletion; explicit purge is consistent with the
  existing account-purge transaction.
- **New dependency / ORM**: unnecessary; `better-sqlite3` is already the persistence layer.

## Consequences

- Saved references are small, fast and fully owned by one account.
- Account deletion removes references in the same purge path as cases, documents and consent.
- The frontend must render catalog metadata from API responses and must not treat a save as legal advice,
  eligibility or a deadline.
- No rate limiter is added; each mutation is a single indexed SQLite write/delete and there is no provider cost. This
  can be added later if abuse appears.
- This ADR records an implementation choice. It is not owner acceptance, independent verification, merge approval or
  production-readiness evidence.
