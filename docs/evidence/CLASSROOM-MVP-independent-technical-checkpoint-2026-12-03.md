# Classroom MVP independent technical checkpoint (2026-12-03)

Status: independent technical evidence for the **mocked Myra conversation classroom preview** and extraction/PDF regression correction. **Not owner acceptance, teacher confirmation, full classroom MVP acceptance or production readiness.**

## Scope and commits

| Item | Commit |
|---|---|
| Myra UI application + visual polish | `c755f3e` |
| Mocked preview browser spec | `ae03f0a` |
| External-server/Playwright verification mode | `70f2865` |
| Backend conversation route inspected | `eea4769` |
| Extraction test determinism correction | `39d6091` |
| PDF timeout bounded correction | `468602a` |
| Accepted classroom/rehearsal baseline | backend `4c60089`, UI `4843b34`, frozen fallback `e6a4316` |

## Independent classroom UI verification — Codex PASS

Exact UI `70f2865`, clean isolated worktree, preinstalled browser cache, external Vite owned by verifier, Node `spawnSync` wrapper:

- Vite started once (PID 5952, port 5183 ready).
- Playwright wrapper `status: 0`, signal null, error null; host exit 0.
- **9/9** browser tests passed in **26.9 s**, no retries.
- Verified: simulation/no-provider disclosure; scripted multi-turn replies; no conversation/guidance request; consent/context distinction without false confirmed-detail claims; safe eligibility fallback with no citations; keyboard navigation/Enter/single-line/reset/focus; 320/375 px layouts without horizontal overflow; reduced-motion on/off; named controls/live status/unique IDs; safe-fallback badge.
- Cleanup: Vite stopped, port 5183 free, no new runner/Vite/Chromium processes relative to baseline, unrelated processes preserved, worktree clean.
- Targeted UI **369/369**, typecheck PASS.
- Limitation: browser API responses are fictional mocks; no live backend/provider/real-record acceptance; accessibility checks bounded, not a full audit.

## Independent extraction/PDF correction — Codex PASS, residual containment HIGH

Exact `39d6091`:

- targeted extraction **114/114**; PDF/upload **15/15**; Helvetica **2459 ms** vs unchanged **8000 ms**.
- full maintained **1205/1205** (86 files), API **971/971** (66 files), typecheck PASS.
- no new Node processes/listeners; cleanup verified.
- Root cause: cross-file CPU contention, not functional regression; correction is sequential test execution without assertion/timeout weakening.
- **Residual HIGH OPEN:** PDF parser worker has no child-process hard kill; four-worker admission cap bounds replacements but a stuck native worker can consume capacity. Evaluation at `docs/architecture/PDF-worker-containment-child-process-evaluation-2026-12-03.md`; no implementation authorization.

## What this establishes

- The mocked conversation preview is **independently behavior-verified in Chromium** and has normal runner exit/cleanup evidence.
- The extraction/PDF regression correction is independently verified within its bounded test scope.
- The accepted classroom baseline remains preserved and is the primary Friday demonstration.
- Synthetic-only/mock boundaries are verified for the preview test harness; no provider/real-data path was exercised.

## What this does **not** establish

- Owner acceptance or teacher confirmation of classroom scope.
- Full integrated classroom walkthrough of upload → extraction/review → employment guidance → optional Myra preview.
- Full independent backend/security/production acceptance.
- EXP-05, encrypted recovery/backups/no-resurrection, epoch/CAS, publication history, provider licensing/authorization, real-law accuracy or production readiness.
- Full accessibility/screen-reader/cross-browser audit.

## Friday rehearsal guidance

- Primary: accepted baseline `4c60089`/`4843b34`/`e6a4316`.
- Optional mocked conversation preview: UI `70f2865` with explicit simulated/no-provider/no-record disclosure; use only after a controlled rehearsal in the actual demonstration environment; immediate fallback to accepted baseline if any failure.
- Do not present unverified functionality as classroom MVP or production readiness.
