# Myra panel simplification — specification (December 13, 2026)

Owner directive, December 13 ("URGENT — Myra Accessibility and Interface Simplification"), based on the owner's screen recording `Screen Recording 2026-12-13 163523.mp4` (2:00).

Prepared by Claude (reviewer) as the build specification for DeepSeek. Codex verifies independently afterwards. This is an owner-directed accessibility correction under the feature lock. **It adds no new capability beyond the read-aloud button in R4, which the owner requested.**

## What the recording shows (current, before any live call)

Top to bottom, the panel shows all of this:
- a long disclosure box, which includes "ends each session after 4:30, using a timer in your browser";
- a bold separate Anam/urgent warning;
- a "Microphone check" heading with a paragraph about it;
- the device picker, level bar and voice status;
- a four-line consent paragraph;
- Start;
- **the same failure twice**: "Live avatar unavailable…" in the status line, then "The live avatar is unavailable right now…" in a red box. Neither says why, or what to do;
- an open "What Anam receives and keeps" section;
- another long paragraph that repeats the microphone and Start rules, which is now inaccurate (B2);
- "Show the Myra introduction again";
- page guidance, the written guide and voice help.

Myra's face sits beside the text and scrolls away.

## Requirements

**R1. Myra first.** In the idle panel, Myra's portrait/video stage is the first thing under the header (language buttons and "Video call / Text only" may stay above it). Do not change her approved image, video framing or voice.

**R2. One short introduction line under her face:**
- EN: "Talk with Myra, an AI guide. Legal information, not legal advice."
- ES: "Hable con Myra, una guía de IA. Información legal, no asesoría legal."

**R3. Two primary actions, large and clear**, shown together:
- **Start conversation** / **Iniciar conversación**: the existing start. It stays disabled until the microphone is heard and consent is ticked.
- **Type instead** / **Escribir en su lugar**: needs no microphone and no Anam. It opens the existing local text guide on this page (switch to Text only, or move focus to the text guide's input).
- **Short hint while Start is disabled.** Show it beside the disabled Start button, linked through `aria-describedby`. It names what is missing:
  - EN: "First turn on your microphone." or "First tick the box above."
  - ES: "Primero encienda su micrófono." or "Primero marque la casilla de arriba."

**R4. Listen (no Anam).**
- **Button:** "🔊 Listen" / "🔊 Escuchar".
- **What it reads:** the R2 line, the R5 consent sentence and the R6 urgent line, in the chosen language.
- **How:** with the browser's own speech (`speechSynthesis`), reusing the app's existing browser read-aloud code (the "Read this page with the browser" voice-help feature), not a new engine.
- **Never:** it never requests a token, never touches the microphone, and never contacts Anam.
- **Pressing again** stops it. If the browser has no speech, hide the button.
- **Live calls:** it must not play while a live call is connecting or live; the existing rule that blocks browser read-aloud during a session still applies.

**R5. Microphone as simple controls and status** (replaces the "Microphone check" heading and its paragraph):
- **Button:** "Turn on microphone" / "Encender el micrófono". This replaces "Enable microphone", with the same behaviour.
- **Then:** the level bar, plus one status line with an icon. The icon is not the only signal; the words are always there:
  - "● Listening… say something" / "● Escuchando… diga algo";
  - "✓ We can hear you" / "✓ Le escuchamos";
  - "✕ Microphone blocked." followed by a link-style button "How to allow it" / "✕ Micrófono bloqueado." with "Cómo permitirlo". It opens the existing browser-permission steps.
- **Turning it off:** "Turn microphone off" / "Apagar el micrófono" stays.
- **Device choice:** the picker sits behind "Change microphone" / "Cambiar micrófono", shown only when more than one device exists.
- **Behaviour unchanged:** the microphone turns on only at that button; nothing goes to Anam before consent and Start; a stopped track resets the check (the B1 and micGate tests stay green).

**R6. Concise consent before connecting.**

Consent checkbox, replacing the current four-line `t.live.consent`. **This exact text needs owner approval before the demo:**
- EN: "I agree to a live video call. Anam, an outside company, receives my voice and typed messages to create Myra. Myra is an AI, not a person. I will use made-up information only, and I can end the call at any time."
- ES: "Acepto una videollamada en vivo. Anam, una empresa externa, recibe mi voz y mis mensajes escritos para crear a Myra. Myra es una IA, no una persona. Usaré solo información inventada y puedo terminar la llamada en cualquier momento."

Directly under it, one urgent line:
- EN: "In danger, or about a child? Use Urgent help at the top instead."
- ES: "¿Está en peligro o se trata de un menor? Use Ayuda urgente arriba."

**R7. One expandable section for the details**: "Privacy and details" / "Privacidad y detalles", **closed by default**. It replaces and consolidates:
- `t.live.disclosure` with its lead (face and voice by Anam, camera off, synthetic demonstration, legal information not legal advice);
- the "What Anam receives and keeps" list and policy links (`t.live.details*`, `t.live.policies*`);
- the companion note (`en.ts` about line 267 and `es.ts` about line 270);
- the Myra-page microphone sentence (`en.ts` about line 981 and `es.ts` about line 978);
- the Spanish voice note (`t.live.voiceLanguageNote`);
- the local-text-guide explanation.

Every required statement must survive inside this section, said **once**. The microphone sentences must become accurate (B2). Use this wording:
- EN: "Your microphone turns on only when you press Turn on microphone; that check stays in your browser. Anam receives your audio only after you tick the box and press Start conversation."
- ES: "Su micrófono se enciende solo cuando pulsa Encender el micrófono; esa prueba se queda en su navegador. Anam recibe su audio solo después de que marque la casilla y pulse Iniciar conversación."

Also include one plain session line, in the same section only:
- EN: "Each live conversation lasts up to 4 minutes 30 seconds."
- ES: "Cada conversación en vivo dura hasta 4 minutos y 30 segundos."

**R8. Remove the session-limit sentence from the visible disclosure** ("This page ends each session after 4:30, using a timer in your browser"). The limit is still enforced and is still owner-approved (TA-1, 270 s). It is stated once, in R7. The live clock, the spoken one-minute and fifteen-second warnings and the ending message stay: they are functional, not disclosure text.

**R9. Errors: once, clear and actionable.**
- **One place only.** In the error phase the status line shows nothing; the single `role="alert"` box holds the message and its action buttons. No error text is repeated anywhere else.
- **Messages** (EN / ES). The actions are buttons:
  - not signed in or session expired (401 or 403 from the token route, or a failed bootstrap): "Your sign-in has ended. Sign in again to talk with Myra." / "Su sesión terminó. Inicie sesión de nuevo para hablar con Myra." Actions: **Sign in** (to `/account`), **Type instead**;
  - busy (409): "A previous call is still closing. Wait a minute, then try again." / "Una llamada anterior aún se está cerrando. Espere un minuto y vuelva a intentarlo." Actions: **Try again**, **Type instead**;
  - usage limit (existing 429 `usage-limit`): keep its meaning, said plainly: "Live calls are not available right now because the minutes for today are used up. You can type instead." / "Las llamadas en vivo no están disponibles ahora porque se usaron los minutos de hoy. Puede escribir en su lugar." Action: **Type instead**;
  - unavailable (anything else): "Myra's live video is not available right now." / "El video en vivo de Myra no está disponible ahora." Actions: **Try again**, **Type instead**;
  - microphone blocked or failed: the existing texts, shortened to one sentence. Actions: **How to allow it**, **Type instead**.
- **Mapping.** Map 401/403 and 409 in `anamClient.ts` to new error classes (the same pattern as `AnamUsageLimitError`). **Try again** is just Start: it stays subject to every existing guard (consent, heard microphone, attempt registry, allowance). It never starts anything by itself and never retries automatically.

**R10. During a live call (all layouts):**
- **Controls on the video:** Mute, End and the clock stay visible on the video.
- **Captions:** by default, one caption line overlays the bottom of the video, at most two lines, clipped. "Show conversation" / "Mostrar conversación" expands the full captions in a scroll box with a fixed maximum height. The choice is remembered for the session.
- **Guidance switch:** "Let Myra guide me around the site" stays visible, because it is the consent control for navigation, but as a single line. Its long description moves behind a small "?" / details toggle.
- **Typing:** the text input sits behind "Type" / "Escribir".
- **Floating corner window:** nothing grows it. Video plus one control row, with a fixed maximum height. Captions, cards and notices beyond one line scroll inside it or open within it. The 304 px-wide tile, 3:2 video and bottom-right position measured on December 13 must not change. It must not overlap Urgent help or Leave quickly.
- **Confirmation cards** for page navigation (Confirm/Cancel) stay fully visible and usable: they are safety controls.

**R11. Preserve:**
- consent gating and the guidance consent;
- the microphone rules;
- the AI, legal and synthetic disclosures (now in R7, plus the R2 and R6 lines);
- the fictional-data strip;
- Urgent help and Leave quickly;
- English and Spanish;
- the approved dashboard layout and Myra's appearance;
- all Myra tools and navigation;
- the continuity note;
- B1 teardown.

Applies to every user.

## Tests (test-first for behaviour; wording changes update the string expectations only)

- **Order:** the stage renders before the consent box in the idle panel.
- **Primary actions:** Start and Type instead both render. Type instead opens or focuses the text guide and requests no token.
- **Hint:** a disabled Start has the correct hint through `aria-describedby`, in both languages.
- **Listen:**
  - calls `speechSynthesis.speak` with the three texts in the chosen language;
  - makes no token request and no microphone call;
  - a second press calls `cancel`;
  - it is hidden without `speechSynthesis`;
  - it is blocked while connecting or live.
- **Details:** closed by default, and the required statements are inside it. A wording test lists each required statement (AI, legal not advice, Anam, camera off, synthetic, policies, microphone timing, session length) and checks it appears exactly once in the panel.
- **No limit sentence:** "after 4:30" appears nowhere outside the details section.
- **Errors:** each class shows exactly one alert, no duplicate status text, and the listed actions. Try again obeys the guards, and no automatic retry happens (keep the existing no-retry tests). 401 maps to sign-in; 409 maps to busy.
- **Live call:** one caption line by default; Show conversation expands it with a bounded height; the corner window's height does not grow when ten captions arrive (assert the computed box, or `max-height` and `overflow`).
- **All existing behavioural tests stay green** (consent gate, micGate, sessionEnd, sessionLimit, safety, assist, stage2, caseReview, tour). Update text matchers only where the wording deliberately changed. Never remove a safety assertion.
- **Browser tests** (`tests/e2e`):
  - update the Start sequence to the new labels and steps: Turn on microphone, wait for "We can hear you", tick consent, Start conversation. This fixes `companion.spec.ts:241` (4 cases) and `sidebar.spec.ts:192`, which have failed since 4bc25f3;
  - update any matchers of changed wording;
  - keep every layout assertion;
  - the main suite must pass: `npx playwright test`.

## Out of scope

- any server change;
- changing the 270 s limit or the allowance;
- new languages;
- redesigning the dashboard;
- the "Ask Myra" pill styling (still deferred);
- Google sign-in (deferred until after the capstone).
