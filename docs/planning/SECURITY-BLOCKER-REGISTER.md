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
