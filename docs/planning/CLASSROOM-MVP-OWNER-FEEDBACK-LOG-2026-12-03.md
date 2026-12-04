# Classroom MVP owner evaluation feedback log (2026-12-03)

Status: awaiting owner Step 1 feedback. Synthetic-only evaluation. No design changes are authorized from this log without explicit owner approval. This is not classroom/production acceptance.

## Evaluation environment

- Application: `http://127.0.0.1:5173/`
- Accepted backend/UI: `4c60089` / `4843b34`
- Frozen fallback: `e6a4316`
- Optional preview: `70f2865` (separate; simulated)
- Owner materials (external, not committed): fictional credentials, synthetic PDF, feedback form, walkthrough.

## Feedback classification

| ID | Step | Type (defect / usability / future) | Observation | Owner-confirmed? | Disposition |
|---|---|---|---|---|---|
| — | Step 1 | — | Awaiting owner feedback | No | Pending |
| — | Step 2 | — | Not started | No | Pending |
| — | Step 3 | — | Not started | No | Pending |
| — | Step 4 | — | Not started | No | Pending |
| — | Step 5 | — | Not started | No | Pending |
| — | Step 6 | — | Not started | No | Pending |
| — | Step 7 | — | Not started | No | Pending |
| — | Step 8 (optional preview) | — | Not started | No | Pending |

## Pre-identified observations (not owner-confirmed)

- Possible wide-layout usability issue: the `/myra` simulated-preview question textarea appears narrow relative to the desktop layout in captured screenshots; mobile layout looked clean. **Not a confirmed defect; no change authorized.**
- No full screen-reader/cross-browser audit has been completed; this is a documented verification limitation, not a new owner-confirmed defect.
- PDF worker containment HIGH and EXP-05 production findings remain separate and OPEN; they are not classroom evaluation defects.

## Rules for recording feedback

1. Record the owner's exact observation without embellishment.
2. Classify as defect, usability improvement, future enhancement, or no-action.
3. Do not implement a design change without explicit owner approval.
4. Do not grant final classroom acceptance on the owner's behalf.
5. Preserve accepted baseline; any optional-preview issue must remain isolated from the baseline until verified.
6. After evaluation, stop only owned demo processes, verify PIDs/ports, and preserve evidence.

## Final integration environment (late 2026-12-03, builder-run)

- Application: `http://127.0.0.1:5173/`; API health: `http://127.0.0.1:3001/api/health` (200, fictional-demo).
- UI code checkpoint: `0bf618a` (independent Codex + Claude PASS; docs `c9ba9f5`); persistence backend code `8661ec9` (docs `1c60eac`); isolated synthetic runtime.
- Demo account: `demo.owner.2026@example.test` (fictional); case: “Final Demo Synthetic Case”; uploaded synthetic PDF. No real data.
- Frozen fallback remains `e6a4316`; accepted baseline `4c60089`/`4843b34` preserved.
- No live provider/Anam/avatar/voice session; Myra is local simulated text. No owner feedback has been received at the time of this record.

## Builder-observed usability note (not owner-confirmed)

| ID | Step/area | Type | Observation | Owner-confirmed? | Disposition |
|---|---|---|---|---|---|
| B-01 | Sitewide Myra helper, mobile (390px) | usability improvement | With the helper panel open, the round **Ask Myra** launcher remains visible above the panel and can cover the top explanatory text; the Close control stretches full-width. The panel remains closable by keyboard/mouse and the 320px Playwright bounds/overlap checks pass. | No | Recorded for post-demo refinement (e.g., hide the launcher while open and keep Close compact on narrow screens). Not changed before 2026-12-04 to preserve the independently verified `0bf618a` checkpoint. |

- Desktop dashboard assistant opens in-flow and pushes content down; this is intentional to avoid covering text and is covered by existing overlap tests.
- The `/myra` page conversation form and container are now styled; the earlier narrow-textarea observation remains historical/preliminary, not owner-confirmed.

## Demo environment recovery check (2026-12-04, early morning)

- During repeated verification/video setup sign-ins, the local account rate limiter returned “Too many attempts. Wait a few minutes and try again.” No account or data was lost.
- The API was restarted with the **same isolated synthetic runtime**; health returned 200. A single sign-in with the synthetic demo account then succeeded, and the “Final Demo Synthetic Case” plus uploaded synthetic PDF were visible.
- Current demo environment after restart: UI PID **37364** on 5173; API listener PID **25984** (launcher **25720**) on 3001. All data is synthetic and disposable.
- Do not perform repeated failed sign-in attempts immediately before the classroom. If the rate limit appears, restart the API with the same runtime or wait for the limit window; do not create or use real accounts.
