# Adding the controlled tools to the saved Anam persona â€” owner steps

**Status:** application handlers are implemented and independently verified at UI `4d84279`; the saved persona has **not** been changed. These steps are required before a live Myra-guided journey can be demonstrated. No live session or provider spend should be used for setup.

## Supported method (confirmed from Anam's current API schema)

- The session-token **saved-persona** path accepts only `personaId` (plus pronunciation options). It does **not** accept inline tools.
- Saved personas can have tools attached via the persona update API's `toolIds` field. That field **replaces the complete tool association list**, so all existing tool IDs must be preserved.
- Client tools can be created with `POST /v1/tools` (`type: "CLIENT"`, `config.parameters` JSON Schema).
- Recommended: use the Anam Lab person editor so avatar, voice and system prompt are not accidentally changed. The API route is the fallback for an owner/API key with persona and tools write permission.
- **Do not** create an ephemeral persona or send a custom persona config for the live journey. That would not preserve the owner-approved saved persona ID, Mia avatar, Dana voice or approved prompt.

## Before editing â€” capture the approved configuration

In Anam Lab, open the saved persona `e2e06a71-3bef-40c6-abe3-629c212c01e8` and record/screenshot:

- display name (owner-facing Lab name has appeared as **Mia**),
- avatar **Mia** / avatar ID `e9d42cb2-cfb1-479e-ada5-2b45150d024e`,
- voice **Dana**,
- current system prompt,
- director notes/expressivity,
- existing tools, knowledge and greeting.

Do not change any of those fields.

## Method A â€” Anam Lab (recommended)

1. Sign in at `https://lab.anam.ai` with the owner Anam account.
2. Open **Build** (or **Personas**) and select the saved persona above.
3. Open the **Tools** tab.
4. Choose **Add tool** â†’ **Client tool**.
5. Create tool 1 exactly:
   - Name: `navigate_to_section`
   - Description: `Navigate the user to one supported application section after the user has explicitly asked to go there. Never use it without a user request. The app will ask the user to confirm before changing pages.`
   - Parameters JSON Schema:
     ```json
     {
       "type": "object",
       "properties": {
         "section": {
           "type": "string",
           "enum": ["dashboard", "document_review", "employment_notice", "action_plan", "legal_support", "privacy", "myra"],
           "description": "The supported application section to open."
         }
       },
       "required": ["section"]
     }
     ```
   - Save the tool.
6. Add tool 2 exactly:
   - Name: `propose_draft_response`
   - Description: `Propose text for the supported draft-response field after the user has described what they want to say. The app will read the proposal back and ask the user to confirm or cancel before filling the field. Never include passwords, government identifiers or information the user has not provided.`
   - Parameters JSON Schema:
     ```json
     {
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
     ```
   - Save the tool.
7. Add tool 3 (new assisted document-review entry):
   - Name: `propose_review_correction`
   - Description: `Propose a corrected value for one supported document-review field after the user has told you what the document says. Only use it for the organization name, case or reference number, or court name. The app will ask the user to confirm, open the editable field with the proposed text, and require the user to save the correction. Never use it for extracted legal conclusions, eligibility or deadlines.`
   - Parameters JSON Schema:
     ```json
     {
       "type": "object",
       "properties": {
         "field": {
           "type": "string",
           "enum": ["organization-name", "case-number", "court-name"],
           "description": "The supported review field to prefill."
         },
         "text": {
           "type": "string",
           "maxLength": 2000,
           "description": "Plain text the user provided for this field."
         }
       },
       "required": ["field", "text"]
     }
     ```
   - Save the tool.
8. Save/Publish the persona. Confirm avatar Mia, voice Dana, system prompt and expressivity are unchanged.
9. Do not start a live session yet. Mint a session token through the app's normal server endpoint and decode the JWT payload locally only to confirm the `personaId` claim is still `e2e06a71-3bef-40c6-abe3-629c212c01e8`; do not print the token or key.

### Optional prompt addition

If the saved prompt does not already tell Myra when to use these tools, add only a concise spoken-style instruction in the persona prompt (preserve all existing prompt text):

> Use navigate_to_section only after the user asks to go somewhere in the app. Use propose_draft_response only when the user has supplied the content and wants help drafting. Before either action, ask the user to confirm verbally. The application will still ask them to review and confirm. If the user says no, cancel or asks for a correction, do not perform the action.

This is an owner edit; do not let an automated agent replace the prompt.

## Method B â€” API (only with owner-authorized persona/tools write access)

Use the owner's server-side API key; never paste it into browser code, chat or logs.

1. Read the persona and capture `updatedAt` plus every existing tool association:
   ```http
   GET https://api.anam.ai/v1/personas/e2e06a71-3bef-40c6-abe3-629c212c01e8
   Authorization: Bearer <owner-api-key>
   ```
   If this returns 403/404, stop: the key lacks permission. Use Method A.
2. Create the three tools:
   ```http
   POST https://api.anam.ai/v1/tools
   Authorization: Bearer <owner-api-key>
   Content-Type: application/json

   {
     "name": "navigate_to_section",
     "description": "<same description above>",
     "type": "CLIENT",
     "config": {
       "parameters": { "<same schema above>" },
       "awaitResult": false
     }
   }
   ```
   Repeat for `propose_draft_response` and `propose_review_correction`. Capture the returned tool `id` values.
3. Attach all tools while preserving every existing association:
   ```http
   PUT https://api.anam.ai/v1/personas/e2e06a71-3bef-40c6-abe3-629c212c01e8
   Authorization: Bearer <owner-api-key>
   Content-Type: application/json

   {
     "toolIds": ["<every existing tool id>", "<navigate tool id>", "<draft tool id>", "<review-correction tool id>"],
     "expectedUpdatedAt": "<updatedAt from step 1>"
   }
   ```
   The update body intentionally contains only `toolIds` and `expectedUpdatedAt`; do **not** send avatar, voice, prompt or expressivity. If the API rejects the update, stop and use Method A; do not replace the persona.
4. Re-read the persona and confirm:
   - avatar ID still `e9d42cb2-cfb1-479e-ada5-2b45150d024e`,
   - voice still Dana,
   - system prompt/expressivity unchanged,
   - both client tools present and existing tools still present.

## Verification after owner changes

1. Mint a token through the app's existing server route; confirm saved-persona mode and exact `personaId` claim (do not print the token).
2. Start one authorized live session with consent:
   - Say â€œtake me to document review.â€ Myra should ask to navigate; the app shows **Myra is asking to make a change** with Confirm change/Cancel. No navigation occurs until Confirm.
   - Say â€œno, cancel.â€ Nothing changes; the app tells Myra the action was declined.
   - In Document review, ask Myra to correct the organization name. Confirm the proposal; the editable field should open prefilled, and no correction is saved until you choose Save correction.
   - Say â€œyes, go ahead.â€ The app should highlight the confirmation but still require the visible **Confirm change** control; a spoken confirmation must not auto-execute.
   - On the employment summary, ask Myra to help with the draft; a proposal should preview in the confirmation panel and only fill the field after Confirm. The approval checkbox remains unchecked and Copy remains disabled.
3. End the session; confirm no provider retry or extra session was started.

## Blocker status

Until the owner completes Method A or B, the live journey cannot be verified end-to-end. Application-side handlers, allowlisting, confirmation, cancellation/correction and draft population are already implemented and unit-verified. Expected owner setup time is **15â€“25 minutes** for the three tools; expected live verification after that is **1â€“2 hours**.
