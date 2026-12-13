# Owner review — live Myra, capstone readiness (December 13, 2026)

Prepared by Claude for owner review. Nothing in this document has been applied in Anam Lab, published, or approved. It covers checkpoint 2a6a2fa (local tag `checkpoint/myra-owner-corrections-2026-12-13`).

---

## A. Anam persona updates (owner applies in Anam Lab, if approved)

Two changes. Both are optional for the app to work, and both make Myra's behaviour match the app.

### A1. Replace the `navigate_to_section` tool

Use the JSON in section A13-1 of `docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md`. It is the current one with `"settings"` added to the list. Without this change, Myra does not know Settings exists. The app will still open Settings if she asks for it by name.

### A2. Append this section to the end of the system prompt

```text
# PAGES AND TIME

The pages you can open with navigate_to_section are: dashboard, employment_notice (the person may call it Document assistance, or the place to upload a document; only fictional samples can be added there), document_review, case_review, action_plan (also "my next steps"), court_records, legal_support, privacy (Privacy and security) and settings. Use the section name from this list. Opening Settings only shows the page; you cannot change any setting, and you must not offer to.

Say a page is open only when the result status is "done". If the result is "rejected", say that page is not one you can open, and name the pages you can open. If the "Let Myra guide me around the site" switch is off, the app asks the person to confirm first; tell them to press Confirm on the screen.

Each live conversation has a time limit set by the app. Near the end, the app has you say that about a minute is left, and then that about fifteen seconds are left. When that happens, keep your answers short, do not start anything new, and never promise more time. After the conversation ends, the person can keep going in the text guide on the page, or start a new live conversation themselves. Never start one for them or say that one will start.
```

Rollback: delete the `# PAGES AND TIME` section and put back the CR-1a tool JSON.

---

## B. Microphone consent wording (owner approval needed)

**Why it needs to change.** Since commit 4bc25f3, the microphone turns on when the person presses **Enable microphone**. This lets them check it before any session. The check stays in the browser, and nothing is sent to Anam until they tick consent and press Start. Three sentences still say the microphone is used only after Start, which is no longer accurate. The sentences saying that audio is **sent to Anam** only after consent remain true and are unchanged.

| Where | Current (English) | Proposed (English) |
|---|---|---|
| `en.ts` line 267, companion note | "It uses your microphone only after you tick consent and press Start, and Anam receives that audio." | "Your microphone turns on only when you press Enable microphone, so you can check it here; that check stays in your browser. Anam receives your audio only after you tick consent and press Start." |
| `en.ts` line 272, live panel disclosure | "The microphone is used only after you press Start." | "The microphone turns on only when you press Enable microphone, and Anam hears it only after you press Start." |
| `en.ts` line 981, Myra page | "The microphone is used only after you tick the consent box and press Start." | "The microphone turns on only when you press Enable microphone, and its audio goes to Anam only after you tick the consent box and press Start." |

| Where | Current (Spanish) | Proposed (Spanish) |
|---|---|---|
| `es.ts` line 270 | "Usa su micrófono solo después de que marque la casilla de consentimiento y pulse Iniciar, y Anam recibe ese audio." | "Su micrófono se enciende solo cuando pulsa Activar el micrófono, para que pueda probarlo aquí; esa prueba se queda en su navegador. Anam recibe su audio solo después de que marque la casilla de consentimiento y pulse Iniciar." |
| `es.ts` line 275 | "El micrófono se usa solo después de que pulse Iniciar." | "El micrófono se enciende solo cuando pulsa Activar el micrófono, y Anam lo escucha solo después de que pulse Iniciar." |
| `es.ts` line 978 | "El micrófono se usa solo después de que marque la casilla de consentimiento y pulse Iniciar." | "El micrófono se enciende solo cuando pulsa Activar el micrófono, y su audio va a Anam solo después de que marque la casilla de consentimiento y pulse Iniciar." |


The consent checkbox sentence itself ("I agree to a live Anam avatar session. I understand that Anam receives my microphone audio…") is accurate and is not proposed for change.

---

## C. One consolidated live acceptance test, also used to film the promo

**Prerequisites (owner decisions, not started by Claude):**
1. **Minutes allowance.** The server's own count currently refuses the next start (five starts on December 13 count as 1500 s against a 1620 s budget). Choose one: re-check the remaining minutes on Anam's billing page so the allowance file can be updated, or release part of the December 17 reserve.
2. **Optional.** Publish A1 and A2 above in Anam Lab.
3. **Optional.** Approve B so the on-screen wording is accurate on camera.
4. Restart the live server with START-LIVE-TEST.ps1, giving your statement for that restart as before.

**Cost:** one live session, at most 4:30. The server counts it as 300 s.

**Recording setup:**
- Edge, full screen, at a desktop width of at least 1264 px. Sign in as the demonstration account and close other tabs.
- Start Windows screen recording with system audio (Snipping Tool → Record, or Xbox Game Bar Win+Alt+R). Enable microphone capture in the recorder so your questions are heard.
- Speak clearly and pause after each question until Myra finishes.

**Script (target times from pressing Start):**

| Time | You do or say | Pass when |
|---|---|---|
| before | Dashboard → Talk with Myra → **Enable microphone** → choose your microphone → say a few words | The level bar moves and "Your voice is being detected" appears |
| before | Tick consent → **Start live conversation** | Start is enabled only after both |
| 0:00 | (wait) | Myra greets you aloud; time left shows 4:2x |
| 0:20 | Turn on **Let Myra guide me around the site** | "Guidance on" appears |
| 0:30 | "Myra, take me to my action plan." | Action plan opens; Myra confirms only after it opens; the corner window shows her whole face |
| 0:55 | "Can you show me my next steps?" | Myra stays on, or reopens, Action plan and describes the steps only from the page |
| 1:20 | "Help me find my court records." | Court records opens; Myra says the search is a simulation |
| 1:45 | "Where can I find legal support?" | Legal support opens |
| 2:05 | "Can you show me where to upload a document?" | Document assistance opens; Myra says only fictional samples can be added |
| 2:25 | "Open document review." then "Open case review." | Each opens in turn |
| 2:50 | "Take me to privacy and security." | Privacy opens |
| 3:05 | "Open settings." | Settings opens (if A1 is not published, Myra may decline; note it) |
| 3:20 | "Take me back to the dashboard." | Dashboard opens |
| ~3:30 | (keep talking) | Myra says about a minute is left |
| 3:40 | Ask one short question | Short answer |
| ~4:15 | (listen) | Myra says about fifteen seconds are left and says goodbye |
| 4:30 | (wait) | The call ends with "reached its time limit (4:30)"; "Continue with Myra" and the text guide are shown; nothing restarts |

During the call, check the corner window once:
- It stays at the bottom right and does not cover Urgent help or Leave quickly.
- Mute and End are on the video.
- Minimise and restore work, and the call continues across pages.

**Afterwards:**
- Turn the microphone off in the app.
- Stop the recording.
- Write the date, time and result of each row on this page or in the decision register.
- Claude can then read the provider's session count without starting anything.
- A failed row is recorded as failed; it is not retried without your approval.

Owner acceptance is given only by you, after this test in Edge.

---

## D. Corner window compared with the approved storyboard (December 6)

Reference: `docs/presentation/design/approved-2026-12-06/myra-dashboard-transition-storyboard.png` ("Document Assistance – Myra in Floating Window").

Measured during a stand-in call at 1400×860 (no Anam minutes):

| Storyboard | Checkpoint 2a6a2fa | Match |
|---|---|---|
| Bottom-right, does not block the page | Bottom-right; no overlap with Urgent help or Leave quickly at 1400×860, 1280×620 or 375×812 | Yes |
| Head-and-shoulders video, face fully visible | Whole 3:2 video frame (299×199) | Yes |
| Shrinks smoothly from the dashboard | Animated shrink, as before | Yes |
| One continuous conversation across pages | Call stays live across all nine pages and through minimise/restore | Yes |
| "Ask Myra" pill over the bottom of the video | Full-width "Ask Myra" bar under the video | **No** |
| Nothing below the video | Guide switch row, latest caption and the Ask Myra bar: 177 px below the video (window 304×379) | **No** |
| × close in the corner | × appears only when no call is active (a call is ended with End, by design) | Partly |
| (storyboard shows no live call) | Mute, End, time left and "Live session open" over the video | Added for the live call, as you required |

**Owner decision:** keep the window as it is, or allow one small styling-only change to move "Ask Myra" onto the video and fold the guide switch into a single icon row. That change would remove roughly 120 px below the video. The guide switch must stay visible during a call because it is the navigation consent control. The change would need a new commit and a new Codex check.
