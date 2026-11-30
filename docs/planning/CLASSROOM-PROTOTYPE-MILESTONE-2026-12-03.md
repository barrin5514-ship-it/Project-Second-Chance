# Classroom prototype milestone — owner testing Dec 3, classroom Dec 4

Added 2026-11-30 at owner direction. This is an interim milestone; it does not replace the approved MVP, December 14 capstone target, or security/independent verification gates.

## Targets

- **Thursday, December 3:** owner testing of the classroom prototype.
- **Friday, December 4:** classroom prototype demonstration.
- **December 14:** secure, functional capstone demonstration.
- **Complete MVP:** all approved requirements implemented and independently verified.

## Lane status at addition

| Lane | Current checkpoint | State | Dec 3/4 risk |
|---|---|---|---|
| Persistence | `feature/myra-l2-persistence` `d7a7ad4` | CP-P0–P3 implemented; local 995/995 + 761/761; final independent verification pending | Medium: API integration not started |
| Dashboard/UI | `feature/myra-l2-dashboard-ui` `085f6f0` | Builder UI complete; independent Codex requires floating-assistant/full-suite corrections | Low for UI-only demo; high for API-integrated demo |
| API | Not started | CP-P4/P5 required next | High: Dec 3 integrated owner testing unlikely without immediate implementation |
| Document engine | `feature/myra-l2-document-extraction` `2572a5b` | Conditional owner acceptance; T-PS-6c corrected/verified | Low; maintenance/independent recheck only |

## Honest classroom-prototype boundary

A **UI-only synthetic walkthrough** of dashboard, document review, employment journey, action plan, privacy and court guidance is plausible by December 4 using existing synthetic clients and explicit UI-only labels.

It is **not** an integrated secure end-to-end prototype until:
- CP-P2/P3 exact independent verification passes.
- CP-P4/P5 API routes exist and pass security/contract tests.
- UI API client is wired and independently verified.
- No fake integration, real records or security claims are made.

Owner testing on December 3 must therefore distinguish:
1. synthetic UI walkthrough (achievable but not integrated), and
2. secure integrated prototype (at material risk).

No scope reduction or verification waiver is authorized.

## Critical path to Dec 3 testing

1. Persistence exact independent approval (hours).
2. UI independent corrections/browser verification (hours).
3. CP-P4 capability/extract/read routes (1–2 days).
4. CP-P5 PATCH review route (1 day).
5. Minimal UI API integration for synthetic documents (1–2 days).
6. Independent smoke/security verification (0.5–1 day).

Earliest plausible integrated Dec 3 testing requires immediate API work and no new blocking finding. If CP-P4/P5 or integration verification slips, the Dec 3 session should be presented as a labeled UI-only prototype preview, not an integrated acceptance.

## ETAs

- Persistence independent acceptance: **Dec 1**.
- Dashboard independent acceptance (UI-only): **Dec 1**.
- API routes CP-P4/P5: **Dec 2–3** best case.
- UI/API synthetic integration: **Dec 3–4** best case.
- Integrated classroom prototype: **at risk for Dec 3**, possible Dec 4 only with prompt closure.
- December 14 capstone vertical slice: plausible.
- Complete approved MVP: most likely **Dec 20–24**.
