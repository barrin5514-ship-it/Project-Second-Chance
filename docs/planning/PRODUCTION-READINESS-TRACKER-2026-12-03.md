# Production-readiness tracker — separate from classroom MVP (2026-12-03)

Status: **production readiness is a separate track with no date assigned** (OD-54 Option D). It is **not canceled, waived or accepted** by the classroom MVP or Final Demo Day. Classroom MVP readiness is synthetic-only and local; it does not satisfy production security/privacy/publication requirements.

## Mandatory production-readiness scope

- **EXP-05** authenticated deletion control store (canonical authenticated event chain, external freshness anchor, tokenized lifecycle) + controlled migration/cleanup of raw tombstones; current state **HIGH/OPEN**, third Codex review **CHANGES_REQUIRED**, two corrective revisions failed, proposal spin stopped pending owner/contract clarification.
- **Key custody** (separate ledger/auth/data keys, owner-designated local principal, no auto-create, rotation/loss handling; production KMS/HSM deferred).
- **Encrypted recovery identity/control store** and recovery/deletion/privacy UI disclosures.
- **Encrypted backups/no-resurrection**: encryption, expiration, retention, failed-cleanup truthfulness, restore-time suppression, archive eligibility and independent restore tests.
- **Deletion/recovery safeguards**, global session revocation, in-flight/stale-write cancellation.
- **Epoch/CAS late-write enforcement** and anti-enumeration timing.
- **Publication-history remediation**: existing HIGH/MEDIUM history findings; **BLOCKED**, no rewrite authorized; owner decision required.
- **Provider privacy/licensing/authorization**, terms, spend controls and any live-provider activation (currently not authorized).
- **Full independent security verification**, owner acceptance/merge/publication and all related gates.

## Current status

| Area | Status |
|---|---|
| EXP-05 | **HIGH/OPEN**; third review CHANGES_REQUIRED; proposal spin stopped; contract clarification/independent design acceptance/owner approval required; **no implementation/migration/restore/pruning** |
| Encrypted backups/no-resurrection | Not implemented; depends on EXP-05/backup design |
| Recovery identity/control store | Not implemented |
| Epoch/CAS/anti-enumeration | Incomplete |
| Publication history | **BLOCKED** — HIGH/MEDIUM history findings; no rewrite |
| Provider privacy/licensing/authorization | Not authorized; no live activation/spend |
| Full independent security verification | Outstanding |
| Production date | **None assigned** |

## Boundaries

- Classroom MVP (dashboard/Myra mocked conversation, synthetic review, disclosures, accessibility) does **not** constitute production readiness or a security waiver.
- No production/security claims may be made from classroom demo evidence.
- No real records, live provider, production keys, vendor contact, spending, push, merge, deploy, publication or history rewrite.
- All prior owner decisions/restrictions remain in force; mandatory security must not be silently deferred or reclassified as future backlog.

## Dependencies / next steps

1. Owner/contract clarification for the remaining EXP-05 protocol conflicts; independent design acceptance.
2. Owner schedule/scope decision (feature-lock A/B/C) where it affects the critical path.
3. Owner approval for any EXP-05 implementation/restore/pruning; key-custody acceptance.
4. Backup/no-resurrection design and restore authorization.
5. Publication-history disposition and any rewrite authorization (separate owner decision).
6. Full independent security verification and production acceptance criteria.

Critical-path linkage: `FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md`. Classroom track: `CLASSROOM-MVP-TRACKER-2026-12-03.md`; classroom-specific critical path: `CLASSROOM-MVP-CRITICAL-PATH-2026-12-03.md`.

Preserved baselines: `4c60089`/`4843b34`/`e6a4316`. No production-readiness gate is closed by this tracker.
