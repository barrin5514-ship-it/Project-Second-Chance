# Master UI slice evidence — landing, actual avatar, guidance and demo cases (2026-12-04)

## Commits

- `52791a8` — approved public landing, actual owner-selected Myra avatar, universal dashboard guidance choice/local narrated tour, dashboard visual refinement.
- `65d822f` — six fictional demo-case gallery (frontend-only) with 16 document entries.
- `d2e7569` — completed guided-tour state; fixed 16-document count and corrupted Unicode literals.
- `041b5ad` — removed stale landing assertion, corrected sitewide-dock comment and moved focus to tour completion.
- `ef573af` — added completion-focus tests and cleaned a corrupted CSS comment; test-only change after the independently verified production checkpoint.

## Builder evidence

- Affected unit/browser tests: **62/62 affected unit tests**; **47/47** prior full UI browser suite; **5/5 landing/guidance**; **2/2 demo-case**; **4/4 final guidance** specs.
- Full UI unit suite before this slice: 1365/1365; one later parallel run had a single extraction-test timeout; that extraction suite passed **100/100** when rerun alone.
- Typecheck and build pass; publication check passes for current files.
- Visual inspection: desktop and 320px mobile landing screenshots; guided-panel and demo-case screenshots captured in the UI workspace. No horizontal overflow at 320px in focused checks.

## Independent verification

- **Codex PASS** and **Claude PASS** at clean checkpoint `041b5ad` in the isolated verification worktree: 62 affected unit tests, typecheck, build, publication check; source inspection confirmed stale assertion removal, no corrupted literals in changed web/test files (one CSS-comment em dash was noted as low/optional and has since been cleaned), completion focus, preserved routes/labels and no auto live/microphone/provider start.
- Claude noted the new completion-focus behavior initially lacked a dedicated test; a follow-up test-only commit `ef573af` now asserts focus in both the component and browser guidance specs. This test was written after the behavior, not test-first; record honestly.
- **Independent browser execution was not possible**: the verifier environment lacks Chromium. Builder browser results are not independent browser verification.

## What is implemented

- Public landing page using the owner-approved navy/gold/cream system, actual Myra avatar, four capabilities, Get Started/Sign In, privacy/legal copy and Anam attribution.
- Honest local browser-narrated Myra introduction with transcript and playback controls. No live session or microphone request on landing. **No prerecorded Anam/Dana introduction video was produced.**
- Universal “guide me or explore on my own” choice on the dashboard, with a five-step local narrated walkthrough, read-aloud, navigation, previous/next and a completion state. Switching does not lose dashboard work; no live avatar starts.
- Actual selected Myra avatar replaces the old illustration in dashboard/assistant portraits.
- Frontend-only six fictional demo cases with 16 documents/states, tasks, resources, progress and reset. Clearly labelled fictional; **not isolated backend demo accounts yet**.
- Dashboard visual refinement: serif headings, gold active navigation, layered cards.

## Outstanding / not claimed

- Live Anam/Dana voice-guided action journey (at least one complete independently verified journey remains required before Dec 10).
- Backend six-case seed/isolation/reset with real synthetic PDF/screenshot/scan files.
- Legal Support Center directory expansion; document/photo/camera/OCR enhancements; seven-day deletion implementation; full application-wide visual consistency/WCAG 2.2 AA audit; prerecorded introduction video; final presentation/video; owner visual/avatar/classroom acceptance; production readiness.
- No real records, provider spend, push, merge or deployment.
