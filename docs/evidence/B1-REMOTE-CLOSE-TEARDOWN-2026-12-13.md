# B1 — clean up after a remote close (2026-12-13)

Builder: DeepSeek. Branch `fix/b1-remote-close-teardown`, based on `60e253b`.
Scope: bug fix only, under the December 10 feature lock. No feature, wording,
layout, server, spending or allowance change. No network call to Anam and no
`.env` read; the tests use the mocked SDK and synthetic grants.

## 1. What changed and why

Review B1 found that the panel's `CONNECTION_CLOSED` handler
(`apps/web/src/myra/AnamMyraPanel.tsx`) cleared its state but never called
`stopStreaming()`. SDK 4.30.1 shuts itself down after a server-closed or
WebRTC-failure close, but when its signalling client gives up it only emits the
event and expects the listener to release the microphone and peer connection.
The screen could therefore say the call had ended while the microphone track
and peer connection stayed open.

The handler now, for a close in the current generation:

- calls the existing `stopStreamingBounded(client)` on that same client;
- holds `guardHeld` while teardown is in flight, exactly as the local
  `stopInternal` path does, so Start and browser speech stay unavailable;
- on a failed or timed-out teardown, keeps the guard, sets
  `teardownUnconfirmedRef`, calls `markCallUnconfirmed()`, and shows the
  existing `closing` alert and `statusClosing` text (reload required);
- on confirmed teardown, reports the attempt stopped once and releases the
  guard; the attempt slot is not released when teardown is unconfirmed, which
  matches the local path's fail-closed behaviour;
- still sets the ending explanation (`endedBy`, `providerReason`), clears tool
  handlers, pending actions and the outside step, clears the transcript, and
  unticks consent. It never requests a token or creates a client.

While reviewing U3, a second client-side defect appeared: two Start clicks in
one `act` both passed the render-time `phase` check and minted two tokens. The
`start()` function now has a synchronous `startingRef` guard, cleared in a
`finally` block once the start settles. This is a bug fix, not a new feature.

## 2. TDD evidence

Test runner note: the exact prescribed command could not start in this DSH
sandbox (see section 4). The RED/GREEN counts below come from the same test
sources, setup file and assertions, run through the untracked local harness
`.setup/tdd-run/vitest.harness.config.mjs` (in-process TypeScript transpile,
thread workers, and only Vite's `net use` probe short-circuited). No test
assertion was changed.

### TDD 1 — every remote close stops the SDK

Test: `apps/web/src/myra/AnamMyraPanel.sessionEnd.test.tsx`
describe `a remote close releases the SDK`, one `it.each` case for each of:

- `CONNECTION_CLOSED_CODE_SIGNALLING_CLIENT_CONNECTION_FAILURE`
- `CONNECTION_CLOSED_CODE_SERVER_CLOSED_CONNECTION`
- `CONNECTION_CLOSED_CODE_WEBRTC_FAILURE`

RED (before the fix): 3 failed / 13 passed (16 total), exit 1. Each failure was
at line 172:

```
AssertionError: expected "vi.fn()" to be called at least once
 ❯ apps/web/src/myra/AnamMyraPanel.sessionEnd.test.tsx:172:38
    172|     expect(sdk.client.stopStreaming).toHaveBeenCalled();
```

GREEN (after calling `stopStreamingBounded(client)`): 16 passed (16 total),
exit 0.

### TDD 2 — the guard stays held while teardown is unconfirmed

Test: same file, `keeps the guard and warns when the remote teardown never
confirms`. `stopStreaming` returns a promise that never settles; consent is
ticked again, then the test advances the 10-second bound.

RED (against the first step's call-only handler, which still released the
guard): 1 failed / 16 skipped (17 total), exit 1, at line 185:

```
Error: expect(element).toBeDisabled()
Received element is not disabled:
 ❯ apps/web/src/myra/AnamMyraPanel.sessionEnd.test.tsx:185:68
    185|     expect(screen.getByRole('button', { name: en.live.startNew })).toBeDisabled();
```

GREEN (after the guard/failure branch was added): 17 passed (17 total), exit 0.
The test also asserts the `closing` alert appears only after the bound, that
`statusClosing` is shown, and that no new token is requested.

### TDD 3 — a fast double Start requests one token (U3)

Test: same file, `a fast double Start` → `requests exactly one token`.

RED: 1 failed / 17 skipped (18 total), exit 1, at line 221 (the assertion is
now at line 222 after a later comment-only edit):

```
AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
 ❯ apps/web/src/myra/AnamMyraPanel.sessionEnd.test.tsx:221:35
    221|     expect(anam.requestAnamToken).toHaveBeenCalledTimes(1);
```

GREEN (after `startingRef`): 1 passed / 17 skipped, exit 0. With U2 added, the
final file run is 19 passed (19 total), exit 0.

## 3. Regression-only tests (passed the first time)

- **U2 — stop while the token is in flight** (`apps/web/src/myra/AnamMyraPanel.sessionEnd.test.tsx`,
  `a stop while the start token is in flight`): passed first time, 1 passed /
  18 skipped (19 total), exit 0. The panel renders no End control while a
  start is connecting, so the test uses the person's available stop at that
  moment, the companion's text-only choice, which reaches the same
  `stopInternal` path. It asserts the late token creates no client and reports
  the attempt stopped. This is a regression test written after the code.
- **U1 — full restart after the SDK stopped the microphone**
  (`apps/web/src/myra/AnamMyraPanel.micGate.test.tsx`, `restarts after the
  ended call stopped the microphone, using a newly enabled one`): passed first
  time, 1 passed / 3 skipped (4 total), exit 0; final file run 4 passed (4
  total), exit 0. It goes live, ends the call with the track
  `readyState = 'ended'`, enables a fresh microphone, hears the voice, ticks
  consent and presses Start, then asserts exactly two tokens and two clients.
  This is a regression test written after the code.
- The existing `it.each` regression over the three close codes (one
  `requestAnamToken`, one `createClient`, no automatic restart) stayed green
  and is included in the final 19/19 sessionEnd run.

## 4. Commands, counts and exit codes

### Prescribed Vitest command — environment limitation

```
npx vitest run --no-cache --configLoader runner apps/web/src/myra apps/web/src/shell
```

Exit **1**, **no tests collected**. Vite failed while loading
`vitest.config.ts`:

```
Error: spawn EPERM
  at Object.execFile (node:child_process:352:17)
  at optimizeSafeRealPathSync (.../vite/dist/node/chunks/dep-Cohbwjf9.js:6938:3)
```

The DSH sandbox denies pipe-stdio child processes, so Vite's Windows `net use`
realpath probe cannot run. This is a startup/harness failure, not a test
result. The same limitation affects the project's esbuild service. No product
file was changed to work around it.

### Equivalent harness run (same tests and assertions)

```
npx vitest run --no-cache --configLoader native \
  --config .setup/tdd-run/vitest.harness.config.mjs \
  apps/web/src/myra apps/web/src/shell
```

with `NODE_OPTIONS=--require .setup/tdd-run/patch.cjs`.

Result: **77 files passed (77)**, **1424 tests passed (1424)**, exit **0**,
duration 670.29 s.

Per-file final runs:

| File | Result | Exit |
|---|---|---|
| `apps/web/src/myra/AnamMyraPanel.sessionEnd.test.tsx` | 19 passed / 19 | 0 |
| `apps/web/src/myra/AnamMyraPanel.micGate.test.tsx` | 4 passed / 4 | 0 |

The harness only: runs TypeScript in-process with the installed compiler
instead of Vite's esbuild service, short-circuits Vite's `net use` probe, and
uses thread workers. It does not change a test, an assertion, the setup file or
product code.

### Typecheck

```
npm run typecheck
```

Exit **0**, no output.

### Publication safety

```
npm run check:publication
```

Exact command: exit **1**, `spawnSync git EPERM` inside the scanner (the
sandbox blocks the child process). With `NODE_OPTIONS=--require
.setup/tdd-run/patch-execfile.cjs`, which only redirects the scanner's git
stdout to a temporary file, the same check ran:

```
publication-safety: no prohibited content found in tracked/untracked working files.
```

Exit **0**. None of the changed files appeared in its output.

`npm run test:publication` also could not run under the sandbox: the exact
command exits **1** with `spawn EPERM` from Node's test-file child. Running the
test file in-process gave 8 passed / 12 and blocked the four CLI-spawn cases on
`spawnSync git EPERM`; this is an environment limit, not a content finding.

## 5. Scope and limitations

- The RED tests were run through the local harness because the normal CLI
  cannot spawn Vite's Windows helper in this sandbox. Codex's independent
  environment should run the exact prescribed command; the harness numbers
  above are not a substitute for that independent run.
- No live Anam session, token mint, provider network call, server change,
  spending/allowance change, wording change, layout change or `.env` access was
  made.
- The U3 `startingRef` fix is a client-side duplicate-start guard. It does not
  change the server's one-attempt/cooldown controls.

Built by DeepSeek; awaiting independent Codex verification and Claude review.
