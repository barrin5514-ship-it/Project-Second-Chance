# Owner actions required — 2026-12-04

These are the currently known owner decisions/actions. They do not authorize provider spend, real records, publication, merge or deployment.

## 1. Add the controlled client tools to the saved Anam persona

**Needed for:** a real end-to-end live Myra-guided journey and document-review assistance.

- Saved persona: `e2e06a71-3bef-40c6-abe3-629c212c01e8`
- Preserve: Mia avatar `e9d42cb2-cfb1-479e-ada5-2b45150d024e`, Dana voice, approved system prompt and expressivity.
- Add three client tools: `navigate_to_section`, `propose_draft_response`, `propose_review_correction`.
- Do **not** substitute an ephemeral persona without explicit owner approval.
- Exact Lab/API steps, JSON schemas and verification sequence: `docs/planning/ANAM-SAVED-PERSONA-TOOLS-OWNER-STEPS-2026-12-04.md`.
- **Estimated setup:** 15–25 minutes. **Then:** 1–2 hours of authorized live verification.

## 2. Choose the EXP-05 / OD-61 reconciliation decisions

**Needed for:** any implementation of the approved seven-day deletion option.

Decisions requested in `docs/architecture/EXP-05-OD61-RECONCILIATION-PROPOSAL-2026-12-04.md`:
- **D1:** May non-content deletion-control tombstones/ledger records outlive seven days? If yes, maximum retention and prohibited fields.
- **D2:** Are encrypted backups in scope for the seven-day bound, or must backup restore be disabled and backup copies disclosed?
- **D3:** Confirm the Anam/provider-held session-data disclosure; no physical/third-party erasure claim.
- **D4:** Confirm irreversible no-recovery UX and that the 30-day recovery design is not implemented.
- **D5:** Explicitly authorize implementation and independent security verification of an OD-61-compatible path. Until then EXP-05 remains OPEN/HIGH.

## 3. Choose an independent browser verification option

**Needed for:** independent reviewer browser assertions. Chromium exists and a direct verifier-worktree run passed landing 2/2, but the BGLAD Codex sandbox blocks browser launch under both tested sandbox modes.

Options in `docs/planning/INDEPENDENT-BROWSER-ENVIRONMENT-OPTIONS-2026-12-04.md`:
- allow the installed Chromium executable/loopback test port under a narrow verifier policy; or
- provide a loopback-only independent browser runner.
Do not use `danger-full-access`, disable the Chromium sandbox, or weaken browser tests.

## 4. Visual acceptance of the refined landing page

Review the three screenshots and confirm the latest owner-approved simplification:
- `docs/presentation/design/LANDING-REFINEMENT-DESKTOP-2026-12-04.png`
- `docs/presentation/design/LANDING-REFINEMENT-MOBILE-2026-12-04.png`
- `docs/presentation/design/LANDING-REFINEMENT-TABLET-2026-12-04.png`
- Evidence: `docs/evidence/LANDING-REFINEMENT-2026-12-04.md`

## 5. Owner live persona confirmation

Confirm Mia/Dana/prompt/expressivity and run the authorized live guided-action verification after action 1. This remains the gate for claiming the live journey complete.

## 6. Six separate synthetic demo accounts

The checked-in seed script `scripts/seed-six-demo-accounts.mjs` creates six separate synthetic accounts through the normal registration path after the registration-rate window resets. It is deliberately delayed/paced rather than bypassing the limiter. Once the run is confirmed, the owner needs only the synthetic credentials (stored outside the repository) and should not reuse them for real services.

## 7. Teacher/classroom acceptance

Final feature-lock/classroom acceptance remains separate; no acceptance or seven-day deletion compliance is claimed yet.

## Six-account state update — 2026-12-04

- Five separate synthetic accounts and one case/3 PDFs each are seeded.
- The sixth registration hit the normal limiter. A delayed rerun after the normal window will finish the six-account environment; no bypass is authorized.
- Do not treat the six-account requirement as complete until that run succeeds and is recorded.
