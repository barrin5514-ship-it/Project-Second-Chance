# CP-P10 UI/frontend integration — progress and verification state (2026-12-01)

Status: UI-lane progress record for task-10 item 6. **CP-P10 is not complete.** Codex exact-commit verification of the final UI commit is **BLOCKED by Codex workspace credit exhaustion**; Claude failover review is APPROVED but does not replace Codex verification. No owner acceptance, merge or gate closure.

## UI commits

| Commit | Contents |
|---|---|
| `24c09a0` | CP-P10 integration foundation: verified Option B upgrade shape (`oldExtractorVersions`, `newExtractorVersion`, `reviewLoss`, `deletionAt`, `deletionAtIso`), persistent non-dismissible warning with destructive acknowledgement, ack route/body, manual-assertion API client (create/list/update) and `ManualEntry` UI, plan wording no longer claims manual entry pending. Claude UI-lane build; coordinator full 1209/1209. |
| `84be477` | UI-R1 fix: acknowledgement confirmed but latest refresh failed yields `acknowledged-unrefreshed` truthful copy, not “nothing was changed”; tests + full suite 1241/1241 (one unrelated server flake recorded then clean rerun). |
| `28f78ef` | UI-R2 fix: session validation on exceptional request paths (fetch rejection/abort/body-read/oversized/unparseable) returns stale-session and drops the previous warning; full 1250/1250. |
| `40f465d` | UI-R3 fix: mutations bind the initiating session before awaiting CSRF; CSRF rejection after sign-out/account switch/sessionRef change returns stale-session, sends no mutation, and drops the previous warning/retry; client + dashboard regressions; coordinator full maintained **1252/1252**, typecheck/build/publication/secrets PASS. |

## Verification history

- Codex exact-commit verification of `24c09a0`: full suite failed under the known unrelated server flake (1208/1209) and returned UI P2 findings (ack-failure copy, non-success session bypass, path-like version acceptance, non-action-specific manual response validation); fixed in `9bea249`/`84be477`/`28f78ef`.
- Codex exact-commit verification of `9bea249`: **full 1238/1238 PASS**, but returned UI-R1/UI-R2 P2 findings (ack success + refresh failure false copy; network exceptions bypass session validation); fixed.
- Codex exact-commit verification of `28f78ef`: **full 1250/1250 PASS**, but found UI-R3 (CSRF rejection bypassed session validation and retained the previous warning); fixed in `40f465d`.
- Codex exact-commit verification of `40f465d`: **BLOCKED — workspace out of credits** (`Your workspace is out of credits…`). No Codex count/verdict exists for this final commit; the Codex verification gate remains outstanding.
- **Claude failover review of `40f465d` (owner-authorized failover, not Codex): APPROVED** — UI-R3 closed by code inspection, UI-R1/R2 remain closed; targeted dashboard suites **253/253**, typecheck PASS (read-only, existing worktree). Informational residual observations: narrow ack→latest session-switch gap, manual-entry stale-session copy/clear gap, and a stricter pre-CSRF unauthenticated return not described in the commit message. Codex verification is explicitly not replaced.

## Delivered behavior (UI-only/injected doubles)

- Persistent, non-dismissible retention warning with old generation(s), real `reviewLoss`, exact UTC deletion date/time, irreversible destructive acknowledgement, no consent inference, outdated values never shown.
- Extract `409 upgrade-acknowledgement-required` maps to a validated warning; ack POSTs exactly `{}` with CSRF to `.../extractions/invalidation/ack` and re-reads latest; failure/staleness handling does not retain a prior session's warning.
- Manual-entry UI for eligible ready/unsupported/error documents: closed field/page/value validation, pending detail not used in the action plan, confirm/discard/revoke, “Provided by you — not independently verified”, no PII/plaintext logging.
- Strict API client mapping: closed failure set, account/session/case/document checks, strict reader-version grammar, action-specific manual mutation response validation, synthetic-only labels.

## Remaining CP-P10 limits / blockers

1. **Codex exact-commit verification of `40f465d` blocked by credits**; owner must refill Codex credits or explicitly authorize Claude failover as the independent-verification standard for CP-P10 (Claude review alone is not Codex verification).
2. No real-backend end-to-end UI/API run; dashboard still uses injected doubles/its synthetic preview wiring; contract file absent from this branch.
3. Playwright UI E2E 27/27 is builder-reported only; not independently re-run.
4. No edit UI (client-level only); confirmed-only GET means reload hides unconfirmed server assertions; manual session-change clear/remount gap.
5. Publication-history blocker `19c3e8a:.probe-a7/out.txt` remains; owner acceptance/merge and all security/publication/integration gates remain OPEN.
6. Frozen `e6a4316` and prior dashboard evidence untouched; dashboard stability gate closed for `acd3740` separately by Codex PASS.

No push, merge, deployment, real records, owner-runtime access or provider transmission occurred. Synthetic data only.

## Dated amendment — independent Playwright failover verification (2026-12-01)

Codex remains unable to verify the final UI commit (workspace out of credits). Under the owner-authorized failover precedent, a **fresh Claude Code invocation** (not the builder invocation) independently ran the exact UI commit `40f465d6867a8976a3261925ee649d3b00e05b06` in an isolated clone with copied dependencies:

- `npm run test:e2e:ui` (Playwright Chromium, `playwright.ui.config.ts`, workers 1, retries 0): **27/27 passed, 0 failed/skipped/flaky**, exit 0, 34.1 s reported (36 s wall), one run, no retry-to-pass.
- Before/after: HEAD unchanged, clean status; Vite server on port 5183 stopped (no listening socket; only normal client TIME_WAIT entries); no matching clone-path processes after; empty test-results, no report directory; no source edits.
- Limitations: Chromium only (Firefox/WebKit not configured/exercised); this UI suite uses an in-memory synthetic client and does not exercise the real server/auth/CSRF/session paths; dependency integrity not re-audited; no code review performed by this invocation.
- **This is failover browser evidence, not Codex verification and not owner acceptance.** The Codex exact-commit gate for CP-P10 remains BLOCKED/outstanding until credits are restored or the owner explicitly authorizes failover as the verification standard.
## Dated amendment — real-backend UI API-client integration probe (2026-12-01)

Added a portable diagnostic script `scripts/ui-backend-integration-probe.mts` (not a CI test) that spawns the actual persistence server from `PSC_BACKEND_ROOT` with an isolated synthetic runtime and drives the **UI `ExtractionApiClient` over real loopback HTTP** with a synthetic account and synthetic PDF.

Command/result reproduced twice on 2026-12-01 (persistence backend code state `b1b4f5e`; UI API client at `40f465d`/docs `eba09dc`):

```
PSC_BACKEND_ROOT=<persistence-worktree> node --import tsx scripts/ui-backend-integration-probe.mts
{"ok":true,"port":<ephemeral>,"caseId":"case_…","documentId":"doc_…",
 "created":"pending","confirmed":"confirmed","listedCount":1,
 "latest":"none","revoked":"stored","afterCount":0,
 "serverLog":"[api] No usable NUANCE_API_KEY. Start will answer 503.\n"}
```

This exercises, against the real backend: account CSRF/register/login/session capture; case creation; synthetic PDF upload; UI client manual-assertion create (pending), confirm, confirmed-only list, latest none, revoke, post-revoke empty list. No engine run, provider call, real records or owner runtime; the child server is terminated and the temp runtime removed.

Limits: cross-worktree diagnostic rather than a committed portable CI integration test (it requires `PSC_BACKEND_ROOT` and persistence worktree); it does not render the dashboard DOM, does not exercise the upgrade-warning/ack flow (which needs an outdated extraction and the real engine), and does not replace Codex verification of the UI commit. The UI dashboard `main.tsx` still defaults to its synthetic preview client; routing a signed-in user/case/document into the live API mode remains CP-P10 work.
## Dated amendment — real-browser live dashboard integration PASS (2026-12-01)

The `/dashboard/live` route was exercised end-to-end in headless Chromium against a **real persistence server** (backend `b1b4f5e`/docs `ebdb336`) via the Vite same-origin proxy, using a synthetic account, synthetic case and synthetic PDF. Command:

```
PSC_BACKEND_ROOT=<persistence-worktree> node --import tsx scripts/live-dashboard-browser-probe.mts
```

Result: **ok:true**; `/dashboard/live` rendered the live review with the real API's latest response (`200`, body includes `accountId`/`caseId`/`documentId`, `X-PSC-Session-Ref`), neutral live copy (“This document has not been reviewed yet.”), “Run the review”, the manual-entry region, and the “Synthetic data only · local API” boundary. The probe asserts two latest 200 responses and the manual-entry region. No page errors; no provider/external transmission; temp runtime/server/Vite cleaned up.

A real integration defect was found and fixed by this probe: passing bare `globalThis.fetch` into the API client threw `TypeError: Failed to execute 'fetch' on 'Window': Illegal invocation`; the live page now passes a bound `(input, init) => fetch(input, init)`. The default live dependency object is also memoized so the load effect and review client are not recreated every render.

Limitations: Chromium headless only, local loopback, synthetic data; the probe is diagnostic (not CI) and does not exercise the upgrade-warning/ack flow (needs an outdated extraction/engine), the real edit UI, or a second browser engine. **Codex exact-commit verification remains BLOCKED by workspace credits**; this browser PASS is builder evidence, not Codex or owner acceptance of CP-P10.
## Dated amendment 2 — live manual assertion through the real browser/backend (2026-12-01)

Extended the same headless-Chromium live probe to use the CP-P9 manual-entry UI against the real persistence backend. In `/dashboard/live` it selected the synthetic document's “Type of document” field, page 1, entered the synthetic value `Synthetic live manual assertion`, clicked **Save as unconfirmed**, saw the pending badge, clicked **Confirm Type of document**, and observed the confirmed row with provenance badge **“Provided by you — not independently verified”** and the revoke action. Probe output: `ok:true`, `hadManualEntry:true`, `confirmedManualAssertion:true`, two real `/extractions/latest` 200 responses with `X-PSC-Session-Ref`; no page errors or provider/external transmission; temp runtime/server/Vite cleaned up.

This is builder browser evidence for the CP-P9 UI/API ↔ real-backend manual-assertion path. Limits remain: synthetic data only, Chromium headless, local loopback, no upgrade-warning/ack flow (needs an outdated engine generation), no edit UI, diagnostic rather than CI, and **not Codex verification**. Codex exact-commit verification is still blocked by workspace credits; owner decision remains.
## Dated amendment 3 — manual edit UI and live browser edit PASS (2026-12-01)

Added the remaining edit affordance for pending manual assertions (F-09): each pending row now has **Edit**, which opens an inline form for the page/value only (the field remains closed/immutable), validates page 1..50 and a bounded non-empty value, calls the CP-P9 `edit` mutation with the current `dataVersion`, and keeps the assertion **pending** for a fresh confirmation. Two tests cover a successful edit (old value replaced, still unconfirmed) and no-send validation for an invalid page; ManualEntry suite 10/10; full maintained **1257/1257**, typecheck/build/publication/publication-tests/secrets PASS.

Extended the real-browser `/dashboard/live` probe to edit via the live UI: pending assertion → **Edit** → change value → **Save changes** → confirm. Result **ok:true**, `confirmedManualAssertion:true`, and the DOM showed `Type of document: Synthetic live manual assertion edited (page 1) Provided by you — not independently verified` with the revoke action, against the real persistence backend. Two real latest 200 responses; no page errors/provider; temp server/Vite/runtime cleaned.

Limits remain: Chromium headless, synthetic/local loopback, diagnostic not CI, no real upgrade-warning/ack flow, no second browser. **Codex exact-commit verification still BLOCKED by workspace credits**; this is builder evidence, not Codex/owner acceptance.
## Dated amendment 4 — real-backend Option B warning/ack through the UI API client (2026-12-01)

Added `scripts/ui-backend-retention-probe.mts` (diagnostic, not CI). It spawns the real persistence server from `PSC_BACKEND_ROOT`, creates a synthetic account/case/document, stops the server, stages an outdated extraction generation through the **real private/i extraction stores**, restarts, and drives the UI `ExtractionApiClient` against it.

Result PASS:

```
{"ok":true, "oldVersion":["myra-l2-engine/r3+pdfjs-dist@6.5.438"],
 "newVersion":"myra-l2-engine/r4+pdfjs-dist@6.5.438",
 "reviewLoss":false, "deletionAt":1798751349989,
 "acknowledged":"none", "after":"none"}
```

This verifies the real backend returns the Option B upgrade warning (`oldExtractorVersions`, `newExtractorVersion`, `reviewLoss`, deletion deadline/ISO), the UI API client parses it under its strict engine-version grammar, `acknowledgeUpgradeNotice()` deletes the outdated generation(s) and returns no warning, and the subsequent latest read is clean. A first probe attempt used a synthetic version outside the valid engine grammar and correctly failed closed; it was changed to a grammar-valid old engine version. No engine/provider/real data; temp runtime/server cleaned.

Limits: this is API-client real-backend evidence, not a browser-DOM warning/ack run; the staged generation is created with an isolated temp store; the probe is diagnostic (requires `PSC_BACKEND_ROOT`), not CI; Codex verification remains blocked by credits and all owner/security/publication gates remain open.