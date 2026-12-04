# Independent browser verification environment options (2026-12-04)

## Confirmed facts

- Chromium is installed under the owner profile and Playwright 1.65.1 can launch it from the isolated verification worktree. A builder-operated direct run passed landing **2/2** with `PLAYWRIGHT_BROWSERS_PATH` set.
- BGLAD Codex can run all unit/typecheck/build/publication checks at the exact checkpoint, but its default-profile and workspace-write sandboxes both fail at Chromium launch for all focused browser tests. No browser assertion executes.
- No test was weakened; no `danger-full-access` escalation and no `--no-sandbox`/Chromium-sandbox disable was used.
- Builder browser evidence is **55/55 full UI** plus focused specs. Independent **unit/source** verification remains Codex PASS + Claude PASS.

## Options that preserve sandbox security

1. **Approve a narrow verifier policy** allowing the installed Chromium executable/child processes and loopback access to the ephemeral test port. Keep the verifier read-only for source and do not use `danger-full-access`; scope the exception to the browser executable and local port. This is the smallest change and keeps independent execution inside Codex/Claude.
2. **Provide a loopback-only browser runner** owned by the verifier/orchestrator, with Playwright exposed only on `127.0.0.1` and no credentials/source-write mount. Codex sends the already-written focused specs; the runner reports results. This separates browser privilege from the file sandbox but still executes independent assertions.
3. **Owner-authorized manual independent run** on a machine where Chromium is permitted, using the same committed checkpoint, `PLAYWRIGHT_BROWSERS_PATH`, and focused spec list. Results must be recorded as the reviewer's, not as builder results.
4. **Hosted CI browser** is not recommended for this phase: it requires push/CI/external service authorization, network access and credential handling beyond the current boundaries.

## Not acceptable

- Disabling the browser sandbox or using `danger-full-access` to force a PASS.
- Reducing/skipping browser assertions.
- Treating builder-run browser output as independent verification.
- Adding a network tunnel or external browser service without owner authorization.

## Requested decision

Owner/security: choose option 1 or 2 for the remaining Dec 10–17 verification window, or record that independent browser execution is unavailable and keep builder browser results explicitly labelled. No implementation change is needed to the application for any option.

Current evidence: `docs/evidence/INDEPENDENT-BROWSER-VERIFICATION-2026-12-04.md`.
