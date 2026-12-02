# Nuance Labs provider capability, privacy, latency, reliability and cost investigation (2026-12-02)

Status: investigation record. **No provider request, token mint, subscription change, paid request or spending occurred in this phase.** The existing saved credential was not read into assistant context or printed. This is not a provider security assessment or owner authorization for live use.

## Existing arrangement evidence

From the bounded V0-S1 Mira connection evidence (`V0-S1-live-smoke-2026-11-23.md`):

- A read-only usage preflight before the owner rehearsal returned **HTTP 200, 10 available credits, zero active conversations, concurrency limit 1**.
- One owner-authorized short rehearsal was run. The owner reported the link worked, the overall test went well and the microphone turned off after Stop. A post-rehearsal read-only check returned **zero active sessions and 9 available credits**; no additional conversation was started by the verifier/assistant.
- The one-credit decrease **does not establish minutes per credit, per-minute pricing or a general cost conversion**. No plan, invoice, credit unit, renewal date or spending limit was accessed.
- The audition was owner-reported; no assistant-observed transcript, measured latency, item-by-item audiovisual confirmation or statistically useful reliability sample is claimed. The earlier browser-automation handoff did not execute Start.
- Implementation: `@nuancelabs/js-sdk@0.40.0`, fixed persona `mira`, server-minted short-lived token, loopback-only API, explicit Start/Stop, camera disabled, 60-second client cap, server session guard, provider terms and privacy links in the page. Provider terms say Nuance may record/analyse call audio/video under its terms; exact retention/analysis behavior has not been independently verified.
- No text conversation, speech-to-text transcript, voice form filling or case/RAG context was sent to the provider. `/myra` local text guidance does not use Nuance at all.

## Capability and risk matrix

| Area | Current knowledge | Unknown / required action |
|---|---|---|
| Avatar appearance, voice, personality | Pinned Mira persona and remote audio/video wiring implemented; owner-reported live success; camera off; microphone shutoff confirmed. | Independent audiovisual playback/latency measurement; provider-side persona changes; SDK version upgrade compatibility. |
| Text conversation | Existing Nuance conversation is audiovisual/spoken; no provider text-chat integration was implemented or tested. Local `/myra` text guidance is provider-independent. | Whether Nuance exposes supported text-chat semantics/transcripts for this plan; consent wording; transcript retention. |
| Voice input / voice filling | Microphone path and explicit Start exist; no transcription or form filling. | Provider speech-to-text quality, language support, accessibility, sensitive-content handling; not authorized. |
| Latency | No measured startup/reply latency. Owner reported link worked, not timing. | Instrumented local-to-provider latency test under owner-approved live activation. |
| Reliability | One successful owner rehearsal and zero active sessions afterward; insufficient sample. | Repeated-session reliability, error rates, reconnect behavior, provider status; avoid uncontrolled retries. |
| Concurrency / cost control | Provider preflight reported concurrency limit 1. Local controls: one attempt identity/session, 60s cap, no auto-start, no auto-reconnect, explicit Stop. | Provider-side budget/spend cap, alerting, credit monitoring, invoice terms; provider API for usage may exist but was not accessed. |
| Privacy / recording | Page discloses microphone audio to Nuance and links terms/privacy; camera disabled; no case/document data or provider key in browser. | Confirm current provider recording/analysis/retention terms, data residency, deletion, subprocessors and whether audio contains identifying data; legal/privacy review. |
| Authentication/keys | Server mints short-lived token; provider key stays server-side; local .env not read. | Provider plan ownership, key rotation, emergency revocation, usage monitoring. |
| Costs | One short rehearsal consumed one credit (10→9). No price/credit conversion. | Owner/provider must supply credit price, included allowances, overage rules and minimum plan; otherwise no responsible budget estimate can be made. |

## Spending controls and required owner inputs

No additional spending may occur without separate owner approval. Before any live provider test, the owner must provide/authorize:

1. **Plan and pricing**: cost per credit/minute, included credits, overage, tax/currency, renewal/termination terms.
2. **Budget cap**: maximum spend and/or maximum sessions/credits for the test, plus who monitors it.
3. **Provider controls**: usage dashboard access/limits, concurrency setting, account-level hard/soft caps if available, and whether the provider exposes an API for usage.
4. **Terms/privacy decision**: current Nuance terms/privacy acceptance, recording/analysis/retention, data residency, and whether a live test may send only a non-sensitive synthetic greeting.
5. **Activation approval**: explicit authorization for one bounded live session or a defined test window; current phase has none.

Local engineering controls already available/implemented: one explicit Start per attempt, 60-second cap, camera off, no auto-start/reconnect, attempt identity/session guard, no case data in the avatar prompt, server-side token minting. Missing: automated spend ceiling, usage alerting, provider-side monitoring, and a kill-switch tied to budget.

## Cost estimate feasibility

A defensible conversation-cost estimate cannot be produced from one credit observation. Required formula once the owner supplies plan data:

`estimated cost = provider unit price per session or minute × bounded test sessions × 60 seconds/bounded duration + possible overage/rounding`, with a separate maximum-spend cap. Any estimate without a provider price/credit conversion would be fabricated and is not included.

## Engineering plan and December 14 feasibility

- **Local text guidance**: implemented and provider-independent (`/myra`; consent, confirmed context, synthetic legal citations, fallbacks). Ready for synthetic rehearsal.
- **Avatar/text integration without live provider**: provider-interface/mocks can be refined; the existing `/mira` route is linked as an optional separate prototype and remains text-fallback friendly. Estimated 8–16 h for a shared persona shell and mock-tested text/voice boundary, but no shared transcript/voice filling exists.
- **Live avatar/voice testing**: blocked by explicit owner activation/spend authorization and by missing plan/budget/terms confirmation. Not feasible responsibly before Dec 14 without that owner decision; no estimate can be validated.
- **Provider-cost/latency/reliability verification**: requires owner-approved live sessions and instrumentation; not performed.

No push/merge/deployment/real records/provider transmission occurred. R13/R19/publication-history/security/publication/owner gates remain OPEN.
