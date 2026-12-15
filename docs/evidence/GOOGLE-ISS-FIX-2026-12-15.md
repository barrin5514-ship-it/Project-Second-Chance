# Google sign-in: RFC 9207 issuer parameter fix — December 15, 2026

Builder: Claude (integrator), with owner approval of a targeted fix. This is builder evidence, not independent verification or publication approval.

## Owner report

After Google OAuth was configured on the presentation app (port 5273, commit `24facfb`), the owner's Google sign-in returned "Google sign-in was cancelled or failed. Try again."

## Root cause

Google's discovery metadata sets `authorization_response_iss_parameter_supported: true`, so its callback carries `iss` (RFC 9207). openid-client 6.9.1 (oauth4webapi 3.8.9) then requires that parameter and that it equal the discovered issuer. `handleCallback` in `apps/server/src/auth/googleAuth.ts` rebuilt the callback URL with only `code` and `state`, so every real Google callback was refused locally with `response parameter "iss" (issuer) missing` before the code exchange. The fake test issuer did not advertise the flag, so the existing tests never exercised this check.

Ruled out before the change (no credential values displayed): all three settings present; client credentials accepted by Google's token endpoint (a deliberately invalid code returned `invalid_grant`, not `invalid_client`); redirect URI matches exactly; state and session cookie handling behaved as designed in a simulated callback; clock within one second of Google; JWKS reachable. Backend logs contain startup lines only; this route logs nothing on failure by design.

## Change

- `googleAuth.ts`: pass the received `iss` query value (string only) into the callback URL handed to `authorizationCodeGrant`. The library still enforces strict equality with the discovered issuer and still requires it when the provider advertises it.
- Test support: `FakeOidcIssuer` and the harness accept `advertiseIssParameter`, which advertises the flag and appends `iss` to its authorization redirect, as Google does. Default behaviour is unchanged.
- New `apps/server/src/auth/googleIssuerParameter.test.ts`: valid issuer signs in; missing issuer refused; wrong issuer refused before any token request.

No UI, Myra, or configuration file changed.

## TDD

- RED (fix absent): `npx vitest run --project server apps/server/src/auth/googleIssuerParameter.test.ts` → 1 failed / 2 passed; the valid-issuer test received `/account?google=failed` instead of `/dashboard`. The missing and wrong issuer tests already passed (refusals were intact).
- GREEN: same command → 3/3 passed.

## Verification on the working tree before commit

| Check | Result |
|---|---|
| `npx vitest run --project server apps/server/src/auth` | 17 files, 141 tests passed, exit 0 |
| `npx vitest run` (all projects) | 314 files, 4,536 tests passed, exit 0 |
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0 |
| `npm run check:publication` | exit 0 |
| `npm run test:publication` | exit 0 |

Not verified here: a real Google sign-in. The owner will retest on 5273 after any approved publication.
