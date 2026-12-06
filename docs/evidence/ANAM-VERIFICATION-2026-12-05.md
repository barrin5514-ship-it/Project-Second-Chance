# Anam verification attempt — 2026-12-05

## Authorization and handling

The owner authorized reuse of the existing Anam API key held in the ignored `.env` of the original Documents clone.
The key was read **programmatically only**: a probe process parsed that file, used the value in an Authorization
header, and printed nothing but status codes, booleans and the decoded persona id. The key was never printed, logged,
committed, placed in browser code, or copied into the integration repository. No `.env` was created in the integration
worktree.

For an application run, the server already supports a single-source configuration without copying the secret:

```
$env:ANAM_ENV_PATH="$env:USERPROFILE\Documents\ChatGPT\Next Chapter Project\ProjectSecondChance\.env"
npm run dev
```

`readAnamApiKey` reads only `ANAM_API_KEY` from that file (or the process environment). The value never leaves the
server.

## Free-tier confirmation — could not be confirmed

The published Anam Free plan is 30 included minutes per month, one simultaneous session, a 3-minute maximum
conversation and no extra-minute purchase on Free. That fits the authorized single session.

However, **Anam exposes no account/usage API** from this account. Four read-only probes returned 404:

| Read-only probe | Result |
| --- | --- |
| `GET /v1/me` | 404 |
| `GET /v1/usage` | 404 |
| `GET /v1/account` | 404 |
| `GET /v1/account/usage` | 404 |

Remaining allowance can only be read from the provider dashboard, which is not accessible from this environment.
**Per the owner's explicit stop condition ("Stop if free-tier availability cannot be confirmed"), no live session was
started.** Session minutes consumed: **0**. Spend: **$0**. The single authorized session remains unused.

## What was verified without a session

A session-token mint is not a conversation: Anam bills from conversation start, so this consumed no minutes.

| Check | Result |
| --- | --- |
| `POST https://api.anam.ai/v1/auth/session-token` | **HTTP 200**, token issued |
| Saved persona id in the minted JWT | `e2e06a71-3bef-40c6-abe3-629c212c01e8` — exact match |
| Stock avatar/voice overrides in the request | none; request carried only `personaConfig.personaId` |
| Key validity | confirmed by the successful mint |

## Still unverified

- **Mia avatar and Dana voice.** These are provider-side persona properties. They cannot be observed without a live
  conversation, and the owner's hands-on confirmation remains required.
- **All three Client Tools** (`navigate_to_section`, `propose_draft_response`, `propose_review_correction`). Their
  client handlers and consent/confirmation gating are covered by unit and browser tests, but provider-triggered
  invocation requires a real spoken conversation.
- **Conversational continuity and sitewide guidance in a real session**, and microphone/caption behaviour.

## To complete the live verification

1. Confirm on the Anam dashboard that the Free plan still has at least 3 minutes remaining this month.
2. Start the app with `ANAM_ENV_PATH` pointing at the owner's key file (above), open `http://127.0.0.1:5173/myra`,
   accept the consent gate, start the session, and end it within 3 minutes.
3. Observe: Mia on video, Dana's voice, the persona introduction, navigation to a named page, one draft-response
   tool and one review-correction tool with their confirmation prompts, captions, and that minimising/navigating does
   not restart the session.

Any requirement that cannot be shown inside one three-minute session must be reported, not inferred.
