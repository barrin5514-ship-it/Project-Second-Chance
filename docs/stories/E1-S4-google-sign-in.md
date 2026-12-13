# E1-S4 — Google sign-in (sole feature-lock exception)

Prepared December 13, 2026 by Claude (reviewer) as a bounded handoff. Status: **proposal for owner approval, then DeepSeek implementation.**

The owner named Google sign-in as the only approved exception to the December 13 feature lock. This document authorizes nothing by itself. Its sections 2 and 3 need the owner's decisions first.

Roles: DeepSeek builds (test-first, installed BMAD 6.12.4 workflow); Codex verifies the exact committed checkpoint in a clean copy; Claude reviews; the owner approves the merge. E1-S1 excluded OAuth; this story supersedes that exclusion for Google sign-in only.

## 1. What exists today (read before designing)

| Area | Where | Fact |
|---|---|---|
| Accounts | `apps/server/src/auth/accountStore.ts:6-66` | `users(id, email UNIQUE, password_hash NOT NULL, created_at, disabled_at)`; emails normalized by trim and lowercase |
| Sign-in and sessions | `apps/server/src/auth/auth.ts` | Passport local; express-session (SQLite store), `sameSite: 'lax'`, idle and absolute lifetimes; csrf-sync. Routes `/api/auth/{csrf,register,login,me,logout}` behind `requireLoopbackHost` and Origin checks (`:200-222`, `:343-473`) |
| Session creation helper | `auth.ts:491-505` `establishSession(req, user)` | Regenerates the session (fixation guard), sets the absolute lifetime and returns a fresh CSRF token. **Reuse it; do not write a second login path** |
| Revocation | `sessionRevocation.test.ts`, deletion and recovery lifecycle | Account disable and delete revoke all sessions |
| Reauthentication | `apps/server/src/account/accountRoutes.ts:112-123` | Password only; sets `req.session.reauthenticatedAt` |
| Deletion | `accountRoutes.ts:126-140` | **Requires `password` in the body.** A Google-only account could not delete itself without the change in section 4.6 |
| Owner allowance | `apps/server/src/anam/anamTemporaryAllowance.ts:49`, `:86` | The owner's Anam allowance is matched by **account email** |
| Proxy | `vite.config.ts` `/api` proxy, `changeOrigin: false` | The browser sees one origin; Host is preserved |
| Web client | `apps/web/src/account/AccountPage.tsx`, `accountClient.ts:149-159` | Email and password forms |

## 2. Owner decisions required before coding

| # | Decision | Recommendation |
|---|---|---|
| G-1 | **Real identity data.** Google returns a real email address and a stable account id (`sub`). Today the project stores fictional identifiers only (AGENTS.md; NFR-22). | Allow it only for Google accounts the owner lists as test users while the Google app stays in Testing mode. Store only `sub` and the verified email, never the name, photo or tokens. Update the privacy wording (owner approval) |
| G-2 | **An email that already has a password account** | **Do not link automatically.** Refuse with "An account with this email signs in with a password. Use your password." The message goes only to the person who just proved control of that email at Google, so it reveals no one else's account. Linking from Settings is deferred |
| G-3 | **Owner allowance.** A Google-created account with the owner's email would receive the owner's Anam allowance | Acceptable only because Google verified that email. Under G-2, if the owner already has a password account, Google with that email is refused, so no second owner account exists. Add an explicit test |
| G-4 | **Which addresses** | One redirect URI per origin used: `http://localhost:5273/api/auth/google/callback` (preview), plus `http://localhost:5173/...` only if the 5173 baseline is to support it. Local only; no hosted address |

## 3. Owner setup (no secrets in chat, ever)

1. **Create a project.** In Google Cloud Console, create or choose a project (free; no billing needed for sign-in).
2. **Set up the consent screen.** Choose External, keep Testing mode, and add only the `openid` and `email` scopes. Add the test users from G-1.
3. **Create the client.** Under Credentials, create an OAuth client ID of type **Web application**. Add exactly the redirect URI or URIs from G-4. No JavaScript origins are needed: the browser never talks to Google's API directly.
4. **Store the values.** The owner puts the values into the local `.env` (never committed, never read into an assistant's context, never placed in browser code):
   - `GOOGLE_OAUTH_CLIENT_ID`
   - `GOOGLE_OAUTH_CLIENT_SECRET`
   - `GOOGLE_OAUTH_REDIRECT_URI`
5. **Allow the server out.** The API server needs outbound HTTPS to `accounts.google.com` and `oauth2.googleapis.com`.

## 4. Smallest safe design (DeepSeek refines it in an ADR)

### 4.1 Library

Use a maintained OpenID Connect client that handles PKCE, state, nonce, discovery and ID-token validation, for example `openid-client` (current major). Pin the exact version in the lockfile and verify its maintenance status and Node 26 compatibility in the ADR. **Do not hand-roll JWT or JWKS validation.** Adding the dependency is part of this approved exception; record it.

### 4.2 Data

- **Identities table.** Add `account_identities(provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, email_at_link TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (provider, subject))`.
- **Accounts without a password.** Add `users.password_set INTEGER NOT NULL DEFAULT 1` (an additive SQLite migration). A Google-created account gets `password_set = 0` and, because the column is NOT NULL, an Argon2id hash of 32 random bytes that are discarded at once. Password sign-in to it therefore fails with the existing generic error.
- **Retention.** Deletion and recovery must cover the new table: cascade, the purge primitive, and the recovery-retained set. Check E1-S3 contract `41b81f7`.

### 4.3 Routes (server; each behind `requireLoopbackHost`, rate-limited, `Cache-Control: no-store`)

**`GET /api/auth/google/start`**
- Disabled (404) unless all three settings are present: fail closed.
- Creates `state`, `nonce` and a PKCE verifier, and stores them in the session with a creation time and a purpose (`signin` or `reauth`).
- Redirects (302) to Google with `scope=openid email`, `response_type=code` and `code_challenge_method=S256`.

**`GET /api/auth/google/callback`**
- This is a top-level navigation from Google, so it must **not** use the Origin checks. The single-use, 10-minute `state` comparison is its CSRF defence. Consume the state before any network call, so a replay fails.
- `error=access_denied` or any other `error` → redirect to the sign-in page with a generic "Google sign-in was cancelled or failed".
- Missing or invalid `code` or `state` → the same generic outcome.
- Exchange the code; the library validates the ID token (signature from Google's JWKS, `iss`, `aud` equal to the client id, `exp`, `nonce`).
- Require `email_verified === true`.
- **Resolve the account:**
  1. An identity with this `sub` exists → that account. A disabled account (`disabledAt`) is refused with the generic outcome.
  2. Otherwise, a user with this email exists → refuse per G-2, without linking.
  3. Otherwise → create the user (`password_set = 0`) and the identity in one transaction.
- Then call `establishSession(req, user)` and redirect to the fixed path `/dashboard`. Accept no `returnTo` parameter, so there is no open redirect.
- Store no Google access, refresh or ID tokens. Log only outcome categories, never codes, tokens, emails or the client secret.

### 4.4 Web

- Add a "Continue with Google" link on the sign-in page, shown only when `/api/auth/google/status` reports it is enabled (boolean only). It is a plain link to `/api/auth/google/start`.
- Show the callback outcomes as messages on the sign-in page, in English and Spanish.
- Keep the existing email and password forms unchanged.

### 4.5 Sign-out

Keep the existing `/api/auth/logout`. It ends the Project Second Chance session only. Add this text: "This signs you out of Project Second Chance, not your Google account." Nothing is revoked at Google, because no Google tokens are kept.

### 4.6 Reauthentication and deletion for Google-only accounts

- `GET /api/auth/google/start?purpose=reauth` requires an existing session and sends `prompt=login` and `max_age=0`.
- On callback with purpose `reauth`, require:
  - the same `sub` as the signed-in account's identity;
  - `auth_time` within 5 minutes.
- Then set `req.session.reauthenticatedAt` exactly as the password path does. Never sign in a different account on this path.
- Change `/api/account/deletion` minimally:
  - `password_set = 1` → behaviour unchanged;
  - `password_set = 0` → require a fresh `reauthenticatedAt` (same window as today) instead of the password.
- Do not weaken the password path. Show the Google reauthentication button only to Google-only accounts.

## 5. Required tests (test-first: one behaviour test, observed RED, then GREEN)

Use a local fake OIDC issuer with synthetic signing keys, for example generated with `jose`. **No real Google calls in tests; no real secrets.**

**Callback rejections** — all must end in the generic outcome with no session:
- state missing, mismatched, reused or older than 10 minutes;
- nonce mismatch;
- wrong `aud` or `iss`;
- expired or unsigned ID token;
- `email_verified: false`;
- `error=access_denied`;
- missing code;
- token endpoint error or timeout.

**Account resolution:**
- an existing identity signs in to the same account;
- a new `sub` creates exactly one account and one identity;
- an existing password account with the same email is refused and **not** linked;
- a disabled or deleted account is refused;
- two Google accounts cannot read each other's cases or documents through direct requests (reuse the F1 cross-account suites).

**Session:**
- the session id changes at sign-in (fixation);
- a fresh CSRF token works;
- idle and absolute expiry still apply;
- logout ends access;
- global revocation covers Google sessions.

**Redirects:** the callback ignores any `returnTo` and goes to `/dashboard` only.

**Feature switch:** with any of the three settings missing, the routes return 404 and the button is hidden.

**Secrets:**
- the client secret never appears in a response, a log line or the browser bundle (grep the built bundle);
- `npm run test:secrets` and `npm run check:publication` pass.

**Reauthentication and deletion:**
- reauth with a different `sub` or a stale `auth_time` is refused;
- a Google-only account can delete itself after a fresh Google reauthentication, and not without one;
- the password path is unchanged.

**Owner allowance:** a Google account whose email is not the owner's gets no owner allowance (G-3).

**Regression:** the complete existing suite and both browser suites.

## 6. Out of scope (do not build)

- Linking or unlinking Google from Settings.
- Other providers.
- One Tap or the Google Identity Services script.
- Profile name or photo.
- Google API access beyond sign-in.
- Refresh tokens.
- Multi-factor sign-in.
- Hosted or production use.
- Publishing the Google app (leaving Testing mode).
- Any change to Myra, Anam or the allowance beyond the G-3 test.

## 7. Gates

1. The owner decides G-1 to G-4 and completes section 3.
2. DeepSeek writes the ADR (library, data, routes, risks: recheck `RISK_REGISTER.md`), then implements test-first on a feature branch from the verified integration commit. DeepSeek commits a scoped checkpoint with its dependency inventory.
3. Codex verifies the exact commit in a clean copy:
   - full suite, typecheck, build and both browser suites;
   - the negative paths in section 5, plus its own probes.
4. Claude reviews the same commit and the Codex evidence.
5. The owner runs one live sign-in in Edge with a listed test Google account:
   - sign in, sign out, sign in again;
   - refusal of an email that has a password account;
   - reauthenticate, then delete a throwaway test account.
6. The merge is a separate owner decision. No push to main, no deployment and no publication without owner authorization.
