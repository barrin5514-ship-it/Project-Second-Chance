# Persistence/API contract provenance review — 2026-11-30

Codex independent review of `357a123b0c5e276b657cd120956af25165897de9`, read-only, against parent contract `886e9d4` and engine/base `9dc396d61d5feddeafd04d2a3a1ff6f41e418255`. The supplied contract directory contains a nested `ProjectSecondChance` repository. Its HEAD was the requested commit and its amendment file had no diff against that commit. Read-only Git inspection used a command-scoped safe-directory exception for this known repository; no global trust settings changed.

## Recovery result

**Original numbered 14-finding review: provenance unavailable. None of P-01 through P-14 is authenticated as an original finding.** The amendment itself explicitly says its section 1 table was reconstructed, names OD-12, and requires the reviewer to confirm it. This report preserves that distinction. The reconstructed table is not substituted for the missing review.

Searches covered reachable Git history (`git log --all`, message searches, and content searches for `P-01`, `14 findings`, `fourteen findings` in docs/bglad), shared reflog inspection, tracked L2/evidence/review filenames, local docs/evidence and bglad records, and docs in the contract, assignment and backlog worktrees. The content-history search found only the amendment commit itself. Expected `.bglad` coordination directories in the native, engine, contract, assignment and backlog worktrees were absent. Searches excluded secret/private runtime/dependency contents. Unreachable objects, private assistant transcripts and unprovided coordination exports were not exhaustively searched. Their contents cannot be inferred from commit messages or reconstructed prose.

The BMAD review edge-case lens was used for the requested behavioral contract/provenance comparison. A delegated read-only lens attempt failed before agent startup (thread context could not load); no independent subagent result or model review is claimed. Codex performed this comparison directly.

## P-01 through P-14 comparison

Every row below has original-finding status **UNAVAILABLE**. The last column is only a fresh textual comparison, not recovered original wording or a declaration that implementation meets the proposal.

| ID | Proposed resolution in 357a123 | Fresh comparison with preserved parent |
|---|---|---|
| P-01 | Canonical payload/review AAD, immutable original | Parent binds data version and omits explicit checksum/extraction-id AAD. Its use of the delimiter-joined helper is inferred from existing code, not specified by the parent. |
| P-02 | Encrypted checksum and keyed binding | Parent explicitly has plaintext checksum column and checksum uniqueness. Amendment changes those. |
| P-03 | Processing claim, attempt identity, compare-and-set, retry | Parent requires deduplication/restart safety without a detailed state machine; amendment adds one. |
| P-04 | Fixed not-found semantics | Parent mixes 404, non-ready 409 and non-PDF 415; amendment adds order, but retains an internal 415 ordering conflict below. |
| P-05 | Reauthorization and session provenance | Parent already requires expired/revoked sessions to yield no stale content; detailed timing/header/client rules are new. |
| P-06 | Transactional deletion, cascade, abort and finalize guard | Parent already forbids extraction surviving deletion; mechanics are new. |
| P-07 | Full document route and expectedDataVersion | Parent PATCH path lacks documentId and body cannot express its required optimistic version. |
| P-08 | Separate append-only reviews and revert | Parent schema conflates states, but explicitly says originals must never be overwritten and corrections are separate. Reconstructed wording must not erase that existing requirement. |
| P-09 | 1,000-unit value/content rules, revision caps | Parent has 200-unit correction bound; later engine has 1,000. Parent lacks detailed content/revision limits. |
| P-10 | Route parser and byte bounds | Parent lacks parser integration and explicit response bounds. Amendment still leaves a pre-auth POST parser path, below. |
| P-11 | Typed statuses, page states, warnings, spans | Parent shape uses document offsets/string warnings; amendment adopts engine semantics. |
| P-12 | Reviewed-only context, labels and bounds | Parent already says safe confirmed/corrected fields and provenance, and forbids external transmission. Explicit byte/item limits and framing are new. |
| P-13 | Migration, composite integrity and reconciliation | Parent has no migration/recovery procedure. Amendment proposes one; recovery remains explicitly open. |
| P-14 | Synchronous route, risk/test matrix, canary scans | Parent permits 202 **only if a real durable job exists**, not unconditionally. Amendment removes the optional path and adds mapped prospective tests. No tests were implemented by the amendment. |

OD-12 remains open for every row. Original review provenance must be supplied by a preserved report/export or explicitly accepted as unrecoverable by the owner. Textual plausibility cannot close it.

## Fresh unresolved contract paths

These are new review observations against the amendment, not recovered numbered findings.

1. **Section 6.1 global-parser bypass excludes POST extract.** It promises authentication/Origin/CSRF before parsing, but explicitly keeps the global 1 KiB parser on all non-PATCH extraction routes. Existing `app.ts` mounts that parser before auth. An unauthenticated malformed JSON POST or a body above 1 KiB therefore reaches global parsing/error handling before the promised 401, and authenticated requests may parse before Origin/CSRF. The small valid-body size does not guard malformed/oversized adversarial bodies. Extend the bypass and tests to every extraction route where the middleware ordering promise applies.
2. **Section 6.2 gives incompatible 415 orders.** It first requires 415 only after ownership/readiness, then says content type is checked before resource lookup; section 6.1 also puts it before lookup. Pick one explicit rule and align P-04/T-A-2, the matrix and tests. Request-only content type may intentionally precede resource lookup, but that must be a stated exception rather than contradictory instructions.
3. **Failure-only payloads lack the third checksum binding described by section 5.6.** Sections 3.4/4.1 permit stored `failure` without an `outcome`, but section 5.6 requires agreement with `outcome.documentSha256` on every read. Such records cannot follow that unconditional read rule. State discriminated validation: validate failure schema/enums and AAD/HMAC for failure-only records; apply outcome checksum/version equality only to outcome-bearing records. No plaintext fallback.
4. **Capability degradation policy is not settled.** Section 6.4 allows detecting degradation only after a prior `unavailable/degraded` response. The first termination-unconfirmed result already degrades the engine; the fallback may still advertise enabled until another call. The matrix simultaneously says engine degraded means enabled false and direct POST unavailable, while the common gate says disabled means extraction-inactive on every other route. Resolve observation timing and gate precedence under the engine review gate before implementation.

These are specification observations, not executed persistence/API behavior tests. The proposal does not authorize implementation. Original-review recovery, OD-1 through OD-12, engine verification and independent review remain gates. No risk, approval or implementation checkpoint is marked PASS.
