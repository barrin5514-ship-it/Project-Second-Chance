# Conversational Myra provider investigation and recommendation (2026-12-02)

Status: research/recommendation only. **No purchase, paid request, API activation, provider key use, external case-data transmission or spending occurred.** Prices are public list prices observed on the cited official pages on 2026-12-02; they are not an owner-account quote. Existing subscription coverage cannot be determined without the owner's provider console/billing access.

## Recommendation

1. **Text conversation provider:** use a provider-independent server adapter. Recommended first paid candidate when the owner separately authorizes an API account/budget: **Anthropic Claude Haiku 5.5 via the commercial API**. It is currently the lowest-cost credible conversational model in the reviewed official pricing: **$0.10 per 1M input tokens and $0.50 per 1M output tokens for prompts up to 100k tokens** (higher above 100k). Anthropic's commercial terms state that Customer Content is not used to train models by default and Customer owns Inputs/Outputs, subject to its Usage Policy/DPA.
   - Balanced-quality alternative: **OpenAI GPT-5 mini**, official page listed **$0.25/$2.00 per 1M input/output tokens** and **$0.025 cached input**, although that page marks it deprecated in favor of GPT-6.1 Terra. Current **GPT-6.1 Terra** is listed at **$1.00 input/$5.00 output**, materially more expensive.
   - Do not build around deprecated model IDs; the adapter must select a currently supported model after owner approval.
2. **Nuance Labs:** use only as an optional **generic, non-case avatar/voice presentation layer**, not as the legal/case-aware Myra brain under the current published terms. Nuance's Terms/AUP prohibit professional legal advice and sensitive/other-person data, assert rights in avatar/voice content, and describe recording/biometric/training processing. Public API pricing is not listed; only credit-based/beta terms are indicated. That makes case/documented legal guidance inside the Nuance avatar unsuitable without a separate written commercial agreement and legal/privacy review.
3. **Build provider-independent integration first:** a mock/local provider adapter with strict token budgets, server-only key handling, consent/session gating and deterministic fallback. Do not couple avatar/voice until text conversation is independently verified.

## Cost estimate assumptions

Assumed bounded conversation: ~1,200 input tokens per turn including system safety rules, consent-approved confirmed facts, retrieved supported claims and short history; 250 output tokens; ~8 turns → **9,600 input + 2,000 output tokens per conversation**. Actual usage will differ; caching can reduce input cost.

| Candidate | List input | List output | Approx. per 8-turn conversation | 1,000 conversations |
|---|---:|---:|---:|---:|
| Claude Haiku 5.5 (≤100k prompt) | $0.10/M | $0.50/M | **~$0.0020** | **~$2.00** |
| OpenAI GPT-5 mini | $0.25/M | $2.00/M | **~$0.0064** | **~$6.40** |
| OpenAI GPT-6.1 Terra | $1.00/M | $5.00/M | **~$0.0196** | **~$19.60** |

These exclude taxes, minimums, failed/retried requests, provider price changes and avatar/voice. Nuance costs cannot be estimated: the only local evidence is 10 initial credits, one 10→9 credit decrease after one owner rehearsal, concurrency limit 1, and no public credit-to-price/minute conversion.

## Capabilities and compatibility

| Area | Finding |
|---|---|
| Genuine conversation | Claude Haiku 5.5 and OpenAI GPT-5 mini both expose text chat/completions with strong instruction following and streaming. A real model is required for natural multi-turn conversation; current deterministic local Myra is not generative. |
| Existing RAG/context | Existing consent store, confirmed-only context API, legal retrieval/claim evaluator, citation/abstention/fallback and session provenance remain the source of truth. The provider receives only the question + consent-approved facts + supported claims; server post-validation must keep unsupported legal claims out. |
| Avatar/voice compatibility | The existing Nuance SDK is a separate audiovisual prototype (Mira persona, server token, 60s cap, camera off). No verified text-chat/transcript bridge or custom text injection was found in the local documents provided. Nuance's AUP/terms also prohibit legal/professional advice and sensitive data, so a Nuance avatar must not receive case/confirmed legal details. A future TTS/avatar provider would need a separate capability review. |
| Existing subscription coverage | Only Nuance has any observed credits (10 initially; 9 after one rehearsal). No OpenAI/Anthropic/Google API subscription, billing plan or credit is documented or was accessed. Owner must confirm account availability or create a bounded API account. |
| Privacy/data retention | Anthropic commercial terms: no model training on Customer Content; DPA applies; retention/processing terms must be reviewed against the owner's use. OpenAI enterprise/API privacy: no training by default; enterprise retention controls apply to eligible plans; verify owner plan. Nuance: recordings, audiovisual/biometric data, training by default subject to account settings, broad retention, third-party providers; high-risk for legal/case data. |
| Spending controls | Provider console budget/limits plus required local hard caps: max input/output tokens, max turns/session, max sessions/day, per-user/day budget, no auto-retry, kill switch, server-only keys. No automated spend cap exists in the current app; must be added before live activation. |
| Integration complexity | Text provider adapter + consent/session/RAG safety + mock tests: **16–30 active hours**, plus provider account/terms setup 2–6h and independent verification 6–10h. Nuance avatar/voice coupling: **24–40h** if a compatible API exists; blocked until provider capability/terms and separate activation approval. |

## Security/privacy decision required

Even with a paid text provider, the case/legal data path must remain server-side and consent-gated; no automatic provider transmission is authorized now. A live trial needs written owner approval of provider, plan, budget cap, data-retention terms, allowed synthetic inputs and a kill switch. Nuance avatar/voice should not receive case details or legal guidance under its current terms.

## Sources

- Nuance Terms (last updated 2026-11-09): https://app.nuancelabs.ai/terms
- Nuance Privacy Policy (2026-11-09): https://app.nuancelabs.ai/privacy
- Nuance Acceptable Use Policy (2026-11-09): https://app.nuancelabs.ai/acceptable-use
- Nuance API Developer Agreement: https://app.nuancelabs.ai/developer-terms
- Anthropic commercial terms: https://www.anthropic.com/legal/commercial-terms
- Anthropic model pricing: https://platform.claude.com/docs/en/about-claude/pricing
- OpenAI GPT-5 mini model page: https://developers.openai.com/api/docs/models/gpt-5-mini
- OpenAI GPT-6.1 Terra model page: https://developers.openai.com/api/docs/models/gpt-6.1-terra
- OpenAI enterprise/API privacy: https://openai.com/enterprise-privacy/

Public pages can change; all figures require owner/billing verification before activation. No live provider call was made.
