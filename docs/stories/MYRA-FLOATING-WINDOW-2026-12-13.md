# FW-1 — Myra's floating call window (owner directive, December 13, 2026, evening)

**Sources:**
- The owner's live-test recording `Screen Recording 2026-12-13 180315.mp4` (4:18).
- Two owner mockups. They are **layout references only**: the person shown in them is not Myra, and the second mockup's dashboard is not the approved one.
- The approved dashboard (`docs/design/approved-dashboard-2026-12-13.jpg`) and Myra's appearance and voice stay as they are.

The owner's goal: "a professional FaceTime-style conversation, not a floating sidebar."

**Owner approval, December 13 evening:** "I approve FW-1 requirements W1–W10." The owner also added W11 (the pre-call card).

The live window should "closely resemble" the floating-window mockup: a header with a green dot, the name and the minimise and expand icons; the video; a one-line caption overlay; and a control bar with the microphone, a red end-call button and a small "Tour ▾" menu.

"Do not introduce unrelated design changes or features."

## What the recording shows now

During a live call on the Document review, Legal support and Privacy pages, the window behaves like a sidebar:

- It is pinned at the top right, just under Urgent help, and runs almost the full height of the screen.
- The top of Myra's video is cut off.
- Large "Mute microphone" and "End live conversation" buttons sit on her face; in one frame, End covers her chin.
- Below the video are stacked: the guidance checkbox with its "Guidance on" badge, then four large tour buttons (Back, Pause, Next, Stop tour), a scrolling caption box, "Ask Myra", and the 4:30 time-limit notice. Each makes the window taller.

## Requirements

### W1. Position
- The window sits in the **bottom-right corner**: 16 px from the right and bottom edges on desktop.
- It must never overlap the Urgent help or Leave quickly controls, or the header bar under them. Clamp any position to the viewport below the header.

### W2. Natural video, whole face
- The video keeps the stream's own aspect ratio (read `videoWidth` and `videoHeight` once metadata loads; before that, use 3:2, the ratio measured on December 13).
- Use `object-fit: contain` or an exact-ratio box, so Myra's whole face is always visible and never cropped at the top.
- Nothing is drawn over her face except the one-line caption strip along the bottom edge of the video (W5).

### W3. Compact size, the same on every page
- Default (compact) width is 320 px on desktop, and `min(92vw, 320px)` on narrow screens.
- Height is the header bar, plus the video at its natural ratio, plus one control bar. No other rows.
- During a live call the window is the same on **every page, including the dashboard**. The dashboard's idle hero (Myra's portrait with "Talk with Myra") is unchanged when no call is running.

### W4. Header bar and compact controls
- **Header bar**, about 32 px tall: a green dot, then "Myra · Live", then icon buttons for **Minimise** (–) and **Expand** (⤢).
- **Control bar** under the video, about 48 px tall. Round icon buttons, each at least 40 px for touch, with visible focus, `aria-label` and a tooltip:
  - Microphone on/off, with its state also shown in words for assistive technology ("Microphone on" / "Microphone off");
  - **End call**: red, with a phone-down icon;
  - one **Tour** menu button (W6);
  - a **Conversation** button (W5).
- English and Spanish labels throughout.

### W5. Captions
- One caption line by default, overlaid on the bottom edge of the video with a dark gradient. It shows the latest line, clipped with an ellipsis, at most 2 lines.
- The **Conversation** button opens the full conversation, plus the text box to type to Myra, in a panel **attached above the window**. That panel has a fixed maximum height (`min(50vh, 360px)`) and scrolls inside, so the window itself never grows.
- Pressing the button again, or Escape, closes it. The choice is remembered for the session.

### W6. Tour and guidance in one small menu
- The **Tour** button opens a small popover menu attached to the control bar, which never grows the window. It holds:
  - "Let Myra guide me around the site" as a switch. This is the existing guidance consent: same meaning, same default (off), same confirmation rules. It turns off on urgent help or sign-out, as now.
  - Start tour and Guided demo.
  - While a tour runs: Back, Pause or Resume, Next and Stop.
- While guidance is on or a tour is running, show a small status chip on the Tour button, such as "Tour 2/9" or "Guide on".
- **Navigation confirmation cards** (Confirm or Cancel before Myra opens a page while guidance is off) are safety controls. They open as a popover above the window, are fully visible and keyboard reachable, and take focus. They never grow the window.

### W7. Notices
- Short notices (the spoken-expiry warnings, "Your sign-in ended…", microphone problems) appear in the caption strip as one line, or as a small toast above the window that disappears by itself.
- Errors that need an action use the popover area, never extra rows inside the window.

### W8. Minimise, expand, move
- **Minimise** shrinks the window to a small pill: Myra's live thumbnail at about 56 px, "Myra · Live", a microphone indicator and a Restore button, in the same corner. The **call continues**: audio stays on and the microphone state is unchanged.
- **Expand** makes the window larger (480 px wide), still anchored to its corner, with the conversation shown inside. Pressing it again returns to compact.
- **Move:** drag by the header bar with a pointer. For keyboard users, a "Move" item in the Tour/more menu cycles through the corners: bottom-right, bottom-left, then top-left and top-right *below the header*. The position is clamped to the viewport, never covers Urgent help or Leave quickly, and is remembered for the session.
- None of these actions may remount the video element or restart the call.

### W9. The conversation survives everything
- Navigating between pages, minimising, expanding and moving all keep the same live call, the same `<video>` element and the same microphone state.
- Leave quickly and Urgent help still end the call immediately, as now.

### W10. Accessibility
- Every control is reachable by keyboard in a logical order: header, video, control bar, then any open popover.
- Focus is trapped only inside an open confirmation popover.
- Colour contrast is AA.
- With `prefers-reduced-motion`, there is no animation.
- Screen-reader announcements are polite for captions and assertive only for errors.

### W11. Pre-call card on the dashboard (owner approval, December 13 evening)

The owner approved W1–W10 and added: "Ensure the pre-call dashboard also follows the … simplified approach".

The reference is the owner's "Meet Myra" mockup, used for **layout only**. Keep the approved dashboard's colours, fonts, hero card shape, Myra's portrait and the "Hi, I'm Myra." heading.

Before a call, the dashboard's Myra hero card *is* the pre-call experience. Pressing a button must not open a long panel underneath it.

In the hero card, from top to bottom:
1. **Myra's portrait.** Unchanged, prominent, on the left.
2. **The heading** "Hi, I'm Myra." and **one short welcoming line**:
   - EN: "I'm here to help you understand your options and plan your next steps."
   - ES: "Estoy aquí para ayudarle a entender sus opciones y planear sus próximos pasos."
   - Keep the small "AI guide · Legal information, not legal advice." line.
3. **Two large buttons side by side:**
   - **Start conversation** (gold primary, with a video icon);
   - **Type instead** (outline, with a keyboard icon).
   - Type instead opens the existing local text guide, with no microphone and no Anam.
4. **One microphone status line with an icon** (R5):
   - "Microphone: not on — Turn on" before it is on (the "Turn on" link turns it on);
   - "Listening… say something", then "✓ Microphone: ready" once a voice is heard;
   - "✕ Blocked — How to allow it" when blocked.
   - "Change microphone" appears only when more than one device exists.
5. **The R6 consent** as one checkbox with the approved short text, plus the one urgent-help line. These appear **only after the person presses Start conversation**, in place inside the card, together with the microphone step if the microphone is not ready yet.
   - The final Start press connects. Consent is still required, and the microphone must still be heard, exactly as now.
6. **A link row:**
   - "🔊 Listen to important information" (R4: browser speech only, no Anam);
   - "ⓘ Privacy and details", which opens the R7 expandable details in place or in a dialog, closed by default.
7. **Signed out** (AUTH-1, built by the logic task): the card shows "Sign in to talk with Myra live." with Sign in and Type instead. The logic task supplies the state; this task only places it.

**Remove from the dashboard's pre-call view:**
- the long companion note (`companion.note`);
- the repeated disclosure paragraphs;
- the "How Myra helps" block;
- any second copy of the panel below the hero.

The same short pre-call steps are used wherever else the panel opens before a call (the Myra page, the floating "Ask Myra"). There they are compact, never a wall of text.

The hero's place and size in the approved dashboard layout stay the same; only its contents change. No empty space is left behind.

Tests:
- Vitest: the pre-call card renders exactly these elements; no long note or disclosure text appears outside the details; Start conversation reveals consent (and the microphone step) in place; Type instead requests no token and no microphone; Listen uses browser speech only.
- Playwright: at 1400×860, the hero keeps the approved size and position within 8 px; nothing below the hero moves into empty space.

## Tests

**Behaviour, test-first in Vitest, each with RED evidence:**
- the compact window contains exactly the header, the video and the control bar;
- receiving 10 captions does not change the window's height;
- the Tour menu and the Conversation panel are popovers (they don't change the window's box);
- the guidance switch keeps its consent semantics (the existing tour and assist tests stay green);
- the confirmation popover takes focus, and Confirm and Cancel work;
- minimise keeps the same video element and does not call the SDK's stop;
- expand toggles the width;
- keyboard Move cycles the corners and clamps below the header;
- the position is remembered for the session.

**Browser, Playwright:**
- On every page in the sidebar list, at 1400×860 and in the phone project, with the window in its live state:
  - it is in the bottom-right corner;
  - it does not overlap Urgent help or Leave quickly;
  - its height is at most 260 px in compact mode at 1400×860;
  - the video box ratio matches the stream within 2%.
- The suite runs without an Anam key, so render the live state with the existing test seam if there is one, or with the stand-in SDK harness the coordinator provides for Codex. **Report what you used.**

**Keep green:** all existing companion, sidebar, tour, assist and accessibility tests. Update only selectors and layout numbers that this design deliberately changes, and list each one.

## Out of scope
- The dashboard layout itself.
- Myra's image, video source and voice.
- The panel's start flow (UX-1), the sign-in check (AUTH-1) and the timers (LIM-1); other tasks own those.

### W12. The whole pre-call dashboard experience (owner directive, December 13, about 7:35 PM)

**Source.** The owner's recording `Screen Recording 2026-12-13 192806.mp4` (35 s), and the coordinator's render of ab2b791 at 1400×860.

**What remains after UX-1.** After "Talk with Myra" is pressed, the page is 4,213 px tall. `MyraCompanionHost.tsx` (lines 440–483 at ab2b791) stacks, under the hero:
- `LanguageSelector`;
- the "How Myra helps" fieldset (video vs text only) and the text-only note;
- `AnamMyraPanel`;
- the replay link;
- `PageGuidance`;
- `LocalGuideDriver`, the written-guide tour block;
- `VoiceControl`, the large dark "Voice help" box;
- `AssistantPanel`: the local-guide notice, quick questions, the simulated chat and "Open full Myra guidance".

The owner's words: "There is still excessive text surrounding Myra before going live. Ensure Checkpoint B addresses the entire dashboard experience."

**Requirement.** The default Myra interface closely follows the "Meet Myra" mockup arrangement, as in W11. When expanded before a call, the companion shows **only**:
1. Myra (the portrait, or the video stage), prominent.
2. One short welcome line. The "AI guide · Legal information, not legal advice." line stays.
3. Two large buttons: **Start conversation** and **Type instead**.
4. The microphone control and status line **only when needed**: after Start conversation is pressed and the microphone is not yet ready, or when it is blocked. Before that, at most one small status line.
5. The concise R6 consent, shown in place after Start conversation, before connecting.
6. A small link row:
   - 🔊 Listen;
   - ⓘ Privacy and details: closed by default. It holds the Anam disclosures and links to the **Privacy and security** page, which keeps the full information;
   - a small **Voice help** control (W12-c).

**Removed from the default view (moved, not deleted, unless noted):**
- (a) **The language selector.** The header already has English / Español. Remove the duplicate from the companion.
- (b) **The "How Myra helps" fieldset.** "Type instead" replaces "text only". Keep the low-data option inside Privacy and details as a checkbox ("Use less data: no video"), with the same behaviour.
- (c) **The large `VoiceControl` box.** Replace it with a small, accessible **Voice help** button: microphone-with-question icon, `aria-expanded`. It opens a compact popover holding the same functions (Start listening, Read this page, What can I say?, Pause guidance, the typed command box) and the browser-voice note, all inside the popover. No function is removed. Keyboard and screen-reader access is preserved.
- (d) **The local text guide** (`AssistantPanel`: the notice, quick questions, simulated chat, and the full-guidance link). Hidden until **Type instead** is selected; then it shows inside the companion, bounded with an internal scroll. Its notice sentence stays visible when it is shown.
- (e) **`PageGuidance` and `LocalGuideDriver`.** Move them into the Tour menu (W6) and the Type instead view. They are not in the default pre-call view. "Guidance is available whenever you want it" / "Guide me step by step" on the dashboard body stays as approved.
- (f) **The replay link.** Move it into Privacy and details, or into the Type instead view.
- (g) **Repeated explanations and outdated time-limit wording.** Remove every sentence that repeats a disclosure already in Privacy and details, and every "4:30", "after 4:30" or "ends each session" sentence, from all locales. LIM-1 removed the limit; the logic task owns the timing strings, so delete only the visible pre-call text.

**Same rules on the Myra page and in the sitewide dock.** `MyraSitewideDock.tsx` and `DashboardApp.tsx:446–448` render the same stack, so apply the same default view. The full Voice help popover and the local guide stay reachable in one click.

**Kept.**
- Every essential disclosure: AI, Anam, legal information not advice, fictional data, microphone use, the urgent-help line.
- All accessibility features and the privacy protections.
- The approved dashboard body below the hero.

**Measured goal.** At 1400×860, with the companion expanded before a call, there is **no scrolling needed to reach Start conversation, Type instead and the link row**. The companion's expanded pre-call height is ≤ 560 px. The page height is no more than 400 px above the collapsed-hero baseline.

**Tests.**
- Vitest: the default pre-call view contains only the listed elements. The Voice help popover holds every former VoiceControl action. The AssistantPanel is absent until Type instead and present after. No "4:30" in any locale. The low-data checkbox has the same effect as the old radio.
- Playwright: the expanded height and page-height numbers above; Voice help opens and closes with the keyboard; Type instead shows the guide.
