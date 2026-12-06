# Design direction delta — 2026-12-06

Owner-approved reference: the attached dashboard image. This records the measured difference between that reference
and the current integrated build, plus the constraints for the visual round. Backend behaviour, security controls and
provider limits are unchanged; no external design skill or dependency is installed.

## Reference vs current (1440×900)

| Area | Approved reference | Current build |
| --- | --- | --- |
| Myra on the dashboard | A tall **right-hand video card** inside the welcome area: avatar header, "Myra video companion", a status pill, a size row (Small / Medium / Large / Minimise Myra), disclosure panel, FaceTime-style video stage and "What Anam receives and keeps" | A **small floating pill** bottom-right ("Myra video companion / Expand Myra"); the welcome area has no Myra column |
| Dashboard rhythm | Three zones: navy sidebar, main column (welcome + guidance + Myra preview), Myra video column | Two zones plus a floating companion; the main column runs full width |
| Controls | Size and minimise are first-class, always visible in the card header/row | Hidden until the floating panel is expanded |
| PiP transition | Integrated card transitions to a clean FaceTime-style PiP when navigating | PiP exists, but the dashboard starts collapsed and feels detached |
| Typography/spacing | Calm cream canvas, serif display headings, restrained borders | Same palette and type family, but denser cards and heavier nesting |
| Mobile | Companion must not obstruct content | Bottom bar/sheet exists; needs re-check after the new layout |

## Implementation direction (bounded)

1. On `/dashboard`, render the companion as an integrated right column inside the welcome section at desktop widths
   (roughly ≥1200 px), matching the reference card: header, status pill, size row, disclosure, video stage, details.
2. Keep the same single companion session: moving between pages keeps the one host; on other pages it becomes the
   clean FaceTime-style PiP in the corner, and returning to `/dashboard` restores the integrated card without
   restarting the session or re-minting a token.
3. Preserve every control and state: sizes, minimise/expand, consent gate, simulated/unavailable/live labels,
   captions, keyboard access, English/Spanish and the truthful English-live-voice note.
4. Polish only where the reference is cleaner: consistent card spacing, lighter borders, one heading hierarchy.
5. Mobile at 375×667: no horizontal overflow, primary controls reachable with the companion collapsed or expanded.
6. No backend, auth, RAG, deletion or spending changes. No new dependency, no external skill install.

## Evidence required

Desktop 1440×900 and mobile 375×667 screenshots of the dashboard, plus a PiP screenshot after navigating to another
page, committed under `docs/presentation/design/2026-12-06-after/`. Existing tests keep their behavioural coverage;
structural tests may be updated for the new layout only.

## Design-skill assessment

No external frontend-design skill or dependency is installed or needed. The project already has the BMAD UX skills
(`bmad-ux`, `bmad-agent-ux-designer`) available in this workspace, and they are sufficient to structure the critique
and acceptance criteria; the reference image is the authoritative visual target. Installing third-party design skills
would add supply-chain and style-drift risk for no demonstrated benefit, so it is not proposed. Any future install
needs separate owner approval.

Repeatable capture: `scripts/capture-design-screenshots.mjs` renders the desktop, mobile and PiP images so the owner
and the independent verifier compare the same frames.
