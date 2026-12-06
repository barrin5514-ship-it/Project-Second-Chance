# MYRA L2 UI — fixes for independent review findings UIV-01 / UIV-02 (2026-11-30)

Builder: Claude Code (UI implementer). This is builder evidence, not independent verification.
Scope: UI-only, synthetic data, fetch-injected API client. No server, integration, push or merge.
Reviewed commit: `2534464da74143be88aee1f79c44ca02cab130c3` (Codex verdict CHANGES_REQUIRED, see
`MYRA-L2-independent-ui-verification-2026-11-30.json`, committed unchanged alongside this record).

## Findings addressed

| ID | Defect | Fix |
| --- | --- | --- |
| UIV-01 | After a field save reported `deleted`, extracted values, excerpts and edit controls stayed on screen under the alert (`DocumentReview.tsx` `ReadyView.change`). | `ReadyView` now calls `onDeleted`; `DocumentReview` replaces the loaded extraction with `{ kind: 'deleted' }`, renders only an alert (no values, excerpts, drafts or controls) and moves focus to the review heading. Other failures (conflict/invalid/unavailable) keep the review visible so the owner can retry. |
| UIV-02 | `warnings` were cast (`as WarningView[]`) without validation, so `null`/unknown/malformed entries reached the renderer and could crash it (`extractionApiClient.ts` ready and unsupported branches). | New `mapWarnings` validates each entry against the closed engine code set (page-list codes need a non-empty array of integers ≥ 1; count codes also need an integer count ≥ 1; `no-usable-text` takes no fields) and rebuilds it from contract fields only. Any malformed entry throws inside the mapper, so the whole response maps to the closed `unavailable` failure. No renderer-side catch was added. |

## TDD evidence

Tests were written before the implementation change and run against the unmodified implementation.

- Independent regression tests (Codex): `apps/web/src/dashboard/IndependentReview.test.tsx` — 2 tests, assertions unchanged.
- Builder tests added:
  - `DocumentReview.test.tsx`: deletion on confirm removes every value/excerpt/group/button and focuses the heading; deletion on save discards the typed draft; non-deletion failure keeps the review (regression guard, passed before and after).
  - `extractionApiClient.test.ts`: 14 malformed ready-warning cases, 3 malformed unsupported-warning cases, well-formed warnings normalized to contract fields only, `no-usable-text` accepted on unsupported.

RED (`npx vitest run` on the three files, unmodified implementation): exit 1, 22 failed — both independent tests,
both UIV-01 builder tests (`expect(element).not.toBeInTheDocument()`), all 17 malformed-warning cases (`expected { ok: true … }
to deeply equal { ok: false … }`) and the normalization case (extra key passed through).

GREEN (same three files, after fix): exit 0, 3 files, 92 tests passed.

## Verification on the working tree before commit

| Command | Exit | Result |
| --- | --- | --- |
| `npx vitest run --project web` | 0 | 28 files, 372 tests passed |
| `npm run typecheck` | 0 | no errors |
| `npm run build` | 0 | built; existing >500 kB chunk-size warning only |
| `npm run check:publication` | 0 | no prohibited content |
| `npm run test:publication` | 0 | 12/12 passed |

## Limitations

- The Codex evidence lists `tests/e2e-ui/independent-review.spec.ts`; that file is not present in this worktree, so it was not run. The Playwright UI suite was not run in this pass.
- `DashboardApp` still holds the prior extraction object in its own (unrendered) state after a deletion; only the rendered view is cleared. No value from it is displayed.
- No server route exists on this branch; client tests use a fetch double and certify no server behavior.
- These results need independent re-verification of the exact commit by Codex and owner approval; this record is not a PASS.
