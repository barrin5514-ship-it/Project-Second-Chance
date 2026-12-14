# ADR 0009 — Opt-in hosted demo on Render's free tier

- Status: **proposed by the builder (DeepSeek) for owner review, 2026-12-14.**
  This records the implementation choices for the owner's December 14, 2026
  decision to host the app on Render's free tier (one web service, $0). It is
  not independent verification, a security review, a deployment record, or
  merge approval.
- Branch: `feat/hosted-mode-2026-12-14`, based on `e341b64`.
- Binding inputs: AGENTS.md, AD-10 (restricted hosted demonstrations), R21
  (hosted/real exposure), R23 (honest evidence), ADR-0005 (Windows-only
  extraction containment), ADR-0002 (authentication and sessions), and the
  owner decision of December 14, 2026.
- Boundaries: fictional data only; no real records; no live Anam session; no
  network calls to Anam, Google or Render in tests; no push, merge or deploy.

## Context

The app is local-first and normally listens on `127.0.0.1`, accepts the two
Vite loopback origins, reads provider credentials from the ignored local
`.env`, and keeps its runtime database and keys under `runtime/`. Render's
free web service runs Node.js on Linux behind a TLS proxy and provides:

- `PORT` and a requirement to listen on `0.0.0.0:$PORT`;
- **no persistent disk**: the filesystem is wiped on spin-down (after 15
  minutes idle), restart and deploy;
- 512 MB RAM;
- a **public URL**.

The owner asked for an opt-in hosted mode enabled only by `PSC_HOSTED=1`. When
that variable is absent, every existing local behaviour must stay unchanged.

## Decisions

### D1 — Opt-in switch and unchanged local default

Hosted mode is active only when `PSC_HOSTED` is the exact string `1`. Any other
value, including absence, uses the existing local behaviour: loopback binding,
`.env` readers, loopback origins, non-secure local session cookie, no HSTS,
JSON-only 404s (no static web app), and password registration enabled. A
dedicated regression test exercises these local properties.

### D2 — Listening

- Local: `127.0.0.1` on `PORT` (existing default 3001), unchanged.
- Hosted: `0.0.0.0` on `process.env.PORT` only.

### D3 — Exact public origin

`PSC_PUBLIC_ORIGIN` (for example `https://<name>.onrender.com`) must be an
exact `https:` origin with no path, query, fragment, credentials, trailing
slash or non-canonical spelling. Missing or invalid values fail closed at
startup with exit code 1 and a category-only log (`missing-public-origin` or
`invalid-public-origin`); the configured value is not echoed.

In hosted mode this origin is the only accepted browser `Origin`, replacing the
loopback origin list, and Host checks accept its host only (the equivalent
explicit `:443` Host is accepted for the default https port). In local mode
the existing loopback Host and origin rules are unchanged.

### D4 — Web app hosting and headers

In hosted mode Express serves the Vite build with an SPA fallback for non-`/api`
GET/HEAD routes; `/api` routes keep their JSON responses and generic 404.
The repository's `vite build` writes to `dist/web`; the server resolves
`dist/web/index.html` first and also accepts a plain `dist/index.html` build.
Existing API security headers (`Cache-Control: no-store`, `X-Content-Type-Options:
nosniff` and the existing route-specific headers) are kept. Hosted mode adds
`Strict-Transport-Security: max-age=31536000` to responses, and the static
routes add `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and
`Referrer-Policy: no-referrer`. Local mode does not serve the web app and does
not add HSTS.

### D5 — Render TLS proxy and cookies

In hosted mode `app.set('trust proxy', 1)` is set and express-session trusts the
proxy so secure cookies work behind Render's TLS termination. The account
session cookie (`psc_auth_sid`) is `Secure`, `HttpOnly`, `SameSite=Lax`; the
avatar bootstrap cookie is also `Secure` while keeping its existing HttpOnly +
SameSite=Strict attributes. Local mode keeps its existing non-Secure cookie and
no proxy setting.

### D6 — Google sign-in

- Hosted mode reads `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from
  `process.env` only (never `.env`).
- The hosted redirect URI is derived as exactly
  `${PSC_PUBLIC_ORIGIN}/api/auth/google/callback`; any other redirect is
  rejected and Google sign-in fails closed (routes 404, category-only log).
- Local mode keeps the three `GOOGLE_OAUTH_*` variables, the `.env` fallback
  and the loopback redirect allowlist unchanged.
- Existing checks are kept unchanged: single-use server-side state, nonce,
  PKCE S256, ID-token issuer/audience/expiry/signature validation and
  `email_verified === true`.
- Hosted mode admits only verified emails listed in `PSC_ALLOWED_EMAILS`
  (comma-separated, trimmed, compared case-insensitively). Everyone else gets
  the existing `/account?google=failed` outcome and no account or identity is
  created. An empty or missing allowlist admits nobody. Google reauth callbacks
  are also gated by the same allowlist.
- Google start and callback keep the existing per-IP login rate limiter
  (confirmed already present and covered by a hosted regression test).

### D7 — Secrets

Hosted mode reads these from `process.env` only; the local `.env` reader
remains for local mode. Values are never logged or included in responses.

| Name | Feature | Missing/invalid hosted outcome |
|---|---|---|
| `PSC_HOSTED` | enables hosted mode (`1` only) | local mode |
| `PSC_PUBLIC_ORIGIN` | exact public https origin | startup refuses, category-only log |
| `PSC_ALLOWED_EMAILS` | comma-separated Google/Myra allowlist | empty set admits nobody |
| `PSC_SESSION_SECRET` | session signing secret (>=32 chars) | startup refuses, category-only log |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OIDC client | Google disabled, category-only log |
| `ANAM_API_KEY` | live Anam provider | live Myra unavailable (503) |
| `ANAM_PERSONA_ID`, `ANAM_AVATAR_ID`, `ANAM_AVATAR_MODEL`, `ANAM_VOICE_ID`, `ANAM_LLM_ID`, `ANAM_PROVIDER_SESSION_SECONDS` | existing Anam persona/stock settings | same defaults/fail-closed rules as local |
| `PSC_DATA_DIR` | hosted data/key root | defaults under OS temp directory |
| `PORT` | Render service port | existing default 3001 if absent |

`ANAM_ENV_PATH` is ignored in hosted mode; no `.env` or owner env path is read.
A missing Anam key leaves the service unavailable rather than throwing; a
missing Google configuration disables Google sign-in; a missing or short
session secret fails startup closed.

### D8 — Storage, keys and fresh boot

In hosted mode auth database, private blobs, keys, extraction lock, deletion
ledger key and Anam usage ledger all live under `PSC_DATA_DIR`, defaulting to a
folder under the OS temp directory (`<tmpdir>/project-second-chance-hosted`).
The data, private and keys directories are created at boot. The existing
established key generation creates the private master key and deletion-ledger
key at boot inside that directory; keys are never in the repository and are
never committed. Local `runtime/` paths and `PSC_RUNTIME_DIR`/`PSC_PRIVATE_*`
overrides stay unchanged.

The fixed server-generated fictional demo documents are offered in hosted mode
on a fresh boot even though extraction stays fail-closed. An integration test
pre-seeds one synthetic account, logs in, lists and opens a demo document on a
fresh hosted boot, and checks the boot-generated key files exist.

Because Render's free tier has no persistent disk, all accounts, sessions,
stored documents and generated keys are intentionally lost on spin-down,
restart or deploy. Each boot starts empty with fresh keys. This is an accepted
consequence of the fictional hosted-demo scope, not a persistence or recovery
solution.

### D9 — Cost and access protection

- Password registration (`POST /api/auth/register`) is disabled in hosted mode
  (generic 403 `forbidden`, no account created). Password login remains for
  any pre-existing account, but with no persistent disk no password account
  survives a hosted boot.
- Google sign-in is allow-list only (D6).
- The live Myra token route requires an allow-listed signed-in account in
  hosted mode: after authentication, a signed-in account not on
  `PSC_ALLOWED_EMAILS` receives 403 `forbidden` before any one-attempt
  reservation or provider mint.
- The existing one-attempt registry, restart cooldown, rate limits,
  `maxSessions: 1` in the Anam session request, and the no-automatic-restart
  browser rules are kept unchanged.
- With no Google configuration, no one can sign in; with an empty allowlist,
  no one can sign in. Anam cost can only be reached through an allow-listed
  signed-in account (or a pre-seeded password account), subject to the existing
  provider limits and one-attempt guard.

### D10 — Extraction stays fail-closed on Linux

No containment or extraction rule was weakened. Linux continues to fail closed
with `platform-unsupported` when extraction is enabled and `disabled` when it
is not; ADR-0005's Windows-only containment remains authoritative. A frontend
test proved a defect in the old generic handling: an `extraction-inactive`
response appeared as a generic retryable-looking unavailable state (and the
journey offered a Try again loop). The review client now maps that state to
`not-available-on-server`; `DocumentReview` and the employment journey show a
clear "Document review is not available on this server" state without a retry
loop. Manual entry remains offered for the document.

### D11 — Start script and health check

`npm run start:hosted` runs `tsx apps/server/src/main.ts` using the existing TS
runner (`tsx`, already used by local development). Render can run
`npm ci && npm run build` and then `npm run start:hosted`. `/api/health` is
unchanged and returns `200 {"status":"ok","mode":"fictional-demo"}` with
`Cache-Control: no-store`; the hosted spawned-server tests wait on that route
as the Render health check. (`tsx` is presently a devDependency, so the build
step must install devDependencies; `npm ci` does so by default unless the
service is configured to omit them.)

## Consequences and limitations

- **Ephemeral by design:** no persistent disk means every spin-down, restart
  and deploy wipes accounts, sessions, documents and keys. No hosted backup,
  recovery, retention or no-resurrection guarantee is provided or implied.
- **Builder-only evidence:** all tests use synthetic data and a local fake OIDC
  issuer. No live Anam session, no Google request, no Render request and no
  deployment occurred. Independent Codex testing, Claude review and owner
  approval remain required before merge or deployment.
- **Sandbox limits in the builder environment:** the confined Windows sandbox
  blocks esbuild/tsx child processes and pipe-stdio helpers. The exact
  `npm run start:hosted` command and production `npm run build` could not be
  executed in the builder sandbox; the same server entry was run with an
  isolated loader for the hosted integration tests, and `/api/health` responded
  200. The exact Render commands (`npm ci && npm run build`, then
  `npm run start:hosted`) still need verification in a normal environment.
- **Provider controls are operational:** the Google OAuth app must be kept in
  Testing mode/approved test users as appropriate, and the allowlist must be
  maintained. Tests cannot prove provider-side configuration.
- **No CSP or WAF is added:** existing security headers are preserved and HSTS
  is added in hosted mode, but there is no new content-security-policy, WAF or
  DDoS control. Rate limits are in-process memory and reset on spin-down/restart.
- **Single process assumption:** `trust proxy: 1` and the in-memory one-attempt
  registry/rate limits assume Render's single web service instance and its TLS
  proxy. Scaling to multiple instances or disabling proxy header handling is
  not covered by this design.
- **Linux extraction limitation:** document text extraction is unavailable on
  Render/Linux; the demo works with the fictional demo documents, the clear
  not-available state and manual entry, not with extraction.
- **Local mode preservation:** local mode remains loopback-only, `.env`-based
  for provider configuration, and unchanged by the hosted switch.

## Addendum, December 14, 2026: Codex round-3 findings (09f285f)
This addendum supersedes the parts of D4 and D9 above that it contradicts. The text above is left as written (evidence integrity).

- **D9, password accounts (HIGH finding).** Hosted mode now refuses password registration, login **and** reauthentication with 403, whatever accounts exist. Google sign-in, limited to `PSC_ALLOWED_EMAILS`, is the only way to sign in on the hosted site. Fixed in `15bc4ee`.
- **D4, web root (MEDIUM finding).** Hosted mode serves only `dist/web`. If `dist/web/index.html` is missing, the web app is not served at all, only `/api` answers, and startup logs the category `web-build-missing`. The server never falls back to `dist`. Fixed in `5ef22ef`.
