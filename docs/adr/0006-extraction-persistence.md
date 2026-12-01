# ADR-0006 — Encrypted extraction persistence, review, manual assertions and lifecycle

- Status: **proposed by the builder (DeepSeek) for MYRA-L2 CP-P0**. This records implementation choices under the owner-approved contract `docs/architecture/MYRA-L2-persistence-api-contract.md` at contract commit `4d8f9df`, amended by §19 owner decisions C6-1 Option A / C6-2 Option C / C6-8 Option C and the review-resolution amendment at contract commit `0ee2156818a15b54c168ef58c83bc8a4766e3563` (contract branch `feature/myra-l2-persistence-contract`; not merged into this branch). It is not independent review or production certification.
- Date: 2026-11-30. Branch `feature/myra-l2-persistence`, based on engine evidence checkpoint `2572a5b` plus the contract approval `4d8f9df` and the later §19 owner amendments.
- Binding inputs: owner decisions OD-1..OD-11 (2026-11-30), F-09 manual-assertion approval, OD-12 fresh review approval (`MYRA-L2-contract-rereview-4d8f9df`), owner C6-1/C6-2/C6-8 decisions (2026-11-30 21:35), independent contract review `b4a5a090` and its resolution review (pending), engine conditional acceptance at `7fc6c64`/`2572a5b`, ADR-0003/0004/0005, R12/R13/R14/R16/R18/R19/R25.
- Boundaries: synthetic-only capstone; no real records, provider calls, paid processing, OCR, external AI, push/merge/deploy or complete memory-containment claim.

## Context

The verified engine returns bounded, closed outcomes. This slice persists one current extraction per document/version, encrypted page-derived evidence, separate append-only reviews, a narrowly approved manual-assertion path for unreadable documents, an upgrade-invalidation notice, deletion/version lifecycle and an authorized case-context read. The database and encrypted payloads share no transaction; original documents remain in the existing private store.

## Decisions

### D1 — Schema version 2, additive only

Add to the existing private SQLite database in one migration transaction:

- `private_extractions(id TEXT PK, owner_id, case_id, document_id, extractor_version, status, retryable INTEGER, payload BLOB, payload_version INTEGER, document_sha256_binding BLOB, data_version INTEGER, created_at, updated_at)`.
  - Unique `(document_id, extractor_version)`; foreign keys to owner/case/document with cascade; plaintext `status` is a closed enum, `retryable` is 0/1, `extractor_version` is public.
  - No plaintext document text, field value, filename, page text or original checksum.
- `private_extraction_reviews(id TEXT PK, extraction_id, owner_id, case_id, document_id, field_id TEXT, revision INTEGER, state, payload BLOB, payload_version, created_at)` append-only; unique `(extraction_id, field_id, revision)`; cascade with extraction/document/case deletion.
- `private_manual_assertions(id TEXT PK, owner_id, case_id, document_id, field_id, page, revision, confirmation_state, payload BLOB, data_version, created_at, updated_at)`; cascade deletion; no extraction dependency.
- `private_extraction_processing(attempt_id TEXT PK, owner_id, document_id, started_at)` for attempt-owned claims.
- `private_extraction_rate_windows(owner_id TEXT, scope TEXT, window_start INTEGER, used INTEGER, PRIMARY KEY(owner_id,scope,window_start))` for durable fixed-window counters.
- `private_extraction_invalidation(owner_id, document_id, old_version, new_version, created_at, acknowledged_at)` non-sensitive upgrade notice metadata.
- Additive migration; existing tables/columns unchanged except the deletion transaction now purges derived rows and marks invalidation. Foreign keys on; no destructive migration.

### D2 — Key separation and AAD

- Extend the existing HKDF-SHA256 derivation in `crypto.ts` with `extraction-key-v1` (AES-256-GCM payloads) and `extraction-index-key-v1` (HMAC-SHA256 document binding). Metadata and blob keys stay distinct. Never select an extraction key by falling through from a blob/metadata kind.
- Canonical JSON-array AAD, not delimiter concatenation: `["psc1","extraction",owner,case,document,extractionId,payloadVersion,checksum,extractorVersion]` for immutable payload; a review/manual AAD additionally binds the review/assertion id and revision. AAD fields are UTF-8 canonical and validated before encryption.
- Document binding: HMAC-SHA256 over `document_id || authenticated document checksum || extractor_version` using the index key; stored only as a keyed value. Errors/logs never include plaintext values or digests that could become an ownership oracle.
- Reject missing/unexpected master-key generation; no automatic key replacement/rekey. Rotation/recovery is unsupported until a reviewed whole-store procedure covers blobs, metadata, extractions, reviews and HMAC bindings.

### D3 — Immutable payload and review separation

- The original extracted outcome is encrypted once; it is never rewritten by corrections. Reviews are new encrypted rows with monotonically increasing revision and a previous-revision/chain check. Effective field state is latest review or unreviewed.
- Closed stored validators are separate from the child validator: document outcomes reuse child validation; parent failure records explicitly validate allowed parent-only failures, including `timeout/wall` with `retryable:true`; only timeout/wall is retryable. Every stored payload binds document checksum/version from authenticated metadata/AAD.
- Before serving/review/context, compare plaintext status/retryable/revision/field metadata to the authenticated payload; mismatch is generic unavailable with no partial evidence. Review field IDs/revisions must match AAD.

### D4 — Lifecycle and cleanup

- Extract: auth/activation/input checks → acquire attempt claim transactionally → run engine (bounded) → finalize only if attempt/owner/document remain current and ready → encrypted payload insert → claim delete in the same finalization transaction.
- Every non-final exit after claim, including exceptions, abort, timeout, disconnect, deletion, finalization failure, performs attempt-owned cleanup. Never delete a newer attempt; never release another attempt's engine slot. Cleanup failure sets degraded readiness and leaves startup reconciliation a recoverable marker; do not claim success.
- Deletion: set document/case `deleting`, purge extraction/reviews/manual/processing/invalidation in the same transaction that marks deleting; abort in-flight attempt; no derived data is readable from deleting/error resources. Original document access/deletion remains available per OD-4.
- Extractor upgrade: on startup, mark outdated extractions as invalidated and preserve a non-sensitive notice; do not serve/read/context old rows. Delete outdated payload/reviews only under the F-08 warning/acknowledgment path; preserve originals. Reprocess only explicit user action; no automatic paid/provider work.

### D5 — Process lock

- Mandatory lock keyed by canonical database identity, acquired before open/migration/reconcile/purge/routes, held until shutdown.
- Exclusive create with random owner nonce; release only if nonce matches. Stale recovery serialized; never kill by PID alone; PID reuse/unknown liveness/ambiguous recovery fails closed. No optional fallback.

### D6 — Rate limits and manual assertions

- DB-backed fixed windows: extraction starts 10/account/10 minutes, reserved atomically at actual start; replay/duplicate/foreign/malformed/busy do not consume, no-start refunds once; timeout/disconnect work not refunded. PATCH/manual mutations 60/account/minute. Window boundaries UTC epoch floor; 429 with whole-second Retry-After; DB failure/capacity fail closed 503.
- Manual assertions: separate route/table, closed field allowlist, page 1..50, encrypted value/label, owner/case/document AAD, explicit confirmation before case context, not independently verified, cascade deletion, no engine input and no extracted-field mutation. See contract section 18/F-09.

### D7 — API and parser

- Routes as approved contract: capability, extract, latest read, PATCH field review, case context, manual assertion endpoints, invalidation acknowledgement.
- Bypass global JSON parser for all extraction/manual mutations; route-local bounded parser occurs after Host/Auth/Origin/CSRF/activation; Content-Type 415 before resource lookup; uniform 404 after authorization/decryption boundary; closed error contract and no-store/nosniff on every extraction response.
- No page-text route (OD-7). Case context only reviewed/confirmed entries and reviewed manual assertions; no raw candidates.

### D8 — Restore, rollback and erasure limits

- No live restore/rollback/mixed snapshot adoption in this slice. Destructive reconciliation is preceded by quarantine; derived reads require authenticated original availability/integrity and fail closed if missing/corrupt. Consistent backup/key recovery/restore and deletion-after-restore remain E1-S3.
- Do not claim rollback resistance, physical erasure, complete upload memory containment or provider safety. OD-8 defers secure_delete/WAL mitigation; no erasure claim.

### D9 — Implementation order and TDD

- CP-P0: this ADR + ADR-0003 addendum. No runtime behavior.
- CP-P1: crypto/migration with RED→GREEN tests for key separation, canonical AAD, generation rejection and migration idempotency.
- CP-P2: store/lifecycle with fake engine; CP-P3 reviews; CP-P4 routes/capability/extract/read; CP-P5 PATCH review; CP-P6 context and upgrade warning foundation; CP-P7 production wiring/lock/real-engine integration and startup reconcile; CP-P8 upgrade retention, expiry and acknowledgement API (owner decisions C6-1 Option A / C6-2 Option C); CP-P9 manual assertions; CP-P10 later UI slice. Each checkpoint is one scoped commit with dependencies, prospective RED/GREEN evidence for subsequent behavior changes, full regression at acceptance, exact-commit Codex verification (or owner-authorized failover) and independent review. Activation flag remains off. The CP-P5 and CP-P6 post-implementation test deviations are permanently recorded and are not retroactively TDD-compliant (owner decision C6-8 Option C).

## Consequences / limits

- Adds schema/API surface and multiple crash-window controls; complexity is deliberate for encryption/authorization/idempotency.
- No provider/OCR/manual free-form fields; manual assertions are bounded.
- R13 remains an open real-user blocker; synthetic-only. Publication-history, process-census, minimum-Node, restore and erasure limitations remain open.
- This ADR records implementation choices; it is not independent verification or owner merge acceptance.

### CP-P4 addendum — 2026-11-30 (pre-activation corrections)

- **Activation.** `GET /api/extraction/capability` is enabled only when the server-side configuration flag is true, `process.platform === 'win32'` and the engine is not degraded. The degraded signal is the existing read-only `EngineInstance.state().degraded` accessor; no engine contract change was needed. The flag defaults to false, is never derived from a request, and production environment wiring remains CP-P7.
- **Mounting.** A separate extraction router is mounted through an `AppDependencies.extraction` router dependency before the private-document router. It keeps the existing auth/Origin/CSRF middleware and the contract order: loopback → auth → mutation Origin/CSRF → activation gate → rate limit → content-type/size → body allowlist → resource lookup. The PATCH route-local parser and global-parser bypass stay in CP-P5.
- **Independent-finding corrections (Codex verification of `d7a7ad4`).** Three contract deviations were corrected inside CP-P4 with regression tests:
  1. the extraction/review schema now has the contract composite document foreign key with `ON DELETE CASCADE`, plus the `private_documents_identity` unique index required by it;
  2. the encrypted review payload now records and authenticates the immutable `original` provenance, per-field `previousRevision` chain, `reviewedAt` and `psc-ext-review/1` schema, and `mark-unknown` is the contract action name;
  3. the migration requires the version-1 base row, and a database that recorded version 2 with the older cascade-less definition fails closed instead of being silently accepted.
- **Pre-activation schema change.** No real records exist. Synthetic development databases created with the earlier v2 definition are not migrated; they fail closed and must be recreated. This is recorded as a limitation, not a production migration path.
- **Known parser deviation.** No longer applicable: the CP-P4 correction commit bypasses the global parser for the extraction mutation path and parses locally after authentication/Origin/CSRF/activation, with Content-Type 415 before size 413 and normalized local parser errors (contract §18 F-06/F-11).
- **F-07 start reservation.** The 10-per-10-minute account budget counts actual engine starts only. A reservation is taken atomically at claim in the SQLite fixed UTC window (`private_extraction_rate_windows`), marked started immediately before the engine call (`private_extraction_reservations`) and refunded exactly once when no engine run starts. Engine outcomes that can only occur before a child is spawned (busy/concurrency, degraded, launcher unavailable/spawn failed, containment setup/platform, invalid input/checksum, too-large input bytes) are refunded through `refundStart`; replays, duplicates, foreign/malformed/busy probes do not consume budget. Windows survive restart; counter/database failure fails closed with 503 `extraction-unavailable` and `Retry-After` (tested). Startup reconciliation refunds reservations whose run never started, but `extractionStore.reconcile()` is not yet called by production startup (CP-P7), so restart refunds are proven at store level only.
- **Actual-review corrections.** Claude's independent review of the first CP-P4 commit found two high-severity defects that the builder evidence had overstated: deletion retry of an `error` document (purge required `ready`) and serving older extractor generations (no version filter/cleanup). Both are corrected with regressions, together with the F-06/F-07 findings, F-02 attempt cleanup, per-route header scoping and per-test key directories. See the CP-P4 evidence correction addendum.
- **CP-P5 review route.** The PATCH review route parses its 8,192-byte body locally after Host/Auth/Origin/CSRF/activation; the global parser bypass covers the review path (case-insensitive, trailing-slash tolerant). F-11 precedence is path syntax → Content-Type 415 → decoded size 413 → local parse → allowlist 400 → resource lookup 404. The PATCH limiter uses the same SQLite fixed-window store as F-07 (60 accepted mutation requests per account per 60 s; 429 + `Retry-After`; counter failure fails closed 503). Review status semantics distinguish uniform 404 (unknown/foreign/non-current), 409 not-reviewable, 409 version-conflict, 422 review-not-allowed/invalid-value/review-limit, and 503 unavailable for integrity failures; revert requires an existing review; the response is the whole updated `PublicExtraction`. Extraction ids use the contract base64url(16) format. Compatibility note: extraction ids written by earlier CP-P4 synthetic checkpoints used hex(32) and no longer match the contract PATCH path regex, so those rows are not addressable; no real data exists and synthetic development databases must be recreated. The 2,000-revision per-extraction cap is unreachable through the closed 8-field schema (maximum 400 revisions), while the per-field 50 cap is enforced and tested. CP-P9 manual assertions remain preserved and unimplemented.
- **CP-P6 case context and F-08 upgrade warning.** `GET /api/cases/:caseId/context` returns only latest-reviewed entries (`user-confirmed`, `user-corrected`, `user-marked-unknown`) from current-generation `ready` extractions of `ready` documents, in `(document createdAt, documentId, field order)` order, with `synthetic: true` and `contentIsData: true`; unreviewed candidates, page text, other cases and non-current generations are excluded. Bounds are 2,000 entries and 1 MiB serialized with `incomplete: true` at the last whole entry (test-injectable for coverage). F-08 now follows contract §19 (owner decisions 2026-11-30): outdated generations are never served; for ready bindings they are retained encrypted for at most 30 days with a persistent warning (generations, computed reviewLoss, exact deletion date), and destroyed on explicit acknowledgement, re-extraction after acknowledgement, or automatic expiry with startup/periodic/opportunistic sweeps, original documents preserved and no charge/no-erasure claim. Re-extraction while a notice is pending is rejected with 409 `upgrade-acknowledgement-required`; the acknowledgement route is `POST .../extractions/invalidation/ack` returning 200 JSON with ids/acknowledged/deletionAt. `extractionStore.reconcile()` records/repairs non-sensitive notices and enforces expiry. This replaces the earlier "retain until re-extraction/ack unspecified" interpretation; affected implementation is held pending a fresh independent review of contract `0ee2156`, and CP-P7 startup wiring plus CP-P8 ack/retention are not yet implemented.
- **C6 §19 contract review resolution (2026-11-30).** Independent contract review `b4a5a09` (record `a622d9e` on this branch) returned CHANGES_REQUIRED R1-R14 against contract `f9b6111`. The builder amendment `0ee2156` adds normative §19.6-§19.14 (pending-notice 409, warning schema, retention/sweep/fail-closed/restart, acknowledgement API 200/fail-closed/concurrency, invariants, CP-P7/P8 ownership and files, stale-gate correction, CP-P10 UI warning, provenance), amends §5.3/§5.5/§5.7/§6.1, extends the §11 matrix (T-U-1..T-U-8) and updates the security acceptance A10/A20-A22. A FRESH independent review of `0ee2156` is required before any affected implementation; no self-review. The contract worktree has no installed dependencies, so its publication scripts could not run there; the builder manually checked changed files and the reviewer's independent scanner covers them.
- **Owner retention/acknowledgement/TDD decisions (2026-11-30 21:35).** Owner resolved C6-1/C6-2/C6-8: Option A (warn persistently before destructive upgrade reprocessing, originals preserved, outdated information excluded from context), Option C (encrypted outdated data/corrections retained maximum 30 days with persistent warning, disclosed deletion date, automatic expiry with advance notice, explicit acknowledgement required for earlier destructive reprocessing, user-requested deletion honored immediately, no charge for system-required reprocessing, no physical-erasure claim), and Option C TDD exception (CP-P5/CP-P6 deviations permanently documented, affected functionality independently behaviourally verified, prospective RED required thereafter, no self-certification). Contract §19 (amendment `0ee2156`) defines the acknowledgement route, retention/expiry/recovery semantics and acceptance A10/A20–A22, with CP-P8 as the acknowledgement/retention checkpoint and CP-P9 manual assertions preserved. Affected implementation remains held until a fresh independent review of `0ee2156` resolves findings; this ADR record is not that review.

