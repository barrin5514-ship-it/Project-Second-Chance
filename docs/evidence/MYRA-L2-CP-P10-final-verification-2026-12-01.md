# CP-P10 final verification record (2026-12-01)

Append-only record for the CP-P10 UI snapshot. This records independent Codex results and builder synthetic end-to-end runs; it is not owner acceptance, merge approval, publication approval or a security certification.

## Codex exact-commit verification — UI `a6d899e3976858b98b79264404086a9f8c29de8b`

Independent Codex verification of the clean isolated UI commit (parent `5698cd6`) after credits were restored:

- Full maintained suite: **1264/1264 passed**, 77 files, 364.28 s runner, one attempt, no retry-to-pass.
- `typecheck`, `build`, `check:publication`, `test:publication` (12/12) and `verify:secrets`: **PASS**; explicit strict typecheck of the excluded `.mts` probe: PASS.
- **UI-R9 CLOSED**: both pending extraction and pending acknowledgement switch tests pass; the new selection remains actionable while stale completions stay generation-guarded.
- **UI-R4..UI-R8 REMAIN CLOSED**: session revalidation/clearing, empty-case selector, case-switch rejection/latest-wins, stale-result isolation and pre-spawn port checks remain intact; no new disclosure found in the reviewed diff.
- **Chromium real-browser probe PASS** (independent): `ok:true`, warning seen, deletion date, manual entry and confirmed manual assertion, no page errors; ports free afterward.
- **Firefox real-browser probe PASS** (independent, focused retry): `ok:true`, warning seen, deletion date, manual entry and confirmed manual assertion, no page errors; ports free, temp runtime removed. Firefox required disabling its content/GMP crash sandbox under Codex's workspace-write sandbox; this limitation is recorded and matters only for the verifier sandbox environment.

Prior rounds: Codex verified `20c82b2` (full 1257/1257) with UI-R4..R8 findings, `5698cd6` (full 1262/1262) with UI-R9, then `a6d899e` with full 1264/1264 and all findings closed. Builder RED/GREEN evidence for UI-R4..R9 is in `MYRA-L2-CP-P10-ui-codex-R4-R8-fixes-2026-12-01.md`.

## Synthetic end-to-end browser workflow (builder evidence, final probe version)

`scripts/live-dashboard-browser-probe.mts` now runs the full synthetic path against the real persistence backend:

1. create synthetic account, case and PDF with extractable text through the UI;
2. stage an outdated extraction generation in the real private store, restart the backend;
3. browser-verify the persistent Option B warning and its deletion datetime, then **Delete the earlier review now**;
4. **Run the review** through the local extraction engine and verify the extracted case number `FICT-0001` is shown in the review;
5. create/edit/confirm a manual assertion and verify the “provided by you” provenance label.

Final builder results on the committed probe:

| Engine | Result | Warning | Deletion ISO | Review ran | Manual create/edit/confirm | Page errors |
|---|---|---|---|---|---|---|
| Chromium | **PASS** | yes | `2027-01-01T02:44:51.642Z` | yes | yes | none |
| Firefox 159.0 | **PASS** | yes | `2027-01-01T02:45:15.888Z` | yes | yes | none |

Both runs used isolated synthetic runtime data, observed real loopback API responses, made no provider/external transmission, and cleaned up temp/server/Vite state. Builder runs are not independent verification; Codex independently verified the earlier probe version on both engines (above), and final-probe diagnostics are recorded separately.

## Remaining limits / open gates

- WebKit is not installed/exercised; Chromium and Firefox are the verified engines.
- Codex's Firefox run required disabling Firefox content/GMP crash sandbox inside its verifier sandbox; this is not application behavior and must not be generalized to a security claim.
- Publication-history blocker `19c3e8a:.probe-a7/out.txt` remains OPEN; no history rewrite/push/publication occurred.
- Owner acceptance, merge, security certification, publication and integration gates remain OPEN.
- The final branch may add docs/diagnostic-only commits after `a6d899e`; application source remains the Codex-verified snapshot. No push, merge, deployment, real records or provider transmission occurred; frozen `e6a4316` preserved.

## Final exact-commit Codex verification — UI `97f05b25532c04609fcf1c4f3aa3393d11946715` — PASS

Codex independently verified the final UI commit in the clean isolated clone:

- Provenance: parent `6b9993b`; exact detached checkout; clean before/after; diff `6b9993b..97f05b2` is **one trailing blank-line deletion in the diagnostic probe only** (zero additions), `git diff --check` exit 0; no application, test or config change.
- Full maintained suite at the application snapshot `6b9993b`: **1264/1264 passed**, 77 files, 331.37 s runner, one attempt; typecheck/build/check:publication/test:publication (12/12)/verify:secrets PASS; explicit strict check of the excluded diagnostic probe PASS. Because `97f05b2` is whitespace-only in the diagnostic, Codex correctly did not rerun the suite and recorded the parent-suite evidence as applicable.
- Independent final browser probes on exact `97f05b2`:
  - **Chromium PASS**: `ok:true`, warning seen, deletion datetime, review ran, manual entry, confirmed manual assertion, no page errors.
  - **Firefox PASS**: same required fields; Firefox required the verifier's `MOZ_DISABLE_CONTENT_SANDBOX=1`, `MOZ_DISABLE_GMP_SANDBOX=1`, `MOZ_CRASHREPORTER_DISABLE=1` environment.
  - Ports 3001/5173 free afterward; no synthetic runtime directories left; working tree clean.
- **Verdict PASS** for the final snapshot, with limitations: WebKit not exercised; publication-history blocker remains open; Firefox sandbox settings are verifier-environment-specific; parent suite is prior evidence for the whitespace-only commit.

Additional builder security checks at this snapshot: `npm audit` **0 vulnerabilities**, `npm audit --omit=dev` **0 vulnerabilities**, secret self-tests **7/7**, publication self-tests **12/12**.

This closes the CP-P10 independent-verification gate for the UI snapshot. It does not close owner acceptance, merge, security certification, publication-history disposition or any other owner gate.