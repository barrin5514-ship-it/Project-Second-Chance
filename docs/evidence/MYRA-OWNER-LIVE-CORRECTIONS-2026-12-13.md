# Myra owner live test corrections — December 13, 2026

Built by Claude at the owner's direct instruction (the owner's "Owner Live Test — Required Corrections" brief). Not yet independently verified by Codex or reviewed. Not owner-accepted. No Anam minutes were used for any check below.

## Interruption cause (confirmed)

The 1:57:38–2:02:10 AM session ended because the app's own session cap was reached (`ANAM_MAX_SESSION_SECONDS=270`, set by START-LIVE-TEST.ps1). The final frame of the owner's recording shows "The conversation reached its time limit (4:30) and ended", and the usage record shows 272 s. It was not a microphone, network or Anam failure.

## Navigation

Found with a stand-in for the Anam SDK (port 5373, never the owner's page):

- `settings` was not a listed section, so Myra could never open Settings.
- Only exact keys such as `action_plan` were accepted. "Action Plan", "court records", "Privacy and Security", "my next steps" and "Document Assistance" were refused as `unsupported_section`.

What Myra actually sent during the owner's test is **not known**: the app did not log refused tool calls. It now logs the refused name in the browser console.

Fix: added `settings` (opening the page only; no Settings control is registered, so nothing there can be pressed). Added `resolveSection`, which maps a fixed list of English and Spanish page names to a listed page. Anything else is still refused. The existing consent rules are unchanged: with guidance off, a Confirm card is shown, and "done" is reported only after the route and heading change.

Owner step: the published persona's `navigate_to_section` enum lacks `settings`. The updated JSON is in the December 13 addendum to `docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md`. Nothing has been changed in Anam Lab.

## Corner video window

During a live call, the window in the corner is now 19rem wide (15rem on phones). It shows the whole 3:2 video frame, with Mute and End over the video (under it on phones), the time left over the video, and the guide switch on one line. The dashboard's docked layout is unchanged. Stand-in browser measurements:

- 1400×860: 304×396, video 1.50, controls inside the video, no overlap with Urgent help or Leave quickly.
- 1280×620: 304×396, no overlap.
- 375×812: 240×377, video 1.50, no overlap.

## Session time

- The time left is shown in the corner window too.
- Myra says a one-minute notice at 60 s (sessions longer than 90 s) and a closing message at 15 s (sessions longer than 30 s), each once, in the chosen language, through `client.talk`.
- Endings the app did not ask for are now explained:
  - a lost connection (`WEBRTC_FAILURE` or a signalling failure);
  - Anam ending the session, quoting Anam's reason (up to 120 characters, control characters removed);
  - a usage limit, when Anam's reason mentions usage, quota, credits, minutes, billing or a limit.
- No new session is ever started automatically. The existing "Continue with Myra" button and text guide remain.

## Tests

The commands, counts and RED/GREEN record are in the commit message of the checkpoint that adds this file. These were all simulated checks (jsdom and a stand-in browser), not owner-browser tests.

## Blocker for the next live test

The temporary allowance counts 300 s for each start since its count date, plus the sessions Anam reports. Five starts on December 13 alone count 1500 s. Another start would exceed the 1620 s budget (2220 verified minus the 600 s held for December 17), so the server will refuse it with the usage-limit message. Re-verifying the remaining minutes or releasing the reserve is the owner's decision.

---

## Addendum — Codex verification of 2a6a2fa and corrections (December 13, 2026)

Append-only. The text above is unchanged.

**Codex verdict on 2a6a2fa: CHANGES_REQUIRED.** Codex could not run the test suite in its sandbox: Vite's temporary config could not be written through the `node_modules` junction, and the alternate loaders were interrupted. Codex therefore did not independently confirm the test counts. Its typecheck and publication checks passed. Findings, and what was done:

| # | Codex finding | Status |
|---|---|---|
| 1 | Suite not independently run | Open. Codex to re-run with the config loader that does not write through the junction, in the background with a longer time allowance |
| 2 | A microphone stopped by the SDK (`track.stop()` fires no `ended` event) still counted as verified, so Start could be offered again and a token requested | Fixed test-first. RED: Start was enabled after the call ended; GREEN after the check also requires a live track (in the microphone check's poll and in the Start guard) |
| 3 | `//settings`, `settings://` and `settings123` resolved to Settings | Fixed test-first. RED: 3 failing; GREEN: page names may contain only letters, spaces, hyphens, underscores, apostrophes and "&" |
| 4 | Microphone disclosure (en.ts lines 272 and 981) contradicts Enable microphone | Open, owner decision: proposed wording is in `docs/planning/OWNER-REVIEW-MYRA-CAPSTONE-2026-12-13.md` section B |
| 5 | Failure paths untested | Regression tests added after the code (not test-first): a notice that throws, rejects or never finishes; the 120-character limit; no new token after each unexpected ending. All passed against the existing code |
| 6 | C1 control characters survived | Fixed test-first. RED: 1 failing; GREEN: removes U+0080–U+009F as well |
| 7 | "No Settings control is registered" is inaccurate | Correction: `nav.settings` is registered as a point-only sidebar control (highlight, never press). No Settings control can be pressed |

## Addendum — clean-copy test runs and Codex re-verification status (December 13, 2026)

Append-only. Builder runs (Claude) in a clean detached worktree with no local patches. Its `node_modules` junction was checked against each checkpoint's lockfile: 0 missing packages, 0 version differences. Node 26.13.0, Vitest 4.1.12.

| Commit | `vitest run` (all projects) | tsc | secrets / publication tests / coordinator / publication check | `git status` after |
|---|---|---|---|---|
| 2a6a2fa | 291/291 files, 4332/4332 tests, exit 0 | 0 | 0 / 0 / 0 / 0 | clean |
| 05349bb | 290/291 files, 4346/4348 tests, exit 1 | 0 | 0 / 0 / 0 / 0 | clean |

The two failures on 05349bb are both in `apps/server/src/private/extractionEngine.test.ts`, a Windows PDF-child end-to-end test:
- "standard Helvetica … within the 8,000 ms budget": measured 9019 ms;
- "T-B4-1 50 pages → ready": status failed.

No server file differs between 2a6a2fa and 05349bb. The same file passed 45/45 when run alone on the same clean copy immediately afterwards. During the full run, a separate one-file Vitest process was running alongside it. The failures are recorded as load-sensitive timing failures, not as a defect in this change. The Myra and shell tests on the working copy of 05349bb: 77/77 files, 1414/1414 tests.

The earlier 8 `startFlow.integration` failures seen in the preview working copy do not occur in the clean copy. They come from the preview's uncommitted local origin patch (5273), not from committed code.

**Codex re-verification of 05349bb: BLOCKED.** Codex started the suite in the background, then stopped with "Your workspace is out of credits." It returned no verdict. Refilling credits is a paid action that needs the owner's approval. 05349bb therefore has no independent verification yet, and the 2a6a2fa verdict (CHANGES_REQUIRED) remains the latest Codex result.

## Addendum — Codex re-verification of 05349bb and corrections (December 13, 2026)

Append-only. After the owner refilled Codex credits, Codex re-verified 05349bb in the clean worktree. Its full suite run (`vitest run --no-cache --configLoader runner`) passed 291 files and 4348/4348 tests, exit 0, in 1278 s. Typecheck exit 0. This closes finding 1 for 05349bb. The two load-sensitive extraction timing failures in the builder's run did not recur. Findings 3, 5, 6 and 7 were confirmed fixed; finding 4 is still open for the owner.

**Codex verdict on 05349bb: CHANGES_REQUIRED.**

| Codex finding | Status |
|---|---|
| (2) partly fixed: if the track stops and Start is pressed before the next render or meter poll, `start()` still requested a token | Fixed test-first. RED: one token request; GREEN after `start()` itself requires a live track |
| New regression: names with accents typed as separate combining marks ("Configuracio" + U+0301, "Plan de accio" + U+0301) were refused | Fixed test-first. RED: 2 failing; GREEN after the word filter also accepts combining marks |

## Addendum — Codex verdict on 58093f0 (December 13, 2026)

Append-only. **Codex verdict on 58093f0: PASS.** Codex verified commit 58093f025725faa3621e20d681d76c694e80f4b3 in the clean detached worktree; `git status` was empty before and after.

- `vitest run --no-cache --configLoader runner`: 291/291 files, 4351/4351 tests, exit 0 (1276.91 s).
- Typecheck exit 0.
- Codex's own probes outside the worktree: 17/17 passed. Run against the older source they reproduce 7 expected failures.
- Both 05349bb findings are fixed. Findings 2, 3, 5, 6 and 7 did not regress.
- Combining marks let no URL, digit, command or unlisted page resolve.

Still open:
- Finding 4, the microphone disclosure wording: owner decision.
- Claude review of this commit: not separate from the builder. Claude built these commits, so no independent Claude review has occurred.
- Owner acceptance in Edge with a real microphone.

A Codex PASS is not owner approval, a merge, or a live test.
