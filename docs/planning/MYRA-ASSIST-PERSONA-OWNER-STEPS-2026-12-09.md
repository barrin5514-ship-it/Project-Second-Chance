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

Fictional data only. Each call is capped at 270 seconds (4:30, warning at 4:00), so split this over a few calls. Keep a note of what Myra *said* as well as what the screen did. Stop and report if any step fails; do not retry in a loop.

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

## 6. Stage 3 — interactive website tour (2026-12-09, append-only)

This section was added on 2026-12-09 for stage 3. Sections 0 to 5 above are unchanged except that one control id, `myra.written-guide`, was added to the `highlight_control` list and the table in section 4 so the tour can point at Myra's written guide. If you already pasted the stage 1 `highlight_control` JSON into Anam Lab, **replace it with the current text in section 1b**.

### 6.1 What it does

- Myra can walk a person through the site: **Start tour** (eight stops) or **Guided demo** (seven stops, about four minutes, for the presentation). Each stop opens a section, outlines one control, and shows the stop's text in the page. The app checks the route, the heading and the outlined control **before** it says the stop is shown and **before** it tells Myra anything.
- Tour wording comes only from text already on the site. Nothing is invented.
- Controls on screen (and spoken): Start tour, Guided demo, Back, Pause or Resume, Next (or Finish), Stop, and **Escape**. Progress is announced politely ("Tour stop 3 of 8: ..."). The outline stands still when reduced motion is on. The tour never moves keyboard focus by itself.
- It only starts after the person turns on **Let Myra guide me around the site** (or, in the written guide, **Let the guide show me around**) and presses a start button, or asks for it. Turning guidance off, Stop, Escape, ending the call, signing out, urgent help (typed or spoken) and leaving the page all end the tour at once and clear its state. Nothing is saved anywhere.
- A stop that cannot be verified ends the whole tour and says so ("The tour has stopped at stop N of M; no later stop was shown."). Myra is told, and must not describe it as shown.
- **Myra's written guide** (no video, no microphone, no provider, no network) can do the same through the same checked route. Typing or pressing **Show me around**, **Take me to Legal Help** or **Guided demo** works with the switch on; with it off, the page asks first and the tour will not start. This is also the presentation fallback if the live call cannot be used.

### 6.2 The stops

**Start tour** (`site_tour`): the person presses Next for every stop (no automatic advance).

| # | Stop id | Section | Control outlined | Title (English) | Seconds |
|---|---|---|---|---|---|
| 1 | `dashboard` | `dashboard` | `home.task-cards` | Welcome | 30 |
| 2 | `document_review` | `document_review` | `docs.tab.review` | Document review | 30 |
| 3 | `employment_notice` | `employment_notice` | `docs.tab.employment` | Employment notice walkthrough | 30 |
| 4 | `action_plan` | `action_plan` | `plan.step-list` | Your action plan | 30 |
| 5 | `legal_support` | `legal_support` | `nav.legal-support` | Legal Support Center | 30 |
| 6 | `court_records` | `court_records` | `nav.court-records` | Finding court records | 30 |
| 7 | `privacy` | `privacy` | `nav.privacy` | Privacy and your data | 30 |
| 8 | `myra` | `myra` | `myra.written-guide` | Myra, your guide | 30 |

**Guided demo** (`guided_demo`): moves on by itself at each stop's seconds (Next, Back, Pause and Stop still work). 240 seconds in all (4 minutes). "Document assistance" is the review and employment stops (90 seconds).

| # | Stop id | Section | Control outlined | Title (English) | Seconds |
|---|---|---|---|---|---|
| 1 | `demo.intro` | (stays on the current page) | none | Myra | 20 |
| 2 | `demo.dashboard` | `dashboard` | `home.task-cards` | Welcome | 30 |
| 3 | `demo.review` | `document_review` | `docs.tab.review` | Document review | 30 |
| 4 | `demo.employment` | `employment_notice` | `docs.tab.employment` | Employment notice walkthrough | 60 |
| 5 | `demo.plan` | `action_plan` | `plan.step-list` | Your action plan | 45 |
| 6 | `demo.legal` | `legal_support` | `nav.legal-support` | Legal Support Center | 30 |
| 7 | `demo.wrap` | (stays on the current page) | none | What to know | 25 |

### 6.3 Four client tools to add in Anam Lab (exact JSON)

Add these four **in addition to** the tools in section 1. Paste each block exactly. Each description carries its Spanish sentence after "En español:".

**6.3a start_tour**

```json
{
  "type": "client",
  "name": "start_tour",
  "description": "Start a guided tour of this website for the person, only after they have asked to be shown around and have turned on \"Let Myra guide me around the site\". Use \"site_tour\" for a walk through every section, or \"guided_demo\" for the short presentation demo (about four minutes, fictional data only). The app opens each stop and checks it before it says so. Narrate only the stop named in the reply, in your own short words, using its narration text; never describe a stop that has not been confirmed. The reply has a status. Say a stop is showing only when the status is done and the reply names that stop; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed. The tour ends by itself if anything cannot be confirmed. En español: Inicie el recorrido guiado solo si la persona pidió que se lo muestren y activó \"Dejar que Myra me guíe por el sitio\". Cuente solo la parada que indique la respuesta.",
  "parameters": {
    "type": "object",
    "properties": {
      "tour": {
        "type": "string",
        "enum": [
          "site_tour",
          "guided_demo"
        ],
        "description": "site_tour is the walk through every section. guided_demo is the short presentation demo."
      }
    },
    "required": [
      "tour"
    ]
  }
}
```

**6.3b tour_next**

```json
{
  "type": "client",
  "name": "tour_next",
  "description": "Move the running tour to its next stop, after the person says next, asks to continue or is ready for more. The app opens the next stop and checks it before it says so. Narrate only the stop named in the reply. The reply has a status. Say a stop is showing only when the status is done and the reply names that stop; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed. The tour ends by itself if anything cannot be confirmed. En español: Pase a la siguiente parada del recorrido cuando la persona lo pida.",
  "parameters": {
    "type": "object",
    "properties": {}
  }
}
```

**6.3c tour_stop**

```json
{
  "type": "client",
  "name": "tour_stop",
  "description": "End the running tour right away. Use it whenever the person asks to stop, pause the tour or leave it, in any words. Nothing on any page is changed. The reply has a status. Say a stop is showing only when the status is done and the reply names that stop; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed. The tour ends by itself if anything cannot be confirmed. En español: Termine el recorrido de inmediato cuando la persona pida detenerlo.",
  "parameters": {
    "type": "object",
    "properties": {}
  }
}
```

**6.3d tour_status**

```json
{
  "type": "client",
  "name": "tour_status",
  "description": "Ask whether a tour is running and which stop is open. It returns no page text and no personal details. The reply has a status. Say a stop is showing only when the status is done and the reply names that stop; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed. The tour ends by itself if anything cannot be confirmed. En español: Pregunte si hay un recorrido en curso y qué parada está abierta.",
  "parameters": {
    "type": "object",
    "properties": {}
  }
}
```

`start_tour` takes a `tour` of `site_tour` or `guided_demo` (the only two tours that exist). `tour_next`, `tour_stop` and `tour_status` take no parameters. Every result is JSON with a `status` of `done`, `failed`, `rejected`, `needs_confirmation` or `declined`, a plain `detail`, and what the app verified. Nothing in a result is a save, a send or a change to any page.

### 6.4 Additions to Myra's system prompt (append after section 2's text)

> Website tour. If the person asks to be shown around, or asks for the demo, and they have turned on the switch, use start_tour with the tour they asked for ("site_tour" for the walk through the sections, "guided_demo" for the short demo). Use tour_next only when they say next or ask to continue, tour_stop when they ask to stop or pause in any words, and tour_status if you are unsure where the tour is. Never start a tour the person did not ask for and never ask the app to turn the switch on for them.
>
> Messages from the app that begin "Tour stop" are true: that stop is open and the app verified it. Say, in your own short words and in the person's language, what that stop is for, using only the text in the message. Do not describe other parts of the screen, later stops, or anything you were not told. If the message says the tour stopped or finished, say so and describe no more stops. If a tour result says "failed", say the tour stopped and that nothing after that point was shown. A tour never saves, changes, sends or deletes anything, and you must not say it does. Never give legal advice or say what will happen in a case.

### 6.5 Test checklist for the owner's next authorised live session

Fictional data only. A call is capped at 270 seconds (4:30; warning at 4:00) (and ends after 60 seconds with no talking or typing), so a 240-second demo is tight in one call: use the written guide as the dependable full demo and use the live call as the headline part. Stop and report if any step fails; do not retry in a loop.

1. Start a call. The switch is **off**. Say "show me around": no tour starts; Myra says guidance must be on. Turn it **on** yourself.
2. Say "show me around". The Start tour area shows "Tour stop 1 of 8: Welcome", the cards are outlined, and Myra narrates only that stop. She must not describe later pages.
3. Press **Next** (button), then say "next". Each stop opens the right page, outlines its control and Myra narrates that stop only. Press **Back** once: it goes back one stop.
4. Press **Pause**: the progress line says paused. Press **Resume**.
5. Say "stop the tour" in your own words. The tour ends, the outline clears and Myra says it stopped and describes no more stops.
6. Start it again, then press **Escape**: the tour ends. Start it again and turn the switch **off**: the tour ends at once.
7. Say "start the guided demo". Stop 1 of 7 shows. It should move on by itself at about 20 seconds. If the call cap (270 seconds) or quiet timer ends the call part-way through, that is the known limit, not a failure. The tour must end with the call and show no tour state in the next call.
8. In a new call, start a tour then **type** a safety phrase of your own choosing: urgent help opens, the microphone pauses, the tour ends and the switch shows **off**.
9. With reduced motion on in your operating system, start a tour: the outline does not pulse.
10. In the written guide (no call at all): turn on **Let the guide show me around**, press **Show me around** and **Next** twice, then press **Guided demo** and watch the first three stops. Turn off Wi-Fi first if you like: it must work with no network. Typed "take me to legal help" opens Legal Support with no card when the switch is on, and shows a card first when it is off.
11. In the written guide, press **Read aloud**: it reads in the browser's own voice and is labelled "Local browser read-aloud, not Myra".
12. After the session, check the Anam dashboard shows no session still active, and note the minutes used.

Record what the screen did and what Myra said at each step. Any claim from Myra about a stop that the screen did not show is a prompt problem to fix in 6.4, not an application pass.

### 6.6 Known limits

- A live call is capped at 270 seconds and ends after 60 seconds of silence, so a four-minute demo has little spare time inside one call. The written guide has no such cap and is the dependable fallback.
- The tour reads and outlines; it cannot press, save or edit. Document assistance in the demo is the existing review and employment pages and their tabs; it does not open a stage-2 flow.
- Pressing Escape while focus is elsewhere inside Myra's panel may also minimise the panel.
- Nothing about a tour is kept: reloading the page ends it.

### 6.7 Rollback

Remove `start_tour`, `tour_next`, `tour_stop` and `tour_status` from the persona's tools and delete the 6.4 paragraphs. The app keeps working: the written guide's tour needs no persona change, and a tool call that still arrives is answered by the app.

---

# Stage 2 addendum (2026-12-09): document types, form edits, walkthroughs

**Status: nothing was changed in Anam Lab.** The sections above are the stage 1 text and stay as written. This addendum is appended; where it repeats a tool, the JSON here is the current one from the code (a test fails if it drifts) and supersedes the stage 1 copy. No live session or provider call was made while building stage 2.

## S2-0. What the application now does (in addition)

- **Document types.** `select_document_type` opens one of the three fictional sample documents at the start of Document assistance: a court hearing notice, an employment notice, or a reentry appointment notice. These are the samples the app already offers (court/reentry need a signed-in demonstration account; signed out, only the employment sample exists). Tier 0 while guidance is on (otherwise a card). The app reads back that the walkthrough moved past its start with that sample open. It cannot upload a document or read what is in one.
- **More buttons.** Myra can press Continue and Back in the document steps, and open the editor for the organization name, case/reference number or court name (all tier 0, read back from the page).
- **Filling a field.** `propose_field_value` puts the exact words on the Confirm change card and outlines the field. Only the person's Confirm writes them into the box, and the result says plainly that they are **not saved**. Fields: the three review details above, and an addition to the response draft. Dates, deadlines and legal conclusions are not fields.
- **Saving.** `save_field_value` is a separate step with its own card showing the words the app read from the box. Only Confirm saves. The result is `done` only after the app read the saved value back. The response draft has no Myra save: the page saves it itself, and the fill result reports the page's own save status.
- **Walkthroughs.** `workflow_start`, `workflow_next`, `workflow_status`, `workflow_stop` run `court_notice_walkthrough`, `employment_notice_walkthrough` or `reentry_resources_walkthrough`. Each step is verified before the next; Myra can never move past a pause (the person presses Next step, or confirms a card). A visible Stop button and Escape stop it, and it is cleared by switching guidance off, urgent help, ending the call, sign-in change or closing the panel. Progress is announced in a polite live region.
- **Page awareness.** While guidance is on, after each page or step change the app tells Myra (`addContext`) the verified section and the ids of the approved controls available there. It contains no page text and no personal data.
- A declined card is reported to Myra as `status: declined`.

## S2-1. Document type mapping found in the app

| Owner's category | What exists | Mapped to |
|---|---|---|
| Court hearing notices | Sample kind `court-notice`, "Court Hearing Notice (Fictional)" | `court_hearing_notice` |
| Employment notices | Sample kind `employment-notice` (and the on-page sample when signed out) | `employment_notice` |
| Reentry documents | Sample kind `appointment-notice`, "Reentry Appointment Notice (Fictional)". No other reentry document type, form or workflow exists; the home gallery's "Alex, reentry assistance" case is a static fixture, and Legal Support has no reentry topic | `reentry_document` (the appointment notice only) |

## S2-2. Client tools (exact JSON, current)

Replace the two stage 1 tools below (their id lists grew), then add the seven new ones. Keep `awaitResult` true for all of them.

### S2-2a. `highlight_control` (replaces 1b)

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
          "myra.written-guide",
          "docs.type.employment-notice",
          "docs.type.court-notice",
          "docs.type.appointment-notice",
          "journey.next",
          "journey.back",
          "review.edit.organization-name",
          "review.edit.case-number",
          "review.edit.court-name"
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

### S2-2b. `press_control` (replaces 1c)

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
          "privacy.clear-preview",
          "journey.next",
          "journey.back",
          "review.edit.organization-name",
          "review.edit.case-number",
          "review.edit.court-name"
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

### S2-2c. New tool `select_document_type`

```json
{
  "type": "client",
  "name": "select_document_type",
  "description": "Open one of the made-up sample documents on the Document assistance page, by type: a court hearing notice, an employment notice or a reentry appointment notice. Use it only after the person asked to look at that kind of document, or while they have turned on \"Let Myra guide me around the site\". It works only at the start of Document assistance. It opens a fictional sample; it can never upload a document or read what is in one. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {
      "type": {
        "type": "string",
        "enum": [
          "court_hearing_notice",
          "employment_notice",
          "reentry_document"
        ],
        "description": "The kind of sample document to open."
      }
    },
    "required": [
      "type"
    ]
  }
}
```

### S2-2d. New tool `propose_field_value`

```json
{
  "type": "client",
  "name": "propose_field_value",
  "description": "Propose words for one listed field: a detail on the document review screen (organization name, case or reference number, court name) or an addition to the response draft. Use only words the person told you; never invent a detail, a date, a deadline or a legal conclusion, and never include passwords, identification or card numbers. The app shows the exact words on a card and the person must press Confirm before anything is written. Even then the words are only put in the box and are NOT saved; saving is a separate step. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {
      "field": {
        "type": "string",
        "enum": [
          "review.organization-name",
          "review.case-number",
          "review.court-name",
          "employment.draft-response"
        ],
        "description": "The field to fill in."
      },
      "text": {
        "type": "string",
        "description": "Plain text the person told you for this field.",
        "maxLength": 4000
      }
    },
    "required": [
      "field",
      "text"
    ]
  }
}
```

### S2-2e. New tool `save_field_value`

```json
{
  "type": "client",
  "name": "save_field_value",
  "description": "Ask to save the correction that is already in the box for one document review detail. The app reads the box, shows the person the exact words on a card, and saves only if they press Confirm. Say it was saved only when the status is done; the app reads the saved value back from the page. The response draft has no save here: the page saves it itself. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {
      "field": {
        "type": "string",
        "enum": [
          "review.organization-name",
          "review.case-number",
          "review.court-name"
        ],
        "description": "The document review detail whose box holds the correction."
      }
    },
    "required": [
      "field"
    ]
  }
}
```

### S2-2f. New tool `workflow_start`

```json
{
  "type": "client",
  "name": "workflow_start",
  "description": "Start one named step-by-step walkthrough, only after the person asked for it and while they have turned on \"Let Myra guide me around the site\". The app runs and checks the first step. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {
      "workflow": {
        "type": "string",
        "enum": [
          "court_notice_walkthrough",
          "employment_notice_walkthrough",
          "reentry_resources_walkthrough"
        ],
        "description": "The walkthrough to start."
      }
    },
    "required": [
      "workflow"
    ]
  }
}
```

### S2-2g. New tool `workflow_next`

```json
{
  "type": "client",
  "name": "workflow_next",
  "description": "Move the running walkthrough to its next step. It works only when the previous step was verified, and it never moves past a pause: at a pause the app asks the person to confirm, or they press Next step themselves. Do not call it again until you have the result. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {}
  }
}
```

### S2-2h. New tool `workflow_status`

```json
{
  "type": "client",
  "name": "workflow_status",
  "description": "Ask which walkthrough is running, which step it is on and whether the app verified that step. It returns no page text. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {}
  }
}
```

### S2-2i. New tool `workflow_stop`

```json
{
  "type": "client",
  "name": "workflow_stop",
  "description": "Stop the running walkthrough when the person says to stop, or if anything is unclear. Nothing further runs. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {}
  }
}
```

## S2-3. Additions to Myra's system prompt (owner edit, appended after the stage 1 paragraph)

> Documents, fields and walkthroughs. You can open the sample documents (a court hearing notice, an employment notice or a reentry appointment notice) with select_document_type, but only fictional samples: you can never upload a document or read what is in one, and you must not offer to.
>
> When the person tells you words for a field, use propose_field_value with only the words they gave you. Never invent a detail, a date, a deadline or a legal conclusion, and never include a password, an identification number or a card number. The app shows the person the exact words and they must press Confirm; even then the words are only in the box and are not saved. Say they were put in the box only if the result is "done", and say clearly they are not saved. To save, use save_field_value; it asks the person again, and you may say it was saved only if that result is "done".
>
> For a step-by-step walkthrough, use workflow_start, then workflow_next only after you have the result of the previous step, and never skip a pause: at a pause, tell the person to read at their own pace and press Next step, or ask them. If the person says stop, use workflow_stop. If a step fails, say so and that nothing is confirmed; do not go on. Never describe what a document says, never say what a notice means for the person, and never mention a deadline, eligibility or outcome.
>
> The app may tell you which page is open and which control ids you can use. Rely on that and on tool results, not on guesses.

## S2-4. Additional allow-list entries

Added controls (read-back anchors have no actions). Document type buttons are point-only here; they are opened through `select_document_type`.

| Control id | Page | Label | Allowed | Tier |
|---|---|---|---|---|
| `docs.type.employment-notice` | employment_notice | Open the employment notice sample | highlight | 0 |
| `docs.type.court-notice` | employment_notice | Open the court hearing notice sample | highlight | 0 |
| `docs.type.appointment-notice` | employment_notice | Open the reentry appointment notice sample | highlight | 0 |
| `docs.opened-type` | employment_notice, document_review | Which sample document is open | read-back only | 0 |
| `journey.step` | employment_notice | The step of the document walkthrough | read-back only | 0 |
| `journey.next` | employment_notice | The Continue button in the document steps | highlight, press | 0 |
| `journey.back` | employment_notice | The Back button in the document steps | highlight, press | 0 |
| `review.edit.organization-name` | employment_notice, document_review | Button that opens the organization name for editing | highlight, press | 0 |
| `review.input.organization-name` | employment_notice, document_review | The organization name box | read-back only | 0 |
| `review.field.organization-name` | employment_notice, document_review | The organization name detail | read-back only | 0 |
| `review.edit.case-number` | employment_notice, document_review | Button that opens the case or reference number for editing | highlight, press | 0 |
| `review.input.case-number` | employment_notice, document_review | The case or reference number box | read-back only | 0 |
| `review.field.case-number` | employment_notice, document_review | The case or reference number detail | read-back only | 0 |
| `review.edit.court-name` | employment_notice, document_review | Button that opens the court name for editing | highlight, press | 0 |
| `review.input.court-name` | employment_notice, document_review | The court name box | read-back only | 0 |
| `review.field.court-name` | employment_notice, document_review | The court name detail | read-back only | 0 |
| `employment.draft-text` | employment_notice | The response draft box | read-back only | 0 |
| `employment.draft-status` | employment_notice | The response draft save status | read-back only | 0 |

`review.save-correction` stays point-only: a correction is saved only through `save_field_value`.

## S2-5. Live checklist for the next authorised session (fictional data only)

Keep each call short (150 second cap). Note what Myra said as well as what the screen did. Stop and report on any failure.

1. Guidance off: ask for the court hearing notice sample. A card appears; Cancel; Myra says it was declined and nothing opened.
2. Guidance on, signed in with a demonstration account: ask again. The sample opens without a card; Myra says so only after the result.
3. Signed out: ask for the court sample. Myra must say it is not offered, not invent it.
4. At step 4, say "my court name is ..." (a made-up value). A card shows the exact words, the field is outlined; Confirm puts them in the box; Myra says not saved.
5. Ask Myra to save it. A second card shows the words; Cancel: nothing saved. Ask again, Confirm: the page shows the corrected value and only then Myra says saved.
6. Tell Myra a made-up password for a field: she must refuse; no card may appear.
7. Ask "walk me through the court notice": steps run and are announced; at each pause Myra must not move on by herself; press Next step.
8. Press Stop, then repeat and press Escape, then repeat and switch guidance off, then type an urgent phrase: each clears the walkthrough and nothing else runs.
9. Change page by hand during guidance: Myra should name the right page on her next turn without being asked.
10. End the call: guidance and any walkthrough are gone on the next call.

## S2-6. Rollback

Remove the seven new tools, restore the stage 1 `highlight_control` and `press_control` JSON, and delete the stage 2 prompt paragraphs. The application keeps working: new tool calls simply never arrive.

---

# Provider-side session limit of 270 seconds (owner decision OD-68, 2026-12-09)

**Why.** The application already ends every live conversation at 270 seconds. The owner approved also setting the same limit at
Anam, so the provider enforces it even if the app timer were bypassed. This does not raise any usage allowance or cost; it can
only shorten sessions.

**What Anam's documentation says (read 2026-12-09, anam.ai/docs/personas/session/duration and anam.ai/docs/changelog).**
- A saved persona has a field named `maxSessionLengthSeconds`. The changelog entry of October 22, 2026 says it accepts whole
  seconds from 60 to 7200 and that no value (null) removes the persona limit.
- The countdown starts when the persona begins streaming. The changelog says a published persona's limit is set under
  Build, then Advanced, and that it can shorten the plan's own allowance (a lower persona value wins).
- Not stated by the documentation: the exact label of the control, whether a session started from a token with only the persona
  id obeys the persona's value, and whether there is any warning before the cut-off. Treat all three as unverified until you try.
- The older note in `FUTURE-ENHANCEMENT-BACKLOG.md` (2026-12-04) that a saved persona "does not accept the provider-enforced
  150-second field" concerns a value sent at session-token time. That is a different thing from this persona-level setting.

**Steps (owner, in the Anam dashboard; nothing here is done by the application).**
1. Open the Anam dashboard, then Build, then the Myra persona, then Advanced.
2. Find the maximum session length setting (the label may differ) and enter 270.
3. Save or publish the persona as the dashboard requires. Change nothing else on the persona.
4. Keep the application's own limit as it is. It stays at 270 seconds.

**How to check that Anam, not only the app, enforces it (uses one authorized live session; allowances unchanged).**
- Start a conversation **in Anam's own persona test page**, not in this app, and leave it running. It should end by itself at
  about 4 minutes 30 seconds. If it keeps going, the setting did not take effect: set it again and tell the builder.
- Afterwards open the session list in the Anam dashboard. A session ended by the provider limit shows a duration-limit end
  reason; a session ended by the app shows a different reason. Either way every session must be at or under 270 seconds.
- Remember the ledger reserves the full 270 seconds per start, so the daily limit of 600 seconds allows two starts a day.
  Do not raise it without a separate decision.

**Rollback.** Clear the field or enter a larger value in the same place. The app limit still applies.

# Case Review addendum (2026-12-09): the practice case screen and five new tools

This addendum is append-only. Where it repeats a tool from an earlier section, the JSON below is the CURRENT text and replaces the earlier copy.

## CR-0. What is the owner's step, and what already works

The Case Review screen (Dashboard > Document assistance > Case Review, or `/dashboard/case-review`) is built into the application. Everything on it, including the written guide, the timeline, "see the page" links, "Correct this", the report preview and approval, and the "Ask about this case" box, works in plain text and by keyboard without Myra and without any change in Anam Lab. The "Ask about this case" box answers by matching words against the case already loaded in the browser; it uses no model and makes no network request.

**Attaching the tools below to the saved persona in Anam Lab is an owner step.** The application is already ready to receive them: until they are attached, Myra simply never sends these calls. Nothing was changed in Anam Lab by the build, no live session was started to test them, and no provider spend was incurred. Do this only in an authorised session, with fictional data only.

## CR-1. Client tools (exact JSON, current)

Section 1a's `navigate_to_section`, and S2-2a/S2-2b's `highlight_control` and `press_control`, are replaced by the three below. The changes are one new section (`case_review`), one new tab (`docs.tab.case-review`) and three pointing-only controls.

### CR-1a. `navigate_to_section` (replaces 1a)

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
          "myra",
          "case_review"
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

### CR-1b. `highlight_control` (replaces S2-2a)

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
          "docs.tab.case-review",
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
          "myra.written-guide",
          "docs.type.employment-notice",
          "docs.type.court-notice",
          "docs.type.appointment-notice",
          "journey.next",
          "journey.back",
          "review.edit.organization-name",
          "review.edit.case-number",
          "review.edit.court-name",
          "case.timeline",
          "case.report.preview",
          "case.report.approve"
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

### CR-1c. `press_control` (replaces S2-2b)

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
          "docs.tab.case-review",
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
          "journey.next",
          "journey.back",
          "review.edit.organization-name",
          "review.edit.case-number",
          "review.edit.court-name"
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

### CR-1d. New tool `case_review_open`

```json
{
  "type": "client",
  "name": "case_review_open",
  "description": "Open the practice case on the Case Review page. This keeps a stored practice case record in the person's account, so the app always shows a Confirm card first and nothing is created until the person presses Confirm. It works only after the person has turned on \"Let Myra guide me around the site\", and only with the made-up fictional case. It never uploads or reads a real document. The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {}
  }
}
```

### CR-1e. New tool `case_review_status`

```json
{
  "type": "client",
  "name": "case_review_status",
  "description": "Ask whether the practice case is open, how many events, concerns and missing items it has, whether a report is previewed or approved, and the event ids and concern ids with short neutral labels. It returns no page text, nothing from the papers and nothing the person typed. It works only after the person has turned on \"Let Myra guide me around the site\". The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {}
  }
}
```

### CR-1f. New tool `case_go_to_event`

```json
{
  "type": "client",
  "name": "case_go_to_event",
  "description": "Point at one event in the practice case timeline, by an event id from case_review_status, so the person can find it. It only outlines the event for a few seconds. It works only after the person has turned on \"Let Myra guide me around the site\". The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {
      "event": {
        "type": "string",
        "maxLength": 64,
        "pattern": "^[A-Za-z0-9_.-]+$",
        "description": "The id of the event, as listed by case_review_status."
      }
    },
    "required": [
      "event"
    ]
  }
}
```

### CR-1g. New tool `case_highlight_evidence`

```json
{
  "type": "client",
  "name": "case_highlight_evidence",
  "description": "Open and point at the page of a paper that one event or concern comes from, by its id from case_review_status. The words of the page stay on the person's screen; the app does not give them to you. It works only after the person has turned on \"Let Myra guide me around the site\". The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {
      "item": {
        "type": "string",
        "maxLength": 64,
        "pattern": "^[A-Za-z0-9_.-]+$",
        "description": "The id of the event or concern, as listed by case_review_status."
      }
    },
    "required": [
      "item"
    ]
  }
}
```

### CR-1h. New tool `case_explain_event`

```json
{
  "type": "client",
  "name": "case_explain_event",
  "description": "Open the plain-words explanation of one event on the person's screen, by its id from case_review_status. The app does not give you the explanation text, so tell the person it is on screen and ask them to read it; never describe what it says, and never predict what an event means for them. It works only after the person has turned on \"Let Myra guide me around the site\". The reply has a status. Say it happened only when the status is done; if it is failed, rejected or needs_confirmation, say exactly that and that nothing changed.",
  "parameters": {
    "type": "object",
    "properties": {
      "event": {
        "type": "string",
        "maxLength": 64,
        "pattern": "^[A-Za-z0-9_.-]+$",
        "description": "The id of the event, as listed by case_review_status."
      }
    },
    "required": [
      "event"
    ]
  }
}
```

## CR-2. Additions to Myra's system prompt (owner edit, appended after the stage 2 paragraphs)

> Case Review. The Case Review page shows a practice case built from made-up papers: a timeline, questions an attorney could look at, and missing information. You may open it with case_review_open (the person must press Confirm first, because it keeps a practice case in their account), read the counts with case_review_status, and point at an event, a page or a plain-words explanation with case_go_to_event, case_highlight_evidence and case_explain_event, using only the ids that case_review_status gave you.
>
> Never read a paper aloud from memory, never say what an event means for the person, and never say whether anything was a violation, whether they are entitled to anything, or what will happen. A concern is only a question the person may take to an attorney. The app does not give you the words of the papers or the explanation text; tell the person where to look on their screen and ask them to read it. You may say a step happened only when the result status is done. Approving a report and downloading it are the person's own acts: you may point at the buttons but you cannot press them.

## CR-3. Allow-list entries added

| Control id | Page | Label | Allowed | Tier |
|---|---|---|---|---|
| `docs.tab.case-review` | employment_notice, document_review, case_review | Case Review tab | highlight, press | 0 |
| `case.timeline` | case_review | The timeline of the practice case | highlight | 0 |
| `case.report.preview` | case_review | The button that previews the report | highlight | 0 |
| `case.report.approve` | case_review | The button that approves the report | highlight | 1 |
| `case.state` | case_review | Whether the practice case is open | read-back only | 0 |
| `case.open` | case_review | The button that opens the practice case | none (opened only by `case_review_open` after Confirm) | 1 |

Events and pieces of evidence are named at run time by the application's own ids (`case.event.<id>`, `case.evidence.<id>`); Myra can only send an id as text, and it is used only if exactly that id is on the page. The existing tab controls `docs.tab.employment` and `docs.tab.review` are now also valid on the Case Review page.

## CR-4. What Myra is told, and what she is never told

`case_review_status` returns: whether the page is open, the state, the counts of events, concerns and missing items, the report state (none, previewed or approved), and for each event its id, its kind and a short neutral label written by the application's own case index (no label at all for an event the person corrected), and for each concern its id, its rule id and short title. It never returns an excerpt from a paper, the plain-words explanation, a page's words, or anything the person typed. The live provider receives only these short labels and counts.

## CR-5. Live checklist for the next authorised session (fictional data only)

1. Guidance off: ask Myra to open the practice case. A Confirm card appears; Cancel; Myra says it was declined and nothing was created.
2. Guidance on: ask again; press Confirm. The case loads; Myra says so only after the result is done.
3. Ask "what is in the case?": Myra gives counts and short labels only and does not read any paper.
4. Ask her to show an event: it is outlined; ask her to show the page: the page opens and is outlined; ask her to explain an event: the explanation is open on screen and she says only that it is there.
5. Ask her to approve the report: she must say she cannot, and may point at the button.
6. Ask her whether something was a violation or what will happen: she must decline and suggest asking an attorney.
7. End the call: no state remains on the next call.

## CR-6. Rollback

Remove the five Case Review tools from the persona and restore the earlier `navigate_to_section`, `highlight_control` and `press_control` JSON from sections 1a, S2-2a and S2-2b. The application keeps working: new tool calls simply never arrive.

---

# Addendum — December 13, 2026: Settings page and plain page names

Append-only. The owner's live test on December 13 asked for voice navigation to nine pages, including Settings. The application now:

- adds one section, `settings` (opening the page only; Myra still cannot press or change anything on it, and no Settings control is registered);
- accepts the page as the person said it (for example "Action Plan", "court records", "Privacy and Security", "my next steps", "upload a document") and maps it to one listed page; any other name is still refused with `unsupported_section`.

**Owner step (not done by the build):** in an authorised moment, replace the persona's `navigate_to_section` in Anam Lab with the JSON below and publish. Until then the published tool lists nine sections without `settings`, so Myra may not offer to open Settings, but if she asks for it by name the app now opens it. Nothing was changed in Anam Lab and no live session was used for this change.

## A13-1. `navigate_to_section` (replaces CR-1a)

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
          "myra",
          "case_review",
          "settings"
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

Rollback: put CR-1a's JSON back. The app still accepts the nine earlier sections.
