# E1-S3 account lifecycle contract — independent approval (2026-12-02)

Contract: `docs/architecture/E1-S3-account-lifecycle-contract.md`, final reviewed commit **`41b81f72c4661ea405d818c7ec16099f0cb18bb9`** (parent `06b7f55`).

Owner policy authority: OD-27…OD-38 (TDD conditional acceptance, provider limits, account deletion/recovery/backup/privacy decisions). The four contract-review owner decisions were recorded at `976ea44` (OD-35…OD-38), before this final review.

## Review chain

- Independent Codex review of proposal `35e47e1`: CHANGES_REQUIRED F01–F12 (ledger authenticity/freshness, tombstone retention, crash consistency, snapshot consistency, custody, session/epoch races, recovery control, lost responses, encrypted retention/schema, deadlines, resource tombstones, API/privacy).
- Revision 2 `9a561fa`: technical resolutions + O-1…O-4; owner selected all recommended options (OD-35…OD-38).
- Re-review `42781f4`: CHANGES_REQUIRED RR01–RR10; revision 3 `9372448`.
- Third review: RR01/RR02/RR04/RR08/RR09/RR10 closed; CR01–CR05 open; revision 4 `16e921b`.
- Fourth review: CR01/CR03 closed; R4-01–R4-05 open; revision 5 `06b7f55`.
- Fifth review: R4-01/R4-02/R4-03 resolved; R4-04/R4-05 technical corrections; correction commit **`41b81f7`**.
- **Final independent Codex verdict: PASS.** Exact committed contract; independently recomputed the known-answer vector from the committed document:
  - raw hex `000102…1e1f`, base64url `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`
  - transmitted hash `5XAgqJ22yZF2i8_Mv8SmBaE2QeHXwOBc6WhG9b30AbM` (SHA-256 over UTF-8 `psc-recovery-secret-v1`, NUL, raw bytes), 43 chars.
- Implementation gate: **authorized for prospective RED→GREEN→REFACTOR within the approved synthetic scope.** No unresolved HIGH/MEDIUM contract findings and no owner decisions required by the final review.

## What remains OPEN

- No E1-S3 application code had been written at approval time.
- Contract approval is not implementation verification, security certification, owner acceptance, merge, publication or production readiness.
- R18/R19 remain OPEN until implementation + exact-commit independent verification; R12/R14/R16/R13/publication-history/accessibility/WebKit/security certification/owner acceptance/merge remain OPEN.
- Myra OD-27 still separately requires Claude review + full independent Codex regression on the race-hardening commit.
- No live provider/spend, real records, push, merge, deployment or publication; frozen `e6a4316` and rehearsal candidate backend `4c60089`/UI `4843b34` preserved.

## Next implementation gates

Prospective TDD slices, each committed with implementation/test dependencies and independently verified:
1. Account lifecycle control store, recent reauth, typed deletion, client-hash recovery secret, global session/permission revocation and stale-write guards.
2. Recovery/immediate deletion state machine, deadline/startup guards, encrypted recovery identity, complete purge inventory and privacy disclosures.
3. Encrypted/manual backup operation, 30-day expiration/failure disclosure, no-resurrection ledger suppression, restore validation/quarantine, key-custody tooling.
4. Cross-layer/API/UI tests and exact-commit independent verification.
