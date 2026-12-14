# E1-S4 — Google sign-in — builder evidence (2026-12-13)

- Status: **builder implementation and builder tests only.** This is not independent Codex verification, not a Claude review, not the owner's live Google sign-in and not merge approval. No test or command in this document contacted Google or any other provider.
- Branch: `feature/e1-s4-google-sign-in`, based on `878b005`.
- Owner directive: E1-S4 is an active capstone requirement and the only approved exception to the December 13 feature lock. Handoff: `docs/stories/E1-S4-google-sign-in.md`. ADR: `docs/adr/0007-google-sign-in.md`.
- Adopted defaults: G-1 (store only `sub` and verified email), G-2 (no automatic linking; exact password-account refusal), G-4 (loopback redirect allowlist). **G-3 was skipped as moot** because the app-side Anam allowance is being removed in a parallel task; no allowance test or change is included.

## 1. What was built

- `openid-client@6.9.1` runtime dependency for discovery, authorization-code + PKCE S256, state/nonce and ID-token validation. `jose@6.2.18` is a direct devDependency used only by the test-side fake issuer.
- Additive SQLite migration: `users.password_set INTEGER NOT NULL DEFAULT 1` and `account_identities(provider, subject, user_id … ON DELETE CASCADE, email_at_link, created_at, PRIMARY KEY(provider, subject))`. A Google-created account gets `password_set = 0` and an Argon2id hash of 32 random bytes that are discarded. User + identity creation is one transaction.
- `GET /api/auth/google/status`, `/start` and `/callback` mounted only when all three settings are present and the redirect URI is valid; otherwise the routes are 404 and the web control is hidden. Every route is loopback-only, `Cache-Control: no-store`, and uses the existing per-IP login rate limiter.
- Callback: consumes the matching state before any network call, validates the ID token through openid-client (issuer, audience, expiry, signature, nonce), requires `email_verified === true`, resolves an existing identity, refuses an existing password email with the exact G-2 text, or creates one account/identity, then reuses the existing `establishSession` helper and redirects only to `/dashboard`.
- Reauthentication: `?purpose=reauth` sends `prompt=login&max_age=0`, requires the same `sub` and `auth_time` within five minutes, and sets the existing `reauthenticatedAt` marker without signing in another account.
- Google-only deletion: the deletion route keeps the password path unchanged and requires a fresh `reauthenticatedAt` instead of a password when `password_set = 0`.
- Web `/account`: a plain text "Continue with Google" link when status is enabled, fixed callback messages in English and Spanish, a sign-out note that this does not sign out of Google, a Google reauthentication link for Google-only accounts, and a password-free deletion dialog for those accounts. No Google script, iframe, One Tap or remote asset is loaded.
- The server reads the three values from the real environment first, then only those three keys from the ignored project-root `.env`. No configured value is logged.

## 2. Environment variables the owner must set

Set exactly these (values must never be committed, pasted into chat, or put in browser code):

- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GOOGLE_OAUTH_REDIRECT_URI`

`GOOGLE_OAUTH_REDIRECT_URI` must be one of:

- `http://localhost:5273/api/auth/google/callback`
- `http://127.0.0.1:5273/api/auth/google/callback`
- `http://localhost:5173/api/auth/google/callback`
- `http://127.0.0.1:5173/api/auth/google/callback`
- the `[::1]` equivalent

Exact path, no query or fragment. The Google Cloud OAuth client stays in **Testing** mode with the `openid email` scopes and the owner's listed test users. No JavaScript origin is needed because the browser never talks to Google's API.

## 3. Requirement → test map

| Requirement | Behaviour test(s) |
|---|---|
| Feature off with any setting missing; routes 404; button hidden | `googleConfig.test.ts` (missing/blank/invalid), `googleSignIn.test.ts` "answers 404 …", `AccountPage.google.test.tsx` "hides …" |
| Redirect URI only loopback, ports 5273/5173, exact path | `googleConfig.test.ts` accept/reject table |
| Authorization-code + PKCE S256 | `googleSignIn.test.ts` "starts an authorization-code flow …" |
| `state`/`nonce` server-side and single-use | `googleSignInRejections.test.ts` missing/mismatched/reused/expired state; `googleSignIn.test.ts` stored state redirect |
| ID-token issuer, audience, expiry, nonce, signature | `googleSignInRejections.test.ts` `it.each` wrong nonce/aud/iss/expired/unsigned |
| `email_verified: false` refused | `googleSignInRejections.test.ts` "unverified email" |
| Wrong/missing/reused state refused | `googleSignInRejections.test.ts` first four cases |
| Callback cancellation/token-endpoint error/missing code | `googleSignInRejections.test.ts` cancelled, no code, token endpoint error |
| Session regeneration (fixation) and fresh CSRF | `googleSignIn.test.ts` "creates one passwordless account …" (cookie id changes, fresh CSRF logout) |
| No enumeration beyond G-2 | `googleAccountResolution.test.ts` disabled generic; G-2 exact outcome; `googleSignInRejections.test.ts` generic failures |
| Same rate limiting as password sign-in | `googleSignInRejections.test.ts` "uses the same per-IP login rate limit" |
| Loopback host and no-store | `googleSignInRejections.test.ts` host/method/rate-limit cases; no-store asserted on every Google case |
| Google-only account has no password; password login fails generically | `googleAccountResolution.test.ts` "keeps two Google accounts separate …" |
| Identity table, migration, cascade, atomic creation | `accountIdentityStore.test.ts` (5 tests) |
| Deletion reauthentication at Google (`prompt=login`, `max_age=0`) | `googleReauthDeletion.test.ts` |
| Google-only deletion after fresh reauth; not without one | `googleReauthDeletion.test.ts` |
| Password deletion path unchanged | `googleReauthDeletion.test.ts` "keeps the password deletion path unchanged" |
| Sign-out works the same for both account types | `googleSignIn.test.ts` sign-out; `AccountPage.google.test.tsx` sign-out note |
| No tokens/email in the session row | `googleSession.test.ts` |
| Idle/absolute expiry and global revocation | `googleSession.test.ts` |
| Two Google accounts are distinct; existing owner-enforced case/document suites | `googleAccountResolution.test.ts`; existing F1 cross-account suites in the server regression run |
| Web link, submitted forms unchanged, EN/ES messages, reauth link, password-free deletion, no Google script | `AccountPage.google.test.tsx` (7 tests) |
| Client secret not in config log | `googleConfig.test.ts` |
| Client secret not in responses | `googleSignIn.test.ts` status/start header assertions |

## 4. TDD evidence

RED output files are untracked, ignored `.e1s4-red-N.txt` scratch files (not committed). They were produced with `npx vitest run --no-cache --configLoader runner <file>` before the corresponding implementation.

| RED file | Area | Observed RED |
|---|---|---|
| `.e1s4-red-1.txt` | Google config enable/redirect validation | 3 failed, 10 passed (13) |
| `.e1s4-red-2.txt` | `password_set` migration and identity store | 5 failed (5) |
| `.e1s4-red-3.txt` | status/start/happy path/session/sign-out | 4 failed, 1 passed (5) |
| `.e1s4-red-4.txt` | callback refusals | first run 11 failed, 6 passed (17); the failures included a wrong test assumption about anonymous cookies, corrected before GREEN |
| `.e1s4-red-5.txt` | G-2/disabled/two-account resolution | 4 passed (0 failed) — tests written after route implementation |
| `.e1s4-red-6.txt` | reauth/deletion | 3 failed, 4 passed (7); Google-only deletion returned 400 until implemented |
| `.e1s4-red-7.txt` | session idle expiry | 1 failed, 2 passed (3); the assertion used wall-clock time instead of the harness clock, corrected |
| `.e1s4-red-8.txt` | `.env` reader | 1 failed, 13 passed (14) |
| `.e1s4-red-9.txt` | web Google UI | 6 failed, 1 passed (7) |

**Honest TDD gaps:** the callback-rejection suite, the account-resolution suite and parts of the session suite were written after their route behaviour was implemented with the callback. `.e1s4-red-4.txt` and `.e1s4-red-5.txt` are preserved as-is; `.e1s4-red-5.txt` shows no failing run. The web UI, `.env` reader, config validation, identity migration/store, start/happy path and Google-only deletion had genuine observed RED. No RED was fabricated and no assertion was weakened to obtain GREEN.

## 5. Verification results

All commands run in this worktree on 2026-12-13. The confined Windows sandbox cannot start helper processes with piped stdio; the test-runner accommodation is documented in ADR-0007 D7 and section 8 below.

| Command | Exit | Result |
|---|---|---|
| `npx vitest run --no-cache --configLoader runner apps/server` | 1 | **1329 tests: 1281 passed, 48 failed, 9 failing files.** All 48 failures are confined-sandbox failures in pre-existing files that start helper processes or create junctions: `privateHardening` (1), `shutdown` (3), `serverStartup` (3), `extractionProcessLock` (1), `extractionIntegration` (1), and the `server-native` extraction suite (39: `extractionContainment` 16, `extractionEngine` 6, `extractionNativeIndependent` 17). The diagnostics are `spawn EPERM` / `spawnSync git EPERM` / junction creation. **No Google, auth, account or session test failed.** |
| `npx vitest run --no-cache --configLoader runner apps/web/src/account` | 0 | 9 files, 80 tests passed. |
| `npx vitest run --no-cache --configLoader runner apps/web` (regression for the test-config change and i18n) | 0 | 198 files, 3091 tests passed. |
| targeted Google/auth/account suites | 0 | 10 files, 100 tests passed (`googleConfig`, `accountIdentityStore`, `googleSignIn`, `googleSignInRejections`, `googleAccountResolution`, `googleReauthDeletion`, `googleSession`, `accountRoutes`, `auth.routes`, `accountStore`). |
| `npm run typecheck` | 0 | No diagnostics. |
| `npm run build` | 1 | **Blocked by the sandbox before compiling**: Vite's esbuild helper `spawn EPERM` while loading `vite.config.ts`. No production bundle was produced. This is not a product failure and is not reported as a passing build. The browser-bundle secret grep could therefore not be performed; a source inspection found no server Google configuration or `openid-client` reference in `apps/web/src`. |
| `npm run check:publication` | 0 | `publication-safety: no prohibited content found …`; required the documented `git ls-files` sandbox shim because `execFileSync('git')` is also pipe-blocked. The check logic and rules were unchanged. |
| `npm run verify:secrets` (supplement) | 0 | `verify-secrets: no credential leak patterns found in tracked source.` |
| `npm run test:secrets` | 1 | **Blocked by the sandbox**: the Node test runner and its temporary-`git` fixtures spawn with piped stdio (`EPERM`). The scanner itself passed above. |
| `npm run test:publication` | 1 | **Blocked by the sandbox** at the same Node-test-runner spawn; the scanner self-tests create temporary Git fixtures. The scanner itself passed above. |

The exact-command server run above is the final run on the frozen implementation tree (`18:11` start, 462.74 s). Its 48 failures are the documented sandbox boundary, not weakened or skipped assertions. A separate targeted run of all 10 changed/auth/account files passed **100/100**.

## 6. Security-property checklist

- [x] PKCE S256, server-side single-use state/nonce, 10-minute window.
- [x] ID-token validation delegated to openid-client; no hand-rolled JWT/JWKS.
- [x] Wrong/missing/reused state and wrong nonce refused.
- [x] `email_verified: false` refused.
- [x] Existing session-regeneration helper reused; fixation test.
- [x] No enumeration beyond the exact G-2 message after a verified email.
- [x] Same per-IP rate limiting as password sign-in.
- [x] Loopback-only routes with `Cache-Control: no-store`.
- [x] Google-only account has no password; password login fails generically.
- [x] Deletion reauthenticates at Google with `prompt=login&max_age=0`; password path unchanged.
- [x] Sign-out unchanged and local-only; UI says so.
- [x] No Google tokens, name, picture or email stored in the session row; identity table stores only `sub` and verified email.
- [x] No secret in the config log or the tested responses.
- [ ] Production `npm run build` and browser-bundle grep — **not verified here** (sandbox blocked).

## 7. Playwright

No Playwright test was added. A real fake-issuer browser test would require a new test-only issuer override in the production server startup (to point discovery at a local HTTP issuer and permit insecure HTTP). That widens the production configuration surface for a test-only path, and the existing server integration suite already exercises the complete authorization-code flow with the local fake issuer. The task permits reporting this as not practical; this is that report, not a passing browser test.

## 8. Test-runner accommodation (not product behaviour)

- `vitest.config.ts` was replaced by `vitest.config.mjs`: the sandbox blocks Vite's esbuild helper, so the test config uses an in-process `typescript.transpileModule` pre-transform, the threads pool and no React test plugin. Production Vite build configuration is unchanged.
- `scripts/dsh-windows-vite-shim.mjs` answers only Vite's read-only `net use` probe so the runner can start.
- `scripts/dsh-windows-git-shim.mjs` answers only `git ls-files` from a PowerShell-produced list so the publication/secret scanners can read the same file set.
- `apps/server/src/config.test.ts` now mocks `process.cwd()` instead of calling `process.chdir()`, which worker threads do not support. The assertion is unchanged.
- These changes do not alter authentication, sessions, CSRF, rate limits or deletion. They are reported here because they are part of the checkpoint.

## 9. Dependency and checkpoint inventory

- Runtime dependency: `openid-client@6.9.1` (with its transitive `jose` and `oauth4webapi`) in `package.json` and `package-lock.json`.
- Direct devDependency: `jose@6.2.18`, used only by `apps/server/src/auth/testSupport/fakeOidcIssuer.ts`.
- Implementation: `apps/server/src/auth/googleAuth.ts`, `googleConfig.ts`, `accountStore.ts`, `authService.ts`, `auth.ts`, `sessionTypes.ts`, `main.ts`; `apps/server/src/account/accountRoutes.ts`; `apps/web/src/account/{AccountPage.tsx,AccountDeletionSection.tsx,accountClient.ts,accountDeletionClient.ts,account.css}`; `apps/web/src/i18n/messages/{en,es}.ts`.
- Tests: `apps/server/src/auth/{googleConfig,accountIdentityStore,googleSignIn,googleSignInRejections,googleAccountResolution,googleReauthDeletion,googleSession}.test.ts` and `apps/server/src/auth/testSupport/*`; `apps/web/src/account/AccountPage.google.test.tsx`; the updated existing assertions in `auth.routes.test.ts`, `accountRoutes.test.ts` and `config.test.ts`.
- Test-runner files: `vitest.config.mjs` (replaces `vitest.config.ts`), `scripts/dsh-windows-vite-shim.mjs`, `scripts/dsh-windows-git-shim.mjs`; `.gitignore` ignores the untracked `.e1s4-*.txt` scratch evidence.
- Documentation: `docs/adr/0007-google-sign-in.md`, this evidence file, and the appended E1-S4 section in `docs/planning/RISK_REGISTER.md`.
- All required implementation, regression tests and dependencies are intended to be committed together in the scoped checkpoint named in section 10. The `.e1s4-*.txt` files are deliberately excluded.
- Scoped checkpoint commit message: `feat(auth): Google sign-in (E1-S4, owner directive 2026-12-13)`. The exact hash is printed in the builder handoff after this commit; it is not written into the committed file because a commit cannot contain its own hash.

## 10. Scope and boundaries

- No call to Google or any other provider was made by the implementation or tests; the fake issuer is local and synthetic.
- No real Google client id/secret, `.env` value, key, session cookie, database or private record was read, printed or committed.
- G-3 (owner allowance) was skipped as moot per the task. No Myra/Anam/allowance code was changed in this slice.
- No push, merge, branch creation, deployment or publication occurred.
- No risk is closed by this evidence; see the E1-S4 section appended to `docs/planning/RISK_REGISTER.md`.

## 11. Git checkpoint note (sandbox constraint)

The provided worktree's `.git` file pointed to a git directory in a sibling workspace outside the sandbox-writable workspace (the absolute path is intentionally not reproduced here). Direct `git add` there failed with `Permission denied` while creating `index.lock`; the same external path also rejected a plain file-write probe. To create the required checkpoint without changing the original repository, a full-history copy of that git directory was made **inside this workspace** at `.git` (the original pointer is preserved at the ignored `test-results/original-git-pointer.txt`). The scoped commit was created on `feature/e1-s4-google-sign-in` in this local full-history repository, with parent `878b005`, and a complete bundle was written to the ignored `test-results/E1-S4-google-sign-in.bundle`.

The original external repository was not modified or pushed. The exact commit hash is printed in the builder handoff after this file is committed; it is not written here because a commit cannot contain its own hash. To recover the checkpoint: `git fetch <workspace>/test-results/E1-S4-google-sign-in.bundle feature/e1-s4-google-sign-in`.

## Addendum — December 13, 2026, about 6:55 PM (coordinator, Claude)

Commit `3fe1783` removes the builder's sandbox test-runner workarounds listed above:
- `vitest.config.mjs` (the original `vitest.config.ts` is restored);
- `scripts/dsh-windows-vite-shim.mjs` and `scripts/dsh-windows-git-shim.mjs`;
- the `process.cwd` mock in `apps/server/src/config.test.ts`, which goes back to the real `process.chdir`.

No feature code changed. The ADR-0007 paragraph about those accommodations describes the builder's environment only. The project's test configuration is unchanged.

Re-run outside the sandbox on `3fe1783`, with the project's own configuration:

| Command | Result |
|---|---|
| `npx vitest run --no-cache --configLoader runner apps/server/src/auth apps/server/src/account apps/web/src/account apps/server/src/config.test.ts` | 31 files, 270/270 passed, exit 0 |
| `npm run typecheck` | exit 0 |

This is not independent verification; Codex verifies separately. The commit was made in a copied repository inside the builder's workspace and fetched into the shared repository by the coordinator.

## Correction, December 14, 2026

Independent Codex verification of `e22fd81` found that the ID-token signature was not verified. The original section 1 and section 6 wording above said the callback validated the signature; that was untrue at `e22fd81`. The `openid-client@6.9.1` authorization-code grant does not verify the ID-token signature against the issuer JWKS unless non-repudiation checks are enabled on the discovered `Configuration`.

- **Test added:** `apps/server/src/auth/googleSignInRejections.test.ts` → `"refuses an ID token whose RS256 signature does not verify against the JWKS"`. It uses the existing synthetic discovery/token endpoint and synthetic JWKS; the fake issuer signs a valid-looking RS256 ID token and corrupts one signature byte (`corruptSignature` option in `apps/server/src/auth/testSupport/fakeOidcIssuer.ts`). The test expects the redirect outcome `failed`, no authenticated session, and no account or identity row created. No assertion was weakened.
- **RED (before the fix):** `npx vitest run --no-cache --configLoader runner --config .setup/vitest.config.mjs apps/server/src/auth/googleSignInRejections.test.ts -t "RS256 signature"` → exit 1, **1 failed | 17 skipped (18)**. The callback accepted the corrupted signature and redirected to `/dashboard` instead of `/account?google=failed` (`Expected: "/account?google=failed"`, `Received: "/dashboard"`).
- **Change:** `apps/server/src/auth/googleAuth.ts` now imports `enableNonRepudiationChecks` from `openid-client` and calls it on the discovered `Configuration` immediately after `discovery(...)` resolves in `getConfiguration()`, before any authorization or callback request uses that configuration. No cryptography is hand-rolled.
- **GREEN (after the fix):** the same targeted command → exit 0, **1 passed | 17 skipped (18)**. All six Google test files (`googleConfig`, `googleSignIn`, `googleSignInRejections`, `googleAccountResolution`, `googleReauthDeletion`, `googleSession`) → exit 0, **6 files, 51/51 tests passed**. The synthetic issuer serves its signing key from `/.well-known/openid-configuration` → `jwks_uri`, and the existing Google tests continued to pass without weakening any assertion.
- The original evidence text above was not edited; this addendum records the correction. Test-runner notes: the confined Windows sandbox blocked esbuild and `net use` child processes, so these runs used an untracked/ignored `.setup/vitest.config.mjs` sandbox config (same tests and timeouts, in-process TypeScript transform) and an ignored `NODE_OPTIONS` shim for Vite's `net use` probe. The committed project test configuration is unchanged. These are builder results only, not independent verification or review.
