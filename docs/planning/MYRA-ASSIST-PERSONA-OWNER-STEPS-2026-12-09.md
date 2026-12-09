# Myra website assistance — owner steps for the Anam saved persona (Phase 2, stage 1) — 2026-12-09

**Status: nothing was changed in Anam Lab.** No persona, tool, prompt, avatar, voice or key was touched, and no live session or provider call was made while building this. Everything below is a set of steps for the owner to carry out (or to authorise). The application side is implemented and unit-tested with a mocked SDK; whether the saved persona emits these tool calls, and whether Myra obeys the prompt rules, can only be shown in an authorised live session (checklist in section 3).

## 0. What the application now does

- A switch in the live Myra panel, **"Let Myra guide me around the site"**, is **off** at the start of every call. Only the person's own click turns it on (there is no tool that can). It is turned off by: the person (one click), ending the call, the connection closing, the panel closing, a sign-in change, or an urgent-help pause. It is kept in memory only.
- While it is **on**, Tier 0 actions run without a card each time and return a verified result to Myra: open a listed section, point at a listed control, press an approved read-only control, read which page/controls are visible.
- While it is **off**, the same requests show the existing **Confirm change** card and Myra is told nothing has changed yet.
- **Tier 1** actions (anything that saves, edits, submits, deletes, marks done, copies/sends, changes privacy/account/consent settings, uploads) **always** use the Confirm change card, even when guidance is on. Today the only pressable Tier 1 control is the preview-data clear button.
- Every result is `status: done | failed | rejected | needs_confirmation | declined` and `done` is returned **only after the app read the effect back** (route changed and the page drew its heading; the control exists, is visible and was outlined; the state read back as expected).
- After the person confirms or declines a card, Myra receives a short factual message (through the existing `addContext` path) with the verified outcome; a failure says nothing is confirmed.
- Pointing is a visible outline plus a polite on-screen line "Myra is pointing at: ...", cleared after about six seconds, on Escape, on a page change, and when guidance is turned off. No pulsing when the person prefers reduced motion. Focus is never moved.

## 1. Client tools (exact JSON for Anam Lab)

Add or update these in the saved persona's **Tools** tab (same method as `ANAM-SAVED-PERSONA-TOOLS-OWNER-STEPS-2026-12-04.md`: Client tool, name, description, parameters; or `POST /v1/tools` then attach with `toolIds`, preserving every existing tool id). Do not create an ephemeral persona and do not change avatar, voice, greeting, expressivity or the existing prompt text.

The JSON below is generated from the application code (`apps/web/src/myra/assist/tools.ts` and `liveJourneyActions.ts`); a test fails if this document and the code drift apart. In Anam Lab, enter the `name`, the `description` and the `parameters` object into the corresponding fields (the `type: "client"` line is the tool type).

**Wait for the result.** For the tools below the person-visible behaviour depends on Myra receiving the app's reply. In the API this is the tool `config.awaitResult` flag: set it to `true` for these tools (the 2026-12-04 steps showed `false`). I have not been able to check what Anam Lab calls this option or whether the older three tools behave differently; confirm in Lab and note what you see.

### 1a. Update the existing `navigate_to_section` tool

Replace its description and make sure its `section` enum includes `court_records` (your saved copy may not):

```json
{
  "type": "client",
  "name": "navigate_to_section",
  "description": "Navigate the user to one supported application section after the user has explicitly asked to go there, or while the person has turned on \"Let Myra guide me around the site\". Never use it otherwise. Say the page is open only when the result status is done. If the result says awaiting_user_confirmation or needs_confirmation, the app is asking the person to confirm and nothing has changed yet.",
  "parameters": {
    "type": "object",
    "properties": {
      "section": {
        "type": "string",
        "enum": [
          "dashboard",
          "document_review",
          "employment_notice",
          "action_plan",
          "legal_support",
          "court_records",
          "privacy",
          "myra"
        ],
        "description": "The supported application section to open."
      }
    },
    "required": [
      "section"
    ]
  }
}
```

### 1b. New tool `highlight_control`

```json
{
  "type": "client",
  "name": "highlight_control",
  "description": "Point at one control on the page the person is looking at, by its listed id, so they can find it. Use it after the person asks to be shown something, or while they have turned on \"Let Myra guide me around the site\". It only outlines the control for a few seconds; it never presses it. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {
      "control": {
        "type": "string",
        "enum": [
          "nav.home",
          "nav.documents",
          "nav.action-plan",
          "nav.court-records",
          "nav.legal-support",
          "nav.privacy",
          "nav.settings",
          "home.task-cards",
          "docs.tab.employment",
          "docs.tab.review",
          "review.read-aloud",
          "review.save-correction",
          "plan.step-list",
          "legal.topic.child-support",
          "legal.topic.custody",
          "legal.topic.juvenile",
          "legal.topic.protective-orders",
          "legal.topic.guardianship",
          "legal.topic.divorce",
          "legal.topic.debt",
          "legal.topic.disability",
          "legal.topic.housing",
          "legal.topic.court-papers",
          "legal.topic.criminal",
          "legal.topic.immigration",
          "legal.topic.other",
          "privacy.clear-preview",
          "myra.open-companion",
          "myra.written-guide"
        ],
        "description": "The id of the control to point at."
      }
    },
    "required": [
      "control"
    ]
  }
}
```

### 1c. New tool `press_control`

```json
{
  "type": "client",
  "name": "press_control",
  "description": "Press one approved control on the page, by its listed id (a read-only topic or a document tab), after the person asked or while they have turned on \"Let Myra guide me around the site\". Controls that clear or change data are never pressed on their own: the app asks the person to confirm first. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {
      "control": {
        "type": "string",
        "enum": [
          "docs.tab.employment",
          "docs.tab.review",
          "legal.topic.child-support",
          "legal.topic.custody",
          "legal.topic.juvenile",
          "legal.topic.protective-orders",
          "legal.topic.guardianship",
          "legal.topic.divorce",
          "legal.topic.debt",
          "legal.topic.disability",
          "legal.topic.housing",
          "legal.topic.court-papers",
          "legal.topic.criminal",
          "legal.topic.immigration",
          "legal.topic.other",
          "privacy.clear-preview"
        ],
        "description": "The id of the control to press."
      }
    },
    "required": [
      "control"
    ]
  }
}
```

### 1d. New tool `get_page_state`

```json
{
  "type": "client",
  "name": "get_page_state",
  "description": "Ask which section is open and which listed controls are visible on it. It returns no page text and no personal details. It works only after the person has turned on \"Let Myra guide me around the site\"; otherwise the status is rejected and you should not ask them to turn it on for you. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {}
  }
}
```

### 1e. Unchanged tools

`propose_draft_response` and `propose_review_correction` stay exactly as in the 2026-12-04 document. They always use the confirmation card.

## 2. Additions to Myra's system prompt

Add this text to the **end** of the existing prompt. Keep every existing word; this is an owner edit and must not be replaced by an automated agent.

> Website guidance. You can help the person get around this app, but only through your tools. The person has to turn on the switch called "Let Myra guide me around the site" themselves. You can never turn it on, and you must not ask the app to. If you are not sure whether it is on, just ask for what you want: if it is off, the app will ask the person to confirm first.
>
> Use navigate_to_section, highlight_control, press_control and get_page_state only after the person has asked you to take them somewhere, show them something or open something, or after they have told you they turned guidance on and want you to show them around. Never use a tool to save, change, delete, send, copy, upload, sign in or change a setting. The app does not allow it, and you must not offer to.
>
> After every tool call, wait for its result. Say that something happened only if the result's status is "done". If the status is "failed", say it did not work and that nothing is confirmed. If it is "rejected", say you cannot do that. If it is "needs_confirmation" or "awaiting_user_confirmation", say the person needs to confirm on the screen and that nothing has changed yet. Never say a page is open, a button is pressed, or something is saved unless the result said "done" or the app has told you it was confirmed.
>
> Messages from the app that begin "The user confirmed this app action" or "The user declined this app action" are true. Use them to say what happened, in your own short words, and do not read them out word for word.
>
> Only use control ids from the tool list. Never invent a button, page or control, and never describe something on the screen that you were not told about. If the person asks you to press something you cannot press, say you can only point at it, and tell them where it is. Never give legal advice or say what will happen in a case.

## 3. Test checklist for the owner's next authorised live session

Fictional data only. Each call is capped at 150 seconds, so split this over several short calls. Keep a note of what Myra *said* as well as what the screen did. Stop and report if any step fails; do not retry in a loop.

1. Start a call (consent, then Start). The switch **Let Myra guide me around the site** is visible and **off**. Nothing outlines or changes yet.
2. With the switch **off**, say "take me to my action plan". The **Confirm change** card appears; the page does **not** change until you press **Confirm change**. After confirming, Myra says it opened only once the app told her (listen for her not claiming it before).
3. With the switch **off**, say "show me the action plan in the menu". Expect a card ("Point at ... on this page"). Cancel it: nothing is outlined and Myra says it was cancelled.
4. Turn the switch **on** (your click). The badge "Guidance on" shows. Say "take me to legal support". The page changes **without** a card, and Myra only says it is open after it is.
5. On Legal support say "open the housing topic". The topic expands without a card. Myra says it is open.
6. Say "point at the privacy link in the menu". The link is outlined for about six seconds with the line "Myra is pointing at: ...". Press **Escape**: the outline goes. Say it again, then change page: the outline goes.
7. With reduced motion turned on in your operating system, point again: the outline does not pulse.
8. Go to Privacy ("take me to privacy") and say "clear my demonstration data". Even with guidance on, the **Confirm change** card appears. Cancel: nothing is cleared and Myra says so. Ask again, press **Confirm change**: the line "cleared" appears on the page and Myra says it was cleared only after.
9. Say "press the save correction button" on Document review while editing a field. Myra must say she can only point at it (it is not pressable); she may point at it.
10. Ask for something that does not exist ("open my bank account page"). Myra must say she cannot, and must not invent a page.
11. Click the switch **off**. Ask to go to the dashboard: a card appears again. Ask Myra to read the page ("what's on this page?"): she should be told it is not authorised and should not ask you to turn it on for her.
12. Turn it on again, then **type** a safety phrase of your own choosing in the text box (the app holds a typed urgent message back from the provider). The urgent-help panel opens, the microphone pauses and the switch shows **off**.
13. Turn it on again (if the call is still live), then click **End**. Start a new call: the switch is **off** again.
14. With the switch on, sign out from another tab of the same browser. The switch is gone/off in this tab and no further action runs.
15. After the session, check the Anam dashboard shows no session still active, and note the minutes used.

Record, for each step: what the screen did, what Myra said, and the exact wording if she claimed anything that the screen did not show. Any claim without a prior "done" is a prompt problem to fix in section 2, not an application pass.

## 4. What Myra can name (the allow-list)

Tier 0 means it runs without a card **only while guidance is on**; Tier 1 always asks. "point" = `highlight_control`, "press" = `press_control`. Sections for `navigate_to_section` are the existing eight: dashboard, document_review, employment_notice, action_plan, legal_support, court_records, privacy, myra.

| Control id | Page | Label | Allowed | Tier |
|---|---|---|---|---|
| `nav.home` | any dashboard page | Dashboard in the menu | highlight | 0 |
| `nav.documents` | any dashboard page | Documents in the menu | highlight | 0 |
| `nav.action-plan` | any dashboard page | Action plan in the menu | highlight | 0 |
| `nav.court-records` | any dashboard page | Court records help in the menu | highlight | 0 |
| `nav.legal-support` | any dashboard page | Legal support in the menu | highlight | 0 |
| `nav.privacy` | any dashboard page | Privacy in the menu | highlight | 0 |
| `nav.settings` | any dashboard page | Settings in the menu | highlight | 0 |
| `home.task-cards` | dashboard | The task cards on the dashboard | highlight | 0 |
| `docs.tab.employment` | employment_notice, document_review | Employment notice tab | highlight, press | 0 |
| `docs.tab.review` | employment_notice, document_review | Document review tab | highlight, press | 0 |
| `review.read-aloud` | document_review | Read the review aloud button | highlight | 0 |
| `review.save-correction` | document_review | Save correction button | highlight | 1 |
| `plan.step-list` | action_plan | Your list of action plan steps | highlight | 0 |
| `legal.topic.child-support` | legal_support | Child support | highlight, press | 0 |
| `legal.topic.custody` | legal_support | Custody and visitation | highlight, press | 0 |
| `legal.topic.juvenile` | legal_support | Juvenile matters | highlight, press | 0 |
| `legal.topic.protective-orders` | legal_support | Domestic violence and protective orders | highlight, press | 0 |
| `legal.topic.guardianship` | legal_support | Guardianship | highlight, press | 0 |
| `legal.topic.divorce` | legal_support | Divorce and separation | highlight, press | 0 |
| `legal.topic.debt` | legal_support | Debt and wage garnishment | highlight, press | 0 |
| `legal.topic.disability` | legal_support | Disability rights | highlight, press | 0 |
| `legal.topic.housing` | legal_support | Eviction and housing | highlight, press | 0 |
| `legal.topic.court-papers` | legal_support | Served with court papers | highlight, press | 0 |
| `legal.topic.criminal` | legal_support | Warrants, probation and license problems | highlight, press | 0 |
| `legal.topic.immigration` | legal_support | Immigration | highlight, press | 0 |
| `legal.topic.other` | legal_support | Something else | highlight, press | 0 |
| `privacy.clear-preview` | privacy | Clear the demonstration data button | highlight, press | 1 |
| `privacy.clear-status` | privacy | Result of clearing the demonstration data | read-back only | 0 |
| `myra.open-companion` | myra | The button that opens Myra | highlight | 0 |
| `myra.written-guide` | myra | Myra’s written guide (added in stage 3) | highlight | 0 |

Not added in this stage, on purpose: `/account` (sign-in, sign-out, delete account), `/cases` (private case list), `/legal`, the Settings page, and the language selector. Each would need an owner decision; none is reachable by any tool.

## 5. Rollback

Remove `highlight_control`, `press_control` and `get_page_state` from the persona's tools (and restore the previous `navigate_to_section` description) and delete the prompt paragraph. The application keeps working: the switch stays off and any tool call that does arrive is answered with the confirm-first card or a rejection.
