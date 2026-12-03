# EXP-05 Revision 3 — response to second independent review

Date: 2026-12-03
Status: **proposal addendum for independent Codex re-review; no implementation, restore, migration or pruning authorized. EXP-05 remains OPEN/HIGH.**
Supplements Revision 2 (`9de74c5`) and the base proposal. Where conflict exists, this addendum controls. Contract `41b81f7` remains authoritative.

## R01 — exact canonical event and hash/MAC construction

**Encoding.** Events are UTF-8 canonical JSON with sorted object keys, no duplicate keys, integers only (no floats/NaN/Infinity), timestamps as integer milliseconds UTC, array fields sorted lexicographically unless order is semantically defined by the schema. Unknown fields are rejected. The implementation must use a single canonical encoder and reject malformed/duplicate keys.

**Event body (what is authenticated).** A fixed schema version includes: `schemaVersion`, `ledgerId`, `sequence`, `eventType`, `token`/`resourceToken`, `keyVersion`, `generation`, `recoveryAttemptId`, `timestampUtc`, `archiveIds`, `migrationId` (nullable), `prevEventHash`, and event-specific payload. The body excludes `eventHash` and `eventMac`.

**Computation order (non-circular).**
1. Encode `body` with `prevEventHash` included.
2. `eventHash = SHA-256("psc-ledger-event-hash-v1" || 0x00 || canonical(body))`.
3. Encode `signed = body + {eventHash}`.
4. `eventMac = HMAC-SHA-256(ledgerAuthKey[keyVersion], "psc-ledger-event-mac-v1" || 0x00 || keyVersionBytes || canonical(signed))`.
5. Persist `{...signed, eventMac}` and fsync; then advance anchor.

**Genesis and linkage.** `prevEventHash` for sequence 1 is 64 ASCII zeros. For every later event it must equal the previous event's `eventHash`; sequence must be exactly previous+1 for the same ledger id. No gaps, forks, duplicate sequence or missing predecessor accepted. `eventHash` never includes `eventMac`; MAC verification uses the signed body including `eventHash`.

**Tests required.** Fixed known-answer vectors for genesis, normal event, link, MAC; byte-identical canonicalization; duplicate-key rejection; malformed UTF-8/numbers/arrays; eventHash/tamper; MAC/tamper; wrong key; wrong keyVersion; wrong ledgerId; fork/gap/duplicate; prev-hash mismatch. Vectors are generated during implementation and independently reproduced, not invented here.

## R02 — complete event vocabulary, transitions, baseline authority and generation reconciliation

**Event vocabulary (contract-aligned):** `ledger_baseline`, `account_baseline`, `resource_baseline`, `delete_requested`, `recovery_attempt_started`, `recovery_completed`, `purge_started`, `purge_completed`, `backup_retired`, `resource_tombstone`, `migration_attested`, `retention_compaction`.

**Reduction.** Latest authenticated event per account/resource token determines effective authority. Legal transitions:
- baseline/account_baseline → active;
- active → delete_requested → recovery_pending or deleting;
- recovery_pending → recovery_attempt_started → recovery_completed (active) or expiration/deleting;
- deleting → purge_started → purge_completed (deleted);
- active → resource_tombstone for resource tokens;
- any unexpected/stale/conflicting transition, missing predecessor, generation regression or duplicate completion → quarantine/fail closed.
Generation increases monotonically on each request/recovery/purge; an event with a lower generation than authoritative latest is stale and cannot activate.

**Positive authority for never-deleted accounts.** A restore/startup baseline is established by an authenticated `ledger_baseline` (ledger identity, time, key version, manifest hash) and an authenticated `account_baseline`/`resource_baseline` event for each account/resource in scope. Absence of a baseline in a manifest that claims complete coverage is **missing evidence → quarantine**, not active. Accounts created after baseline get their authenticated baseline event at creation or are excluded from eligible archives. Legacy imported state is recorded as `migration_attested`, never retroactively labeled an original historical event.

**Archive reconciliation.** The archive's lifecycle generation/disabled identity is not authoritative. Before activation, restore reduces the current authenticated ledger to effective state, then:
- if current authoritative completion exists (`active` after `recovery_completed`), restore normally but invalidate all sessions and require Myra re-consent;
- if current `recovery_pending`, restore disabled with original deadline;
- if current `deleted`/`deleting`, suppress with purge resumption;
- stale/older generation, conflicting completion, missing evidence, or archive state inconsistent with current authority → quarantine/fail closed.
Test multiple deletion/recovery cycles, never-deleted active accounts, stale generations, resource tombstones across recovery, and conflicting archive/current authority.

## R03 — atomic recovery and mode branching

**Deletion modes are separate.**
- Recovery mode: authenticated `delete_requested` intent; revoke access; retain encrypted data inaccessible; **never purge before the 30-day deadline or successful recovery**.
- Immediate mode: intent; revoke; purge; append `purge_completed`; `deleted`.

**Recovery completion (contract §§16.2/16.3/17.1).** The security control store performs **one atomic transaction** with the deadline predicate:
- insert/complete `recovery_attempt_started` and `recovery_completed` (with attempt id, generation, UTC completion time);
- mark the attempt consumed in the same transaction;
- append the authenticated completion event(s), fsync and advance the anchor.
Only after that transaction may the main DB transition to `active` and a new session be created. There is no separate consume-then-append window. If the control-store transaction fails, no recovery occurs; if DB activation fails after control completion, the account remains fail-closed and startup/retry reconciliation completes activation; do not return a success response. A pre-deadline committed completion remains valid across a restart after the deadline; an incomplete attempt at/after the deadline cannot recover. Bounded retry only for incomplete attempts.

**Live access checks.** In addition to startup reconciliation, every authenticated request/live guard checks both DB lifecycle state/generation and the current authenticated control authority (or a verified cached head with fail-closed refresh). Any mismatch, stale generation, missing completion, or external authority unavailable → deny/destroy session, no private route. Recovery-mode purge before expiry is prohibited.

## R06 — migration marker, staged-event authority and abort

**Marker.** A dedicated authenticated migration record in the external control store contains `migrationId`, `phase` (`prepared`/`committed`/`aborted`), sequence, prior/expected schema versions, counts/checksums, timestamp, `prevEventHash`, MAC. It is part of the authenticated chain/anchor; no separate unauthenticated flag file controls authority.

**Authority rules.**
- During `prepared`, v1 lifecycle remains authoritative; migration events are tagged `migrationId` and are **non-operative**. Consumers/startup/restore must ignore non-operative staged events until an authenticated `committed` marker exists. The system remains in maintenance quarantine for normal auth/private/restore activation throughout preparation.
- On validated `committed`, v2 tokenized lifecycle + authenticated ledger become authoritative; startup/restore resume from durable per-row status, not universal rollback.
- On `aborted`, v1 remains authoritative. Already-appended authenticated staged events are retained (never silently deleted), marked non-operative/aborted by an authenticated event, and reconciled on restart. Event history is not rewritten.
- Marker publication crash: startup reads the authenticated phase; prepared/aborted → v1; committed → v2; missing/ambiguous marker or unexpected events → quarantine.

**Cleanup/reconciliation.** Retire all raw lifecycle mappings (including active rows) after committed cutover. Inventory migration DB/WAL/journal/temp/staging/legacy snapshots; bounded cleanup or quarantine with truthful residue report. Imported evidence is `migration_attested`, not claimed as original authenticated history. Crash tests cover prepared→committed, abort, marker crash, and partially prepared stores.

## R07 — retention start, justification and review

- Floor starts at **permanent deletion completion** for account tombstones; for resource tombstones, at resource deletion completion. It does not start at deletion request. Recovery-mode accounts are not purged before expiry; their permanent-deletion completion time is authoritative.
- 90 days is a **discretionary operational floor**, not contract-derived. Justification: 30-day recovery + account-specific 30-day archive bound + a 30-day cleanup/incident-review margin; for accounts deleted at different points this may over-retain, which is intentional while archive eligibility is uncertain. The owner must select 30/60/90 and accept the privacy cost.
- **Extended retention** while any affected archive may exist or cleanup is unverified; review cadence: operator review at each 90-day interval with accountable owner recorded, and immediate review if an archive is discovered/expires unusually. Unknown/ineligible archives prevent pruning and trigger truthful disclosure.
- Preserve contract §12.10: archives containing deletion-pending/deleted data expire no later than `min(archive.createdAt+30d, deletionRequestedAt+30d)`; archives created after the request must exclude affected data or carry the earlier bound. Restore rejects expired/unverifiable archives.
- Pruning remains **NOT AUTHORIZED** until authenticated compaction/checkpoint, late-archive rejection, verified archive ineligibility and independent restore tests exist. Indefinite retention is not approved.

## Remaining authorization

This addendum does not authorize implementation, migration, restore, pruning, key generation or feature-lock changes. Codex re-review and owner final approval are required. The feature-lock critical path and Option A/B/C decision remain mandatory; mandatory security is not silently deferred.
