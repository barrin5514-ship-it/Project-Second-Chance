# Classroom fallback readiness check — frozen `e6a4316`

**Date:** 2026-12-04 (early morning)
**Status:** builder-executed fallback readiness check. Not independent verification, owner acceptance, production readiness or a replacement for the final candidate.

## Purpose

The final demo candidate runs on the L2 persistence backend with the refreshed UI at `0bf618a`. The owner also has the frozen UI-only classroom fallback at `e6a4316`. This check confirms that fallback can still start and render its dashboard independently, so it remains a usable backup if the candidate fails during the classroom demonstration.

## What was checked

- Created a detached worktree at `e6a4316ad0c84cb556738d0b8909494981c5f321` (clean, no source changes).
- Exposed the existing installed dependencies through a disposable `node_modules` junction; no dependency installation or download.
- Started the frozen Vite UI on a separate port (`5183`) while the candidate continued running on `5173`.
- Requested `/dashboard`: HTTP **200**.
- Captured the rendered dashboard. The page displays the older UI-only synthetic dashboard: “Welcome back”, Myra introduction, the document-review card, the employment walkthrough steps, the “what this preview does not do” boundary, and the Ask Myra control. It uses no API, provider, real record or live avatar.
- Screenshot (external, synthetic only): `fallback-e6a4316-dashboard-2026-12-04.png` in the owner-evaluation folder.
- Screenshot SHA-256: `12066a436e1e58e003ff6d4fccf35e0d69242dcf5fca818115ed5c4f23c982f4`.
- Stopped only the fallback server process that listened on 5183 (PID validated); port 5183 released. The candidate on 5173 and API on 3001 were unaffected.

## Owner fallback procedure

If the candidate fails before or during the classroom demonstration:

1. Stop the candidate UI and API only if they are your own processes; verify ports 5173/3001 are free.
2. From the fallback worktree at `e6a4316`, run `npm.cmd run dev:web` (or `node node_modules/vite/bin/vite.js --port 5173 --strictPort`).
3. Open `http://127.0.0.1:5173/dashboard`.
4. Describe it accurately: **frozen UI-only synthetic fallback, older interface, no live Myra, no API, no provider, no real records.**
5. Do not present the fallback as the refreshed final candidate.

The fallback can also be run on a separate port while the candidate is running (as this check did), but for a clean classroom switch use port 5173 after stopping the candidate.

## Limitations

- This is a builder check, not independent verification. The frozen fallback retains its earlier independent evidence at its own checkpoint.
- The fallback does not include the refreshed visual design, interactive dashboard Myra chat, sitewide Myra helper or final session-privacy corrections.
- Its dependencies are exposed through a junction to the current UI worktree; removing that worktree's `node_modules` would break the fallback startup until dependencies are restored.
- No provider, Anam/avatar, real record, credential, merge, push, deployment or spending was involved.
