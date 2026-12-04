# Live Myra guided actions — implementation and provider-configuration blocker (2026-12-04)

## Implemented

UI commit `4e3a61a` adds a controlled bridge for Myra-initiated actions:

- **Allowlisted navigation** — only `dashboard`, `document_review`, `employment_notice`, `action_plan`, `legal_support`, `privacy` and `myra` map to fixed same-origin paths. Unknown sections are rejected.
- **One supported form field** — the editable `draft_response` textarea in the employment journey. Myra can propose text; the field is only populated after explicit user confirmation, approval remains unchecked, and copying still requires the user’s existing review checkbox.
- **No silent action** — a live tool call queues a confirmation panel showing the requested navigation or proposed text. Nothing changes until the user chooses **Confirm change**. Cancel sends context back to Myra that the user declined.
- **Generation/session safeguards** — handlers are unregistered on stop, connection close, sign-in/session change and unmount; stale tool callbacks cannot mutate a later session or page.
- **No credentials or secrets** — no password field is exposed to Myra, and the draft field is the only allowlisted form target.
- Unit coverage includes allowlisted/unknown sections, tool definitions, dispatch semantics, confirmation/cancel, unsupported sections, draft proposal preview and confirmed draft population.
- Browser/unit tests do not start a live provider session; they use the mocked SDK client.

## Blocker to a complete live voice-guided journey

The owner-approved **saved persona** session-token path accepts only the saved `personaId` (plus pronunciation options). Anam’s inline client-tool configuration is accepted only in an **ephemeral personaConfig**, which requires name/avatar/voice/LLM/prompt and does **not** preserve the saved persona ID. Replacing the saved persona with an ephemeral configuration would violate the master directive’s exact-persona/no-stock-substitution requirement and could alter the owner-approved prompt, Dana voice and expressivity.

The saved persona has not been verified to include the client tools; the current API key returned 403 on persona reads, and no owner authorization exists to modify the Anam persona or create a parallel ephemeral persona.

Therefore:

- The handler/confirmation/field code is implemented and unit-verified, but **a live end-to-end guided journey cannot be claimed or independently verified yet**.
- No live session or provider minutes were spent this round.
- If the owner adds the two client tools below to the saved persona in Anam Lab (or explicitly authorizes an ephemeral guided persona), the remaining verification is expected to be approximately **1–2 hours of authorized live testing**, not further application development.

## Exact client tools the saved persona needs

The app registers handlers by exact name. Tool definitions are exported from `apps/web/src/myra/liveJourneyActions.ts` as `liveJourneyTools()`:

```json
[
  {
    "type": "client",
    "name": "navigate_to_section",
    "description": "Navigate the user to one supported application section after the user has explicitly asked to go there. Never use it without a user request. The app will ask the user to confirm before changing pages.",
    "parameters": {
      "type": "object",
      "properties": {
        "section": {
          "type": "string",
          "enum": ["dashboard", "document_review", "employment_notice", "action_plan", "legal_support", "privacy", "myra"]
        }
      },
      "required": ["section"]
    }
  },
  {
    "type": "client",
    "name": "propose_draft_response",
    "description": "Propose text for the supported draft-response field after the user has described what they want to say. The app will read the proposal back and ask the user to confirm or cancel before filling the field. Never include passwords, government identifiers or information the user has not provided.",
    "parameters": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "description": "Plain text to propose for the draft response. It must be based only on information the user supplied.",
          "maxLength": 4000
        }
      },
      "required": ["text"]
    }
  }
]
```

The persona prompt should also state, in spoken-word style: use `navigate_to_section` only after a user request; use `propose_draft_response` only after the user provides the content; always ask for verbal confirmation and accept corrections; never invent facts, deadlines, eligibility or legal conclusions. The browser confirmation remains mandatory even if the model asks for verbal confirmation.

## Verification boundary

- Application unit tests can verify the bridge, allowlist, confirmation and field behavior with a mocked SDK.
- They cannot prove that the Anam saved persona emits these tool calls or that Dana’s voice/prompt/expressivity meet owner acceptance.
- A live journey must not be reported as complete until an authorized live session demonstrates the exact expected tool names, confirmation flow, navigation and field population with the owner-approved persona.

No security, privacy, synthetic-only or spending restriction is bypassed by this implementation.

## Correction checkpoint — 2026-12-04

- Traceable correction commit `4d84279` after independent review of `4e3a61a`:
  - restored user-facing UTF-8 punctuation in the employment journey and added exact-text regression tests;
  - added tests for tool-handler cleanup, late tool calls, blank/oversized draft rejection and pending-action replacement refusal;
  - added a pending-action ref guard so a second tool call cannot replace a proposal already on screen.
- Builder: affected live action/employment/dashboard tests pass; Codex verified 91 affected tests, typecheck, build and publication at `4d84279`; Claude review of this correction is pending the focused unit task.
- Browser verification in the BGLAD Codex sandbox is blocked at Chromium launch (all 15 focused specs hit setup failures). A direct run from the same verifier worktree passed **2/2 landing** specs with an explicit `PLAYWRIGHT_BROWSERS_PATH`, proving the browser installation exists but the sandbox policy blocks independent launch. No test was weakened. This remains a verifier-environment blocker, not an application claim.

## Assisted-entry and verbal-safety expansion — 2026-12-04

- Added a third allowlisted client tool, `propose_review_correction`, limited to organization name, case/reference number and court name. It previews a proposal and opens only that editable field prefilled; the user must still choose Save correction. It never writes a review value automatically.
- Added safe spoken-response handling: a spoken confirmation only highlights the pending action and still requires the visible Confirm change control; spoken cancellation/correction dismisses the proposal without applying it and tells Myra. Processing tracks message identity/content revisions independently of the 30-caption display window and handles every new caption in order, so a later cancellation cannot be lost or overridden by ambiguity.
- Exact owner steps for adding all three client tools to the saved persona are in `docs/planning/ANAM-SAVED-PERSONA-TOOLS-OWNER-STEPS-2026-12-04.md`; no ephemeral persona is authorized.
- Independent **Codex PASS + Claude PASS at `8608d8f`** for the caption/verbal/review-prefill corrections.
- Builder visual CSS applied the navy/gold/cream palette to account, cases and legal pages as presentation-only changes; independent browser execution remains blocked by verifier browser launch policy.
- Live end-to-end journey remains unverified until the saved persona tools are added. No provider session was started.
