# Provider-independent Myra conversational orchestrator checkpoint (2026-12-03)

Owner OD-45 authorizes provider-independent implementation with mocked responses pending activation. This is a **module/test checkpoint only**, not a live provider integration and not user-visible yet.

## Added

- `apps/server/src/myra/conversationOrchestrator.ts`:
  - provider-neutral bounded input (history max 8 turns, 1,000 chars/turn; question max 500; facts/claims capped);
  - confirmed document facts included only when `consentGranted`; no raw documents/credentials;
  - calls injected provider, validates draft (answer max 4,000 chars; citations intersected with server-approved supported claims; unsupported citations discarded with uncertainty);
  - safe fallback on provider error, timeout (15s) or empty draft; no legal claim invented;
  - no network import or live provider code.
- `apps/server/src/myra/conversationProvider.ts`: deterministic mock provider for tests/local development; no network, no invented citations beyond supplied supported claim IDs.
- Prospective RED tests first (stub threw `not-implemented`): 5 tests covering consent fact scoping, bounded history, unsupported-citation filtering, provider failure/empty fallback and mock safety; GREEN **5/5**, typecheck PASS.

## Not done

- Not wired to `/myra`, consent routes, legal retrieval or UI; no streaming, no real provider SDK/key, no activation/spend/data transmission; no multi-turn session persistence.
- No independent verification yet. C1/OD-27 accepted; E1-S3 stage2 remains backend-only with R18/R19 OPEN.
- No provider purchase/activation; $5 ceiling not exercised.

## Next

- Keep adapter interface, add provider request/response contract tests, then wire only after owner provider activation/budget approval.
- Preserve general-information limitation required by Anthropic/OpenAI AUPs; no tailored legal advice without qualified human review.
