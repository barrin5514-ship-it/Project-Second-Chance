# ADR 0007 — Google sign-in (E1-S4)

- Status: **proposed by the builder (DeepSeek) for owner review, 2026-12-13.** This records implementation choices under the owner directive of 2026-12-13 and the handoff `docs/stories/E1-S4-google-sign-in.md`. It is not independent review, a live-provider verification or merge approval.
- Branch: `feature/e1-s4-google-sign-in`, based on `878b005`.
- Binding inputs: owner decisions G-1, G-2 and G-4 as recorded in the handoff and the task brief; G-3 is moot because the app-side Anam allowance is being removed in a parallel task. AGENTS.md, AD-06 (authentication), `docs/planning/RISK_REGISTER.md` (R05, R11, R18, R21, R23, R24) and ADR-0002 (authentication and sessions).
- Boundaries: local, loopback-only, synthetic/classroom demonstration. No hosted use, no marketplace publication, no Google API use beyond `openid email`, no API access to the signed-in person's Google account, no tokens retained, no other provider, no automatic linking of password accounts, no push or merge.

## Context

E1-S1 built password authentication with Passport local, Argon2id, SQLite-backed `express-session`, `csrf-sync`, exact-Origin checks on mutations and rate limits. E1-S4 adds Google as an alternative sign-in method for a local capstone demonstration. The Google Cloud OAuth application stays in **Testing** mode; only test users the owner lists can complete a sign-in. The identity provider is mocked in every automated test; no test contacts Google.

## Decisions

### D1 — Library

Use **`openid-client@6.9.1`** (pin in `package.json` and the lockfile) for discovery, PKCE, authorization-code exchange and ID-token validation.

- Why: maintained, certified OpenID Connect relying-party implementation by Filip Skokan (`panva`), MIT licensed, includes `oauth4webapi` and `jose`, and implements state/nonce/PKCE and issuer/audience/expiry/signature/nonce checks. No JWT/JWKS validation is hand-written.
- Compatibility: the package declares Node.js support for the project's Node baseline (project engine `>=22.13.0`; the worktree runs the current Node installed for the owner). It is a runtime dependency of the server only; the browser bundle never imports it.
- `jose@6.2.18` is declared as a **devDependency** solely for the test-side fake issuer to generate synthetic keys and sign synthetic ID tokens. Production code does not use `jose` directly.
- Tests inject a local fake issuer and an opt-in `allowInsecureRequests` switch that exists only on the injected test configuration. Production discovery uses `https://accounts.google.com` and never disables TLS checks.

### D2 — Identity data (G-1)

Store only:

- `users.password_set INTEGER NOT NULL DEFAULT 1` (additive migration). Existing rows are password accounts.
- `account_identities(provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, email_at_link TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (provider, subject))`.

The verified email is normalized (trim/lowercase) like every other account email. The ID-token `sub` is the only Google identifier kept. `name`, `picture`, access tokens, refresh tokens and ID tokens are never stored. Deletion of the account cascades the identity row; the existing account purge deletes the account row last, so recovery/already-deleted accounts cannot retain an identity row. A test asserts the cascade.

A Google-created account has `password_set = 0` and a random Argon2id hash of bytes discarded immediately (the column remains `NOT NULL`). Password sign-in therefore fails with the same generic error and comparable Argon2 work as any other invalid credential. Google accounts require `email_verified === true`.

### D3 — Configuration and fail-closed switch

Read these values programmatically from the server environment, never from browser code, never logged. The real process environment wins; when a value is absent there, the server reads only these three keys from the ignored project-root `.env` file (the same owner-local pattern used for the existing provider key). No other `.env` key is copied or exposed:

- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GOOGLE_OAUTH_REDIRECT_URI`

If any value is missing or empty, Google sign-in is off: the routes answer 404 and the account page shows no Google control. The redirect URI is accepted only when it is:

- scheme `http`;
- hostname `localhost`, `127.0.0.1` or `[::1]`;
- port `5273` or `5173`;
- path exactly `/api/auth/google/callback`;
- no query, fragment or credentials.

Anything else disables Google sign-in and logs a reason category only (`invalid-redirect-uri`, `missing-configuration`). No configured value, especially the client secret, is logged. Google settings are separate from the Anam `PSC_E2E_NO_KEY` switch; an isolated test run that does not set the three variables simply has Google off.

### D4 — Routes

All routes are mounted only when configuration is valid and are behind `requireLoopbackHost` and `Cache-Control: no-store`:

- `GET /api/auth/google/status` → `{ enabled: boolean }` (boolean only).
- `GET /api/auth/google/start` → creates `state`, `nonce` and a PKCE S256 verifier, stores them in the server-side session with a creation time and a purpose (`signin` or `reauth`), and redirects to the discovered authorization endpoint with `scope=openid email`, `response_type=code` and `code_challenge_method=S256`. It accepts no `returnTo`; the callback target is fixed.
- `GET /api/auth/google/callback` → top-level navigation from Google, so no Origin check. The single-use, 10-minute session-bound `state` is the CSRF defence and is consumed before any token-endpoint request. `openid-client` performs discovery, code exchange and ID-token validation (signature, issuer, audience, expiry, nonce). Any failure produces the same generic `/account?google=failed` outcome with no session.

Callback account resolution order:

1. an existing identity for this `sub` signs in to that account; a disabled account is refused generically;
2. otherwise an existing account with the normalized email is refused per G-2 with exactly "An account with this email signs in with a password. Use your password." (Spanish: "Una cuenta con este correo inicia sesión con contraseña. Use su contraseña.") and is never linked;
3. otherwise one account (`password_set = 0`) and one identity are created in one SQLite transaction.

Sign-in reuses `establishSession` (session regeneration, absolute lifetime, fresh CSRF token) and redirects only to `/dashboard`.

Rate limiting uses the existing per-IP login limiter on both `start` and `callback`, exactly like password sign-in. Rate-limit responses are `429` with the same generic body and `Cache-Control: no-store`. Logs contain outcome categories only, never codes, tokens, emails or the client secret.

### D5 — Reauthentication, deletion and sign-out (handoff 4.6)

- `GET /api/auth/google/start?purpose=reauth` requires an authenticated session with a Google identity and sends `prompt=login` and `max_age=0`.
- The reauth callback requires the state's purpose to be `reauth`, the same Google `sub` as the signed-in account's identity and an ID-token `auth_time` within 5 minutes. It then sets `req.session.reauthenticatedAt` and saves the session. It never signs in a different account.
- `/api/account/deletion`: `password_set = 1` keeps the current reauthentication + password verification; `password_set = 0` requires a fresh `reauthenticatedAt` and accepts a body without a password. The password path is not weakened.
- Sign-out remains `POST /api/auth/logout` and destroys the local Project Second Chance session only. The account page states that it does not sign the person out of Google. Since no Google tokens are stored, nothing is revoked at Google.

### D6 — Web

`/account` fetches `/api/auth/google/status` (boolean), and, only when enabled, renders a plain text link "Continue with Google" / "Continuar con Google" to `/api/auth/google/start`. No Google Identity Services script, One Tap, iframe or remote asset is loaded. Existing email/password forms are unchanged. Callback outcomes appear as translated messages read from the fixed `?google=` values; the page never echoes arbitrary query text. A Google-only account sees a Google reauthentication link and a deletion dialog without a password field. The interface offers the password reauthentication path only to password accounts.

## Risks and controls

| Risk | Relevance | Control in this slice |
|---|---|---|
| R11 Critical — weak authentication/session/CSRF | Direct | Maintained OIDC library, PKCE S256, server-side single-use state/nonce, ID-token validation, session regeneration via the existing helper, existing cookie/CSRF/Origin policy, Google `email_verified`, same rate limits, loopback host and no-store. |
| R05 Critical — cross-account disclosure | Direct | Identity → account resolution is server-side; G-2 refuses without linking; existing owner-derived F1 authorization suites remain in force; a Google-specific two-account test asserts distinct account ids and one identity per subject. |
| R18 High — deletion/retention | Direct | Identity row cascades with the account; account purge deletes the users row last; Google-only deletion needs fresh Google reauthentication and never a password. No backup/recovery claim is added. |
| R21 Critical — hosted/real exposure | Boundary | Loopback only, Google app stays in Testing mode, no hosted redirect URI, configured redirect validation, no publication. |
| R23 High — honest evidence | Direct | Test-first RED/GREEN evidence, actual commands/exits/counts, mock identity provider only, no claim of independent verification. |
| R24 High — scope expansion | Boundary | No linking/unlinking, no other provider, no profile data, no Google API, no refresh token, no MFA, no allowance change. |

### D7 — Test harness accommodation

The confined Windows sandbox used for this checkpoint blocks the esbuild helper process because it requires piped stdio. The Vitest config was therefore expressed as `vitest.config.mjs` with a pre-transform that uses `typescript.transpileModule` in-process, the threads pool, and no `@vitejs/plugin-react` in the test runner. The production Vite build still uses the normal esbuild/React plugin path. A preload shim answers only Vite's read-only `net use` probe so the runner can start. These are test-runner accommodations; they do not change product behaviour, security controls or the production build.

Residual limits, not closed: this is not production identity assurance; a Google account's email is only as verified as Google's `email_verified` claim; local loopback HTTP has no TLS; rate limits are per-process memory; no independent security review has occurred at the time of writing. The Google app remaining in Testing mode is an owner operational control, not code.

## Rejected alternatives

- Hand-rolled OAuth/JWT/JWKS: prohibited by AGENTS.md and error-prone.
- Automatic email linking: rejected by G-2; it would let a Google identity take over an existing password account.
- Storing tokens/profile: unnecessary and expands privacy exposure; rejected by G-1.
- A browser-side Google script: adds third-party script and network surface; rejected in favour of a server redirect.
- Dynamic redirect URIs or hosted addresses: rejected by G-4 and R21.
