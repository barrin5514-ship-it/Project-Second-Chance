# Demo Day / classroom runbook — Project Second Chance (2026-12-04 draft)

This runbook is for a **fictional, synthetic classroom demonstration**. It is not a production operations runbook and does not authorize real records, provider spend, public publication or live legal advice.

## 1. What is ready to demonstrate

- Public landing page with the authentic locally recorded Myra introduction, captions and transcript.
- Guided/independent onboarding choice with local read-aloud.
- Document review with uncertainty, correction/confirmation and local read-aloud.
- Guided manual entry for unreadable documents, one question at a time with read-back.
- Action plan and Legal Support Center boundaries, with local read-aloud.
- Privacy controls distinguishing local text guidance from the optional live avatar.
- Six isolated synthetic accounts: Jordan/classroom, Marcus, Taylor, Alex, Morgan and Cameron; one case and three synthetic PDFs each.
- Silent captioned two-minute demo draft and five-to-six-minute script.

## 2. What must not be presented as complete

- The complete **live saved-persona voice-guided action journey** is not implemented/verified because the saved persona lacks the required client tools.
- Owner visual and voice acceptance is pending.
- EXP-05 recovery/backup and seven-day deletion are not implemented; owner decisions D1–D5 are pending.
- External independent browser verification is unavailable because the verifier lacks Chromium.
- There is no final narrated two-minute video.
- No claim of WCAG 2.2 AA certification, production security or production readiness.

## 3. Local startup

From the UI repository:

```powershell
npm.cmd run check:publication
npm.cmd run typecheck
npm.cmd run build
```

The classroom demonstration expects:

- local API on `http://127.0.0.1:3001`
- Vite UI on `http://127.0.0.1:5173`
- health response with mode `fictional-demo`

If the API is down, the landing page health status will say the local demo service is unavailable; do not present a live journey.

## 4. Synthetic credentials and reset

- Use only the synthetic account credentials supplied outside the repository.
- Never put the shared passphrase in slides, chat, browser code, logs or screenshots.
- Registration is rate-limited (5 per hour per IP). Do not attempt to bypass it.
- The six-account seed script is:

```powershell
node scripts/seed-six-demo-accounts.mjs
```

It requires `PSC_DEMO_PASSWORD` and `PSC_DEMO_ORIGIN`. Do not echo the password. Re-running it resets the primary account's synthetic cases and verifies the six accounts. Expect the ordinary rate window if creating new accounts.

- Reset only the synthetic demonstration. Never point these scripts at real records.

## 5. Recommended classroom flow

### Two-minute version

1. Landing page: audience, four capabilities, Myra intro, privacy/legal boundary.
2. Dashboard guidance choice: guide me / explore on my own.
3. Document review: provenance, uncertainty and local read-aloud.
4. Action plan: confirmed details become possible next steps, not deadlines.
5. Legal Support Center: official referral directories and limitations.
6. Privacy: local text guide vs optional live avatar.
7. Close: synthetic only, owner/live-journey gates pending.

### Five-to-six-minute version

Use `docs/presentation/FIVE-MINUTE-PRESENTATION-SCRIPT-2026-12-04.md`. It includes the demo segment and explicit claims/limits.

## 6. Live Myra boundary

- The landing introduction is prerecorded and local; it starts no live session or microphone access.
- The optional live avatar on `/myra` is separately consent-gated and capped at 2:30. Do not start it unless the owner has authorized the session and accepts the relevant provider data flow.
- Do not claim the live avatar can complete actions until the saved-persona tools are added and a bounded live verification passes.
- Ending or unticking consent stops new audio; it does not erase information the provider already received.

## 7. Demo failure fallback

If the live service or network fails:

- use the locally served Myra introduction MP4;
- use the local text guide and read-aloud;
- show the static screenshots and silent demo draft;
- say plainly what is unavailable rather than substituting an unverified voice or faking completion.

Do not switch to a stock avatar, stock voice or ephemeral persona without explicit owner approval.

## 8. Privacy and safety during the demo

- Use only the six fictional accounts and synthetic PDFs.
- Do not type real names, case numbers, addresses, government identifiers or other real records into the demo.
- Do not show files on the desktop, browser downloads, `.env`, tokens, database files or private logs.
- Close the live avatar before leaving the demo if it was explicitly started.
- The demonstration is not legal advice, does not decide eligibility/deadlines/outcomes and does not file anything.

## 9. Instructor checklist

- [ ] API health says `fictional-demo`.
- [ ] UI loads at the local loopback URL.
- [ ] Landing intro plays locally with captions/transcript.
- [ ] Six accounts and 18 synthetic PDFs verified.
- [ ] Landing evidence and owner review package available offline.
- [ ] Silent demo draft and presentation PDF available.
- [ ] No real data or credentials visible.
- [ ] Live avatar remains off unless explicitly authorized.
- [ ] Known limitations stated aloud.

## 10. Known operational risks

- Registration/login rate limits; plan account setup before class.
- External provider/network unavailable; use local fallback.
- Windows native containment test may flake under full-suite load; it passes alone and is recorded. Do not use that flake to claim security failure or success without rechecking.
- The external verifier cannot launch Chromium; independent-browser acceptance is not claimed.
- EXP-05/deletion is not implemented; do not promise deletion beyond the existing local document/case controls.

## 11. Evidence map

- Owner acceptance package: `docs/presentation/OWNER-ACCEPTANCE-PACKAGE-2026-12-04.md`
- Presentation script: `docs/presentation/FIVE-MINUTE-PRESENTATION-SCRIPT-2026-12-04.md`
- Deck PDF: `docs/presentation/Project-Second-Chance-MASTER-DEMO-2026-12-04.pdf`
- Silent demo draft: `docs/presentation/TWO-MINUTE-DEMO-DRAFT-2026-12-04.mp4`
- Six-account evidence: `docs/evidence/SIX-ACCOUNT-SYNTHETIC-ENVIRONMENT-2026-12-04.md`
- Isolation evidence: `docs/evidence/SIX-ACCOUNT-ISOLATION-2026-12-04.md`
- Landing intro evidence: `docs/evidence/MYRA-INTRO-VIDEO-2026-12-04.md`
- Accessibility evidence: `docs/evidence/APP-WIDE-VISUAL-2026-12-04.md`
- Consolidated status: `docs/planning/CONSOLIDATED-STATUS-REPORT-2026-12-04.md`

## Addendum — 2026-12-05 (integrated candidate)

Appended; the sections above are historical and unchanged. These steps changed for the integrated candidate on
`integration/e1-s3-ui-2026-12-05` (backend `0e074c4` + UI `2f30553`, merge `dd44dbc`, frontend fix `b61f5c8`).
Full demo path and claims table: `docs/presentation/PRESENTATION-REFRESH-2026-12-05.md`.

- **§2 and §10 superseded for deletion.** An immediate-only account deletion *request* now exists (OD-61). It is
  not "deletion complete". The screen shows *requested, not yet completed*, seven calendar days **as a maximum**
  (not verified) and backup retention **unverified**. There is no recovery, undo or cancellation. Make no
  compliance, physical/third-party erasure, backup-deletion or seven-day-verification claim.
- **§3 startup.** Backend and UI are now one tree; run the checks from the integrated worktree. Integrated full
  suite, Playwright and independent review are pending; do not quote combined totals for this candidate.
- **§4 accounts.** Register one extra **disposable** fictional account (`@example.test`, 15+ character password)
  before class for the deletion beat. Never delete one of the six seeded accounts. A deleted account cannot be
  restored; register a new one to rehearse again.
- **§5 flow.** Add the Ask Myra dock and page guidance (1:05–2:30) and the deletion request (4:05–4:45), as
  timed in the refresh. Total length is unchanged.
- **§6 live Myra.** At most **one** owner-authorized live session, at most three minutes (the panel caps it at
  2:30). Use it only after the owner has confirmed the free-tier allowance on the provider dashboard before class.
  Otherwise use the §7 fallback.
- **Checklist additions.** [ ] Disposable deletion account registered. [ ] Free-tier allowance confirmed by owner,
  or live segment skipped. [ ] Live session ended and the microphone released before moving on.
