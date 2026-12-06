# Myra sitewide video companion — architecture assessment (2026-12-05)

Requirement recorded in `docs/planning/CLASSROOM-MVP-ACCEPTANCE-PACKET-2026-12-03.md` (items M1–M10). This
assessment maps the current frontend against that requirement. It authorises no provider session and no design
redesign beyond what the requirement needs.

## Current architecture

The web client is a **multi-page application**. `apps/web/src/main.tsx` reads `window.location.pathname` and calls
`root.render(...)` once per document with a single page component (`FoundationLanding`, `AccountPage`, `CasesPage`,
`LegalPage`, `/myra`, `/dashboard`). There is no client-side router and no persistent shell above the page.

`MyraSitewideDock` is rendered only by `main.tsx` for `/account`, `/legal` and `/cases`. It mounts
`AnamMyraPanel` **inside the drawer**, and only while the drawer is open. The dashboard and `/myra` render their own
`AnamMyraPanel` instead.

## Findings against M1–M10

| ID | Current behaviour | Verdict |
| --- | --- | --- |
| M1 desktop PiP with adjustable size | No picture-in-picture surface and no size control; only a drawer panel | **MISSING** |
| M2 mobile non-obstructing | The drawer overlays page content; no collapsed companion bar | **MISSING** |
| M3 Mia/Dana | Saved persona and avatar identifiers are configured server-side; no stock override | PRESENT (provider-side confirmation still owner-owned) |
| M4 continuity across pages | Every internal navigation is a full document load, so the live session, captions and token are destroyed | **BROKEN** |
| M5 minimise/expand/restore | Closing the dock unmounts `AnamMyraPanel`; there is nothing to restore | **BROKEN** |
| M6 voice-first actions | Voice control, dictation, document assistance and the three client tools exist; `navigate_to_section` performs `window.location.assign(section.path)`, which reloads the page and ends the session | **PARTIAL — navigation breaks the session** |
| M7 typing/captions/keyboard/manual | Captions, transcript, keyboard focus handling and manual controls exist inside the panel; they are lost on navigation because the panel unmounts | **PARTIAL** |
| M8 consent/privacy/security confirmations | Explicit consent gate, no auto-start, deletion requires manual confirmation; voice refuses deletion and passwords | PRESENT — must be preserved |
| M9 truthful fallback | Unavailable states are explicit; no stock avatar substitution | PRESENT, must survive the refactor |
| M10 no restart / no extra token mints on navigation | Each navigation reloads the document and therefore can mint again | **BROKEN** |

## Recommended approach

1. **Persistent shell.** Render one root application shell that owns two slots: the page content and a single
   `MyraCompanion` host. The shell intercepts same-origin internal link clicks and `popstate`, loads the target page
   component, and swaps only the page slot. The companion host is never unmounted.
2. **Companion host owns the session.** The Anam panel moves into the shell-level host. Minimise/expand and size
   changes are presentation state, never mount state. One session per document; closing the companion must be an
   explicit end, not an incidental unmount.
3. **Desktop PiP with adjustable size.** Fixed-position video surface alongside the page, with small/medium/large
   sizes persisted locally, a minimise control and an expand/restore control.
4. **Mobile.** A collapsed companion bar at the bottom with safe-area spacing, expanding to a sheet that does not
   cover primary controls; page content receives matching bottom padding while it is open.
5. **Navigation intent.** `navigate_to_section` must drive the shell router (with its existing user-confirmation
   step) rather than `window.location.assign`, so a confirmed navigation keeps the session, captions and transcript.
6. **Preserve controls.** Consent gate, no auto-start, per-session cap, truthful fallback, captions live region,
   keyboard operability, and the voice refusals for deletion/passwords/submission stay exactly as they are.

## Risks and test needs

- Client-side page swaps must re-run each page's own data loading and auth checks; a stale page must not display
  another user's data.
- Deep links and direct loads must still work (the server serves the same shell for every path).
- The existing landing content must not change; the pending phone-viewport disclosure decision is tracked separately.
- Tests must count token mints across navigation to prove M10, and must assert the panel element identity is
  preserved across a swap to prove M5.

No implementation is claimed by this document. Status stays PENDING in the acceptance packet until independent
browser verification exists.
