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

## Legal Support Center addition — 2026-12-04

- UI commit `4b2252b` adds a dashboard **Legal Support Center** with six official pathways:
  - Legal Services Corporation civil legal-aid finder
  - LawHelp.org
  - USAGov legal-aid directory
  - ABA Free Legal Answers
  - ABA state/local lawyer-referral directory
  - NLADA legal-aid/defender organization context
- Each resource displays its official sponsor, best use, limitations, and civil/criminal distinctions. The page states that a directory is not legal advice, eligibility, representation, a partnership or a ranking, and that no provider information is shared automatically.
- Consultation-preparation guidance and a local browser read-aloud control are included; no provider API, patient/user data or external sharing occurs.
- Builder tests: LegalSupportCenter unit tests and DashboardApp navigation pass; legal-support browser specs **2/2** (links/limitations/no-provider requests and 320px overflow).
- **Independent Codex PASS and Claude PASS** at clean checkpoint `4b2252b`; a follow-up CSS-only gold treatment for the read-aloud button was committed as `bfff525`.
- **Limitations:** external directory availability/hours/eligibility were identified from official pages/search results but cannot be continuously verified from this sandbox; a national directory is not a local provider guarantee. Full local jurisdiction/provider discovery and live contact verification remain outstanding.

## App-wide page guidance — 2026-12-04

- UI commit `1f484c1` adds local page-aware guidance to the sitewide Myra dock on `/account`, `/cases` and `/legal`.
- Each page offers “Guide me on this page” or independent exploration, shows a short page-specific step list, supports previous/next, read-aloud where the browser supports it, and ends with an explicit completion state.
- It never asks for a password, never starts the live avatar or microphone, makes no provider request and does not claim to see private case data.
- Builder affected unit tests **4/4 sitewide/page-guidance**; browser sitewide spec **4/4**. Independent focused verification was requested at `1f484c1`.
- The guide is local browser narration/navigation, not Dana’s live Anam voice; form entry/assisted data entry remains outstanding.

## App-wide page guidance verification — 2026-12-04

- UI commits `1f484c1`, `baf67e7`, `ad903c9`, `6cbd068` add and correct local page-aware guidance in the sitewide Myra dock for `/account`, `/cases` and `/legal`.
- Guidance offers a guide/independent choice, page-specific steps, read-aloud, explicit completion, accurate destination links (Document review, Legal Support Center) and focus management. It never requests a password, starts a live avatar/microphone or calls a provider.
- The dashboard guided walkthrough now correctly targets the actual Legal Support Center (`legal-support`) for human-support help; court records remain a separate lookup page.
- **Independent Codex PASS and Claude PASS at `6cbd068`** after two traceable corrective commits; Codex and Claude tested the affected unit/typecheck/build/publication checks. Builder browser evidence: 5/5 guidance and 4/4 sitewide specs.
- Independent browser execution remains unavailable because the verifier lacks Chromium.
