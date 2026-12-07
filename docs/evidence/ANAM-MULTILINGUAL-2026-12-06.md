# Anam multilingual investigation — 2026-12-06

Owner decision OD-1 authorizes investigating and implementing Anam's native multilingual capability while preserving the
Mia avatar, Dana voice and existing persona "wherever technically possible". This records what was verified, what is
blocked, and the implementation plan.

## What the provider documents say

- Spoken output language is determined by the **persona's voice**; transcription language is controlled separately by
  `languageCode` / `voiceDetectionOptions.sttLanguages` ([multilingual support](https://anam.ai/docs/personas/voices/multilingual),
  [voice detection](https://anam.ai/docs/personas/session/voice-detection)).
- A Spanish experience therefore requires **a voice that speaks Spanish** plus the matching transcription language and
  prompt. Interface translation alone cannot make Myra speak Spanish.

## What was verified in this workspace

- Read-only provider calls were attempted with the existing server key (no session, no token mint, no spend).
- `GET https://api.anam.ai/v1/personas/{persona}` → **403**: "This API key does not have read access to personas."
- `GET https://api.anam.ai/v1/voices` → **403**: "This API key does not have read access to voices."
- The repository records the configured Dana voice ID (`df2aec93-4b4e-41f2-8d02-b2d615ce184a`) but no language list.
- The application already states in code that the live persona speaks English only, and the UI shows an honest
  English-voice note in Spanish.

## Status: BLOCKED on owner/provider configuration

Dana's Spanish compatibility **cannot be verified or changed with the current key scopes**, and no Spanish voice ID can
be listed. Browser speech is explicitly excluded by OD-1, so there is no honest workaround.

### Exact remediation (one of)

1. **Grant the existing key persona/voice read+write** in the Anam Lab (API Keys), then DeepSeek can read Dana's
   languages, choose a Spanish voice if Dana lacks Spanish, and configure the saved persona; or
2. **Owner selects/attaches a Spanish-capable voice** to the saved persona in the Anam Lab and provides its ID, keeping
   the Mia avatar and persona; or
3. Provide a second saved persona that is identical except for a Spanish voice, and let the app select it per language.

Any option still needs the owner's free-tier allowance confirmation before a live verification session; configuration
changes themselves incur no session minutes.

## Implementation plan once unblocked (already scoped, not yet coded)

- Server: language-aware token mint — when the selected UI language is `es`, override `personaConfig.voiceId` with the
  approved Spanish voice, set `languageCode: 'es'`, `voiceDetectionOptions.sttLanguages: ['es']`, and a Spanish system
  prompt; keep `maxSessionLengthSeconds`, consent, one-session and no-retention controls unchanged.
- Client: pass the selected language with the bootstrap/token request; caption and transcript labels follow the session
  language; keep the manual language selector authoritative over detection.
- Tests: unit tests for the request body per language (no provider call), consent still required, no duplicate mints;
  Codex verifies the Spanish audio only when a live session is authorized.
- Until then: the Spanish UI keeps its explicit note that the live voice speaks English. No claim of Spanish speech.

## Explicitly not done

No persona replacement, no voice change, no session start, no paid usage, no browser-TTS substitution, no claim that
Spanish speech works.
