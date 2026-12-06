# MYRA-L2 dashboard Option 3 and employment-notice UI — builder evidence (2026-11-30)

Builder: Claude Code (independent UI implementer for this task). Branch `feature/myra-l2-dashboard-ui`, base `2572a5bfd813626ac7f7fb11231ee4a1d628a065`.
Status: **UI-only, builder-verified. Not integrated acceptance, not end-to-end, not independently tested or reviewed.** A builder does not certify its own work; Codex/Claude independent gates and owner approval are still required.

## Scope delivered

- `/dashboard` (Option 3): sidebar navigation (`nav` "Main", `aria-current="page"`, mobile Menu toggle with `aria-expanded`), dashboard home with a welcoming Myra illustration that is always identified as an AI, a dedicated assistant page (`/dashboard/assistant`) and a floating "Ask Myra" panel (Escape closes it, focus moves into it and returns to the opener). Skip link, visible focus, focus moves to the new `h1` on view change.
- Document review (`/dashboard/review`): page provenance (page number plus excerpt), extracted, confirmed, corrected and unknown states with plain-language uncertainty copy, confirm/correct/"not in this document"/"enter it yourself" actions, the original value kept visible after correction, a partial notice that lists withheld pages and never calls them empty, a stale-conflict alert, and safe messages for stale, deleted, unavailable, error and unsupported states with no content shown.
- Employment-notice journey (`/dashboard/employment-notice`): add notice → reading → evidence → check and correct → summary and next steps. It uses only a fictional sample; there is no file input. The summary says Myra does not decide eligibility or work out deadlines and that nothing is sent or filed.
- Landing link to the preview; `main.tsx` route for `/dashboard` and `/dashboard/*`.

There is no numeric confidence score. The contract defines none, so "confidence/uncertainty" is shown through field state, unknown reasons and page states rather than invented percentages.

## Contract alignment and the UI-only boundary

Types in `apps/web/src/dashboard/extractionTypes.ts` follow `docs/architecture/MYRA-L2-extraction-contract.md` plus the **required, not yet made** parent amendment in `MYRA-L2-extraction-engine-contract.md` §12.11: completeness, per-page state and reason, typed warnings, page-relative provenance, `unknownReason`, original vs corrected value, and optimistic `dataVersion`. The persistence/API routes do **not** exist on the server at this base. All data comes from `createSyntheticExtractionClient()`, an in-memory double that labels itself `ui-only-synthetic`; the screen shows "UI-only preview with fictional data". No network, provider, AI or real record is involved.

## TDD evidence (vitest, commands run in this worktree)

| Cycle | RED (assertion failures observed against stubs) | GREEN |
|---|---|---|
| Synthetic client `extractionClient.test.ts` | 5 failed / 1 passed. The `mode` test passed against the stub because the stub already declared it; recorded honestly. | 6/6 |
| `DocumentReview.test.tsx` | 14/14 failed (elements absent) | First run 12/14. Fixed implementation (page text split by `<strong>`; stale wording); no assertion weakened. Then 14/14 |
| `EmploymentJourney.test.tsx` | 6/6 failed | 6/6 |
| `DashboardApp.test.tsx` | 12 failed / 3 passed. `'/dashboard'`→home, unknown→home and "no floating button on assistant page" were trivially true for the stub. | 15/15 |
| Landing link `FoundationLanding.test.tsx` (+1 test) | 1 failed / 7 passed | 8/8 |

Dashboard tests total 41; React warnings were checked and none were emitted.

## Verification runs (2026-11-30)

- `npx vitest run --project web`: exit 0, **24 files, 276 tests passed** (baseline before this work: 20 files, 234).
- `npm run test:api`: exit 0, 43 files, 735 passed.
- `npm test` (full, both projects in parallel): **exit 1 twice.**
  - Run 1: 1009 passed, 2 failed. `extractionContainment.test.ts` T-PS-6c/T-C-5 got launcher code 13 where 15 was expected. `extractionCore.test.ts` T-F-1 multi-page Helvetica hit a 5000 ms timeout.
  - Run 2: 1010 passed, 1 failed (the same T-PS-6c/T-C-5).
  - Both files passed in isolation (119/119), and the server project passed alone (735/735). No server file is changed by this task.
  - Assessment: the failure is load-sensitive in the engine containment and timing tests while the web project runs in parallel. It is **unresolved and not fixed here**, because the engine worktree is outside this task's scope. It is still a failed required run and must be triaged by the engine owner before any merge.
- `npm run typecheck`: exit 0. `npm run build`: success; the existing chunk-size warning remains.
- `npm run check:publication`: exit 0. `npm run test:publication`: 12/12 pass. History scans were not run, because nothing was published.

## Browser layout check (manual/configuration check, not a TDD behavior test)

A Playwright script kept outside the repository ran against `vite preview` on 127.0.0.1:4317, which was stopped afterward and its listener confirmed gone. It covered widths 320, 375, 768 and 1280, each with `reducedMotion` set to no-preference and to reduce. The densest states were exercised: review results, the journey's correction form, and the open floating panel. On every one of the 32 checks, document `scrollWidth` was at most `clientWidth`. Under reduced motion the hero animation computed to `none`. Screenshots at 375 px and 1280 px were inspected. `.dash` uses `overflow-x: clip` as a guard; the screenshots showed no clipped content.

## Risk and requirement links

- No False Hope / R17: stated dates are labelled "not a deadline", and no deadline, eligibility or outcome is produced.
- R14: withheld pages are never shown as empty and never presented as text.
- Fictional-only boundary: synthetic sample, no file input, no real records, nothing sent or filed.
- Unrelated risks remain OPEN. This UI activates no persistence, API, AI or provider capability.

## Limitations

- UI-only. There is no server persistence or API, no authentication or CSRF wiring for extraction routes, and no real extraction run from the UI.
- Corrections live only in memory and are lost on reload.
- The unsupported state promises manual entry only "once connected". The contract forbids arbitrary field creation, so manual entry for documents with no fields needs a contract decision.
- The assistant gives pre-written answers. It is not connected to Mira/Nuance or any AI.
- The floating button can overlay content while scrolling on small screens. Content has bottom padding, but there is no scroll-aware hiding.
- Option 3's design source was not found in the repository. The layout follows the assignment's description, not a reviewed mock.
- No Playwright e2e spec was added to the maintained suite. The layout check was a one-off script.

## Integration needs

1. A reviewed parent-contract amendment (§12.11), then encrypted persistence and the four authorized routes.
2. An `api`-mode `ExtractionReviewClient`: same-origin, CSRF header, no-store, mapping 404→`deleted`, 409→`stale`/`conflict`, and 503→`unavailable`.
3. Real case/document selection from `casesClient` in place of the `SYNTHETIC_*` ids. Authentication gating for `/dashboard`.
4. A maintained Playwright spec for keyboard, focus and narrow-viewport checks, plus independent accessibility review.
5. Triage of the load-sensitive engine containment test before any merge gate.
