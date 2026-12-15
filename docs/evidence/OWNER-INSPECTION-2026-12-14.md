# Owner final inspection — targeted corrections (December 14–15, 2026)

Baseline: `fc0d422` (GitHub `main`, running on 5273). It stays the rollback point. The protected 5280 instance was not touched. No paid session was started for this work. Fictional data only.

## 1. Inactive portrait covered by the navy panel — FIXED (pending independent verification)

- Cause: at the 1400 px reference the portrait's face sits at about 34% of the card while the panel starts at 42%, so the panel's curve touched her right cheek before and after a call.
- Owner instruction: move only the inactive portrait toward the viewer's left. Keep the heading, card size, colours, typography, controls and the live video layout.
- Change: `.myra-precall-portrait` gets `transform: translateX(-19%)`. The stacked layout below 64rem (phones, zoomed laptops) sets `transform: none`, so it is unchanged. The live call does not use this element.
- TDD: two tests added to `apps/web/src/myra/myraPanelBounded.test.ts`. RED: 2 failed, 14 passed. GREEN: 16 passed.
- Browser check (local stand-in server with the fake Anam SDK, Chromium via Playwright): card and portrait sizes are identical before and after at every width.

| Window width | Card | Portrait | Face centre before → after (px from card left) | Panel starts at |
|---|---|---|---|---|
| 1536 | 960×400 | 691×400 | 332 → 200 | 403 |
| 1400 | 960×400 | 691×400 | 332 → 200 | 403 |
| 1280 | 960×400 | 691×400 | 332 → 200 | 403 |
| 1229 (1536 at 125%) | 925×400 | 661×400 | 317 → 192 | 389 |
| 1093 (1366 at 125%) | 789×400 | 525×400 | 252 → 152 | 331 |
| 1024 | 720×400 | 456×400 | 219 → 132 | 302 |
| 911, 768, 375 (stacked) | unchanged | unchanged | unchanged | stacked |

The face centre is estimated from the image (48% of the portrait width). The screenshots themselves are kept outside the repository with the consolidation files.

## 2. Greeting — no change

The owner withdrew this item: the static "Hi, I'm Myra." heading is correct.

## 3. Google sign-in not visible — configuration, not a code defect

- `GET /api/auth/google/status` on 5273 answers 404. By design the routes and the button exist only when all three settings are present and valid.
- A presence-only check (no values printed) found no Google-related settings in the owner's `.env`. The presentation folder has no `.env` of its own.
- The server reads the three values from its environment, then only from its own project-root `.env`, not from the file named by `ANAM_ENV_PATH`.
- To enable it: the owner creates a Google Cloud OAuth client (Testing mode, scopes `openid email`, the owner as test user, redirect URI `http://localhost:5273/api/auth/google/callback`). The owner then adds `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` and `GOOGLE_OAUTH_REDIRECT_URI` to a `.env` in the presentation folder, and restarts. No assistant enters these values.

## 4. Live Myra "Sorry, I'm having trouble thinking right now." — provider-side, no app defect found

- The owner reports one occurrence. A repeated request worked at once: navigation to the dashboard and a confirmation of the location. There was no crash or disconnect.
- That sentence occurs nowhere in the application source or in the installed `@anam-ai/js-sdk`. It comes from the provider's hosted persona when its language model fails to answer in time.
- The application's navigation runs only after a tool call arrives, so the failed turn never reached it.
- Provider session logs were not accessed: that needs the provider account, which only the owner holds.
- No change was made to conversation or navigation logic, per the owner's instruction.

## 5. Choppy video for Zoom viewers — no evidence the application is responsible

- The application sets no frame rate, resolution or bitrate for the provider's video. It has no animation, filter or backdrop effect on the live video (the only keyframes are a notice fade).
- Screen-shared video in Zoom is limited by Zoom's screen-share encoding unless "Optimize for video clip" is on. The owner should test with that option and share the Edge window.
- No video settings were changed.

## Correction — December 15, 2026 (after Codex round 10)

Two statements in section 4 went beyond the evidence and are qualified here:

- **The model timeout.** "When its language model fails to answer in time" is a hypothesis, not an established cause. What is established: the sentence is not in the application source or the installed SDK, so it did not come from application code. Why the provider produced it is unconfirmed, because the provider's session logs were not examined.
- **Navigation.** "The failed turn never reached it" is not established. No client or provider log of that turn exists, so whether a navigation tool call was attempted is unconfirmed. What the owner observed: the repeated request navigated correctly, and the session continued without a crash or disconnect.

No code was changed for this item. Codex round 10 also could not render the dashboard in a browser (EPERM). The before/after screenshots in section 1 are the integrator's alone.
