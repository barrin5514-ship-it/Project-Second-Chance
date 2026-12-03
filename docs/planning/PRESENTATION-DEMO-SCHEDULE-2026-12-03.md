# Presentation and demonstration schedule — owner update (2026-12-03)

Status: owner-approved schedule direction. It does **not** relax requirements, gates or restrictions, and does not authorize implementation, provider activation/spending, push, merge or deployment. All previous owner decisions and security/privacy/acceptance gates remain in force.

## Milestones

| Date | Milestone | Notes |
|---|---|---|
| 2026-12-04 | **Rough classroom presentation** | Protect the existing accepted demonstration baseline for Friday; rough presentation only. |
| 2026-12-14 | **Internal completion target / buffer** | Internal target ahead of the official MVP deadline; not the official deadline. |
| 2026-12-15 | **Official MVP readiness deadline** | MVP readiness is judged against the existing acceptance/security gates, not dates alone. |
| 2026-12-17 | **Final Demo Day** | Final demonstration; **presentation duration ~6 minutes**. |

## Presentation constraint

- The presentation is bounded to approximately **6 minutes**. Demo content must fit that window; this is a presentation constraint, not authorization to omit required disclosures or verification.

## Baseline / freeze commits

Preserve the existing accepted demonstration baseline and frozen checkpoints:

- Backend: `4c60089`
- UI: `4843b34`
- Frozen classroom fallback: `e6a4316`

These are preserved; changes require the normal owner/verification gates.

## Gate status preserved (not relaxed by schedule)

- **EXP-05 remains HIGH/OPEN**; no design/implementation/restore authorization beyond conditional direction pending revision/re-review and final owner approval.
- **Publication history remains BLOCKED** by existing HIGH/MEDIUM history findings; no history rewrite authorized.
- Browser/visual verification remains unverified (no browser/E2E/visual testing claimed).
- R13/R18/R19, accessibility/WebKit, security certification and owner acceptance/merge/publication gates remain OPEN.
- No provider activation/spend/real data; no push, merge or deployment.

## Authority

Owner-directed schedule update (OD-52 DEADLINES), dated 2026-12-03. Dates do not relax requirements; the existing owner decisions, restrictions and acceptance/security gates control readiness.

## Feature-lock schedule update (OD-53, 2026-12-03)

| Date | Milestone |
|---|---|
| 2026-12-04 | Rough classroom presentation (accepted baseline protected) |
| 2026-12-10 | **Mandatory feature lock** — no new features/scope expansion after this date |
| 2026-12-11–13 | Security verification, required bug fixes, regression |
| 2026-12-14 | Internal MVP acceptance |
| 2026-12-15 | Official MVP readiness deadline |
| 2026-12-16 | Final rehearsal |
| 2026-12-17 | Final Demo Day (~6-minute presentation) |

After feature lock, only necessary bug fixes, security corrections, accessibility, verification and demonstration stabilization are allowed. Unfinished nonessential features must move to the future-enhancement register; **mandatory security must not be silently deferred**. Critical-path/risk assessment and owner options A/B/C: `FEATURE-LOCK-CRITICAL-PATH-2026-12-03.md` (remaining mandatory scope ~120–220 h single-writer vs ~5 working days; owner decision required before Dec 5 per that document; no deferral authorized). Preserved statuses remain: EXP-05 HIGH/OPEN, publication history BLOCKED, browser/visual unverified, all gates OPEN.

## OD-54 Option D — classroom MVP schedule and presentation requirements (2026-12-03)

- **Classroom MVP readiness is separate from production readiness.** Dec 4 rough classroom presentation; **Dec 10 mandatory classroom MVP feature lock**; Dec 11–13 verification/security corrections/bug fixes/stabilization; Dec 14 internal classroom MVP acceptance; Dec 15 official classroom MVP readiness; Dec 16 final rehearsal/video completion; Dec 17 Final Demo Day.
- **Presentation:** 5–6 minutes covering implemented features, why the technical/design decisions were made, and verified facts/figures. A separate **2-minute video** may be AI-generated, a screen recording, or hybrid. Teacher confirmation of classroom scope pending.
- **Classroom MVP scope:** synthetic-only, local, non-public — approved dashboard/Myra, provider-independent mocked conversational text, synthetic upload/extraction/review, confirmed context/consent, employment guidance/next steps, privacy/responsible legal-info boundaries, responsive/accessibility, transparent simulated/incomplete disclosure.
- **Production readiness remains separate, undated and not waived** (EXP-05/key custody, encrypted recovery identity/control store, encrypted backups/no-resurrection, deletion/recovery safeguards, epoch/CAS/anti-enumeration, publication-history remediation, provider privacy/licensing/authorization, full independent security verification).
- Trackers: `CLASSROOM-MVP-TRACKER-2026-12-03.md`, `PRODUCTION-READINESS-TRACKER-2026-12-03.md`; classroom critical path `CLASSROOM-MVP-CRITICAL-PATH-2026-12-03.md`. Preserve `4c60089`/`4843b34`/`e6a4316`; synthetic-only restrictions and all gates remain in force.
