# Myra provider verification, $5 testing plan and recommendation (2026-12-03 UTC)

Status: independent documentary verification only. **No vendor contact, API activation, purchase, deposit, paid request, spending or case-data transmission occurred.** Prices/terms are public list values observed on the official pages cited; owner-account coverage and any final billing minimum must be checked by the owner before activation.

## Recommendation

**Primary text provider/model: Anthropic Claude Haiku 5.5 (`claude-haiku-5-5`)**, with **OpenAI GPT-6 Luna (`gpt-6-luna`)** as the fallback if Anthropic account/minimum-credit constraints do not fit the $5 trial.

Why Claude Haiku 5.5:
- Current **Latest** model (not deprecated), official [model page](https://platform.claude.com/docs/en/models/haiku-5-5/overview).
- Lowest-cost current Claude tier: **$0.10/1M input, $0.50/1M output** for prompts ≤100k tokens, 1M-token context, 128k max output, listed **Fastest** latency among current Claude models.
- Anthropic commercial terms state Customer Content is **not used to train models**; Customer owns Inputs/Outputs; DPA applies.
- Anthropic Usage Policy permits general legal information/education that does not apply law to the individual's circumstances, while **personalized/high-risk legal recommendations require a qualified human in the loop and AI disclosure**. Myra must therefore remain general-information/document-comprehension support, not tailored legal advice.
- API supports structured/tool use and streaming, suitable for a bounded RAG/consent-gated conversational adapter.

OpenAI fallback:
- Current **GPT-6 Luna** (official [model page](https://developers.openai.com/api/docs/models/gpt-6-luna)), **$0.10/1M input, $0.50/1M output** (same list price), 1.05M context, structured outputs/tool use, EU data residency.
- API data is not used to train OpenAI models by default; abuse-monitoring logs may retain prompts/responses up to 30 days, with approved Modified Abuse Monitoring/Zero Data Retention available; see official [data controls](https://developers.openai.com/api/docs/guides/your-data).
- OpenAI Usage Policy prohibits tools providing **tailored advice requiring a license without appropriate licensed-professional involvement**, and high-stakes legal automation without human review; general information remains permissible with safeguards.

## Comparison

| Criterion | Claude Haiku 5.5 | OpenAI GPT-6 Luna |
|---|---|---|
| Status | Current Latest | Current Latest |
| List price | $0.10 input / $0.50 output per MTok (≤100k prompt; higher above) | $0.10 / $0.50 per MTok (≤272k short context; higher above) |
| Context/output | 1M / 128k | 1.05M / 128k |
| Natural conversation | Fastest current Claude, adaptive thinking, 1M context; no independent head-to-head benchmark | High-volume efficient model, structured outputs, 1.05M context; no independent head-to-head benchmark |
| RAG/structured | Messages + tool/structured support | Responses/Chat Completions + structured outputs/tools |
| Privacy/training | Commercial: no training on Customer Content; DPA | API: no training by default; abuse logs up to 30 days; ZDR/MAM approval available |
| Legal AUP | General legal information excluded from high-risk requirements; tailored legal recommendations require qualified human review + disclosure | Tailored licensed advice without licensed professional prohibited; high-stakes legal actions require human review |
| Latency/reliability | Officially listed Fastest; no SLA/independent benchmark verified | Rate limits documented; no SLA/independent benchmark verified |
| Spending controls | Prepaid credits; auto-reload off; Console spend/tier controls; balance is not instantaneous cutoff | Prepaid credits; $5 minimum purchase; auto-reload default on must be disabled; hard spend limits available but enforcement/overage lag applies |
| Existing subscription benefits | Max/Ultra/Team plans can include monthly API credits if Console org linked; owner plan/credits not accessed | No API credits evidenced from ChatGPT/Codex subscription; owner account not accessed |
| Integration | ~16–30h adapter/safety; existing server/consent/context/RAG reused | Same |

## $5 text-only trial budget

Assumptions (conservative): 8 turns per conversation, ~1,500 model-token input + 300 output per turn → **12,000 input + 2,400 output tokens/conversation**. Claude tokenizer counts ~30% more tokens than Haiku 4.5, already reflected in the conservative estimate.

At Haiku 5.5 rates: **~$0.0024/conversation**; **$5 ≈ 2,000 conversations** before overhead/retries. To stay safe:

- Local hard caps: max 8 turns/session; max 1,200 input + 400 output tokens per provider call; max 1 concurrent request; no auto-retry, no duplicate request; stop test at **$4.50 soft / $5 hard**.
- Provider console: disable auto-reload; set the lowest available hard spend limit; monitor balance; prepaid balance alone is **not** an instantaneous cutoff (OpenAI documents processing delay/negative balance; Anthropic credits stop calls when exhausted but billing/tier limits are separate).
- Planned verification trial: **at most 1,000 synthetic conversations** (~$2.40 estimated), leaving headroom under $5; no production users.
- Anthropic minimum credit purchase was not stated in the official billing article reviewed; verify in Console before any purchase. OpenAI's prepaid minimum is **$5** and auto-reload is on by default; turn it off.
- Neither provider is activated. No purchase/deposit is authorized.

## Nuance compatibility findings (verified)

Official Nuance documents reviewed:

- **Terms** (2026-11-09): don't rely on Responses as a substitute for professional advice; don't use Responses for purposes that could have a legal or similarly significant/material impact; no sensitive personal data; no data involving any other person (name, image, voice, characteristics); broad content/training license unless account setting; 18+/regional restrictions.
- **Acceptable Use Policy** (2026-11-09): prohibits any professional advice or situation-specific guidance (including legal/medical/tax/financial or any time-sensitive/critical situation), sensitive data, and other people's data.
- **Privacy Policy** (2026-11-09): records audio/video/biometric-like data; broad retention and service-provider processing; training may occur unless account setting.

**Conclusion:** Nuance's current published terms are incompatible with case-aware legal-information guidance or transmitting confirmed case details. No written commercial terms authorizing this use were found; contacting Nuance is explicitly not authorized. The current Mira avatar can at most remain a generic, non-case presentation layer (no legal/case content), preserving look/voice only for generic conversation. A contract exception from Nuance would be required before any case-aware avatar use.

## Alternative avatar providers (contingency, documentary only; no contact/activation)

| Provider | Public capability/pricing | Fit/limits |
|---|---|---|
| [Simli](https://www.simli.com/) | Real-time avatars; self-serve from **$0.009/min** (volume $0.005/min); 50 free min/month; bring your own STT/LLM/TTS; ~150ms; 3D/photo avatars | Cheapest documented; no Nuance Mira identity rights; would need synthetic/custom avatar and own voice/LLM; legal/privacy/AUP review required |
| [Synthesia Interactive Avatar](https://docs.synthesia.io/reference/ia-operational-trust.md) | **$0.10/min**; paid plans 100 concurrent; LiveKit-only; no transcripts/recording; stock avatars unavailable | Integrated enterprise avatar but bust-only, no recording/event tools; legal-use terms and identity rights need review |
| [Tavus CVI](https://www.tavus.io/pricing) | Free 25 conversational minutes; Starter **$59/mo** + 100 min; overage **$0.37/min**; integrated conversational video pipeline | More complete pipeline but higher minimum spend; custom replica/identity rights and legal AUP need review |
| [D-ID API](https://www.d-id.com/pricing/api/) | Paid API plans from ~$14.40/mo annual; real-time streaming/agent avatars | Lower entry cost; capability/legal terms/real-time performance need verification |
| HeyGen API | Video avatar generation; public per-minute rates vary by engine (~$0.60–$7.20/min) | More video-generation oriented; real-time conversational capability/legal terms unverified |

None can preserve Nuance's exact Mira visual identity/voice without rights. Recommended contingency: pursue written Nuance commercial terms first (owner authorization to contact required); absent that, use **Simli** for real-time avatar with a synthetic/custom identity and own LLM/voice, or **Tavus** for a more integrated pipeline, after legal/privacy/AUP review. Do not contact/activate any vendor now.

## Implementation progress

- Provider-independent conversational orchestrator added with mocked provider (`conversationOrchestrator.ts`, `conversationProvider.ts`): explicit consent gates confirmed facts out of provider input; bounded history/question/facts/claims; provider draft validated; unsupported citations dropped; provider failure/timeout/empty draft → safe fallback; mock has no network. Tests **5/5**, typecheck PASS. Not yet wired to UI/API.
- E1-S3 stage 2 recovery backend independently PASS with limitations; C1 closed; OD-27 accepted. No provider activation or spend.

## Remaining hours

- Provider adapter to existing consent/context/RAG + UI integration/tests: **16–30h** (plus 6–10h independent verification).
- Avatar contingency integration after authorization: **24–40h** + vendor terms/privacy review; Nuance written-terms route unknown.
- E1-S3 remaining stages: **~70–110h** (backup/no-resurrection/ledger/key custody, UI/deadline sweep/encrypted identity, epoch/CAS, verification).

## Genuine owner approvals still required

1. Provider/account activation and exact spend authorization (the $5 ceiling alone does not authorize purchase).
2. Anthropic Console access/credit coverage or OpenAI account; confirm minimum deposit and no auto-reload.
3. Approval to contact Nuance for written commercial terms (explicitly forbidden now), or choose synthetic alternative avatar.
4. Legal/privacy review of any personalized document guidance under provider AUPs; keep Myra general-information only until qualified human/legal review exists.
