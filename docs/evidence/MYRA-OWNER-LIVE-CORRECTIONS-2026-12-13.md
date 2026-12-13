# Myra owner live test corrections — December 13, 2026

Built by Claude at the owner's direct instruction (the owner's "Owner Live Test — Required Corrections" brief). Not yet independently verified by Codex or reviewed. Not owner-accepted. No Anam minutes were used for any check below.

## Interruption cause (confirmed)

The 1:57:38–2:02:10 AM session ended because the app's own session cap was reached (`ANAM_MAX_SESSION_SECONDS=270`, set by START-LIVE-TEST.ps1). The final frame of the owner's recording shows "The conversation reached its time limit (4:30) and ended", and the usage record shows 272 s. It was not a microphone, network or Anam failure.

## Navigation

Found with a stand-in for the Anam SDK (port 5373, never the owner's page):

- `settings` was not a listed section, so Myra could never open Settings.
- Only exact keys such as `action_plan` were accepted. "Action Plan", "court records", "Privacy and Security", "my next steps" and "Document Assistance" were refused as `unsupported_section`.

What Myra actually sent during the owner's test is **not known**: the app did not log refused tool calls. It now logs the refused name in the browser console.

Fix: added `settings` (opening the page only; no Settings control is registered, so nothing there can be pressed). Added `resolveSection`, which maps a fixed list of English and Spanish page names to a listed page. Anything else is still refused. The existing consent rules are unchanged: with guidance off, a Confirm card is shown, and "done" is reported only after the route and heading change.

Owner step: the published persona's `navigate_to_section` enum lacks `settings`. The updated JSON is in the December 13 addendum to `docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md`. Nothing has been changed in Anam Lab.

## Corner video window

During a live call, the window in the corner is now 19rem wide (15rem on phones). It shows the whole 3:2 video frame, with Mute and End over the video (under it on phones), the time left over the video, and the guide switch on one line. The dashboard's docked layout is unchanged. Stand-in browser measurements:

- 1400×860: 304×396, video 1.50, controls inside the video, no overlap with Urgent help or Leave quickly.
- 1280×620: 304×396, no overlap.
- 375×812: 240×377, video 1.50, no overlap.

## Session time

- The time left is shown in the corner window too.
- Myra says a one-minute notice at 60 s (sessions longer than 90 s) and a closing message at 15 s (sessions longer than 30 s), each once, in the chosen language, through `client.talk`.
- Endings the app did not ask for are now explained:
  - a lost connection (`WEBRTC_FAILURE` or a signalling failure);
  - Anam ending the session, quoting Anam's reason (up to 120 characters, control characters removed);
  - a usage limit, when Anam's reason mentions usage, quota, credits, minutes, billing or a limit.
- No new session is ever started automatically. The existing "Continue with Myra" button and text guide remain.

## Tests

The commands, counts and RED/GREEN record are in the commit message of the checkpoint that adds this file. These were all simulated checks (jsdom and a stand-in browser), not owner-browser tests.

## Blocker for the next live test

The temporary allowance counts 300 s for each start since its count date, plus the sessions Anam reports. Five starts on December 13 alone count 1500 s. Another start would exceed the 1620 s budget (2220 verified minus the 600 s held for December 17), so the server will refuse it with the usage-limit message. Re-verifying the remaining minutes or releasing the reserve is the owner's decision.
