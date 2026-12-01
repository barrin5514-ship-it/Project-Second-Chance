# Security Blocker Register — 2026-11-30

## Open blockers before real-user access/public release

| ID | Blocker | Status | Required disposition |
|---|---|---|---|
| R13 | Upload validator's PDF.js worker runs outside the extraction Job Object; worker heap bounds are not total-memory containment. | OPEN | Owner approved synthetic-only uploads for capstone. Real/untrusted documents remain blocked. Full upload memory containment required before real users. |
| R12/R14/R16/R18/R19 | Recovery, span/version integrity, prompt-injection grounding, deletion residue, attachment/authorization controls | OPEN until persistence/API implementation and independent verification | Implement CP-P0..P7 controls; do not claim closure early |
| Process census | Codex's exact-run cleanup census had WMI access denied (2 unreadable candidates); no extraction child or listener was found by DeepSeek's final query. | RECORDED, conditional | Preserve limitation; do not claim exhaustive all-process census |
| Publication history | Reachable history contains a historical session-cookie marker at `19c3e8a`; no value disclosed. | OPEN | Owner decision required before push/publication/history change |
| Add-Type artifacts | Native tracked temp artifacts observed and cleaned in isolated test; exhaustive transient-write capture not established. | RESIDUAL | Preserve; no complete claim |
| Non-Windows containment | Fails closed; no containment implementation. | OPEN | Windows-only acceptance boundary |
| Minimum Node version | Independent runs used Node 26.13; minimum `>=22.13` not exercised. | OPEN coverage limitation | Add CI/verification on minimum version |
| Hostile-content test | T-B2-10 verifies successful extraction and safe options; does not instrument every possible side effect. | RESIDUAL | Preserve limitation; independent review noted low severity |

## Enforced boundary

- Synthetic fictional documents only.
- No real records, owner runtime content, external AI transmission, paid processing, push/merge/deployment/publication.
- No complete memory-containment claim for uploads.
- No guaranteed physical-erasure claim (OD-8).

## Update — 2026-11-30 late (continuous execution)

| ID | Blocker | Status | Required disposition |
|---|---|---|---|
| T-PS-6c (containment fixture classification) | Intermittent native-containment classification failure (launcher 13 vs expected 15) caused by the descendant fixture's malformed empty environment on Node 26.13.0/libuv 1.52.1; not a launcher defect and not a containment escape. | ENGINE LANE VERIFIED: test-only correction `6ede96e` independently verified by Claude failover at `4623466` (30/30 focused, 82/82 native, 969/969 full maintained suite). DASHBOARD RECONCILIATION OPEN: frozen checkpoint `e6a4316` lacks the correction, so its full-suite stability gate remains OPEN until a new UI-lane commit ports the fix and a clean independent full-suite run passes. | Preserve the 8,000 ms budget, Job Object limits, assertion 15 and the pinned launcher; no retries-to-pass or assertion weakening. Reconciliation may not amend or move `e6a4316`. |
| CP-P6 C6-1 (F-08 semantics conflict) | Contract §5.5/§5.7/A10 (startup/upgrade deletion) conflicts with OD-3/§17/§18 F-08 warn-before-destructive-delete; the implementation currently retains outdated rows unserved and records a notice instead of unconditional startup deletion. | OPEN — OWNER/CONTRACT DECISION REQUIRED; CP-P7 startup-reconcile wiring held; no unilateral resolution. | Choose warn-then-delete-on-explicit-action (with retention bound) or startup-delete-with-notice; amend contract/ADR-0006 if security-relevant; implement with prospective RED and independent verification. |
| CP-P6 C6-2 (acknowledgement/retention) | No HTTP acknowledgement route; `acknowledgeInvalidation` only stamps and retains outdated corrections/reviews; retention undefined. | OPEN — OWNER/CONTRACT DECISION REQUIRED (CP-P8 surface). | Define the acknowledgement route and deletion/retention semantics before claiming the full "until acknowledged" requirement. |
| CP-P6 C6-3/C6-4 coverage, LOW C6-5..C6-7 | Missing coverage for outdated-row serving/deletion, failed re-extraction, second restart, notice purge, reverted/corrected basis, byte bound with `incomplete`, integrity 503, generation/case/ready exclusions, A10/A12/A16 and T-X-4 hostile verbatim; stale notice `reviewLoss`/`new_version`; response serialization/decryption inefficiency; stale evidence pending-gates line and duplicate heading. | OPEN — corrections in progress; no gate bypass. | Add regression coverage/corrections with prospective RED where behavior changes; dated evidence amendment; do not overwrite history. |
| R23 (TDD process deviations) | CP-P5 and CP-P6 behavior was implemented before its tests; no prospective RED is claimed for those cycles. | OPEN — OWNER DISPOSITION REQUIRED (second consecutive deviation). | Owner decides disposition; all subsequent behavior changes must follow prospective RED/GREEN. |

All earlier blockers remain open, residual or conditionally recorded as above; this update did not weaken any security control, assertion or execution budget.

## Update — 2026-11-30 late — dashboard full-suite stability disposition

| ID | Blocker | Status | Required disposition |
|---|---|---|---|
| T-PS-6c / dashboard full-suite stability | The frozen dashboard checkpoint `e6a4316` carried the stale T-PS-6c native-containment fixture and failed the serialized full maintained suite at 1147/1148 in independent failover verification. | **CLOSED for remediated commit `acd3740`** (test-only fixture port from engine-verified `6ede96e`; sole parent `e6a4316`; launcher/pin/production code/assertions/8,000 ms budget unchanged; evidence commit `cb5f548`). Builder clean-serial full suite: 1148/1148, 75 files, exit 0. Independent clean-clone failover verification (Claude Code; **not Codex, not owner acceptance**): 1148/1148 exit 0 on first and only attempt (396.49 s), focused T-PS-6c 20/20, typecheck/build/check:publication/verify:secrets PASS, clean clone. **The exact frozen checkpoint `e6a4316` still lacks the fixture fix, so its own full-suite gate remains OPEN.** | Integration and full-suite evidence use `acd3740`; `e6a4316` remains the owner-conditional accepted UI checkpoint. **Codex exact-commit verification, security, publication-history, integration and owner-acceptance gates remain OPEN.** Do not broaden this closure. |

Historical failure record: the earlier independent failover run of `e6a4316` was 1147/1148 with the pre-existing unchanged T-PS-6c flake; that historical result is preserved and superseded only for the remediated commit `acd3740`. No control, assertion or execution budget was weakened, and no risk is closed by this disposition.
