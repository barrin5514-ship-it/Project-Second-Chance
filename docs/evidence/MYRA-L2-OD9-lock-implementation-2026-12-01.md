# MYRA-L2 OD-9 single-process lock — implementation note and owner-amendment assessment (2026-12-01)

Status: builder implementation note for OD-9 after CP-P7/P8 independent verification. No owner decision is requested unless the owner intended OD-9's "lock file" wording to mandate a plain JSON marker file specifically. This note records the mechanism change, rationale, security properties, failure modes and compliance assessment.

## OD-9 approval text

> OD-9: Single-process guard: a lock file in `dataDir`, versus a documented limitation only — **Lock file**. "Single-process lock with concrete safe stale-lock recovery; never silently delete a live lock."

## Implemented mechanism

- A lock **file** at `<dataDir>/extraction.lock.sqlite` (managed private data directory, matching OD-9's location requirement).
- The file is a SQLite database containing one owner row `(id=1, pid, started_at)`. Acquisition runs inside `BEGIN IMMEDIATE`:
  - read the owner row;
  - if the owner PID is alive, fail `held` and never unlink/overwrite it;
  - if the owner is dead (stale), delete and replace the row in the same serialized write transaction;
  - commit only after the owner row is ours.
- Release deletes the owner row only if it is ours, then closes the database.
- The lock is acquired **before** private-store construction/reconciliation and released only after shutdown private reconciliation, so a second process cannot race destructive reconcile work.
- The same process reuses the history/verification evidence from the earlier plain-file marker design (`extractionProcessLock.test.ts`): same-process winner, stale-owner recovery, non-database fail-closed, and real two-process contention (one winner).

## Rationale for replacing the plain marker-file protocol

The earlier plain JSON lock used `open(...,'wx')` plus a separate recovery marker for stale owners. Independent verification reproduced a check/unlink race: two contenders could both observe a stale marker and both acquire, and one could unlink a live replacement. OD-9 explicitly requires **concrete safe stale-lock recovery** and **never silently delete a live lock**; the marker protocol failed that requirement even though tests passed. SQLite's serialized write transaction gives an atomic compare-and-swap for the owner row, so stale recovery is safe across independent processes; the real two-process contention test now confirms one winner. The change strengthens the approved control rather than weakening it.

## Security properties

- One process holds the extraction/private maintenance role at a time; a live holder is never silently removed.
- Stale recovery is atomic under SQLite's write lock; losers fail closed (`held`/`unavailable`) and do not mutate private state.
- Lock is inside `dataDir` (OD-9 location), and is a runtime artifact; it contains only PID/start timestamp, no document content, keys or personal data.
- PID-reuse liveness is a documented fail-closed limitation: a reused PID makes the lock appear held until manual/operator resolution; the process does not guess or delete it.
- The lock is not a host security control, not an authentication/authorization mechanism and makes no physical-erasure claim.

## Failure modes

- Lock held by a live process → second process fails closed before private reconciliation.
- Stale owner (dead PID) → one contender atomically replaces the row; others fail closed.
- SQLite busy/unavailable → `held`/`unavailable` fail-closed; no unlimited/unsafe bypass.
- Non-database/corrupt lock file → `malformed` fail-closed.
- Crash while holding → stale row recovered on next start; lock file remains inside dataDir.
- Degraded extraction wiring after private store start → lock remains held while private store is live; released after private reconciliation at shutdown.

## Owner-amendment assessment

- OD-9 required a **lock file in dataDir** with safe stale recovery and no silent live-lock deletion. The implementation still uses a lock file in `dataDir`; the file format is a SQLite database rather than a plain JSON marker, purely to satisfy the stale-recovery safety clause that the marker protocol failed in independent review.
- **Assessment: no owner amendment is required for the security intent or location.** If the owner intended "lock file" to mandate the specific plain-file format, that would be a mechanism-level amendment; this note flags that interpretation explicitly and request ratification only under that reading. No gate is weakened, and the alternative (plain marker) is known-unsafe.
- Recorded in ADR-0006 and this note; implementation remains behind the default-off extraction flag until owner activation/merge approval.

No push, merge, deployment, real records, owner-runtime access or provider transmission occurred.
