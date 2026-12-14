# AUTH-1 + LIM-1 client — sign-in detection, keep-alive and provider-led session length

Date: 2026-12-13
Branch: `fix/logic-checkpoint-b`
Builder: DeepSeek. Builder evidence only; independent Codex verification and Claude review are still required. This is not owner acceptance or merge approval.

Scope: the Myra panel's sign-in detection and recovery, the in-call sign-in keep-alive, removal of every app-imposed time/silence/hidden-tab ending, provider session length for spoken warnings only, the provider-refused message, and the Settings usage card. The panel is required to keep render/JSX changes to the minimum its logic needs; FW-1 owns the floating window and pre-call card layout. No Anam or other provider call was made. Every provider interaction in these tests is a mock. No `.env`, auth-session secret or key file was read.

Part 0 (the three Codex B1 findings) is its own commit, `9df7ace`:
`fix(myra): one shared teardown for remote close, End and unmount (B1 Codex findings)`.

## 1. Requirement → test map

### Part 0 — B1 correction

| Requirement | Test(s) |
|---|---|
| A remote-close teardown keeps the 10-second bound and the cross-panel guard through unmount | `apps/web/src/myra/AnamMyraPanel.independentB1.test.tsx` — “unmount pending teardown must preserve timeout and cross-panel hold”; “remount cannot mint while old remote stop never settled” |
| End pressed with a remote close shares one in-flight teardown | Same file — “End concurrent with remote close must keep pending teardown guard”; “duplicate remote closes stop exactly once and report after teardown” |
| A deferred startup is not reported stopped before it settles; one stop report per attempt | Same file — “close during pending startup must wait to release attempt”; “unmount pending teardown that resolves releases speech” |
| Existing B1 behaviour is not regressed | Same file — rejected stop, token retry, generation mismatch, stale close callback, close while connecting, createClient throw |

### Part 1 — AUTH-1

| Requirement | Test(s) |
|---|---|
| Check `/api/auth/me` when the panel appears; mark it passive | `AUTH1-LIM1.behaviour.test.tsx` — signed-out test asserts the passive request shape indirectly through the panel state; `signInCheck.ts` sends `X-PSC-Session-Activity: passive` |
| Signed-out state: only the text, Sign in and Type instead; no microphone step, consent or Start | `AUTH1-LIM1.behaviour.test.tsx` — “shows only sign-in and type instead when signed out…”; “shows the same signed-out state in Spanish” |
| Sign in returns to the dashboard | Same test asserts the link is `/account?next=dashboard`, the existing dashboard-return value, not a new mechanism |
| Check again immediately before Start; no token when expired | Same file — “checks again at Start and goes to sign-in without requesting a token…” |
| Token-route 401 becomes the signed-out state, never a generic error | Same file — “turns a token-route 401 into the same signed-out state…” |
| Keep-alive every 5 minutes while connecting/live; stop when the call ends | Same file — “sends a non-passive sign-in check every five minutes…” |
| A 401 keep-alive does not end the call; show the notice | Same file — “does not end the call when a keep-alive answers 401…” |
| Leave quickly still ends a live call (its sign-out event) | Same file — “still ends a live call when Leave quickly signs the person out” |

### Part 2 — LIM-1 client

| Requirement | Test(s) |
|---|---|
| No ending after silence, a hidden tab or elapsed app time | `AUTH1-LIM1.behaviour.test.tsx` — “keeps the call live after silence, a hidden tab and more than the old app time” |
| No app countdown; warnings at provider length −60 s and −15 s; the call is not ended | Same file — “speaks a warning 60 seconds and 15 seconds before the provider length…” |
| Provider refusal shows one message with Try again and Type instead; no app usage-limit message | Same file — “shows one provider-refused message with both actions” |
| `SERVER_WARNING` is recorded in panel state with no UI text and never logged | Same file — “records an SDK SERVER_WARNING in panel state without showing its text” |
| Client grant carries `providerSessionSeconds`, defaults to 300 and has no `maxSessionSeconds` | `apps/web/src/myra/anamClient.grant.test.ts` (3 tests) |
| 502 `provider-refused` maps to a distinct error | `apps/web/src/myra/anamClient.errors.test.ts` — “names the provider refusal…” |
| Server grant includes the provider value, default 300 | `apps/server/src/anam/anamRoutes.test.ts` — “mints one token…”; “returns the configured provider session length for warnings only” |
| Invalid configured value becomes 300; valid 60–7200 is honoured | `apps/server/src/anam/anamGateway.test.ts` — “reads the provider session length for warnings…” |
| Settings shows only today/31-day usage and the plan line, in both languages | `apps/web/src/dashboard/sidebar.mockup.test.tsx` — “shows the live minutes…”; “shows the usage card and the provider-limits line in Spanish” |
| Manual End/Mute, the 25-second startup timeout, microphone privacy/consent, Leave quickly and Urgent help remain | Existing manual-End, mute, startup-timeout, microphone and urgent-help suites (all green); the Leave quickly test above |

## 2. TDD RED → GREEN

Commands used the untracked sandbox harness because the exact Vitest CLI cannot start in this DSH sandbox (see §5). The same test sources, setup and assertions were used. RED files are `.lim1c-red-N.txt`; GREEN files are listed below. Scratch files are untracked and were not committed.

| # | Behaviour | RED | GREEN |
|---|---|---|---|
| 1 | Signed-out panel shows only sign-in/type instead | `.lim1c-red-1.txt`: 1 failed / 10 skipped, exit 1 | `.lim1c-green-panel-2.txt`: 11 passed |
| 2 | Signed-out state in Spanish | `.lim1c-red-2.txt`: 1 failed, exit 1 | same file |
| 3 | Expired session at Start, no token | `.lim1c-red-3.txt`: 1 failed, exit 1 | same file |
| 4 | Token-route 401 is the sign-in state | `.lim1c-red-4.txt`: 1 failed, exit 1 | same file |
| 5 | Keep-alive every 5 minutes, stops after the call | `.lim1c-red-5.txt`: 1 failed, exit 1 | same file |
| 6 | Keep-alive 401 shows notice, does not end | `.lim1c-red-6.txt`: 1 failed, exit 1 | same file |
| 7 | No time/silence/hidden-tab ending | `.lim1c-red-7.txt`: 1 failed, exit 1 | same file |
| 8 | Provider-length warnings at −60 s and −15 s | `.lim1c-red-8.txt`: 1 failed, exit 1 | same file |
| 9 | Provider-refused message and both actions | `.lim1c-red-9.txt`: 1 failed, exit 1 | same file |
| 10 | `SERVER_WARNING` recorded, not shown | `.lim1c-red-10.txt`: 1 failed, exit 1 | same file |
| 11 | Client grant `providerSessionSeconds` | `.lim1c-red-11.txt`: 3 failed, exit 1 | `.lim1c-green-client.txt`: 8 passed (grant + errors) |
| 12 | 502 provider-refused mapping | `.lim1c-red-12.txt`: 1 failed / 4 passed, exit 1 | same file |
| 13 | Server config default/invalid values | `.lim1c-red-13.txt`: 1 failed / 27 skipped, exit 1 | `.lim1c-green-server.txt`: 61 passed (2 files) |
| 14 | Server grant includes the provider value | `.lim1c-red-14.txt`: 1 failed / 32 skipped, exit 1 | same file |
| 15 | Server grant default 300 | `.lim1c-red-15.txt`: 1 failed / 1 passed / 31 skipped, exit 1 | same file |
| 16 | Settings usage card and plan line | `.lim1c-red-16.txt`: 1 failed / 5 skipped, exit 1 | `.lim1c-settings.txt`: 7 passed |

The B1 RED was captured after adapting the copied probe to the current catalog copy (`I agree to a live video call`, `Start conversation`) while keeping every scenario: `.b1-red.txt` shows 6 failed / 6 passed; `.b1-green.txt` shows 12/12 passed. The first probe run before that selector adaptation failed all 12 at the consent lookup and was discarded as non-behavioural evidence.

## 3. Production changes

- `apps/web/src/myra/AnamMyraPanel.tsx`
  - One shared teardown (`beginTeardown`) now serves End, remote close, unmount and a cancelled startup. It waits for a pending startup, keeps the 10-second stop bound through unmount, reports a stop at most once and only after confirmation, and keeps `markCallUnconfirmed`/`callMayBeOpen` until then.
  - Early passive sign-in check on mount/visibility/expansion, a non-passive check immediately before Start, and a non-passive keep-alive every 5 minutes while connecting/live. A 401 during a call only shows the notice.
  - Signed-out state with Sign in (`/account?next=dashboard`) and Type instead; no microphone step, consent or Start is rendered.
  - Session end by app time, silence and hidden tab removed. The clock and countdown are removed. Warnings are two scheduled spoken/status notices at provider length −60 s and −15 s; the app never ends for them.
  - `SERVER_WARNING` is stored as panel state and exposed only as `data-server-warning="recorded"`; no text and no server log.
  - Provider close shows the plain ending message. Provider refusal is its own error with Try again and Type instead.
- `apps/web/src/myra/anamClient.ts`: `maxSessionSeconds`, the 429 usage-limit path and `AnamUsageLimitError` removed; `providerSessionSeconds` added; `AnamProviderRefusedError` added.
- `apps/web/src/myra/providerSession.ts`: the 300 default, 60–7200 validation and warning offsets.
- `apps/web/src/myra/signInCheck.ts`: passive/non-passive `GET /api/auth/me` with `X-PSC-Session-Activity: passive` for background checks.
- `apps/web/src/myra/sessionLimit.ts`: deleted. `continuityNote.ts` no longer knows the removed endings.
- `apps/web/src/i18n/messages/en.ts`, `es.ts`: signed-out, keep-alive and provider-refused copy added; limit, quiet, hidden-tab, clock, countdown and session-length copy removed.
- `apps/web/src/dashboard/Settings.tsx`: reads `{ daily: { usedSeconds }, monthly: { usedSeconds } }`; shows today/31-day time and “Anam's plan sets the limits.” / “El plan de Anam establece los límites.”; all limit/session-cap text removed.
- Server: `ANAM_PROVIDER_SESSION_SECONDS` (default 300, integer 60–7200, otherwise 300) is read in `anamConfig.ts`, carried by `anamService.ts`, passed in `main.ts`, and returned as `providerSessionSeconds` by the Anam token grant in `app.ts`. The usage ledger is unchanged.

## 4. Removed or rewritten tests and reasons

- `apps/web/src/myra/anamUsageLimit.test.ts` — deleted (2 tests). The app usage-limit refusal (`429 usage-limit` / `AnamUsageLimitError`) was removed; provider refusal is separate.
- `apps/web/src/myra/liveDisclosure.test.ts` — deleted (2 tests). Its subject was the “4 minutes 30 seconds” details line, which the owner explicitly removed.
- `apps/web/src/myra/AnamMyraPanel.sessionLimit.test.tsx` — the whole “4:30 limit and 4:00 warning” describe (6 tests) removed: warning at 4:00, clean end at 4:30, following the server cap, the clock, urgent handling during the warning, and the Spanish limit ending. The continuation tests were kept and now trigger on the person's End instead of the removed limit; the note assertion now expects “ended” rather than “time limit”.
- `apps/web/src/myra/AnamMyraPanel.sessionEnd.test.tsx` — removed: the 4:30 spoken-warning test, the corner clock, “Anam ended … with Anam's own reason”, the provider usage-limit ending, control-character scrubbing of the reason, the three “clock and limit” failure tests, and the 120-character reason quote. Kept and updated: remote-close teardown, the plain provider ending, the lost-connection message, double Start, token-in-flight stop, no automatic token after an unexpected close.
- `apps/web/src/myra/AnamMyraPanel.test.tsx` — removed: the 270-second cap test, quiet warning/end tests, “Keep talking”, the hidden-tab ending, and the live-minutes-limit describe (2 tests). The details-section session-length assertion was removed; the sign-in and usage-limit error cases were replaced by provider-refused; the error-action test now covers busy/provider-refused/unavailable.
- `apps/web/src/myra/AnamMyraPanel.safety.test.tsx` — the “every end” matrix was reduced to the End button; the time-limit/quiet/hidden entries were removed. The minimised “ends on its own” case now uses an Anam-side connection close, so the END-01 presentation check still exists. The Spanish assertion no longer expects removed strings.
- `apps/web/src/myra/AnamMyraPanel.stage2.test.tsx` — removed the “quiet-call limit and the person pressing a button” describe (2 tests); pressing Confirm/Cancel no longer needs to count as quiet activity because there is no quiet ending.
- `apps/web/src/myra/continuityNote.test.ts` — limit/quiet/hidden inputs changed to `null`; the note no longer maps removed endings.
- `apps/web/src/myra/anamClient.grant.test.ts` — rewritten from the session-cap helper tests to `providerSessionSeconds` and the absence of `maxSessionSeconds`.
- `apps/web/src/myra/anamClient.errors.test.ts` — usage-limit case replaced by provider-refused.
- `apps/web/src/i18n/translatedAlerts.test.tsx` — expected error catalog updated (sign-in/usage-limit removed, provider-refused added).
- `apps/web/src/dashboard/sidebar.mockup.test.tsx` — usage fixture and copy updated; “counts in full” removed; Spanish usage card added.
- Tests that render the panel through the shell/companion now allow the one passive `/api/auth/me` call while still forbidding provider calls: `AnamMyraPanel.conversation.test.tsx`, `AnamMyraPanel.safety.test.tsx`, `companionModes.test.tsx`, `MyraSitewideDock.test.tsx`, `AppShell.test.tsx`, `finalUiDirective.test.tsx`, `myraStoryboard.test.tsx`. `MyraSitewideDock` asserts no non-auth fetch; the shell tests assert zero token mint and zero bootstrap. No provider/safety assertion was weakened.

## 5. Verification results

Environment: Windows x64, Node `v26.13.0`, npm `11.20.0`, Vitest `4.1.12`, Vite `6.4.6`.

| Command | Exit | Counts / result |
|---|---|---|
| `npx vitest run --no-cache --configLoader runner apps/web` | **1** | No tests. Vite failed loading `vitest.config.ts` with `spawn EPERM` in `optimizeSafeRealPathSync` (`.lim1c-vitest-exact-web.txt`). Startup/harness failure, not a test result. |
| `npx vitest run --no-cache --configLoader runner apps/server` | **1** | No tests. Same `spawn EPERM` config-load failure (`.lim1c-vitest-exact-server.txt`). |
| Harness equivalent, full web suite | **0** | **199/199 files, 3,093/3,093 tests passed** (`.lim1c-web-final.txt`). The harness uses in-process TypeScript, thread workers and only short-circuits Vite's Windows `net use` probe; it does not change a test or an assertion. |
| Harness equivalent, server project (non-native) | **1** | 90 files, 1,154 tests: 1,143 passed, **11 failed**, all in spawn/CWD/native-launcher tests outside this change (`config.test.ts` `process.chdir`, `shutdown`, `anamStartup`, `extractionIntegration`, `extractionProcessLock`, `privateHardening` junction, `serverStartup`). `.lim1c-server-non-native.txt`. |
| Harness equivalent, Anam server directory | **1** | 69 tests: **68 passed**, 1 failed — `anamStartup` spawns a real server and got `ECONNREFUSED` because the sandbox blocks the child process (`.lim1c-server-anam.txt`). The 61 Anam config/route/gateway tests pass (`.lim1c-green-server.txt`). |
| `npm run typecheck` | **0** | No output (`.lim1c-typecheck-final.txt`). |
| `npm run build` | **1** | `vite build` fails before building: Vite's esbuild service `spawn EPERM` (`.lim1c-build-exact.txt`). A sandbox build with `--configLoader native` also failed (`__dirname` in the committed config, `.lim1c-build-native.txt`). An esbuild-disabled in-process build reached Rollup but Vite's CommonJS define step still called esbuild and failed `spawn EPERM` (`.lim1c-build-harness.txt`). **Build not verified in this sandbox.** |
| `npx playwright test` | **1** | `Error: spawn EPERM` before any browser test (`.lim1c-playwright-exact.txt`). **Browser tests not run.** |
| `npm run check:publication` | **1** | Exact command: `spawnSync git EPERM` inside the scanner (`.lim1c-publication-exact.txt`). With an untracked preload that redirects only the scanner's `git ls-files` stdout to a temporary file: **exit 0**, `publication-safety: no prohibited content found in tracked/untracked working files.` (`.lim1c-publication-final.txt`). |
| `npm run test:publication` | **1** | Exact command: Node's test runner cannot spawn its test file, `spawn EPERM` (`.lim1c-test-publication-exact.txt`). Run in-process with `node --test --test-isolation=none scripts/check-publication-safety.test.mjs` plus the same git-stdio preload: **12/12 passed** (`.lim1c-test-publication-harness.txt`). |

The exact-command failures are the DSH sandbox's piped child-process restriction. They are not test failures and are not claimed as PASS. The separate `server-native` group (`extractionContainment`, `extractionEngine`, `extractionNativeIndependent`) also fails in this sandbox with `launcher-unavailable`/`spawn EPERM`; those native-launcher tests were not product-verified here. **Independent Codex verification must run the exact commands in an environment where Vite/esbuild/Playwright/the PowerShell launcher can start.** The build and browser suites remain unverified here.

The harness is untracked under `.sandbox/`: an in-process TypeScript transform, thread workers, the `net use` short-circuit, and a longer Testing Library wait for the slow in-process lazy-route imports. No product file, test assertion or timeout in the repository was changed for the harness. The slow wait was needed because a DashboardApp dynamic import takes about 17 s under the in-process transform; the product lazy route is not slow in a real build.

## 6. Privacy and safety notes

- No Anam token was minted, no provider request was made and no minutes were used. All SDK/token calls in the tests are mocks.
- No `.env`, auth-session secret, key file or private database was read, quoted or committed.
- The early sign-in check and in-call keep-alive use `GET /api/auth/me` only. The early check is passive and cannot extend the session; the pre-Start and keep-alive checks are ordinary activity and are the intended idle-expiry protection.
- A keep-alive 401 does not end the call and does not release the call guard. The notice is informational; the stop report remains best-effort.
- The signed-out state renders no microphone step, consent checkbox or Start, so no microphone request is made there.
- The warning timer uses the provider value only. Nothing in the app ends a call at a time, silence or hidden tab; End, Mute, Leave quickly and Urgent help remain the person's controls.
- `SERVER_WARNING` is held in panel state and exposed only as a boolean data attribute; its text is never rendered and never sent to the server.
- The provider refusal message never includes the provider's body, token or key.

## 7. Commit status

Part 0 commit: `9df7ace`.
Parts 1 and 2 are committed with the message
`fix(myra): sign-in detection and keep-alive; provider-led session length (owner directive 2026-12-13)`.
The final commit hash is printed in the handoff message. No push, merge, branch creation or deployment was performed.
