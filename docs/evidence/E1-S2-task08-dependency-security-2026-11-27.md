# E1-S2 Task 08 — development dependency security assessment

Date: November 27, 2026. Performed only in the safe sanitized workspace. No owner runtime, original repository, remote push or history rewrite used.

## Historical versus current

| Audit | Historical (2026-11-26) | Before updates (Task 08) | After scoped updates |
|---|---:|---:|---:|
| Full `npm audit` | **9: 4 moderate, 3 high, 2 critical** | **9: 4 moderate, 3 high, 2 critical** | **6: 3 moderate, 1 high, 2 critical** |
| `npm audit --omit=dev` | **0** | **0** | **0** |

The historical count was stable, but the advisory set is current: the six remaining packages are `vitest` (critical, direct), `tinypool` (critical, transitive), `vite` (high, transitive/nested), `@vitest/mocker` (moderate, transitive), `vite-node` (moderate, transitive) and `esbuild` (moderate, transitive).

## Scoped updates applied

- `@playwright/test` 1.49.1 → **1.65.1**
- `tsx` 4.19.2 → **4.23.15**
- `vite` 6.0.3 → **6.4.6**
- `vitest` 2.1.8 → **2.1.9**
- `package-lock.json` regenerated from the exact lockfile; no `npm audit fix --force`, no overrides, no major framework change.

These updates remove the historical Playwright/`tsx`/direct-Vite/old-esbuild findings. Remaining findings are rooted in Vitest 2.1.9’s nested Vite 5 / tinypool tree.

## Applicability assessment

- All remaining findings are **development/test/build tooling**, not production runtime dependencies; `npm audit --omit=dev` is 0.
- `vitest` critical advisories require the Vitest API/UI server to be listening or a malicious mock registration path. The maintained commands use `vitest run`; no API/UI server is started. This is not demonstrated reachable in normal project usage, but it is not dismissed.
- `tinypool` critical prototype-pollution/RCE gadget requires attacker-controlled worker options; in this project worker options come from local test configuration, and a malicious test/config already has code execution. It remains an unmitigated dev-tool risk.
- Nested `vite@5.4.21` is used by Vitest, not the application Vite dev server (now 6.4.6). The Vite advisories concern dev-server/file-serving behavior; the app dev server is loopback-only and the direct Vite tooling is updated.
- `@vitest/mocker`/`vite-node` are test-time tooling; `esbuild` nested in Vitest is test-time.
- No production impact is claimed, but no automatic risk acceptance is claimed either.

## Tested remediation blocker

A disposable copy tested **Vitest 5.1.2**, which is peer-compatible with Vite 6.4.6 and Node 26. It produced **0 audit findings** (full and production), but:

- Maintained suite: 43 failures (3 `privateHardening`, 40 `CasesPage`).
- API suite: 3 failures.
- Typecheck and build passed.
- Sequential command required `--maxWorkers=1 --no-file-parallelism`; `--minWorkers` was removed in Vitest 5.

That major upgrade is **not adopted** because it introduces real test regressions and exceeds the scoped compatible-update policy. Resolving the two critical findings requires an owner decision: accept the dev-only residual risk or authorize a dedicated Vitest 5 compatibility correction and re-verification.

## Backward compatibility after adopted updates

At the updated working tree:

- Full maintained: **417/417, 36 files**
- API: **243/243, 21 files**
- Typecheck: **0**
- Production build: **PASS**
- Publication checks: **PASS**
- BGLAD checkpoint-integrity tests: **4/4**
- Browser E2E was not rerun; the production build and frontend unit/component suites passed.
- Runtime isolation, authentication/session, private storage, upload/PDF lifecycle, shutdown and late-response suites are included in the maintained/API runs.

## Remaining advisories

| Package | Severity | Direct | Reason / applicability |
|---|---|---|---|
| `vitest` | critical | yes | Test runner API/UI advisories; default `vitest run` does not start the API/UI server |
| `tinypool` | critical | no | Worker-option prototype pollution/RCE; local test configuration only in this project |
| `vite` | high | no (nested 5.4.21) | Used through Vitest, not the updated application Vite 6.4.6 |
| `@vitest/mocker` | moderate | no | Test-time mock redirect/path traversal |
| `vite-node` | moderate | no | Vitest test-time transform |
| `esbuild` | moderate | no (nested) | Test-time dev-server advisory |

**Status: compatible remediation completed; two critical dev-only findings remain. Task 08 cannot be marked PASS without an owner risk decision or a separately verified Vitest 5 correction.**
